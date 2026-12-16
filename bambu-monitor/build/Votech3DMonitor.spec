# -*- mode: python ; coding: utf-8 -*-

import os
from PyInstaller.utils.hooks import collect_submodules

spec_dir = os.path.abspath(SPECPATH)
monitor_dir = os.path.abspath(os.path.join(spec_dir, ".."))
repo_root = os.path.abspath(os.path.join(monitor_dir, ".."))
bambulabs_repo = os.path.join(repo_root, "bambulabs_api-main")

datas = [
    (os.path.join(monitor_dir, "assets"), "assets"),
]

hiddenimports = [
    "PySide6.QtCore",
    "PySide6.QtGui",
    "PySide6.QtWidgets",
    "paho.mqtt",
    "paho.mqtt.client",
    "paho.mqtt.enums",
    "paho.mqtt.reasoncodes",
    "paho.mqtt.properties",
    "httpx",
]
hiddenimports += collect_submodules("bambulabs_api")

excludes = [
    "pytest",
    "fastapi",
    "gradio",
    "pandas",
    "numpy",
    "tkinter",
    "customtkinter",
    "pystray",
    "PySide6.QtWebEngineCore",
    "PySide6.QtWebEngineWidgets",
    "PySide6.QtWebEngineQuick",
    "PySide6.QtMultimedia",
    "PySide6.QtMultimediaWidgets",
    "PySide6.QtQuick",
    "PySide6.QtQuickWidgets",
    "PySide6.QtQml",
    "PySide6.Qt3DCore",
    "PySide6.Qt3DRender",
    "PySide6.QtCharts",
    "PySide6.QtDataVisualization",
    "PySide6.QtSql",
    "PySide6.QtTest",
    "PySide6.QtBluetooth",
    "PySide6.QtNfc",
    "PySide6.QtPositioning",
    "PySide6.QtSensors",
    "PySide6.QtSerialPort",
    "PySide6.QtPdf",
]

a = Analysis(
    [os.path.join(monitor_dir, "app.py")],
    pathex=[monitor_dir, bambulabs_repo],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=excludes,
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
