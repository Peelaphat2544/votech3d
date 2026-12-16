"""Native Qt 6 system tray integration with official Votech 3D icon & Windows startup helper."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Callable

from PySide6.QtCore import QObject, QPoint, Qt
from PySide6.QtGui import QAction, QColor, QIcon, QPainter, QPen, QPixmap, QPolygon
from PySide6.QtWidgets import QMenu, QSystemTrayIcon

from _paths import resource_path


STARTUP_REG_VALUE = "Votech3DMonitor"
STARTUP_REG_PATH = r"Software\Microsoft\Windows\CurrentVersion\Run"


def load_app_icon() -> QIcon:
    """Loads the Votech 3D icon from assets, falling back to a crisp programmatic icon."""
    for rel in ("assets/votech3d.ico", "assets/votech3d-icon.png"):
        path = resource_path(rel)
        if path.exists():
            icon = QIcon(str(path))
            if not icon.isNull():
                return icon

    pixmap = QPixmap(64, 64)
    pixmap.fill(Qt.GlobalColor.transparent)
    painter = QPainter(pixmap)
    painter.setRenderHint(QPainter.RenderHint.Antialiasing, True)
    painter.setBrush(QColor("#EFF6FF"))
    painter.setPen(QPen(QColor("#1D4ED8"), 3))
    painter.drawRoundedRect(4, 4, 56, 56, 14, 14)

    painter.setBrush(QColor("#1D4ED8"))
    painter.setPen(Qt.PenStyle.NoPen)
    v_poly = QPolygon(
        [
            QPoint(15, 18),
            QPoint(32, 47),
            QPoint(49, 18),
            QPoint(41, 18),
            QPoint(32, 35),
            QPoint(23, 18),
        ]
    )
    painter.drawPolygon(v_poly)
    painter.end()
    return QIcon(pixmap)


def set_windows_startup(enabled: bool) -> tuple[bool, str]:
    """Registers or removes Windows auto-start in HKCU Run safely."""
    if sys.platform != "win32":
        return False, "รองรับการเปิดอัตโนมัติเฉพาะบนระบบปฏิบัติการ Windows"

    try:
        import winreg
    except ImportError:
        return False, "ไม่พบโมดูล winreg สำหรับตั้งค่าการเปิดอัตโนมัติ"

    try:
        key = winreg.OpenKey(
            winreg.HKEY_CURRENT_USER,
            STARTUP_REG_PATH,
            0,
            winreg.KEY_SET_VALUE | winreg.KEY_QUERY_VALUE,
        )
    except OSError as err:
        return False, f"ไม่สามารถเปิดการตั้งค่าการเปิดอัตโนมัติได้: {err}"

    try:
        if enabled:
            if getattr(sys, "frozen", False):
                cmd = f'"{sys.executable}" --minimized'
            else:
                app_py = Path(__file__).resolve().parent / "app.py"
                py_exe = Path(sys.executable)
                pythonw = py_exe.with_name("pythonw.exe")
                launcher = str(pythonw if pythonw.exists() else py_exe)
                cmd = f'"{launcher}" "{app_py}" --minimized'
            winreg.SetValueEx(key, STARTUP_REG_VALUE, 0, winreg.REG_SZ, cmd)
            return True, "เปิดใช้งานเริ่มโปรแกรมอัตโนมัติเมื่อเปิดเครื่อง Windows แล้ว"
        else:
            try:
                winreg.DeleteValue(key, STARTUP_REG_VALUE)
            except FileNotFoundError:
                pass
            return True, "ปิดการเริ่มโปรแกรมอัตโนมัติเมื่อเปิดเครื่องแล้ว"
    except OSError as err:
        return False, f"ไม่สามารถแก้ไขการเปิดอัตโนมัติได้: {err}"
    finally:
        winreg.CloseKey(key)


class QtSystemTray(QObject):
    """Native PySide6 QSystemTrayIcon controller with formal Thai context menu."""

    def __init__(
        self,
        parent: QObject,
        *,
        icon: QIcon,
        on_show: Callable[[], None],
        on_toggle_sync: Callable[[], None],
        on_quit: Callable[[], None],
    ) -> None:
        super().__init__(parent)
        self._on_show = on_show
        self._on_toggle_sync = on_toggle_sync
        self._on_quit = on_quit
        self._tray: QSystemTrayIcon | None = None
        self._toggle_action: QAction | None = None
        self._notified_once = False

        if not QSystemTrayIcon.isSystemTrayAvailable():
            return

        tray = QSystemTrayIcon(icon, self)
        tray.setToolTip("Votech 3D — Bambu Printer Monitor")

        menu = QMenu()
        show_action = menu.addAction("แสดงหน้าต่างโปรแกรม")
        show_action.triggered.connect(self._on_show)

        self._toggle_action = menu.addAction("เริ่มการเชื่อมต่อ")
        self._toggle_action.triggered.connect(self._on_toggle_sync)

        menu.addSeparator()

        quit_action = menu.addAction("ออกจากโปรแกรม")
        quit_action.triggered.connect(self._on_quit)

        tray.setContextMenu(menu)
        tray.activated.connect(self._handle_activated)
        tray.show()
        self._tray = tray

    @property
    def is_active(self) -> bool:
        return self._tray is not None and self._tray.isVisible()

    def _handle_activated(self, reason: QSystemTrayIcon.ActivationReason) -> None:
        if reason in (
            QSystemTrayIcon.ActivationReason.DoubleClick,
            QSystemTrayIcon.ActivationReason.Trigger,
        ):
            self._on_show()

    def set_running(self, running: bool) -> None:
        if self._toggle_action is not None:
            self._toggle_action.setText("หยุดการเชื่อมต่อ" if running else "เริ่มการเชื่อมต่อ")

    def notify_minimized(self) -> None:
        if self._tray is not None and not self._notified_once:
            self._notified_once = True
            self._tray.showMessage(
                "Votech 3D — Bambu Printer Monitor",
                "โปรแกรมยังคงทำงานอยู่ในถาดระบบด้านล่าง",
                QSystemTrayIcon.MessageIcon.Information,
                3000,
            )

    def hide(self) -> None:
        if self._tray is not None:
            self._tray.hide()
