"""Votech 3D — Bambu Printer Monitor (PySide6 Unity Editor-Style Enterprise GUI, 1-20 Printers)."""

from __future__ import annotations

import argparse
import sys
from datetime import datetime

from PySide6.QtCore import QObject, QPoint, Qt, Signal
from PySide6.QtGui import QAction, QCloseEvent, QFontMetrics, QIcon, QKeySequence, QShortcut
from PySide6.QtWidgets import (
    QApplication,
    QComboBox,
    QFormLayout,
    QFrame,
    QGridLayout,
    QHBoxLayout,
    QInputDialog,
    QLabel,
    QLineEdit,
    QListWidget,
    QListWidgetItem,
    QMainWindow,
    QMenu,
    QMessageBox,
    QPlainTextEdit,
    QProgressBar,
    QPushButton,
    QScrollArea,
    QSizePolicy,
    QSplitter,
    QStatusBar,
    QTabWidget,
    QToolBar,
    QVBoxLayout,
    QWidget,
)

from _paths import ensure_bambulabs_api_on_path

ensure_bambulabs_api_on_path()

from config import (  # noqa: E402
    AppConfig,
    MAX_PRINTERS,
    MIN_PRINTERS,
    PrinterConfig,
    load_config,
    save_config,
)
from settings_dialog import SettingsDialog  # noqa: E402
from theme_qss import STATUS_VISUALS, StatusVisual, build_unity_qss  # noqa: E402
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
        return "-"
    hours, mins = divmod(int(minutes), 60)
    if hours > 0:
        return f"{hours}ชม. {mins}น."
    return f"{mins}น."


class StatusBadge(QFrame):
    """Compact Unity status badge with colored dot + text (never color-only)."""

    def __init__(self, parent: QWidget | None = None) -> None:
        super().__init__(parent)
        self.setSizePolicy(QSizePolicy.Policy.Fixed, QSizePolicy.Policy.Fixed)
        layout = QHBoxLayout(self)
        layout.setContentsMargins(7, 2, 7, 2)
        layout.setSpacing(5)

        self._dot = QLabel(self)
        self._dot.setFixedSize(8, 8)
        self._text = QLabel(self)

        layout.addWidget(self._dot)
        layout.addWidget(self._text)
        self.set_visual(STATUS_VISUALS["disabled"])

    def set_visual(self, visual: StatusVisual, custom_label: str | None = None) -> None:
        self.setStyleSheet(
            f"QFrame {{ background-color: {visual.bg_color}; "
            f"border: 1px solid {visual.border_color}; border-radius: 3px; }}"
        )
        self._dot.setStyleSheet(
            f"background-color: {visual.dot_color}; border-radius: 4px; border: none;"
        )
        self._text.setStyleSheet(
            f"color: {visual.text_color}; font-size: 11px; font-weight: 600; border: none; background: transparent;"
        )
        self._text.setText(custom_label or visual.label)


class PrinterCard(QFrame):
    """Compact Unity-style monitor card for 1..20 printers."""

    clicked = Signal(int)
    double_clicked = Signal(int)

    def __init__(self, slot_id: int, default_name: str, parent: QWidget | None = None) -> None:
        super().__init__(parent)
        self.slot_id = slot_id
        self.setObjectName("PrinterCard")
        self.setProperty("selected", "false")
        self.setMinimumHeight(124)

        root = QVBoxLayout(self)
        root.setContentsMargins(10, 9, 10, 9)
        root.setSpacing(7)

        top = QHBoxLayout()
        top.setSpacing(6)
        title_col = QVBoxLayout()
        title_col.setSpacing(1)
        self._name_label = QLabel(default_name, self)
        self._name_label.setObjectName("CardTitle")
        self._ip_label = QLabel("ยังไม่ได้ระบุ IP", self)
        self._ip_label.setObjectName("CardMeta")
        title_col.addWidget(self._name_label)
        title_col.addWidget(self._ip_label)

        self._badge = StatusBadge(self)
        top.addLayout(title_col, 1)
        top.addWidget(self._badge, 0, Qt.AlignmentFlag.AlignTop)
        root.addLayout(top)

        prog_row = QHBoxLayout()
        self._job_label = QLabel("-", self)
        self._job_label.setObjectName("CardMeta")
        self._percent_label = QLabel("0%", self)
        self._percent_label.setObjectName("MetricValue")
        prog_row.addWidget(self._job_label, 1)
        prog_row.addWidget(self._percent_label)
        root.addLayout(prog_row)

        self._progress_bar = QProgressBar(self)
        self._progress_bar.setRange(0, 100)
        self._progress_bar.setValue(0)
        self._progress_bar.setTextVisible(False)
        root.addWidget(self._progress_bar)

        tel_row = QHBoxLayout()
        self._temp_label = QLabel("N:--° / B:--°", self)
        self._temp_label.setObjectName("TelemetryText")
        self._rem_label = QLabel("-", self)
        self._rem_label.setObjectName("TelemetryText")
        self._rem_label.setAlignment(Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter)
        tel_row.addWidget(self._temp_label, 1)
        tel_row.addWidget(self._rem_label)
        root.addLayout(tel_row)

    def set_selected(self, selected: bool) -> None:
        self.setProperty("selected", "true" if selected else "false")
        self.style().unpolish(self)
        self.style().polish(self)

    def mousePressEvent(self, event) -> None:  # type: ignore[override]
        self.clicked.emit(self.slot_id)
        super().mousePressEvent(event)

    def mouseDoubleClickEvent(self, event) -> None:  # type: ignore[override]
        self.double_clicked.emit(self.slot_id)
        super().mouseDoubleClickEvent(event)

    def apply_snapshot(self, snapshot: SlotSnapshot) -> None:
        self._name_label.setText(snapshot.name or f"เครื่องพิมพ์ {self.slot_id}")
        self._ip_label.setText(f"IP: {snapshot.ip}" if snapshot.ip else "ยังไม่ได้ระบุ IP")

        visual_key = _resolve_visual_key(snapshot)
        self._badge.set_visual(STATUS_VISUALS[visual_key])

        tel = snapshot.telemetry
        pct = int(tel.progress_percent) if tel.progress_percent is not None else 0
        self._progress_bar.setProperty("state", visual_key)
        self._progress_bar.style().unpolish(self._progress_bar)
        self._progress_bar.style().polish(self._progress_bar)
        self._progress_bar.setValue(max(0, min(100, pct)))
        self._percent_label.setText(f"{pct}%")

        nozzle_txt = f"{round(tel.nozzle_temp)}°" if tel.nozzle_temp is not None else "--°"
        bed_txt = f"{round(tel.bed_temp)}°" if tel.bed_temp is not None else "--°"
        self._temp_label.setText(f"N:{nozzle_txt} / B:{bed_txt}")
        self._rem_label.setText(
            _format_remaining(tel.remaining_minutes) if visual_key in ("printing", "paused") else "-"
        )

        raw_job = tel.job_name or "-"
        metrics = QFontMetrics(self._job_label.font())
        self._job_label.setText(metrics.elidedText(raw_job, Qt.TextElideMode.ElideMiddle, 150))


class MainWindow(QMainWindow):
    """Unity Editor-style QMainWindow with MenuBar, ToolBar, Hierarchy, Grid/Focus, Inspector, Console."""

    def __init__(self, *, start_minimized: bool = False) -> None:
        super().__init__()
        self._config: AppConfig = load_config()
        self._bridge = MonitorBridge(self)
        self._manager = MonitorManager(self._config, on_event=self._bridge.handle_event)
        self._cards: dict[int, PrinterCard] = {}
        self._snapshots: dict[int, SlotSnapshot] = {}
        self._selected_slot_id: int | None = (
            self._config.printers[0].slot_id if self._config.printers else None
        )
        self._online_slots: set[int] = set()
        self._search_query = ""
        self._force_quit = False

        self.setWindowTitle("Votech 3D — Bambu Printer Monitor")
        self.setMinimumSize(1080, 660)
        self.resize(1280, 760)

        app_icon: QIcon = load_app_icon()
        self.setWindowIcon(app_icon)

        self._build_menu_bar()
        self._build_toolbar()
        self._build_dock_workspace()
        self._build_status_bar()
        self._build_shortcuts()
        self._connect_signals()

        self._rebuild_printer_views()
        self._refresh_supabase_badge()

        self._tray = QtSystemTray(
            self,
            icon=app_icon,
            on_show=self._restore_from_tray,
            on_toggle_sync=self._toggle_monitoring,
            on_quit=self._quit_application,
        )

        if any(p.enabled and p.has_credentials() for p in self._config.printers):
            self._manager.start()

        if start_minimized or self._config.start_minimized:
            if self._tray.is_active:
                self.hide()
            else:
                self.showMinimized()

    def _build_menu_bar(self) -> None:
        menu_bar = self.menuBar()

        file_menu = menu_bar.addMenu("File")
        act_settings = file_menu.addAction("ตั้งค่าระบบ...")
        act_settings.triggered.connect(self._open_settings)
        file_menu.addSeparator()
        act_quit = file_menu.addAction("ออกจากโปรแกรม")
        act_quit.triggered.connect(self._quit_application)

        edit_menu = menu_bar.addMenu("Edit")
        act_theme = edit_menu.addAction("สลับธีมมืด / สว่าง")
        act_theme.triggered.connect(self._toggle_theme)

        view_menu = menu_bar.addMenu("View")
        act_hier = view_menu.addAction("แสดง/ซ่อน Hierarchy")
        act_hier.triggered.connect(lambda: self._hier_panel.setVisible(not self._hier_panel.isVisible()))
        act_insp = view_menu.addAction("แสดง/ซ่อน Inspector")
        act_insp.triggered.connect(lambda: self._insp_panel.setVisible(not self._insp_panel.isVisible()))
        act_cons = view_menu.addAction("แสดง/ซ่อน Console")
        act_cons.triggered.connect(lambda: self._console_panel.setVisible(not self._console_panel.isVisible()))
        view_menu.addSeparator()
        act_reset = view_menu.addAction("Reset Layout")
        act_reset.triggered.connect(self._reset_layout)

        printers_menu = menu_bar.addMenu("Printers")
        act_add = printers_menu.addAction("เพิ่มเครื่องพิมพ์ใหม่ (Ctrl+N)")
        act_add.triggered.connect(self._add_printer_quick)
        act_ren = printers_menu.addAction("เปลี่ยนชื่อเครื่องที่เลือก (F2)")
        act_ren.triggered.connect(self._rename_selected_printer)
        act_del = printers_menu.addAction("ลบเครื่องที่เลือก (Delete)")
        act_del.triggered.connect(self._delete_selected_printer)

        help_menu = menu_bar.addMenu("Help")
        act_about = help_menu.addAction("เกี่ยวกับ Votech 3D Monitor")
        act_about.triggered.connect(
            lambda: QMessageBox.information(
                self,
                "Votech 3D Monitor",
                f"Votech 3D — Bambu Printer Monitor\nรองรับเครื่องพิมพ์สูงสุด {MAX_PRINTERS} เครื่อง",
            )
        )

    def _build_toolbar(self) -> None:
        tb = QToolBar("MainToolbar", self)
        tb.setMovable(False)
        self.addToolBar(tb)

        self._add_btn = QPushButton(f"เพิ่มเครื่อง ({len(self._config.printers)}/{MAX_PRINTERS})", self)
        self._add_btn.setObjectName("PrimaryButton")
        self._add_btn.clicked.connect(self._add_printer_quick)
        tb.addWidget(self._add_btn)

        self._del_btn = QPushButton("ลบ", self)
        self._del_btn.clicked.connect(self._delete_selected_printer)
        tb.addWidget(self._del_btn)

        self._toggle_btn = QPushButton("เริ่มการเชื่อมต่อ", self)
        self._toggle_btn.setObjectName("PrimaryButton")
        self._toggle_btn.clicked.connect(self._toggle_monitoring)
        tb.addWidget(self._toggle_btn)

        self._settings_btn = QPushButton("ตั้งค่าระบบ", self)
        self._settings_btn.clicked.connect(self._open_settings)
        tb.addWidget(self._settings_btn)

        tb.addSeparator()

        tb.addWidget(QLabel(" Layout: ", self))
        self._layout_combo = QComboBox(self)
        self._layout_combo.addItem("2×2", "2x2")
        self._layout_combo.addItem("3×3", "3x3")
        self._layout_combo.addItem("4×5", "4x5")
        self._layout_combo.addItem("Auto-fit", "auto")
        self._layout_combo.addItem("Focus", "focus")
        idx = self._layout_combo.findData(self._config.grid_mode)
        if idx >= 0:
            self._layout_combo.setCurrentIndex(idx)
        self._layout_combo.currentIndexChanged.connect(self._on_grid_mode_changed)
        tb.addWidget(self._layout_combo)

        spacer = QWidget(self)
        spacer.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Preferred)
        tb.addWidget(spacer)

        self._supabase_badge = StatusBadge(self)
        tb.addWidget(self._supabase_badge)

        self._search_input = QLineEdit(self)
        self._search_input.setPlaceholderText("ค้นหาเครื่องพิมพ์...")
        self._search_input.setFixedWidth(180)
        self._search_input.textChanged.connect(self._on_search_changed)
        tb.addWidget(self._search_input)

    def _build_dock_workspace(self) -> None:
        self._main_v_splitter = QSplitter(Qt.Orientation.Vertical, self)
        self._upper_h_splitter = QSplitter(Qt.Orientation.Horizontal, self._main_v_splitter)

        # Left: Hierarchy
        self._hier_panel = QFrame(self._upper_h_splitter)
        self._hier_panel.setObjectName("EditorPanel")
        hier_layout = QVBoxLayout(self._hier_panel)
        hier_layout.setContentsMargins(0, 0, 0, 0)
        hier_layout.setSpacing(0)

        hier_hdr = QFrame(self._hier_panel)
        hier_hdr.setObjectName("PanelHeader")
        hh_l = QHBoxLayout(hier_hdr)
        hh_l.setContentsMargins(8, 5, 8, 5)
        lbl = QLabel("HIERARCHY", hier_hdr)
        lbl.setObjectName("PanelTitle")
        hh_l.addWidget(lbl)
        hier_layout.addWidget(hier_hdr)

        self._hier_list = QListWidget(self._hier_panel)
        self._hier_list.setObjectName("HierarchyList")
        self._hier_list.setContextMenuPolicy(Qt.ContextMenuPolicy.CustomContextMenu)
        self._hier_list.customContextMenuRequested.connect(self._on_hierarchy_context_menu)
        self._hier_list.itemClicked.connect(self._on_hierarchy_clicked)
        self._hier_list.itemDoubleClicked.connect(self._on_hierarchy_double_clicked)
        hier_layout.addWidget(self._hier_list, 1)

        # Center: Scene / Printer Grid
        self._scene_panel = QFrame(self._upper_h_splitter)
        self._scene_panel.setObjectName("EditorPanel")
        scene_layout = QVBoxLayout(self._scene_panel)
        scene_layout.setContentsMargins(0, 0, 0, 0)
        scene_layout.setSpacing(0)

        scene_hdr = QFrame(self._scene_panel)
        scene_hdr.setObjectName("PanelHeader")
        sh_l = QHBoxLayout(scene_hdr)
        sh_l.setContentsMargins(10, 5, 10, 5)
        self._scene_title = QLabel("SCENE / PRINTER GRID", scene_hdr)
        self._scene_title.setObjectName("PanelTitle")
        sh_l.addWidget(self._scene_title)
        sh_l.addStretch(1)
        scene_layout.addWidget(scene_hdr)

        self._grid_scroll = QScrollArea(self._scene_panel)
        self._grid_scroll.setWidgetResizable(True)
        self._grid_scroll.setFrameShape(QFrame.Shape.NoFrame)
        self._grid_container = QWidget(self._grid_scroll)
        self._grid_layout = QGridLayout(self._grid_container)
        self._grid_layout.setContentsMargins(10, 10, 10, 10)
        self._grid_layout.setSpacing(10)
        self._grid_scroll.setWidget(self._grid_container)
        scene_layout.addWidget(self._grid_scroll, 1)

        # Right: Inspector
        self._insp_panel = QFrame(self._upper_h_splitter)
        self._insp_panel.setObjectName("EditorPanel")
        insp_layout = QVBoxLayout(self._insp_panel)
        insp_layout.setContentsMargins(0, 0, 0, 0)
        insp_layout.setSpacing(0)

        insp_hdr = QFrame(self._insp_panel)
        insp_hdr.setObjectName("PanelHeader")
        ih_l = QHBoxLayout(insp_hdr)
        ih_l.setContentsMargins(8, 5, 8, 5)
        ilbl = QLabel("INSPECTOR", insp_hdr)
        ilbl.setObjectName("PanelTitle")
        ih_l.addWidget(ilbl)
        insp_layout.addWidget(insp_hdr)

        insp_body = QWidget(self._insp_panel)
        form = QFormLayout(insp_body)
        form.setContentsMargins(10, 10, 10, 10)
        form.setSpacing(8)
        self._insp_name = QLabel("-", insp_body)
        self._insp_status = StatusBadge(insp_body)
        self._insp_ip = QLabel("-", insp_body)
        self._insp_temp = QLabel("--.- °C / --.- °C", insp_body)
        self._insp_temp.setObjectName("TelemetryText")
        self._insp_job = QLabel("-", insp_body)
        self._insp_job.setWordWrap(True)
        self._insp_rem = QLabel("-", insp_body)
        form.addRow("ชื่อเครื่อง:", self._insp_name)
        form.addRow("สถานะ:", self._insp_status)
        form.addRow("LAN IP:", self._insp_ip)
        form.addRow("อุณหภูมิ N/B:", self._insp_temp)
        form.addRow("ไฟล์งาน:", self._insp_job)
        form.addRow("เวลาที่เหลือ:", self._insp_rem)
        insp_layout.addWidget(insp_body, 1)

        self._upper_h_splitter.setSizes([230, 740, 290])

        # Bottom: Console Tabs
        self._console_panel = QFrame(self._main_v_splitter)
        self._console_panel.setObjectName("EditorPanel")
        console_layout = QVBoxLayout(self._console_panel)
        console_layout.setContentsMargins(0, 0, 0, 0)

        self._console_tabs = QTabWidget(self._console_panel)
        self._log_viewer = QPlainTextEdit(self._console_tabs)
        self._log_viewer.setObjectName("LogViewer")
        self._log_viewer.setReadOnly(True)
        self._log_viewer.setMaximumBlockCount(MAX_LOG_LINES)
        self._console_tabs.addTab(self._log_viewer, "Event Log")
        console_layout.addWidget(self._console_tabs)

        self._main_v_splitter.setSizes([540, 160])
        self.setCentralWidget(self._main_v_splitter)

    def _build_status_bar(self) -> None:
        sb = QStatusBar(self)
        self.setStatusBar(sb)
        self._sync_status_lbl = QLabel("ซิงค์ล่าสุด: -", sb)
        self._online_count_lbl = QLabel(
            f"ออนไลน์ 0 / {len(self._config.printers)} (สูงสุด {MAX_PRINTERS})", sb
        )
        reset_btn = QPushButton("Reset Layout", sb)
        reset_btn.clicked.connect(self._reset_layout)
        sb.addWidget(self._online_count_lbl)
        sb.addWidget(QLabel("  |  ", sb))
        sb.addWidget(self._sync_status_lbl)
        sb.addPermanentWidget(reset_btn)

    def _build_shortcuts(self) -> None:
        QShortcut(QKeySequence("Ctrl+N"), self, self._add_printer_quick)
        QShortcut(QKeySequence("F2"), self, self._rename_selected_printer)
        QShortcut(QKeySequence("Delete"), self, self._delete_selected_printer)

    def _connect_signals(self) -> None:
        self._bridge.snapshot_received.connect(self._on_snapshot, Qt.ConnectionType.QueuedConnection)
        self._bridge.log_received.connect(self._on_log, Qt.ConnectionType.QueuedConnection)
        self._bridge.running_changed.connect(self._on_running_changed, Qt.ConnectionType.QueuedConnection)

    def _toggle_theme(self) -> None:
        self._config.theme = "unity-light" if self._config.theme == "unity-dark" else "unity-dark"
        save_config(self._config)
        app = QApplication.instance()
        if isinstance(app, QApplication):
            app.setStyleSheet(build_unity_qss(self._config.theme))

    def _reset_layout(self) -> None:
        self._hier_panel.setVisible(True)
        self._insp_panel.setVisible(True)
        self._console_panel.setVisible(True)
        self._upper_h_splitter.setSizes([230, 740, 290])
        self._main_v_splitter.setSizes([540, 160])

    def _on_grid_mode_changed(self) -> None:
        mode = str(self._layout_combo.currentData() or "4x5")
        self._config.grid_mode = mode
        save_config(self._config)
        self._rebuild_printer_views()

    def _on_search_changed(self, text: str) -> None:
        self._search_query = text.strip().lower()
        self._rebuild_printer_views()

    def _filtered_printers(self) -> list[PrinterConfig]:
        if not self._search_query:
            return list(self._config.printers)
        return [
            p
            for p in self._config.printers
            if self._search_query in f"{p.name} {p.model} {p.ip}".lower()
        ]

    def _rebuild_printer_views(self) -> None:
        # Clear grid
        while self._grid_layout.count():
            item = self._grid_layout.takeAt(0)
            widget = item.widget()
            if widget is not None:
                widget.deleteLater()
        self._cards.clear()

        # Rebuild hierarchy
        self._hier_list.clear()
        filtered = self._filtered_printers()

        for p_cfg in filtered:
            item = QListWidgetItem(f"#{p_cfg.order_index}  {p_cfg.name}")
            item.setData(Qt.ItemDataRole.UserRole, p_cfg.slot_id)
            self._hier_list.addItem(item)
            if p_cfg.slot_id == self._selected_slot_id:
                item.setSelected(True)

        # Grid columns based on mode
        mode = self._config.grid_mode
        if mode == "focus" and self._selected_slot_id is not None:
            show_list = [p for p in filtered if p.slot_id == self._selected_slot_id] or filtered[:1]
            cols = 1
        elif mode == "2x2":
            show_list = filtered
            cols = 2
        elif mode == "3x3":
            show_list = filtered
            cols = 3
        else:
            show_list = filtered
            cols = 4

        for idx, p_cfg in enumerate(show_list):
            card = PrinterCard(p_cfg.slot_id, p_cfg.name, self._grid_container)
            card.clicked.connect(self._select_printer)
            card.double_clicked.connect(self._focus_printer)
            card.set_selected(p_cfg.slot_id == self._selected_slot_id)
            snap = self._snapshots.get(p_cfg.slot_id) or SlotSnapshot(
                slot_id=p_cfg.slot_id,
                enabled=p_cfg.enabled,
                configured=p_cfg.has_credentials(),
                name=p_cfg.name,
                ip=p_cfg.ip,
            )
            card.apply_snapshot(snap)
            self._cards[p_cfg.slot_id] = card
            self._grid_layout.addWidget(card, idx // cols, idx % cols)

        count = len(self._config.printers)
        self._add_btn.setText(f"เพิ่มเครื่อง ({count}/{MAX_PRINTERS})")
        self._add_btn.setEnabled(count < MAX_PRINTERS)
        self._del_btn.setEnabled(count > MIN_PRINTERS and self._selected_slot_id is not None)
        self._update_inspector()

    def _select_printer(self, slot_id: int) -> None:
        self._selected_slot_id = slot_id
        for cid, card in self._cards.items():
            card.set_selected(cid == slot_id)
        for i in range(self._hier_list.count()):
            it = self._hier_list.item(i)
            it.setSelected(it.data(Qt.ItemDataRole.UserRole) == slot_id)
        self._update_inspector()

    def _focus_printer(self, slot_id: int) -> None:
        self._selected_slot_id = slot_id
        idx = self._layout_combo.findData("focus")
        if idx >= 0:
            self._layout_combo.setCurrentIndex(idx)

    def _on_hierarchy_clicked(self, item: QListWidgetItem) -> None:
        slot_id = item.data(Qt.ItemDataRole.UserRole)
        if isinstance(slot_id, int):
            self._select_printer(slot_id)

    def _on_hierarchy_double_clicked(self, item: QListWidgetItem) -> None:
        slot_id = item.data(Qt.ItemDataRole.UserRole)
        if isinstance(slot_id, int):
            self._focus_printer(slot_id)

    def _on_hierarchy_context_menu(self, pos: QPoint) -> None:
        item = self._hier_list.itemAt(pos)
        if item is not None:
            slot_id = item.data(Qt.ItemDataRole.UserRole)
            if isinstance(slot_id, int):
                self._select_printer(slot_id)

        menu = QMenu(self)
        act_ren = menu.addAction("เปลี่ยนชื่อ (F2)")
        act_focus = menu.addAction("โฟกัสเครื่องนี้")
        act_del = menu.addAction("ลบเครื่องพิมพ์ (Delete)")
        action = menu.exec(self._hier_list.mapToGlobal(pos))
        if action == act_ren:
            self._rename_selected_printer()
        elif action == act_focus and self._selected_slot_id is not None:
            self._focus_printer(self._selected_slot_id)
        elif action == act_del:
            self._delete_selected_printer()

    def _update_inspector(self) -> None:
        if self._selected_slot_id is None:
            self._insp_name.setText("-")
            return
        cfg = next((p for p in self._config.printers if p.slot_id == self._selected_slot_id), None)
        snap = self._snapshots.get(self._selected_slot_id)
        if cfg is None:
            return
        self._insp_name.setText(cfg.name)
        self._insp_ip.setText(cfg.ip or "-")
        if snap is not None:
            self._insp_status.set_visual(STATUS_VISUALS[_resolve_visual_key(snap)])
            tel = snap.telemetry
            n_t = f"{tel.nozzle_temp:.1f}" if tel.nozzle_temp is not None else "--.-"
            b_t = f"{tel.bed_temp:.1f}" if tel.bed_temp is not None else "--.-"
            self._insp_temp.setText(f"{n_t} °C / {b_t} °C")
            self._insp_job.setText(tel.job_name or "-")
            self._insp_rem.setText(_format_remaining(tel.remaining_minutes))

    def _add_printer_quick(self) -> None:
        if len(self._config.printers) >= MAX_PRINTERS:
            QMessageBox.warning(self, "ถึงขีดจำกัด", f"สามารถเพิ่มเครื่องพิมพ์ได้สูงสุด {MAX_PRINTERS} เครื่อง")
            return
        used = {p.slot_id for p in self._config.printers}
        next_slot = 1
        while next_slot in used:
            next_slot += 1
        name, ok = QInputDialog.getText(
            self, "เพิ่มเครื่องพิมพ์ใหม่", "ชื่อเครื่องพิมพ์:", text=f"เครื่องพิมพ์ {next_slot}"
        )
        if not ok or not name.strip():
            return
        self._config.printers.append(
            PrinterConfig(
                slot_id=next_slot,
                name=name.strip(),
                order_index=len(self._config.printers) + 1,
            )
        )
        save_config(self._config)
        self._selected_slot_id = next_slot
        self._manager.update_config(self._config)
        self._rebuild_printer_views()

    def _rename_selected_printer(self) -> None:
        if self._selected_slot_id is None:
            return
        cfg = next((p for p in self._config.printers if p.slot_id == self._selected_slot_id), None)
        if cfg is None:
            return
        name, ok = QInputDialog.getText(self, "เปลี่ยนชื่อเครื่องพิมพ์", "ชื่อใหม่:", text=cfg.name)
        if not ok or not name.strip():
            return
        cfg.name = name.strip()
        save_config(self._config)
        self._rebuild_printer_views()

    def _delete_selected_printer(self) -> None:
        if len(self._config.printers) <= MIN_PRINTERS or self._selected_slot_id is None:
            return
        cfg = next((p for p in self._config.printers if p.slot_id == self._selected_slot_id), None)
        if cfg is None:
            return
        ans = QMessageBox.question(
            self, "ยืนยันลบเครื่องพิมพ์", f"ต้องการลบเครื่องพิมพ์ \"{cfg.name}\" ใช่หรือไม่"
        )
        if ans != QMessageBox.StandardButton.Yes:
            return
        self._config.printers = [p for p in self._config.printers if p.slot_id != cfg.slot_id]
        save_config(self._config)
        self._selected_slot_id = self._config.printers[0].slot_id
        self._manager.update_config(self._config)
        self._rebuild_printer_views()

    def _refresh_supabase_badge(self) -> None:
        configured = bool(self._config.supabase_url and self._config.supabase_service_key)
        if configured:
            self._supabase_badge.set_visual(STATUS_VISUALS["available"], "Supabase พร้อม")
        else:
            self._supabase_badge.set_visual(STATUS_VISUALS["offline"], "ยังไม่ตั้งค่า Supabase")

    def _toggle_monitoring(self) -> None:
        if self._manager.is_running:
            self._manager.stop()
        else:
            self._manager.start()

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
        self._manager.update_config(self._config)
        self._rebuild_printer_views()
        if startup_changed:
            _ok, msg = set_windows_startup(self._config.start_on_windows_boot)
            self._on_log(f"[{datetime.now().strftime('%H:%M:%S')}] {msg}")

    def _on_snapshot(self, snapshot: SlotSnapshot) -> None:
        self._snapshots[snapshot.slot_id] = snapshot
        card = self._cards.get(snapshot.slot_id)
        if card is not None:
            card.apply_snapshot(snapshot)
        if snapshot.slot_id == self._selected_slot_id:
            self._update_inspector()

        if snapshot.enabled and snapshot.telemetry.connected:
            self._online_slots.add(snapshot.slot_id)
        else:
            self._online_slots.discard(snapshot.slot_id)

        total = len(self._config.printers)
        self._online_count_lbl.setText(f"ออนไลน์ {len(self._online_slots)} / {total} (สูงสุด {MAX_PRINTERS})")

        if snapshot.last_sync_at:
            self._sync_status_lbl.setText(f"ซิงค์ล่าสุด: {snapshot.last_sync_at}")
            self._supabase_badge.set_visual(STATUS_VISUALS["printing"], "เชื่อมต่อ Supabase แล้ว")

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
            self._online_count_lbl.setText(
                f"ออนไลน์ 0 / {len(self._config.printers)} (สูงสุด {MAX_PRINTERS})"
            )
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

    window = MainWindow(start_minimized=args.minimized)
    app.setStyleSheet(build_unity_qss(window._config.theme))
    if not (args.minimized or window._config.start_minimized):
        window.show()

    return app.exec()


if __name__ == "__main__":
    raise SystemExit(main())
