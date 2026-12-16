@echo off
setlocal enabledelayedexpansion

cd /d "%~dp0.."
set "MONITOR_DIR=%CD%"
set "VENV_DIR=%MONITOR_DIR%\.venv"
set "VENV_PYTHON=%VENV_DIR%\Scripts\python.exe"
set "VENV_PIP=%VENV_DIR%\Scripts\pip.exe"

echo [1/6] Checking isolated Python virtual environment (.venv)...
if not exist "%VENV_PYTHON%" (
  python -m venv "%VENV_DIR%"
  if errorlevel 1 (
    echo [ERROR] Failed to create .venv. Please ensure Python 3.10+ is installed.
    exit /b 1
  )
)

echo [2/6] Installing dependencies strictly inside .venv...
"%VENV_PIP%" install --upgrade pip
"%VENV_PIP%" install -r "%MONITOR_DIR%\requirements.txt"
if errorlevel 1 (
  echo [ERROR] Failed to install Python dependencies into .venv.
  exit /b 1
)

echo [3/6] Generating Votech 3D icons and installer banners...
"%VENV_PYTHON%" "%MONITOR_DIR%\build\prepare_assets.py"
if errorlevel 1 (
  echo [ERROR] Asset generation failed.
  exit /b 1
)

echo [4/6] Running syntax check and unit tests inside .venv...
"%VENV_PYTHON%" -m py_compile "%MONITOR_DIR%\__init__.py" "%MONITOR_DIR%\_paths.py" "%MONITOR_DIR%\config.py" "%MONITOR_DIR%\mapper.py" "%MONITOR_DIR%\supabase_sync.py" "%MONITOR_DIR%\worker.py" "%MONITOR_DIR%\tray.py" "%MONITOR_DIR%\theme_qss.py" "%MONITOR_DIR%\settings_dialog.py" "%MONITOR_DIR%\app.py" "%MONITOR_DIR%\tests\test_mapper_and_sync.py"
if errorlevel 1 (
  echo [ERROR] Python syntax check failed.
  exit /b 1
)

"%VENV_PYTHON%" -m unittest discover -s "%MONITOR_DIR%\tests" -v
if errorlevel 1 (
  echo [ERROR] Unit tests failed.
  exit /b 1
)

echo [5/6] Building Votech3DMonitor.exe via PyInstaller inside .venv...
"%VENV_PYTHON%" -m PyInstaller --noconfirm --clean --distpath "%MONITOR_DIR%\dist" --workpath "%MONITOR_DIR%\build\pyinstaller_work" "%MONITOR_DIR%\build\Votech3DMonitor.spec"
if errorlevel 1 (
  echo [ERROR] PyInstaller build failed.
  exit /b 1
)

echo [6/6] Compiling Windows Setup Installer via Inno Setup 6...
set "ISCC_EXE="
if exist "%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe" set "ISCC_EXE=%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe"
if exist "%ProgramFiles%\Inno Setup 6\ISCC.exe" set "ISCC_EXE=%ProgramFiles%\Inno Setup 6\ISCC.exe"
if exist "%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe" set "ISCC_EXE=%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe"

if defined ISCC_EXE (
  "%ISCC_EXE%" "%MONITOR_DIR%\build\installer.iss"
  if errorlevel 1 (
    echo [ERROR] Inno Setup compilation failed.
    exit /b 1
  )
  echo [DONE] Installer created: %MONITOR_DIR%\build\output\Votech3DMonitor-Setup.exe
) else (
  echo [WARN] Inno Setup 6 ^(ISCC.exe^) was not found on this machine.
  echo        Portable app is ready at: %MONITOR_DIR%\dist\Votech3DMonitor\Votech3DMonitor.exe
  echo        Install Inno Setup 6 and re-run build_exe.bat to build Votech3DMonitor-Setup.exe.
)

exit /b 0
