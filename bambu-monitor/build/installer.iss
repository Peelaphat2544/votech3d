; Inno Setup 6 Script for Votech 3D Printer Monitor
#define MyAppName "Votech 3D Monitor"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "Votech 3D Lab"
#define MyAppExeName "Votech3DMonitor.exe"

[Setup]
AppId={{8F6A9D20-3B74-4E5B-9A2B-3D9E51A7B001}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={autopf}\Votech 3D Monitor
DefaultGroupName={#MyAppName}
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
OutputDir=output
OutputBaseFilename=Votech3DMonitor-Setup
SetupIconFile=..\assets\votech3d.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
WizardStyle=modern
WizardImageFile=..\assets\installer-wizard.bmp
WizardSmallImageFile=..\assets\installer-small.bmp
Compression=lzma2
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a Desktop shortcut (Votech 3D Monitor)"; GroupDescription: "Additional icons:"
Name: "startup"; Description: "Run Votech 3D Monitor automatically on Windows startup (minimized to tray)"; GroupDescription: "Startup options:"; Flags: unchecked

[Files]
Source: "..\dist\Votech3DMonitor\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\{#MyAppExeName}"
Name: "{group}\Uninstall {#MyAppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "Votech3DMonitor"; ValueData: """{app}\{#MyAppExeName}"" --minimized"; Flags: uninsdeletevalue; Tasks: startup

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "Launch {#MyAppName}"; Flags: nowait postinstall skipifsilent
