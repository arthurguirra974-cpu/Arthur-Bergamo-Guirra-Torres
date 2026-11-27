@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"
title Compilador SapekasOptimizer.exe (WebView2 + Mira Fixa Nativa)
color 0D

echo ========================================================================
echo    SAPEKAS OPTIMIZER — COMPILADOR NATIVO PARA WINDOWS (1 CLIQUE)
echo ========================================================================
echo.

set "CSC_EXE=%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC_EXE%" set "CSC_EXE=%SystemRoot%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not exist "%CSC_EXE%" (
  echo [ERRO] Compilador csc.exe (.NET Framework 4.x) nao encontrado neste Windows.
  pause
  exit /b 1
)

set "LIB_DIR=%~dp0lib"
set "BUILD_DIR=%~dp0build"
set "RELEASE_DIR=%~dp0release"
set "WORK_DIR=%TEMP%\SapekasDesktopBuild"

if not exist "%LIB_DIR%" mkdir "%LIB_DIR%"
if exist "%BUILD_DIR%" rmdir /s /q "%BUILD_DIR%"
if not exist "%BUILD_DIR%" mkdir "%BUILD_DIR%"
if not exist "%RELEASE_DIR%" mkdir "%RELEASE_DIR%"
if exist "%WORK_DIR%" rmdir /s /q "%WORK_DIR%"
mkdir "%WORK_DIR%"

if not exist "%LIB_DIR%\Microsoft.Web.WebView2.WinForms.dll" (
  echo [1/4] Baixando bibliotecas oficiais Microsoft.Web.WebView2...
  powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$ProgressPreference = 'SilentlyContinue'; ^
     [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; ^
     $nupkg = Join-Path '%WORK_DIR%' 'webview2.zip'; ^
     $extract = Join-Path '%WORK_DIR%' 'wv2'; ^
     Invoke-WebRequest -Uri 'https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/1.0.2592.51' -OutFile $nupkg -UseBasicParsing; ^
     Expand-Archive -Path $nupkg -DestinationPath $extract -Force; ^
     Copy-Item (Join-Path $extract 'lib\net45\Microsoft.Web.WebView2.Core.dll') '%LIB_DIR%\Microsoft.Web.WebView2.Core.dll' -Force; ^
     Copy-Item (Join-Path $extract 'lib\net45\Microsoft.Web.WebView2.WinForms.dll') '%LIB_DIR%\Microsoft.Web.WebView2.WinForms.dll' -Force; ^
     Copy-Item (Join-Path $extract 'runtimes\win-x64\native\WebView2Loader.dll') '%LIB_DIR%\WebView2Loader.dll' -Force;"
  if errorlevel 1 (
    echo [ERRO] Falha ao baixar Microsoft.Web.WebView2. Verifique a internet e tente novamente.
    pause
    exit /b 1
  )
) else (
  echo [1/4] Bibliotecas WebView2 encontradas em lib\
)

echo [2/4] Compilando nucleo nativo SapekasOptimizerHost.exe (WinForms + WebView2 + Mira Fixa)...
set "ICON_FLAG="
if exist "%~dp0sapekas-icon.ico" set "ICON_FLAG=/win32icon:%~dp0sapekas-icon.ico"
set "MANIFEST_FLAG="
if exist "%~dp0app.manifest" set "MANIFEST_FLAG=/win32manifest:%~dp0app.manifest"

"%CSC_EXE%" /nologo /platform:x64 /target:winexe /optimize+ ^
  %ICON_FLAG% %MANIFEST_FLAG% ^
  /r:System.dll ^
  /r:System.Core.dll ^
  /r:System.Drawing.dll ^
  /r:System.Windows.Forms.dll ^
  /r:System.Web.Extensions.dll ^
  /r:"%LIB_DIR%\Microsoft.Web.WebView2.Core.dll" ^
  /r:"%LIB_DIR%\Microsoft.Web.WebView2.WinForms.dll" ^
  /out:"%BUILD_DIR%\SapekasOptimizerHost.exe" ^
  "%~dp0src\Program.cs" "%~dp0src\MainWindow.cs" "%~dp0src\CrosshairOverlayForm.cs" "%~dp0src\LocalPanelServer.cs"

if errorlevel 1 (
  echo [ERRO] Falha ao compilar SapekasOptimizerHost.exe.
  pause
  exit /b 1
)

copy /y "%LIB_DIR%\Microsoft.Web.WebView2.Core.dll" "%BUILD_DIR%\" >nul
copy /y "%LIB_DIR%\Microsoft.Web.WebView2.WinForms.dll" "%BUILD_DIR%\" >nul
copy /y "%LIB_DIR%\WebView2Loader.dll" "%BUILD_DIR%\" >nul
if exist "%~dp0sapekas-icon.ico" copy /y "%~dp0sapekas-icon.ico" "%BUILD_DIR%\" >nul
if exist "%~dp0sapekas.config.json" copy /y "%~dp0sapekas.config.json" "%BUILD_DIR%\" >nul
if exist "%~dp0dist" xcopy /e /i /y "%~dp0dist" "%BUILD_DIR%\dist" >nul

echo [3/4] Empacotando aplicativo unico portatil (SapekasOptimizer.exe)...
set "PAYLOAD_ZIP=%WORK_DIR%\payload.zip"
set "STUB_CS=%WORK_DIR%\SingleFileBootstrap.cs"

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "Compress-Archive -Path '%BUILD_DIR%\*' -DestinationPath '%PAYLOAD_ZIP%' -Force;"

> "%STUB_CS%" (
  echo using System;
  echo using System.Diagnostics;
  echo using System.IO;
  echo using System.IO.Compression;
  echo using System.Reflection;
  echo using System.Security.Cryptography;
  echo using System.Windows.Forms;
  echo internal static class SapekasSingleFileRunner {
  echo   [STAThread]
  echo   private static void Main^(^) {
  echo     try {
  echo       Assembly asm = Assembly.GetExecutingAssembly^(^);
  echo       using ^(Stream res = asm.GetManifestResourceStream^("payload.zip"^)^) {
  echo         if ^(res == null^) throw new Exception^("Payload interno nao encontrado."^);
  echo         byte[] hashBytes;
  echo         using ^(SHA256 sha = SHA256.Create^(^)^) hashBytes = sha.ComputeHash^(res^);
  echo         string tag = BitConverter.ToString^(hashBytes^).Replace^("-", ""^).Substring^(0, 12^);
  echo         string appDir = Path.Combine^(Environment.GetFolderPath^(Environment.SpecialFolder.LocalApplicationData^), "SapekasOptimizer", "app-" + tag^);
  echo         string hostExe = Path.Combine^(appDir, "SapekasOptimizerHost.exe"^);
  echo         if ^(!File.Exists^(hostExe^)^) {
  echo           string tmpZip = Path.Combine^(Path.GetTempPath^(^), "spk-" + tag + ".zip"^);
  echo           res.Position = 0;
  echo           using ^(FileStream fs = File.Create^(tmpZip^)^) res.CopyTo^(fs^);
  echo           if ^(Directory.Exists^(appDir^)^) try { Directory.Delete^(appDir, true^); } catch {}
  echo           Directory.CreateDirectory^(appDir^);
  echo           ZipFile.ExtractToDirectory^(tmpZip, appDir^);
  echo           try { File.Delete^(tmpZip^); } catch {}
  echo         }
  echo         ProcessStartInfo psi = new ProcessStartInfo^(hostExe^);
  echo         psi.WorkingDirectory = appDir;
  echo         psi.UseShellExecute = false;
  echo         Process.Start^(psi^);
  echo       }
  echo     } catch ^(Exception ex^) {
  echo       MessageBox.Show^("Erro ao iniciar Sapekas Optimizer:\n" + ex.Message, "Sapekas Optimizer", MessageBoxButtons.OK, MessageBoxIcon.Error^);
  echo     }
  echo   }
  echo }
)

"%CSC_EXE%" /nologo /platform:x64 /target:winexe /optimize+ ^
  %ICON_FLAG% %MANIFEST_FLAG% ^
  /r:System.dll ^
  /r:System.Windows.Forms.dll ^
  /r:System.IO.Compression.FileSystem.dll ^
  /resource:"%PAYLOAD_ZIP%",payload.zip ^
  /out:"%RELEASE_DIR%\SapekasOptimizer.exe" ^
  "%STUB_CS%"

if errorlevel 1 (
  echo [ERRO] Falha ao empacotar SapekasOptimizer.exe unico.
  pause
  exit /b 1
)

rmdir /s /q "%WORK_DIR%" >nul 2>&1

echo [4/4] Concluido com sucesso!
echo.
echo ========================================================================
echo   PRONTO PARA ENVIAR AOS CLIENTES:
echo   %RELEASE_DIR%\SapekasOptimizer.exe
echo ========================================================================
echo.
echo   - Abre direto em janela propria WebView2 (ZERO Chrome/Edge/Navegador)
echo   - Mira Fixa TopMost transparente nativa integrada no processo
echo   - Fica fixa no centro da tela mesmo com o painel minimizado
echo   - Basta enviar o arquivo SapekasOptimizer.exe + a License Key!
echo.
explorer /select,"%RELEASE_DIR%\SapekasOptimizer.exe"
pause
exit /b 0
