@echo off
:: Windows 10/11 - CMD - Registry performance settings, reversible
setlocal EnableExtensions
chcp 65001 >nul
net session >nul 2>&1 || (echo Execute como administrador.& pause & exit /b 1)
set "BACKUP=%~dp0Backup_Registry_Performance"
if /i "%~1"=="restore" goto RESTORE
if not exist "%BACKUP%" mkdir "%BACKUP%"
echo Salvando configuracoes anteriores...
for %%K in ("HKCU\System\GameConfigStore" "HKCU\Software\Microsoft\Windows\CurrentVersion\GameDVR" "HKCU\Software\Microsoft\GameBar" "HKCU\Control Panel\Mouse" "HKCU\Control Panel\Keyboard" "HKLM\SOFTWARE\Policies\Microsoft\Windows\GameDVR") do (
  set /a N+=1 >nul 2>&1
)
reg export "HKCU\System\GameConfigStore" "%BACKUP%\GameConfigStore.reg" /y >nul 2>&1
reg export "HKCU\Software\Microsoft\Windows\CurrentVersion\GameDVR" "%BACKUP%\GameDVR_User.reg" /y >nul 2>&1
reg export "HKCU\Software\Microsoft\GameBar" "%BACKUP%\GameBar.reg" /y >nul 2>&1
reg export "HKLM\SOFTWARE\Policies\Microsoft\Windows\GameDVR" "%BACKUP%\GameDVR_Policy.reg" /y >nul 2>&1
powercfg /getactivescheme > "%BACKUP%\Plano_Anterior.txt"
echo Aplicando configuracoes...
:: Disable background Game DVR capture, leaving Game Mode enabled.
reg add "HKCU\System\GameConfigStore" /v GameDVR_Enabled /t REG_DWORD /d 0 /f >nul
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\GameDVR" /v AppCaptureEnabled /t REG_DWORD /d 0 /f >nul
reg add "HKCU\Software\Microsoft\GameBar" /v AutoGameModeEnabled /t REG_DWORD /d 1 /f >nul
reg add "HKLM\SOFTWARE\Policies\Microsoft\Windows\GameDVR" /v AllowGameDVR /t REG_DWORD /d 0 /f >nul
:: High Performance power scheme (built-in GUID); may not be available on some systems.
powercfg /setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c >nul 2>&1
if errorlevel 1 echo Plano Alto Desempenho indisponivel; plano atual mantido.
echo.
echo Concluido. Reinicie o PC. Backups em: "%BACKUP%"
echo Para restaurar os registros salvos: "%~nx0" restore
pause
exit /b 0
:RESTORE
for %%F in (GameConfigStore.reg GameDVR_User.reg GameBar.reg GameDVR_Policy.reg) do if exist "%BACKUP%\%%F" reg import "%BACKUP%\%%F" >nul
:: Restore policy values manually if key did not exist prior to changes.
if not exist "%BACKUP%\GameDVR_Policy.reg" reg delete "HKLM\SOFTWARE\Policies\Microsoft\Windows\GameDVR" /v AllowGameDVR /f >nul 2>&1
if not exist "%BACKUP%\GameConfigStore.reg" reg delete "HKCU\System\GameConfigStore" /v GameDVR_Enabled /f >nul 2>&1
if not exist "%BACKUP%\GameDVR_User.reg" reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\GameDVR" /v AppCaptureEnabled /f >nul 2>&1
if not exist "%BACKUP%\GameBar.reg" reg delete "HKCU\Software\Microsoft\GameBar" /v AutoGameModeEnabled /f >nul 2>&1
echo Restauracao dos registros concluida. Confira Plano_Anterior.txt para restaurar o plano de energia anterior.
pause
