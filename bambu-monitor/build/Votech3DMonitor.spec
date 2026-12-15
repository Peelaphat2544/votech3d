# -*- mode: python ; coding: utf-8 -*-

import os
from PyInstaller.utils.hooks import collect_data_files, collect_submodules

spec_dir = os.path.abspath(SPECPATH)
monitor_dir = os.path.abspath(os.path.join(spec_dir, ".."))
repo_root = os.path.abspath(os.path.join(monitor_dir, ".."))
bambulabs_repo = os.path.join(repo_root, "bambulabs_api-main")

datas = [
    (os.path.join(monitor_dir, "assets"), "assets"),
]
datas += collect_data_files("customtkinter")

hiddenimports = [
    "customtkinter",
    "paho.mqtt",
    "paho.mqtt.client",
    "paho.mqtt.enums",
    "paho.mqtt.reasoncodes",
    "paho.mqtt.properties",
    "pystray",
    "pystray._win32",
    "PIL",
    "PIL.Image",
    "PIL.ImageTk",
    "PIL._tkinter_finder",
    "httpx",
]
hiddenimports += collect_submodules("bambulabs_api")

a = Analysis(
    [os.path.join(monitor_dir, "app.py")],
    pathex=[monitor_dir, bambulabs_repo],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=["pytest", "fastapi", "gradio", "pandas", "numpy"],
    noarchive=False,
    optimize=0,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="Votech3DMonitor",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=os.path.join(monitor_dir, "assets", "votech3d.ico"),
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=True,
    upx_exclude=[],
    name="Votech3DMonitor",
)
