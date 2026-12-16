"""Unity Editor-style QSS themes (Dark default + Light optional) and status palette."""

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
        label="ว่าง",
        dot_color="#9CA3AF",
        bg_color="#2A2A2A",
        text_color="#D1D5DB",
        border_color="#474747",
    ),
    "printing": StatusVisual(
        label="กำลังพิมพ์",
        dot_color="#22C55E",
        bg_color="#143321",
        text_color="#86EFAC",
        border_color="#166534",
    ),
    "paused": StatusVisual(
        label="หยุดชั่วคราว",
        dot_color="#EAB308",
        bg_color="#3B2F0E",
        text_color="#FDE047",
        border_color="#854D0E",
    ),
    "failed": StatusVisual(
        label="ขัดข้อง",
        dot_color="#EF4444",
        bg_color="#3B1515",
        text_color="#FCA5A5",
        border_color="#991B1B",
    ),
    "offline": StatusVisual(
        label="ขาดการเชื่อมต่อ",
        dot_color="#6B7280",
        bg_color="#262626",
        text_color="#9CA3AF",
        border_color="#3F3F46",
    ),
    "disabled": StatusVisual(
        label="ปิดใช้งาน",
        dot_color="#6B7280",
        bg_color="#262626",
        text_color="#9CA3AF",
        border_color="#3F3F46",
    ),
}


def build_unity_qss(theme: str = "unity-dark") -> str:
    is_light = theme == "unity-light"
    bg_app = "#EAEAEA" if is_light else "#282828"
    bg_panel = "#F5F5F5" if is_light else "#383838"
    bg_surface = "#FFFFFF" if is_light else "#2A2A2A"
    bg_header = "#E1E1E1" if is_light else "#313131"
    bg_hover = "#E5E7EB" if is_light else "#444444"
    border = "#C8C8C8" if is_light else "#1E1E1E"
    border_subtle = "#DCDCDC" if is_light else "#474747"
    text_primary = "#1E1E1E" if is_light else "#DCDCDC"
    text_muted = "#525252" if is_light else "#A6A6A6"
    accent = "#2563EB" if is_light else "#3A79BB"

    return f"""
QMainWindow, QDialog {{
    background-color: {bg_app};
    color: {text_primary};
    font-family: "Segoe UI", "Tahoma", "Noto Sans Thai", sans-serif;
    font-size: 12px;
}}

QWidget {{
    color: {text_primary};
    font-family: "Segoe UI", "Tahoma", "Noto Sans Thai", sans-serif;
}}

QMenuBar {{
    background-color: {bg_header};
    border-bottom: 1px solid {border};
    padding: 2px 6px;
}}

QMenuBar::item {{
    background: transparent;
    padding: 4px 8px;
    border-radius: 2px;
}}

QMenuBar::item:selected {{
    background-color: {bg_hover};
}}

QMenu {{
    background-color: {bg_surface};
    border: 1px solid {border_subtle};
    padding: 4px;
}}

QMenu::item {{
    padding: 5px 18px;
    border-radius: 2px;
}}

QMenu::item:selected {{
    background-color: {accent};
    color: #FFFFFF;
}}

QToolBar {{
    background-color: {bg_header};
    border-bottom: 1px solid {border};
    spacing: 6px;
    padding: 4px 8px;
}}

QFrame#EditorPanel {{
    background-color: {bg_panel};
    border: 1px solid {border};
    border-radius: 2px;
}}

QFrame#PanelHeader {{
    background-color: {bg_header};
    border-bottom: 1px solid {border};
}}

QLabel#PanelTitle {{
    font-size: 11px;
    font-weight: 700;
    color: {text_primary};
}}

QFrame#PrinterCard {{
    background-color: {bg_surface};
    border: 1px solid {border_subtle};
    border-radius: 4px;
}}

QFrame#PrinterCard[selected="true"] {{
    border: 1px solid {accent};
}}

QLabel#CardTitle {{
    font-size: 13px;
    font-weight: 600;
    color: {text_primary};
}}

QLabel#CardMeta {{
    font-size: 11px;
    color: {text_muted};
}}

QLabel#MetricValue, QLabel#TelemetryText {{
    font-family: "Cascadia Mono", "Consolas", monospace;
    font-size: 12px;
    color: {text_primary};
}}

QProgressBar {{
    background-color: {bg_app};
    border: 1px solid {border};
    border-radius: 2px;
    min-height: 7px;
    max-height: 7px;
}}

QProgressBar::chunk {{
    background-color: {accent};
    border-radius: 1px;
}}

QProgressBar[state="printing"]::chunk {{
    background-color: #22C55E;
}}

QProgressBar[state="paused"]::chunk {{
    background-color: #EAB308;
}}

QProgressBar[state="failed"]::chunk {{
    background-color: #EF4444;
}}

QPushButton {{
    background-color: {bg_panel};
    color: {text_primary};
    border: 1px solid {border_subtle};
    border-radius: 2px;
    padding: 4px 10px;
    font-size: 12px;
    font-weight: 600;
}}

QPushButton:hover {{
    background-color: {bg_hover};
}}

QPushButton:disabled {{
    opacity: 0.45;
    color: {text_muted};
}}

QPushButton#PrimaryButton {{
    background-color: {accent};
    color: #FFFFFF;
    border: 1px solid {accent};
}}

QPushButton#DangerButton {{
    background-color: #DC2626;
    color: #FFFFFF;
    border: 1px solid #DC2626;
}}

QListWidget#HierarchyList {{
    background-color: {bg_surface};
    border: none;
    outline: none;
    font-size: 12px;
}}

QListWidget#HierarchyList::item {{
    padding: 5px 8px;
    border-bottom: 1px solid {border};
}}

QListWidget#HierarchyList::item:selected {{
    background-color: {accent};
    color: #FFFFFF;
}}

QPlainTextEdit#LogViewer {{
    background-color: {bg_surface};
    color: {text_primary};
    border: none;
    font-family: "Cascadia Mono", "Consolas", monospace;
    font-size: 11px;
}}

QLineEdit, QSpinBox, QComboBox {{
    background-color: {bg_surface};
    color: {text_primary};
    border: 1px solid {border_subtle};
    border-radius: 2px;
    padding: 4px 8px;
    font-size: 12px;
}}

QLineEdit:focus, QSpinBox:focus, QComboBox:focus {{
    border: 1px solid {accent};
}}

QSplitter::handle {{
    background-color: {bg_app};
    border: 1px solid {border};
}}

QSplitter::handle:hover {{
    background-color: {accent};
}}

QStatusBar {{
    background-color: {bg_header};
    border-top: 1px solid {border};
    color: {text_muted};
    font-size: 11px;
}}

QTabWidget::pane {{
    border: 1px solid {border};
    background-color: {bg_panel};
}}

QTabBar::tab {{
    background-color: {bg_header};
    color: {text_muted};
    border: 1px solid {border};
    padding: 5px 12px;
    font-size: 11px;
    font-weight: 600;
}}

QTabBar::tab:selected {{
    background-color: {bg_panel};
    color: {text_primary};
    border-bottom: 2px solid {accent};
}}

QGroupBox {{
    background-color: {bg_panel};
    border: 1px solid {border_subtle};
    border-radius: 3px;
    margin-top: 10px;
    padding: 12px 10px 10px 10px;
    font-weight: 600;
}}

QGroupBox::title {{
    subcontrol-origin: margin;
    left: 10px;
    padding: 0 4px;
    color: {accent};
}}
"""


APP_QSS = build_unity_qss("unity-dark")
