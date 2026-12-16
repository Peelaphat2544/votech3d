"""Dedicated Settings QDialog for Supabase and dynamic 1-20 printer LAN configuration."""

from __future__ import annotations

import threading
from dataclasses import dataclass

from PySide6.QtCore import QObject, Qt, Signal
from PySide6.QtWidgets import (
    QCheckBox,
    QDialog,
    QFormLayout,
    QGridLayout,
    QGroupBox,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QPushButton,
    QScrollArea,
    QSpinBox,
    QTabWidget,
    QVBoxLayout,
    QWidget,
)

from config import AppConfig, MAX_PRINTERS, MIN_PRINTERS, PrinterConfig
from supabase_sync import SupabaseSyncClient


class _TestSignalBridge(QObject):
    finished = Signal(bool, str)


@dataclass
class _PrinterRowWidgets:
    slot_id: int
    group: QGroupBox
    enabled: QCheckBox
    name: QLineEdit
    model: QLineEdit
    ip: QLineEdit
    serial: QLineEdit
    access_code: QLineEdit


class SettingsDialog(QDialog):
    """Modal configuration dialog for Supabase credentials, system options, and 1-20 printers."""

    def __init__(self, config: AppConfig, parent: QWidget | None = None) -> None:
        super().__init__(parent)
        self._initial_config = config
        self._result_config: AppConfig | None = None
        self._test_bridge = _TestSignalBridge(self)
        self._test_bridge.finished.connect(self._on_test_finished, Qt.ConnectionType.QueuedConnection)
        self._printer_widgets: list[_PrinterRowWidgets] = []

        self.setWindowTitle("ตั้งค่าระบบ — Votech 3D")
        self.setMinimumSize(760, 580)
        self.resize(820, 620)
        self.setModal(True)

        self._build_ui()
        self._populate(config)

    def get_config(self) -> AppConfig | None:
        return self._result_config

    def _build_ui(self) -> None:
        root = QVBoxLayout(self)
        root.setContentsMargins(16, 14, 16, 14)
        root.setSpacing(10)

        tabs = QTabWidget(self)
        tabs.addTab(self._build_supabase_tab(), "การเชื่อมต่อ Supabase และระบบ")
        tabs.addTab(self._build_printers_tab(), f"ตั้งค่าเครื่องพิมพ์ (1–{MAX_PRINTERS})")
        root.addWidget(tabs, 1)

        footer = QHBoxLayout()
        footer.setSpacing(8)
        footer.addStretch(1)

        cancel_btn = QPushButton("ยกเลิก", self)
        cancel_btn.clicked.connect(self.reject)

        save_btn = QPushButton("บันทึกการตั้งค่า", self)
        save_btn.setObjectName("PrimaryButton")
        save_btn.clicked.connect(self._on_save)

        footer.addWidget(cancel_btn)
        footer.addWidget(save_btn)
        root.addLayout(footer)

    def _build_supabase_tab(self) -> QWidget:
        page = QWidget(self)
        layout = QVBoxLayout(page)
        layout.setContentsMargins(14, 14, 14, 14)
        layout.setSpacing(12)

        sb_group = QGroupBox("ข้อมูลการเชื่อมต่อ Supabase", page)
        sb_form = QFormLayout(sb_group)
        sb_form.setSpacing(10)
        sb_form.setLabelAlignment(Qt.AlignmentFlag.AlignRight)

        self._url_input = QLineEdit(sb_group)
        self._url_input.setPlaceholderText("https://your-project.supabase.co")

        key_row = QHBoxLayout()
        key_row.setSpacing(6)
        self._key_input = QLineEdit(sb_group)
        self._key_input.setEchoMode(QLineEdit.EchoMode.Password)
        self._key_input.setPlaceholderText("Service Role Key")

        self._toggle_key_btn = QPushButton("แสดง", sb_group)
        self._toggle_key_btn.setFixedWidth(72)
        self._toggle_key_btn.clicked.connect(self._toggle_service_key_visibility)
        key_row.addWidget(self._key_input, 1)
        key_row.addWidget(self._toggle_key_btn)

        sb_form.addRow("Supabase URL:", self._url_input)
        sb_form.addRow("Service Role Key:", key_row)

        test_row = QHBoxLayout()
        test_row.setSpacing(10)
        self._test_btn = QPushButton("ทดสอบการเชื่อมต่อ", sb_group)
        self._test_btn.clicked.connect(self._on_test_connection)
        self._test_status = QLabel("พร้อมทดสอบการเชื่อมต่อ", sb_group)
        self._test_status.setObjectName("CardMeta")
        self._test_status.setWordWrap(True)
        test_row.addWidget(self._test_btn)
        test_row.addWidget(self._test_status, 1)
        sb_form.addRow("", test_row)

        layout.addWidget(sb_group)

        opt_group = QGroupBox("การอัปเดตสถานะและการทำงานของโปรแกรม", page)
        opt_layout = QVBoxLayout(opt_group)
        opt_layout.setSpacing(10)

        timing_row = QHBoxLayout()
        timing_row.setSpacing(16)

        self._sync_interval = QSpinBox(opt_group)
        self._sync_interval.setRange(3, 60)
        self._sync_interval.setSuffix(" วินาที")

        self._offline_grace = QSpinBox(opt_group)
        self._offline_grace.setRange(10, 300)
        self._offline_grace.setSuffix(" วินาที")

        timing_row.addWidget(QLabel("รอบการส่งข้อมูลขึ้นระบบ:", opt_group))
        timing_row.addWidget(self._sync_interval)
        timing_row.addSpacing(12)
        timing_row.addWidget(QLabel("ระยะเวลารอเมื่อขาดการเชื่อมต่อ:", opt_group))
        timing_row.addWidget(self._offline_grace)
        timing_row.addStretch(1)
        opt_layout.addLayout(timing_row)

        self._chk_failed_maint = QCheckBox("เปลี่ยนสถานะหน้าเว็บเป็นปิดปรับปรุงเมื่อเครื่องพิมพ์ขัดข้อง", opt_group)
        self._chk_offline_maint = QCheckBox("เปลี่ยนสถานะหน้าเว็บเป็นปิดปรับปรุงเมื่อขาดการเชื่อมต่อ", opt_group)
        self._chk_start_min = QCheckBox("ย่อหน้าต่างไปที่ถาดระบบทันทีเมื่อเปิดโปรแกรม", opt_group)
        self._chk_win_boot = QCheckBox("เปิดโปรแกรมอัตโนมัติเมื่อเปิดเครื่อง Windows", opt_group)

        opt_layout.addWidget(self._chk_failed_maint)
        opt_layout.addWidget(self._chk_offline_maint)
        opt_layout.addWidget(self._chk_start_min)
        opt_layout.addWidget(self._chk_win_boot)

        layout.addWidget(opt_group)
        layout.addStretch(1)
        return page

    def _build_printers_tab(self) -> QWidget:
        wrapper = QWidget(self)
        outer = QVBoxLayout(wrapper)
        outer.setContentsMargins(10, 10, 10, 10)
        outer.setSpacing(8)

        bar = QHBoxLayout()
        self._printer_count_lbl = QLabel(f"เครื่องพิมพ์ทั้งหมด: 0 / {MAX_PRINTERS}", wrapper)
        self._add_printer_btn = QPushButton("เพิ่มเครื่องพิมพ์", wrapper)
        self._add_printer_btn.setObjectName("PrimaryButton")
        self._add_printer_btn.clicked.connect(self._on_add_printer_row)
        bar.addWidget(self._printer_count_lbl)
        bar.addStretch(1)
        bar.addWidget(self._add_printer_btn)
        outer.addLayout(bar)

        scroll = QScrollArea(wrapper)
        scroll.setWidgetResizable(True)
        scroll.setFrameShape(QScrollArea.Shape.NoFrame)

        self._printers_container = QWidget(scroll)
        self._printers_vbox = QVBoxLayout(self._printers_container)
        self._printers_vbox.setContentsMargins(4, 4, 4, 4)
        self._printers_vbox.setSpacing(10)
        self._printers_vbox.addStretch(1)

        scroll.setWidget(self._printers_container)
        outer.addWidget(scroll, 1)
        return wrapper

    def _add_printer_card(self, p: PrinterConfig) -> None:
        group = QGroupBox(f"เครื่องพิมพ์ #{p.slot_id}", self._printers_container)
        grid = QGridLayout(group)
        grid.setHorizontalSpacing(10)
        grid.setVerticalSpacing(6)

        chk_enabled = QCheckBox("เปิดใช้งานการเชื่อมต่อ", group)
        chk_enabled.setChecked(p.enabled)

        remove_btn = QPushButton("ลบเครื่องนี้", group)
        remove_btn.clicked.connect(lambda _=False, g=group: self._on_remove_printer_row(g))

        name_in = QLineEdit(p.name, group)
        model_in = QLineEdit(p.model, group)
        ip_in = QLineEdit(p.ip, group)
        ip_in.setPlaceholderText("192.168.1.101")
        serial_in = QLineEdit(p.serial, group)
        serial_in.setPlaceholderText("Serial Number")
        code_in = QLineEdit(p.access_code, group)
        code_in.setEchoMode(QLineEdit.EchoMode.Password)
        code_in.setPlaceholderText("Access Code 8 หลัก")

        grid.addWidget(chk_enabled, 0, 0, 1, 2)
        grid.addWidget(remove_btn, 0, 3, alignment=Qt.AlignmentFlag.AlignRight)

        grid.addWidget(QLabel("ชื่อแสดงผล:", group), 1, 0)
        grid.addWidget(name_in, 1, 1)
        grid.addWidget(QLabel("รุ่นเครื่อง:", group), 1, 2)
        grid.addWidget(model_in, 1, 3)

        grid.addWidget(QLabel("IP Address:", group), 2, 0)
        grid.addWidget(ip_in, 2, 1)
        grid.addWidget(QLabel("Serial Number:", group), 2, 2)
        grid.addWidget(serial_in, 2, 3)

        grid.addWidget(QLabel("Access Code:", group), 3, 0)
        grid.addWidget(code_in, 3, 1, 1, 3)

        grid.setColumnStretch(1, 1)
        grid.setColumnStretch(3, 1)

        insert_idx = max(0, self._printers_vbox.count() - 1)
        self._printers_vbox.insertWidget(insert_idx, group)
        self._printer_widgets.append(
            _PrinterRowWidgets(
                slot_id=p.slot_id,
                group=group,
                enabled=chk_enabled,
                name=name_in,
                model=model_in,
                ip=ip_in,
                serial=serial_in,
                access_code=code_in,
            )
        )
        self._refresh_printer_count()

    def _refresh_printer_count(self) -> None:
        count = len(self._printer_widgets)
        self._printer_count_lbl.setText(f"เครื่องพิมพ์ทั้งหมด: {count} / {MAX_PRINTERS}")
        self._add_printer_btn.setEnabled(count < MAX_PRINTERS)

    def _on_add_printer_row(self) -> None:
        if len(self._printer_widgets) >= MAX_PRINTERS:
            return
        used = {w.slot_id for w in self._printer_widgets}
        next_slot = 1
        while next_slot in used:
            next_slot += 1
        self._add_printer_card(PrinterConfig(slot_id=next_slot, order_index=len(self._printer_widgets) + 1))

    def _on_remove_printer_row(self, group: QGroupBox) -> None:
        if len(self._printer_widgets) <= MIN_PRINTERS:
            return
        self._printer_widgets = [w for w in self._printer_widgets if w.group is not group]
        self._printers_vbox.removeWidget(group)
        group.deleteLater()
        self._refresh_printer_count()

    def _populate(self, cfg: AppConfig) -> None:
        self._url_input.setText(cfg.supabase_url)
        self._key_input.setText(cfg.supabase_service_key)
        self._sync_interval.setValue(cfg.sync_interval_seconds)
        self._offline_grace.setValue(cfg.offline_grace_seconds)
        self._chk_failed_maint.setChecked(cfg.map_failed_to_maintenance)
        self._chk_offline_maint.setChecked(cfg.map_offline_to_maintenance)
        self._chk_start_min.setChecked(cfg.start_minimized)
        self._chk_win_boot.setChecked(cfg.start_on_windows_boot)

        for p in cfg.printers:
            self._add_printer_card(p)

    def _toggle_service_key_visibility(self) -> None:
        is_hidden = self._key_input.echoMode() == QLineEdit.EchoMode.Password
        self._key_input.setEchoMode(
            QLineEdit.EchoMode.Normal if is_hidden else QLineEdit.EchoMode.Password
        )
        self._toggle_key_btn.setText("ซ่อน" if is_hidden else "แสดง")

    def _on_test_connection(self) -> None:
        url = self._url_input.text().strip()
        key = self._key_input.text().strip()
        self._test_btn.setEnabled(False)
        self._test_status.setStyleSheet("color: #A6A6A6;")
        self._test_status.setText("กำลังตรวจสอบการเชื่อมต่อ Supabase...")

        def _run_test() -> None:
            client = SupabaseSyncClient(url, key)
            try:
                ok, message, _rows = client.test_connection()
            finally:
                client.close()
            self._test_bridge.finished.emit(ok, message)

        threading.Thread(target=_run_test, name="SupabaseTestThread", daemon=True).start()

    def _on_test_finished(self, ok: bool, message: str) -> None:
        self._test_btn.setEnabled(True)
        color = "#22C55E" if ok else "#EF4444"
        self._test_status.setStyleSheet(f"color: {color}; font-weight: 600;")
        self._test_status.setText(message)

    def _on_save(self) -> None:
        printers: list[PrinterConfig] = []
        for idx, row in enumerate(self._printer_widgets, start=1):
            printers.append(
                PrinterConfig(
                    slot_id=row.slot_id,
                    enabled=row.enabled.isChecked(),
                    name=row.name.text().strip(),
                    model=row.model.text().strip() or "Bambu Lab",
                    order_index=idx,
                    ip=row.ip.text().strip(),
                    serial=row.serial.text().strip(),
                    access_code=row.access_code.text().strip(),
                )
            )

        self._result_config = AppConfig(
            supabase_url=self._url_input.text().strip(),
            supabase_service_key=self._key_input.text().strip(),
            sync_interval_seconds=self._sync_interval.value(),
            offline_grace_seconds=self._offline_grace.value(),
            map_failed_to_maintenance=self._chk_failed_maint.isChecked(),
            map_offline_to_maintenance=self._chk_offline_maint.isChecked(),
            start_minimized=self._chk_start_min.isChecked(),
            start_on_windows_boot=self._chk_win_boot.isChecked(),
            theme=self._initial_config.theme,
            grid_mode=self._initial_config.grid_mode,
            printers=printers,
        ).normalize()
        self.accept()
