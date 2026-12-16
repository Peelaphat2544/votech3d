"""Votech 3D — Bambu Printer Monitor (PySide6 / Qt 6 Enterprise Desktop GUI)."""

from __future__ import annotations

import argparse
import sys
from datetime import datetime

from PySide6.QtCore import QObject, Qt, Signal
from PySide6.QtGui import QCloseEvent, QFontMetrics, QIcon
from PySide6.QtWidgets import (
    QApplication,
    QFrame,
    QGridLayout,
    QHBoxLayout,
    QLabel,
    QMainWindow,
    QPlainTextEdit,
    QPushButton,
    QProgressBar,
    QSizePolicy,
    QStatusBar,
    QVBoxLayout,
    QWidget,
)

from _paths import ensure_bambulabs_api_on_path

ensure_bambulabs_api_on_path()

from config import AppConfig, load_config, save_config  # noqa: E402
from settings_dialog import SettingsDialog  # noqa: E402
from theme_qss import APP_QSS, STATUS_VISUALS, StatusVisual  # noqa: E402
from tray import QtSystemTray, load_app_icon, set_windows_startup  # noqa: E402
from worker import MonitorEvent, MonitorManager, SlotSnapshot  # noqa: E402


MAX_LOG_LINES = 500


class MonitorBridge(QObject):
    """Thread-safe Qt Signal bridge from MonitorManager worker threads to the GUI thread."""

    snapshot_received = Signal(object)
    log_received = Signal(str)
    running_changed = Signal(bool)

    def handle_event(self, event: MonitorEvent) -> None:
        if event.kind == "snapshot" and event.snapshot is not None:
            self.snapshot_received.emit(event.snapshot)
        elif event.kind == "log" and event.message:
            self.log_received.emit(event.message)
        elif event.kind == "running" and event.running is not None:
            self.running_changed.emit(bool(event.running))


def _resolve_visual_key(snapshot: SlotSnapshot) -> str:
    if not snapshot.enabled:
        return "disabled"
    tel = snapshot.telemetry
    if not tel.connected:
        return "offline"
    state = (tel.gcode_state or "UNKNOWN").upper()
    if state in ("RUNNING", "PREPARE", "SLICING"):
        return "printing"
    if state == "PAUSE":
        return "paused"
    if state == "FAILED":
        return "failed"
    if state in ("IDLE", "FINISH"):
        return "available"
    return "offline"


def _format_remaining(minutes: int | None) -> str:
    if minutes is None or minutes <= 0:
        return "เหลือ 0 นาที"
    hours, mins = divmod(int(minutes), 60)
    if hours > 0:
        return f"เหลือ {hours} ชม. {mins} นาที"
    return f"เหลือ {mins} นาที"


class StatusBadge(QFrame):
    """Compact pill badge with a programmatic colored indicator dot (zero emojis)."""

    def __init__(self, parent: QWidget | None = None) -> None:
        super().__init__(parent)
        self.setSizePolicy(QSizePolicy.Policy.Fixed, QSizePolicy.Policy.Fixed)
        layout = QHBoxLayout(self)
        layout.setContentsMargins(10, 4, 10, 4)
        layout.setSpacing(6)

        self._dot = QLabel(self)
        self._dot.setFixedSize(9, 9)

        self._text = QLabel(self)
        self._text.setStyleSheet("font-size: 12px; font-weight: 600;")

        layout.addWidget(self._dot)
        layout.addWidget(self._text)
        self.set_visual(STATUS_VISUALS["disabled"])

    def set_visual(self, visual: StatusVisual, custom_label: str | None = None) -> None:
        self.setStyleSheet(
            f"QFrame {{ background-color: {visual.bg_color}; "
            f"border: 1px solid {visual.border_color}; border-radius: 12px; }}"
        )
        self._dot.setStyleSheet(
            f"background-color: {visual.dot_color}; border-radius: 4px; border: none;"
        )
        self._text.setStyleSheet(
            f"color: {visual.text_color}; font-size: 12px; font-weight: 600; border: none; background: transparent;"
        )
        self._text.setText(custom_label or visual.label)


class PrinterCard(QFrame):
    """Symmetrical enterprise card displaying live status, progress, and telemetry for 1 printer."""

    def __init__(self, slot_id: int, default_name: str, parent: QWidget | None = None) -> None:
        super().__init__(parent)
        self.slot_id = slot_id
        self.setObjectName("PrinterCard")
        self.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Expanding)

        root = QVBoxLayout(self)
        root.setContentsMargins(18, 16, 18, 16)
        root.setSpacing(12)

        # Row 1: Printer Name + Status Badge
        top_row = QHBoxLayout()
        top_row.setSpacing(10)

        title_col = QVBoxLayout()
        title_col.setSpacing(2)
        self._name_label = QLabel(default_name, self)
        self._name_label.setObjectName("CardTitle")
        self._ip_label = QLabel("ยังไม่ได้ระบุ IP Address", self)
        self._ip_label.setObjectName("CardMeta")
        title_col.addWidget(self._name_label)
        title_col.addWidget(self._ip_label)

        self._badge = StatusBadge(self)

        top_row.addLayout(title_col, 1)
        top_row.addWidget(self._badge, 0, Qt.AlignmentFlag.AlignTop)
        root.addLayout(top_row)

        # Row 2: Progress % + Remaining Time + Smooth ProgressBar
        prog_header = QHBoxLayout()
        prog_header.setSpacing(8)
        self._percent_label = QLabel("0%", self)
        self._percent_label.setObjectName("MetricValue")
        self._remaining_label = QLabel("ไม่มีงานพิมพ์", self)
        self._remaining_label.setObjectName("MetricSubtle")
        self._remaining_label.setAlignment(Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter)

        prog_header.addWidget(self._percent_label)
        prog_header.addStretch(1)
        prog_header.addWidget(self._remaining_label)
        root.addLayout(prog_header)

        self._progress_bar = QProgressBar(self)
        self._progress_bar.setRange(0, 100)
        self._progress_bar.setValue(0)
        self._progress_bar.setTextVisible(False)
        root.addWidget(self._progress_bar)

        # Row 3: Compact Single-Row Telemetry Bar (Nozzle, Bed, Job File)
        tel_bar = QFrame(self)
        tel_bar.setObjectName("TelemetryBar")
        tel_layout = QHBoxLayout(tel_bar)
        tel_layout.setContentsMargins(10, 7, 10, 7)
        tel_layout.setSpacing(12)

        self._nozzle_label = QLabel("หัวฉีด --.- °C", tel_bar)
        self._nozzle_label.setObjectName("TelemetryText")

        self._bed_label = QLabel("ฐานพิมพ์ --.- °C", tel_bar)
        self._bed_label.setObjectName("TelemetryText")

        self._job_label = QLabel("ไฟล์งาน: -", tel_bar)
        self._job_label.setObjectName("JobFileText")
        self._job_label.setAlignment(Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter)

        tel_layout.addWidget(self._nozzle_label)
        tel_layout.addWidget(self._bed_label)
        tel_layout.addWidget(self._job_label, 1)
        root.addWidget(tel_bar)

    def apply_snapshot(self, snapshot: SlotSnapshot) -> None:
        self._name_label.setText(snapshot.name or f"เครื่องพิมพ์ {self.slot_id}")
        if snapshot.ip:
            self._ip_label.setText(f"IP: {snapshot.ip}")
        else:
            self._ip_label.setText("ยังไม่ได้ระบุ IP Address")

        visual_key = _resolve_visual_key(snapshot)
        visual = STATUS_VISUALS[visual_key]
        self._badge.set_visual(visual)

        tel = snapshot.telemetry
        pct = int(tel.progress_percent) if tel.progress_percent is not None else 0
        self._progress_bar.setProperty("state", visual_key)
        self._progress_bar.style().unpolish(self._progress_bar)
        self._progress_bar.style().polish(self._progress_bar)
        self._progress_bar.setValue(max(0, min(100, pct)))
        self._percent_label.setText(f"{pct:3d}%")

        if visual_key in ("printing", "paused"):
            self._remaining_label.setText(_format_remaining(tel.remaining_minutes))
        elif visual_key == "available":
            self._remaining_label.setText("พร้อมรับงานพิมพ์")
        elif visual_key == "failed":
            self._remaining_label.setText("กรุณาตรวจสอบตัวเครื่อง")
        elif visual_key == "disabled":
            self._remaining_label.setText("ปิดการติดตามสถานะ")
        else:
            self._remaining_label.setText("รอการเชื่อมต่อเครือข่าย")

        nozzle_txt = f"{tel.nozzle_temp:5.1f} °C" if tel.nozzle_temp is not None else " --.- °C"
        bed_txt = f"{tel.bed_temp:5.1f} °C" if tel.bed_temp is not None else " --.- °C"
        self._nozzle_label.setText(f"หัวฉีด {nozzle_txt}")
        self._bed_label.setText(f"ฐานพิมพ์ {bed_txt}")

        raw_job = tel.job_name or "-"
        metrics = QFontMetrics(self._job_label.font())
        elided = metrics.elidedText(raw_job, Qt.TextElideMode.ElideMiddle, 200)
        self._job_label.setText(f"ไฟล์งาน: {elided}")
        self._job_label.setToolTip(raw_job if raw_job != "-" else "")


class MainWindow(QMainWindow):
    """Standardized 3-zone enterprise window: Header Bar, 2x2 Printer Grid + Log, Status Bar."""

    def __init__(self, *, start_minimized: bool = False) -> None:
        super().__init__()
        self._config: AppConfig = load_config()
        self._bridge = MonitorBridge(self)
        self._manager = MonitorManager(self._config, on_event=self._bridge.handle_event)
        self._cards: dict[int, PrinterCard] = {}
        self._online_slots: set[int] = set()
        self._last_sync_time: str = "-"
        self._force_quit = False

        self.setWindowTitle("Votech 3D — Bambu Printer Monitor")
        self.setMinimumSize(940, 620)
        self.resize(1040, 680)

        app_icon: QIcon = load_app_icon()
        self.setWindowIcon(app_icon)

        self._build_ui(app_icon)
        self._connect_signals()
        self._refresh_supabase_badge()
        self._apply_config_to_cards()

        self._tray = QtSystemTray(
            self,
            icon=app_icon,
            on_show=self._restore_from_tray,
            on_toggle_sync=self._toggle_monitoring,
            on_quit=self._quit_application,
        )

        # Auto-start monitoring if at least one printer is enabled and configured
        if any(p.enabled and p.has_credentials() for p in self._config.printers):
            self._manager.start()

        if start_minimized or self._config.start_minimized:
            if self._tray.is_active:
                self.hide()
            else:
                self.showMinimized()

    def _build_ui(self, app_icon: QIcon) -> None:
        central = QWidget(self)
        self.setCentralWidget(central)

        main_layout = QVBoxLayout(central)
        main_layout.setContentsMargins(0, 0, 0, 0)
        main_layout.setSpacing(0)

        # === Zone 1: Header Bar ===
        header = QFrame(central)
        header.setObjectName("HeaderBar")
        header_layout = QHBoxLayout(header)
        header_layout.setContentsMargins(20, 14, 20, 14)
        header_layout.setSpacing(12)

        icon_label = QLabel(header)
        icon_label.setPixmap(app_icon.pixmap(32, 32))
        header_layout.addWidget(icon_label)

        title_col = QVBoxLayout()
        title_col.setSpacing(1)
        title_lbl = QLabel("Votech 3D — Bambu Printer Monitor", header)
        title_lbl.setObjectName("AppTitle")
        subtitle_lbl = QLabel("ระบบติดตามสถานะเครื่องพิมพ์ 3 มิติและส่งข้อมูลขึ้นระบบแบบเรียลไทม์", header)
        subtitle_lbl.setObjectName("AppSubtitle")
        title_col.addWidget(title_lbl)
        title_col.addWidget(subtitle_lbl)
        header_layout.addLayout(title_col)

        header_layout.addStretch(1)

        self._supabase_badge = StatusBadge(header)
        header_layout.addWidget(self._supabase_badge)

        self._toggle_btn = QPushButton("เริ่มการเชื่อมต่อ", header)
        self._toggle_btn.setObjectName("PrimaryButton")
        self._toggle_btn.setMinimumWidth(148)
        self._toggle_btn.clicked.connect(self._toggle_monitoring)
        header_layout.addWidget(self._toggle_btn)

        self._settings_btn = QPushButton("ตั้งค่าระบบ", header)
        self._settings_btn.setMinimumWidth(112)
        self._settings_btn.clicked.connect(self._open_settings)
        header_layout.addWidget(self._settings_btn)

        main_layout.addWidget(header)

        # === Zone 2: Main 2x2 Printer Grid + Collapsible Log Panel ===
        body = QWidget(central)
        body_layout = QVBoxLayout(body)
        body_layout.setContentsMargins(20, 18, 20, 16)
        body_layout.setSpacing(14)

        grid = QGridLayout()
        grid.setHorizontalSpacing(14)
        grid.setVerticalSpacing(14)

        for idx, p_cfg in enumerate(self._config.printers):
            card = PrinterCard(p_cfg.slot_id, p_cfg.name, body)
            self._cards[p_cfg.slot_id] = card
            grid.addWidget(card, idx // 2, idx % 2)

        grid.setColumnStretch(0, 1)
        grid.setColumnStretch(1, 1)
        grid.setRowStretch(0, 1)
        grid.setRowStretch(1, 1)
        body_layout.addLayout(grid, 1)

        # Collapsible Log Panel (hidden by default)
        self._log_panel = QFrame(body)
        self._log_panel.setObjectName("LogPanel")
        log_layout = QVBoxLayout(self._log_panel)
        log_layout.setContentsMargins(12, 10, 12, 10)
        log_layout.setSpacing(6)

        log_header = QHBoxLayout()
        log_title = QLabel("บันทึกการทำงานของระบบ", self._log_panel)
        log_title.setStyleSheet("font-size: 12px; font-weight: 600; color: #334155;")
        clear_log_btn = QPushButton("ล้างบันทึก", self._log_panel)
        clear_log_btn.setObjectName("SubtleToggle")
        clear_log_btn.clicked.connect(self._clear_logs)
        log_header.addWidget(log_title)
        log_header.addStretch(1)
        log_header.addWidget(clear_log_btn)
        log_layout.addLayout(log_header)

        self._log_viewer = QPlainTextEdit(self._log_panel)
        self._log_viewer.setObjectName("LogViewer")
        self._log_viewer.setReadOnly(True)
        self._log_viewer.setMaximumBlockCount(MAX_LOG_LINES)
        self._log_viewer.setFixedHeight(150)
        log_layout.addWidget(self._log_viewer)

        self._log_panel.setVisible(False)
        body_layout.addWidget(self._log_panel, 0)

        main_layout.addWidget(body, 1)

        # === Zone 3: Bottom Status Bar ===
        status_bar = QStatusBar(self)
        status_bar.setSizeGripEnabled(False)
        self.setStatusBar(status_bar)

        self._sync_status_lbl = QLabel("อัปเดตล่าสุด: -", status_bar)
        self._online_count_lbl = QLabel("เชื่อมต่อแล้ว 0 / 4 เครื่อง", status_bar)
        self._log_toggle_btn = QPushButton("แสดงบันทึกการทำงาน", status_bar)
        self._log_toggle_btn.setObjectName("SubtleToggle")
        self._log_toggle_btn.clicked.connect(self._toggle_log_panel)

        status_bar.addWidget(self._sync_status_lbl)
        status_bar.addWidget(QLabel("  |  ", status_bar))
        status_bar.addWidget(self._online_count_lbl)
        status_bar.addPermanentWidget(self._log_toggle_btn)

    def _connect_signals(self) -> None:
        self._bridge.snapshot_received.connect(
            self._on_snapshot, Qt.ConnectionType.QueuedConnection
        )
        self._bridge.log_received.connect(
            self._on_log, Qt.ConnectionType.QueuedConnection
        )
        self._bridge.running_changed.connect(
            self._on_running_changed, Qt.ConnectionType.QueuedConnection
        )

    def _refresh_supabase_badge(self) -> None:
        configured = bool(self._config.supabase_url and self._config.supabase_service_key)
        if configured:
            self._supabase_badge.set_visual(STATUS_VISUALS["available"], "Supabase พร้อมเชื่อมต่อ")
        else:
            self._supabase_badge.set_visual(STATUS_VISUALS["offline"], "ยังไม่ได้ตั้งค่า Supabase")

    def _apply_config_to_cards(self) -> None:
        for p_cfg in self._config.printers:
            card = self._cards.get(p_cfg.slot_id)
            if card is not None:
                card.apply_snapshot(
                    SlotSnapshot(
                        slot_id=p_cfg.slot_id,
                        enabled=p_cfg.enabled,
                        configured=p_cfg.has_credentials(),
                        name=p_cfg.name,
                        ip=p_cfg.ip,
                    )
                )

    def _toggle_monitoring(self) -> None:
        if self._manager.is_running:
            self._manager.stop()
        else:
            self._manager.start()

    def _toggle_log_panel(self) -> None:
        visible = not self._log_panel.isVisible()
        self._log_panel.setVisible(visible)
        self._log_toggle_btn.setText("ซ่อนบันทึกการทำงาน" if visible else "แสดงบันทึกการทำงาน")

    def _clear_logs(self) -> None:
        self._log_viewer.clear()

    def _open_settings(self) -> None:
        dialog = SettingsDialog(self._config, self)
        if dialog.exec() != SettingsDialog.DialogCode.Accepted:
            return
        new_cfg = dialog.get_config()
        if new_cfg is None:
            return

        startup_changed = new_cfg.start_on_windows_boot != self._config.start_on_windows_boot
        self._config = new_cfg
        save_config(self._config)
        self._refresh_supabase_badge()
        self._apply_config_to_cards()
        self._manager.update_config(self._config)

        stamp = datetime.now().strftime("%H:%M:%S")
        self._on_log(f"[{stamp}] บันทึกการตั้งค่าระบบเรียบร้อยแล้ว")

        if startup_changed:
            _ok, msg = set_windows_startup(self._config.start_on_windows_boot)
            self._on_log(f"[{stamp}] {msg}")

    def _on_snapshot(self, snapshot: SlotSnapshot) -> None:
        card = self._cards.get(snapshot.slot_id)
        if card is not None:
            card.apply_snapshot(snapshot)

        if snapshot.enabled and snapshot.telemetry.connected:
            self._online_slots.add(snapshot.slot_id)
        else:
            self._online_slots.discard(snapshot.slot_id)

        self._online_count_lbl.setText(f"เชื่อมต่อแล้ว {len(self._online_slots)} / 4 เครื่อง")

        if snapshot.last_sync_at:
            self._last_sync_time = snapshot.last_sync_at
            self._sync_status_lbl.setText(f"อัปเดตล่าสุด: {self._last_sync_time}")
            self._supabase_badge.set_visual(STATUS_VISUALS["available"], "เชื่อมต่อ Supabase แล้ว")
        elif snapshot.last_sync_error:
            self._supabase_badge.set_visual(STATUS_VISUALS["failed"], "ส่งข้อมูล Supabase ไม่สำเร็จ")

    def _on_log(self, message: str) -> None:
        self._log_viewer.appendPlainText(message)

    def _on_running_changed(self, running: bool) -> None:
        if running:
            self._toggle_btn.setText("หยุดการเชื่อมต่อ")
            self._toggle_btn.setObjectName("DangerButton")
        else:
            self._toggle_btn.setText("เริ่มการเชื่อมต่อ")
            self._toggle_btn.setObjectName("PrimaryButton")
            self._online_slots.clear()
            self._online_count_lbl.setText("เชื่อมต่อแล้ว 0 / 4 เครื่อง")

        self._toggle_btn.style().unpolish(self._toggle_btn)
        self._toggle_btn.style().polish(self._toggle_btn)
        self._tray.set_running(running)

    def _restore_from_tray(self) -> None:
        self.showNormal()
        self.raise_()
        self.activateWindow()

    def _quit_application(self) -> None:
        self._force_quit = True
        self._manager.shutdown()
        self._tray.hide()
        app = QApplication.instance()
        if app is not None:
            app.quit()

    def closeEvent(self, event: QCloseEvent) -> None:
        if not self._force_quit and self._tray.is_active:
            event.ignore()
            self.hide()
            self._tray.notify_minimized()
            return
        self._manager.shutdown()
        self._tray.hide()
        event.accept()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Votech 3D — Bambu Printer Monitor")
    parser.add_argument("--minimized", action="store_true", help="Start minimized to system tray")
    args = parser.parse_args(argv)

    QApplication.setHighDpiScaleFactorRoundingPolicy(
        Qt.HighDpiScaleFactorRoundingPolicy.PassThrough
    )
    app = QApplication(sys.argv)
    app.setApplicationName("Votech 3D — Bambu Printer Monitor")
    app.setQuitOnLastWindowClosed(False)
    app.setStyleSheet(APP_QSS)

    window = MainWindow(start_minimized=args.minimized)
    if not (args.minimized or window._config.start_minimized):
        window.show()

    return app.exec()


if __name__ == "__main__":
    raise SystemExit(main())
