; ============================================================
;  Haoo 工作台 · Windows 桌面应用安装程序（Inno Setup）
;  编译：tools\InnoSetup6\ISCC.exe installer.iss
; ============================================================

#define MyAppName "Haoo 工作台"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "Majinhao"
#define MyAppURL "https://hao0.ccwu.cc/app/"
#define MyAppExeName "Haoo Workbench.exe"

[Setup]
AppId={{A7B0C3E2-5D1F-4C8A-9E6B-2F4D8C1A7B90}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
VersionInfoVersion=1.0.0.0
VersionInfoProductName={#MyAppName}
VersionInfoDescription=Haoo 工作台 安装程序
VersionInfoCompany={#MyAppPublisher}
VersionInfoProductVersion={#MyAppVersion}
DefaultDirName={autopf}\Haoo Workbench
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
DisableReadyPage=yes
DisableWelcomePage=no
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=release
OutputBaseFilename=Haoo-Workbench-Setup-{#MyAppVersion}
SetupIconFile=build\icon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
UninstallDisplayName={#MyAppName}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
WizardSizePercent=120
WizardImageFile=
WizardSmallImageFile=
CloseApplications=yes
RestartApplications=no
ShowLanguageDialog=yes

[Languages]
Name: "chinesesimp"; MessagesFile: "build\haoo-chinese.isl"
Name: "english"; MessagesFile: "build\haoo-english.isl"

[Files]
Source: "release\win-unpacked\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "build\卸载 Haoo 工作台.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "build\haoo-codesign.cer"; DestDir: "{tmp}"; Flags: dontcopy

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"; IconFilename: "{app}\{#MyAppExeName}"; Comment: "Haoo 工作台 —— 博客、Haoo AI 与学习计时器"
Name: "{autoprograms}\卸载 {#MyAppName}"; Filename: "{app}\卸载 Haoo 工作台.exe"; IconFilename: "{app}\{#MyAppExeName}"; Comment: "卸载 Haoo 工作台 / Uninstall Haoo Workbench"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"; IconFilename: "{app}\{#MyAppExeName}"; Comment: "Haoo 工作台 —— 博客、Haoo AI 与学习计时器"

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "立即运行 Haoo 工作台"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
Type: files; Name: "{commondesktop}\{#MyAppName}.lnk"
Type: files; Name: "{userdesktop}\{#MyAppName}.lnk"
Type: files; Name: "{commonprograms}\{#MyAppName}.lnk"
Type: files; Name: "{commonprograms}\卸载 {#MyAppName}.lnk"
Type: files; Name: "{autoprograms}\{#MyAppName}.lnk"
Type: files; Name: "{autoprograms}\卸载 {#MyAppName}.lnk"
Type: filesandordirs; Name: "{app}"

[Code]
// 打开安装程序（进入安装向导）时就自动把代码签名证书导入当前电脑的
// 「受信任的根证书颁发机构」与「受信任的发布者」，无需额外运行导入脚本；
// 这样安装完成后，程序与卸载程序的发布者会显示为 Majinhao (Haoo Workbench)，不再提示未知发布者。
procedure TrustCodeSignCert();
var
  CertFile: String;
  ResultCode: Integer;
begin
  CertFile := ExpandConstant('{tmp}\haoo-codesign.cer');
  if not FileExists(CertFile) then
    Exit;
  Exec(ExpandConstant('{sys}\certutil.exe'), '-addstore -f Root "' + CertFile + '"', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Exec(ExpandConstant('{sys}\certutil.exe'), '-addstore -f TrustedPublisher "' + CertFile + '"', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
end;

function InitializeSetup(): Boolean;
begin
  try
    ExtractTemporaryFile('haoo-codesign.cer');
  except
  end;
  TrustCodeSignCert();
  Result := True;
end;
