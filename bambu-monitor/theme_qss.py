"""Formal light corporate QSS theme and status badge palette for Votech 3D Monitor."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class StatusVisual:
    label: str
    dot_color: str
    bg_color: str
    text_color: str
    border_color: str


STATUS_VISUALS: dict[str, StatusVisual] = {
    "available": StatusVisual(
        label="พร้อมใช้งาน",
        dot_color="#16A34A",
        bg_color="#F0FDF4",
        text_color="#166534",
        border_color="#BBF7D0",
    ),
    "printing": StatusVisual(
        label="กำลังพิมพ์งาน",
        dot_color="#1D4ED8",
        bg_color="#EFF6FF",
        text_color="#1E40AF",
        border_color="#BFDBFE",
    ),
    "paused": StatusVisual(
        label="หยุดชั่วคราว",
        dot_color="#D97706",
        bg_color="#FFFBEB",
        text_color="#92400E",
        border_color="#FDE68A",
    ),
    "failed": StatusVisual(
        label="ขัดข้อง",
        dot_color="#DC2626",
        bg_color="#FEF2F2",
        text_color="#991B1B",
        border_color="#FECACA",
    ),
    "offline": StatusVisual(
        label="ขาดการเชื่อมต่อ",
        dot_color="#64748B",
        bg_color="#F1F5F9",
        text_color="#475569",
        border_color="#CBD5E1",
    ),
    "disabled": StatusVisual(
        label="ปิดใช้งาน",
        dot_color="#94A3B8",
        bg_color="#F8FAFC",
        text_color="#64748B",
        border_color="#E2E8F0",
    ),
}


APP_QSS = """
/* === Global Base === */
QMainWindow, QDialog {
    background-color: #F8FAFC;
    color: #0F172A;
    font-family: "Segoe UI", "Tahoma", "Noto Sans Thai", sans-serif;
    font-size: 13px;
}

QWidget {
    color: #0F172A;
    font-family: "Segoe UI", "Tahoma", "Noto Sans Thai", sans-serif;
}

/* === Header Bar === */
QFrame#HeaderBar {
    background-color: #FFFFFF;
    border-bottom: 1px solid #E2E8F0;
}

QLabel#AppTitle {
    font-size: 17px;
    font-weight: 700;
    color: #0F172A;
}

QLabel#AppSubtitle {
    font-size: 12px;
    color: #475569;
}

/* === Cards === */
QFrame#PrinterCard {
    background-color: #FFFFFF;
    border: 1px solid #E2E8F0;
    border-radius: 10px;
}

QFrame#PrinterCard:hover {
    border: 1px solid #CBD5E1;
}

QLabel#CardTitle {
    font-size: 14px;
    font-weight: 600;
    color: #0F172A;
}

QLabel#CardMeta {
    font-size: 12px;
    color: #475569;
}

QLabel#MetricValue {
    font-family: "Cascadia Mono", "Consolas", "Segoe UI", monospace;
    font-size: 15px;
    font-weight: 700;
    color: #0F172A;
}

QLabel#MetricSubtle {
    font-family: "Cascadia Mono", "Consolas", "Segoe UI", monospace;
    font-size: 12px;
    color: #475569;
}

QFrame#TelemetryBar {
    background-color: #F8FAFC;
    border: 1px solid #E2E8F0;
    border-radius: 6px;
}

QLabel#TelemetryText {
    font-family: "Cascadia Mono", "Consolas", "Segoe UI", monospace;
    font-size: 12px;
    color: #334155;
}

QLabel#JobFileText {
    font-size: 12px;
    color: #475569;
}

/* === Progress Bar === */
QProgressBar {
    background-color: #E2E8F0;
    border: none;
    border-radius: 4px;
    min-height: 8px;
    max-height: 8px;
    text-align: center;
}

QProgressBar::chunk {
    background-color: #1D4ED8;
    border-radius: 4px;
}

QProgressBar[state="paused"]::chunk {
    background-color: #D97706;
}

QProgressBar[state="failed"]::chunk {
    background-color: #DC2626;
}

QProgressBar[state="available"]::chunk {
    background-color: #16A34A;
}

/* === Buttons === */
QPushButton {
    background-color: #FFFFFF;
    color: #0F172A;
    border: 1px solid #CBD5E1;
    border-radius: 6px;
    padding: 7px 14px;
    font-size: 13px;
    font-weight: 600;
}

QPushButton:hover {
    background-color: #F1F5F9;
    border-color: #94A3B8;
}

QPushButton:pressed {
    background-color: #E2E8F0;
}

QPushButton:disabled {
    background-color: #F1F5F9;
    color: #94A3B8;
    border-color: #E2E8F0;
}

QPushButton#PrimaryButton {
    background-color: #1D4ED8;
    color: #FFFFFF;
    border: 1px solid #1D4ED8;
}

QPushButton#PrimaryButton:hover {
    background-color: #1E40AF;
    border-color: #1E40AF;
}

QPushButton#PrimaryButton:pressed {
    background-color: #1E3A8A;
}

QPushButton#DangerButton {
    background-color: #DC2626;
    color: #FFFFFF;
    border: 1px solid #DC2626;
}

QPushButton#DangerButton:hover {
    background-color: #B91C1C;
    border-color: #B91C1C;
}

QPushButton#SubtleToggle {
    background-color: transparent;
    color: #1D4ED8;
    border: none;
    padding: 3px 8px;
    font-size: 12px;
    font-weight: 600;
}

QPushButton#SubtleToggle:hover {
    background-color: #EFF6FF;
    border-radius: 4px;
}

/* === Collapsible Log Panel === */
QFrame#LogPanel {
    background-color: #FFFFFF;
    border: 1px solid #E2E8F0;
    border-radius: 8px;
}

QPlainTextEdit#LogViewer {
    background-color: #F8FAFC;
    color: #1E293B;
    border: 1px solid #E2E8F0;
    border-radius: 6px;
    font-family: "Cascadia Mono", "Consolas", monospace;
    font-size: 12px;
    padding: 6px;
}

/* === Status Bar === */
QStatusBar {
    background-color: #FFFFFF;
    border-top: 1px solid #E2E8F0;
    color: #475569;
    font-size: 12px;
}

QStatusBar::item {
    border: none;
}

/* === Inputs & Tabs in Settings Dialog === */
QLineEdit, QSpinBox {
    background-color: #FFFFFF;
    color: #0F172A;
    border: 1px solid #CBD5E1;
    border-radius: 6px;
    padding: 6px 10px;
    font-size: 13px;
}

QLineEdit:focus, QSpinBox:focus {
    border: 1px solid #1D4ED8;
}

QGroupBox {
    background-color: #FFFFFF;
    border: 1px solid #E2E8F0;
    border-radius: 8px;
    margin-top: 12px;
    padding: 14px 12px 12px 12px;
    font-weight: 600;
    color: #0F172A;
}

QGroupBox::title {
    subcontrol-origin: margin;
    left: 12px;
    padding: 0 6px;
    color: #1D4ED8;
}

QTabWidget::pane {
    border: 1px solid #E2E8F0;
    border-radius: 8px;
    background-color: #F8FAFC;
    top: -1px;
}

QTabBar::tab {
    background-color: #E2E8F0;
    color: #475569;
    border: 1px solid #CBD5E1;
    border-bottom: none;
    border-top-left-radius: 6px;
    border-top-right-radius: 6px;
    padding: 7px 16px;
    margin-right: 4px;
    font-weight: 600;
}

QTabBar::tab:selected {
    background-color: #FFFFFF;
    color: #1D4ED8;
    border-color: #E2E8F0;
}

QCheckBox {
    spacing: 8px;
    color: #0F172A;
}
"""
