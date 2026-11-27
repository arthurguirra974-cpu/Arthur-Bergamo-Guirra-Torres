export function sanitizePanelUrl(raw: string, fallback = 'http://localhost:3000'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[\r\n"'<>`^&|;%$]/g, '');
  if (!cleaned) return fallback;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fallback;
    }
    return parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, ''));
  } catch {
    return fallback;
  }
}

/**
 * Generates a ready-to-send Windows installer (.bat) that clients can double-click.
 * Downloads the purple mascot icon, converts it to .ico using built-in Windows PowerShell,
 * creates Desktop + Start Menu shortcuts pointing to Edge/Chrome --app mode with a dedicated
 * app profile, and launches Sapekas Optimizer immediately in a clean native window.
 */
export function buildClientInstallerBat(rawUrl: string): string {
  const appUrl = sanitizePanelUrl(rawUrl);
  const iconUrl = `${appUrl}/spk-mascot.png`;

  return [
    '@echo off',
    'chcp 65001 >nul',
    'title Sapekas Optimizer — Instalador Windows',
    'color 0D',
    'echo ==============================================================',
    'echo          SAPEKAS OPTIMIZER — INSTALADOR PARA WINDOWS          ',
    'echo ==============================================================',
    'echo.',
    `set "APP_URL=${appUrl}"`,
    `set "ICON_URL=${iconUrl}"`,
    'set "INSTALL_DIR=%LocalAppData%\\SapekasOptimizer"',
    'set "PROFILE_DIR=%INSTALL_DIR%\\AppProfile"',
    'set "LAUNCHER_CMD=%INSTALL_DIR%\\SapekasLauncher.vbs"',
    'set "ICON_ICO=%INSTALL_DIR%\\sapekas.ico"',
    'set "ICON_PNG=%INSTALL_DIR%\\sapekas.png"',
    '',
    'if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"',
    'if not exist "%PROFILE_DIR%" mkdir "%PROFILE_DIR%"',
    '',
    'echo [1/4] Localizando runtime de janela dedicada (Edge/Chrome)...',
    'set "BROWSER_EXE="',
    'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER_EXE=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"',
    'if "%BROWSER_EXE%"=="" if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER_EXE=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"',
    'if "%BROWSER_EXE%"=="" if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER_EXE=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"',
    'if "%BROWSER_EXE%"=="" if exist "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER_EXE=%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe"',
    '',
    'echo [2/4] Preparando icone do mascote Sapekas...',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command ^',
    '  "try { ^',
    '     [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; ^',
    '     Invoke-WebRequest -Uri \'%ICON_URL%\' -OutFile \'%ICON_PNG%\' -UseBasicParsing -TimeoutSec 10; ^',
    '     Add-Type -AssemblyName System.Drawing; ^',
    '     $src = [System.Drawing.Image]::FromFile(\'%ICON_PNG%\'); ^',
    '     $bmp = New-Object System.Drawing.Bitmap($src, 64, 64); ^',
    '     $icon = [System.Drawing.Icon]::FromHandle($bmp.GetHicon()); ^',
    '     $fs = [System.IO.File]::OpenWrite(\'%ICON_ICO%\'); ^',
    '     $icon.Save($fs); $fs.Close(); $src.Dispose(); $bmp.Dispose(); ^',
    '   } catch {}"',
    '',
    'echo [3/4] Criando inicializador silencioso e atalhos...',
    'if not "%BROWSER_EXE%"=="" (',
    '  > "%LAUNCHER_CMD%" echo Set sh = CreateObject("WScript.Shell"^)',
    '  >> "%LAUNCHER_CMD%" echo sh.Run """%BROWSER_EXE%"" --app=""%APP_URL%"" --user-data-dir=""%PROFILE_DIR%"" --window-size=1360,860", 1, False',
    ') else (',
    '  > "%LAUNCHER_CMD%" echo Set sh = CreateObject("WScript.Shell"^)',
    '  >> "%LAUNCHER_CMD%" echo sh.Run "%APP_URL%", 1, False',
    ')',
    '',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command ^',
    '  "$ws = New-Object -ComObject WScript.Shell; ^',
    '   $desk = [Environment]::GetFolderPath(\'Desktop\'); ^',
    '   $start = [Environment]::GetFolderPath(\'Programs\'); ^',
    '   foreach ($dir in @($desk, $start)) { ^',
    '     $lnk = $ws.CreateShortcut((Join-Path $dir \'Sapekas Optimizer.lnk\')); ^',
    '     $lnk.TargetPath = \'wscript.exe\'; ^',
    '     $lnk.Arguments = \'\"%LAUNCHER_CMD%\"\'; ^',
    '     $lnk.WorkingDirectory = \'%INSTALL_DIR%\'; ^',
    '     $lnk.Description = \'Sapekas Optimizer - Painel de Performance\'; ^',
    '     if (Test-Path \'%ICON_ICO%\') { $lnk.IconLocation = \'%ICON_ICO%,0\' }; ^',
    '     $lnk.Save(); ^',
    '   }"',
    '',
    'echo [4/4] Iniciando Sapekas Optimizer...',
    'start "" wscript.exe "%LAUNCHER_CMD%"',
    'echo.',
    'echo Instalacao concluida! O atalho "Sapekas Optimizer" foi criado na Area de Trabalho e Menu Iniciar.',
    'echo Use sua License Key na aba "Ativar com Key" para liberar seu login e senha.',
    'timeout /t 4 >nul',
    'exit /b 0',
    '',
  ].join('\r\n');
}

/**
 * Generates a 1-click Windows builder (.bat) that compiles a real standalone
 * GUI executable `SapekasOptimizer.exe` using Windows' built-in C# compiler
 * (`csc.exe` from .NET Framework 4.x — already installed on every Windows 10/11 PC,
 * zero Visual Studio or SDK required). The owner runs this once and sends the
 * resulting `SapekasOptimizer.exe` directly to clients.
 */
export function buildExeBuilderBat(rawUrl: string): string {
  const appUrl = sanitizePanelUrl(rawUrl);
  const iconUrl = `${appUrl}/spk-mascot.png`;
  const escapedCSharpUrl = appUrl.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

  const csharpSource = [
    'using System;',
    'using System.Diagnostics;',
    'using System.IO;',
    'using System.Reflection;',
    'using System.Windows.Forms;',
    '',
    '[assembly: AssemblyTitle("Sapekas Optimizer")]',
    '[assembly: AssemblyDescription("Sapekas Optimizer — Painel de Otimizacao Gamer")]',
    '[assembly: AssemblyProduct("Sapekas Optimizer")]',
    '[assembly: AssemblyVersion("2.0.0.0")]',
    '',
    'internal static class SapekasDesktopApp {',
    `    private const string AppUrl = "${escapedCSharpUrl}";`,
    '',
    '    [STAThread]',
    '    private static void Main() {',
    '        try {',
    '            string profileDir = Path.Combine(',
    '                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),',
    '                "SapekasOptimizer",',
    '                "AppProfile"',
    '            );',
    '            Directory.CreateDirectory(profileDir);',
    '',
    '            string[] candidates = new string[] {',
    '                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft", "Edge", "Application", "msedge.exe"),',
    '                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft", "Edge", "Application", "msedge.exe"),',
    '                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Google", "Chrome", "Application", "chrome.exe"),',
    '                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Google", "Chrome", "Application", "chrome.exe"),',
    '                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Google", "Chrome", "Application", "chrome.exe")',
    '            };',
    '',
    '            string browser = null;',
    '            foreach (string path in candidates) {',
    '                if (!string.IsNullOrEmpty(path) && File.Exists(path)) {',
    '                    browser = path;',
    '                    break;',
    '                }',
    '            }',
    '',
    '            if (browser != null) {',
    '                var psi = new ProcessStartInfo {',
    '                    FileName = browser,',
    '                    Arguments = "--app=\\"" + AppUrl + "\\" --user-data-dir=\\"" + profileDir + "\\" --window-size=1360,860",',
    '                    UseShellExecute = false',
    '                };',
    '                Process.Start(psi);',
    '            } else {',
    '                Process.Start(new ProcessStartInfo { FileName = AppUrl, UseShellExecute = true });',
    '            }',
    '        } catch (Exception ex) {',
    '            MessageBox.Show("Nao foi possivel iniciar o Sapekas Optimizer:\\n" + ex.Message, "Sapekas Optimizer", MessageBoxButtons.OK, MessageBoxIcon.Error);',
    '        }',
    '    }',
    '}',
  ].join('\n');

  const encodeBase64 = (text: string): string => {
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  };

  const b64Source = encodeBase64(csharpSource);

  return [
    '@echo off',
    'chcp 65001 >nul',
    'title Sapekas Optimizer — Gerador de SapekasOptimizer.exe',
    'color 0D',
    'echo ==============================================================',
    'echo      GERADOR OFICIAL DE SapekasOptimizer.exe (1 CLIQUE)       ',
    'echo ==============================================================',
    'echo.',
    `echo URL configurada no executavel: ${appUrl}`,
    'echo.',
    'set "OUT_EXE=%~dp0SapekasOptimizer.exe"',
    'set "WORK_DIR=%TEMP%\\SapekasExeBuild"',
    'set "SRC_CS=%WORK_DIR%\\SapekasLauncher.cs"',
    'set "ICON_PNG=%WORK_DIR%\\sapekas.png"',
    'set "ICON_ICO=%WORK_DIR%\\sapekas.ico"',
    `set "ICON_URL=${iconUrl}"`,
    'if not exist "%WORK_DIR%" mkdir "%WORK_DIR%"',
    '',
    'set "CSC_EXE=%SystemRoot%\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"',
    'if not exist "%CSC_EXE%" set "CSC_EXE=%SystemRoot%\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe"',
    'if not exist "%CSC_EXE%" (',
    '  echo [ERRO] Compilador .NET Framework 4.x (csc.exe) nao encontrado neste PC.',
    '  pause',
    '  exit /b 1',
    ')',
    '',
    'echo [1/3] Extraindo codigo fonte C# do launcher nativo...',
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "[IO.File]::WriteAllBytes('%SRC_CS%', [Convert]::FromBase64String('${b64Source}'))"`,
    '',
    'echo [2/3] Baixando mascote roxo para embutir como icone do .exe...',
    'set "ICON_FLAG="',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command ^',
    '  "try { ^',
    '     [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; ^',
    '     Invoke-WebRequest -Uri \'%ICON_URL%\' -OutFile \'%ICON_PNG%\' -UseBasicParsing -TimeoutSec 10; ^',
    '     Add-Type -AssemblyName System.Drawing; ^',
    '     $src = [System.Drawing.Image]::FromFile(\'%ICON_PNG%\'); ^',
    '     $bmp = New-Object System.Drawing.Bitmap($src, 64, 64); ^',
    '     $icon = [System.Drawing.Icon]::FromHandle($bmp.GetHicon()); ^',
    '     $fs = [System.IO.File]::OpenWrite(\'%ICON_ICO%\'); ^',
    '     $icon.Save($fs); $fs.Close(); $src.Dispose(); $bmp.Dispose(); ^',
    '   } catch {}"',
    'if exist "%ICON_ICO%" set "ICON_FLAG=/win32icon:%ICON_ICO%"',
    '',
    'echo [3/3] Compilando SapekasOptimizer.exe (Windows GUI sem janela preta)...',
    '"%CSC_EXE%" /nologo /target:winexe /optimize+ %ICON_FLAG% /r:System.Windows.Forms.dll /out:"%OUT_EXE%" "%SRC_CS%"',
    'if errorlevel 1 (',
    '  echo.',
    '  echo [ERRO] Falha ao compilar o executavel.',
    '  pause',
    '  exit /b 1',
    ')',
    '',
    'rmdir /s /q "%WORK_DIR%" >nul 2>&1',
    'echo.',
    'echo ==============================================================',
    'echo   SUCESSO! Arquivo pronto para enviar aos seus clientes:',
    'echo   %OUT_EXE%',
    'echo ==============================================================',
    'echo.',
    'echo Basta enviar SapekasOptimizer.exe + a License Key para o cliente!',
    'explorer /select,"%OUT_EXE%"',
    'pause',
    'exit /b 0',
    '',
  ].join('\r\n');
}
