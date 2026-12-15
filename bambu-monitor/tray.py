"""Windows system tray integration with official Votech 3D icon & startup Registry helper."""

from __future__ import annotations

import os
import sys
import threading
from pathlib import Path
from typing import Callable

from PIL import Image, ImageDraw
import pystray

from _paths import resource_path


STARTUP_REG_VALUE = "Votech3DMonitor"
STARTUP_REG_PATH = r"Software\Microsoft\Windows\CurrentVersion\Run"


def _load_tray_image() -> Image.Image:
    candidates = [
        resource_path("assets/votech3d-icon.png"),
        resource_path("assets/votech3d.ico"),
    ]
    for path in candidates:
        if path.exists():
            try:
                with Image.open(path) as img:
                    return img.convert("RGBA").resize((64, 64), Image.Resampling.LANCZOS)
            except OSError:
                continue

    # Fallback programmatic Votech 3D blue badge if assets have not been generated yet
    fallback = Image.new("RGBA", (64, 64), (255, 255, 255, 0))
    draw = ImageDraw.Draw(fallback)
    draw.rounded_rectangle([(4, 4), (60, 60)], radius=16, fill=(239, 246, 255, 255), outline=(37, 99, 235, 255), width=3)
    draw.polygon([(14, 18), (32, 46), (50, 18), (41, 18), (32, 34), (23, 18)], fill=(37, 99, 235, 255))
    return fallback


def set_windows_startup(enabled: bool) -> tuple[bool, str]:
    """Registers or removes Windows auto-start in HKCU Run safely."""
    if sys.platform != "win32":
        return False, "รองรับการเปิดอัตโนมัติเฉพาะบนระบบปฏิบัติการ Windows"

    try:
        import winreg
    except ImportError:
        return False, "ไม่พบโมดูล winreg สำหรับตั้งค่า Windows Startup"

    try:
        key = winreg.OpenKey(
            winreg.HKEY_CURRENT_USER,
            STARTUP_REG_PATH,
            0,
            winreg.KEY_SET_VALUE | winreg.KEY_QUERY_VALUE,
        )
    except OSError as err:
        return False, f"ไม่สามารถเปิดการตั้งค่า Windows Startup ได้: {err}"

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
        return False, f"ไม่สามารถแก้ไข Windows Startup ได้: {err}"
    finally:
        winreg.CloseKey(key)


class SystemTrayController:
    """Manages a non-blocking pystray icon in the Windows notification area."""

    def __init__(
        self,
        *,
        on_show: Callable[[], None],
        on_toggle_sync: Callable[[], None],
        on_quit: Callable[[], None],
        is_syncing: Callable[[], bool],
    ) -> None:
        self._on_show = on_show
        self._on_toggle_sync = on_toggle_sync
        self._on_quit = on_quit
        self._is_syncing = is_syncing
        self._icon: pystray.Icon | None = None
        self._thread: threading.Thread | None = None
        self._active = False

    @property
    def is_active(self) -> bool:
        return self._active

    def _run_safe(self) -> None:
        if self._icon is None:
            return
        self._active = True
        try:
            self._icon.run()
        except Exception:
            self._active = False
            self._icon = None

    def start(self) -> None:
        if self._icon is not None:
            return

        image = _load_tray_image()
        menu = pystray.Menu(
            pystray.MenuItem(
                "เปิดหน้าต่าง Votech 3D Monitor",
                lambda _icon, _item: self._on_show(),
                default=True,
            ),
            pystray.MenuItem(
                lambda _item: "หยุดซิงก์เครื่องพิมพ์" if self._is_syncing() else "เริ่มซิงก์เครื่องพิมพ์",
                lambda _icon, _item: self._on_toggle_sync(),
            ),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem(
                "ออกจากโปรแกรม",
                lambda _icon, _item: self._on_quit(),
            ),
        )
        self._icon = pystray.Icon(
            name="Votech3DMonitor",
            icon=image,
            title="Votech 3D Monitor",
            menu=menu,
        )
        self._thread = threading.Thread(
            target=self._run_safe,
            name="Votech3DTrayThread",
            daemon=True,
        )
        self._thread.start()

    def stop(self) -> None:
        self._active = False
        if self._icon is not None:
            try:
                self._icon.stop()
            except Exception:
                pass
            self._icon = None

    def notify(self, title: str, message: str) -> None:
        if self._icon is not None:
            try:
                self._icon.notify(message, title)
            except Exception:
                pass
