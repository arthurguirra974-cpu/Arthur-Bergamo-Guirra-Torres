@echo off
:: Bispo Optimizer Mediano | Windows 10/11 | CMD | Execute as administrator
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title Bispo Optimizer - Mediano
fltmc >nul 2>&1 || (echo [ERRO] Execute este arquivo como administrador.& pause & exit /b 1)
set "BACKUP=%~dp0Bispo_Backup_Mediano"
if /i "%~1"=="restore" goto RESTORE
if not exist "%BACKUP%" mkdir "%BACKUP%" || (echo Nao foi possivel criar backup.& pause&exit /b 1)
if exist "%BACKUP%\backup_ok.flag" (
 echo Ja existe um backup nesta pasta. Para preservar o estado original, mova a pasta Bispo_Backup_Mediano antes de aplicar novamente.
 pause
 exit /b 1
)
echo.
echo ===== BISPO OPTIMIZER - MEDIANO =====
echo Este perfil modifica Game DVR, efeitos visuais e plano de energia.
echo Backup em: "%BACKUP%"
echo.
choice /c SN /m "Aplicar otimizacoes"
if errorlevel 2 exit /b 0
:: Backup individual das chaves para evitar colisao de nomes de subchaves
reg export "HKCU\System\GameConfigStore" "%BACKUP%\GameConfigStore.reg" /y >nul 2>&1
reg export "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\GameDVR" "%BACKUP%\GameDVR.reg" /y >nul 2>&1
reg export "HKCU\SOFTWARE\Microsoft\GameBar" "%BACKUP%\GameBar.reg" /y >nul 2>&1
reg export "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\VisualEffects" "%BACKUP%\VisualEffects.reg" /y >nul 2>&1
reg export "HKCU\Control Panel\Desktop\WindowMetrics" "%BACKUP%\WindowMetrics.reg" /y >nul 2>&1
reg export "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" "%BACKUP%\ExplorerAdvanced.reg" /y >nul 2>&1
powercfg /getactivescheme > "%BACKUP%\plano_original.txt" 2>nul
(echo Backup criado antes das alteracoes.)>"%BACKUP%\backup_ok.flag"
echo [1/3] Ajustando captura em segundo plano...
reg add "HKCU\System\GameConfigStore" /v GameDVR_Enabled /t REG_DWORD /d 0 /f >nul
reg add "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\GameDVR" /v AppCaptureEnabled /t REG_DWORD /d 0 /f >nul
reg add "HKCU\SOFTWARE\Microsoft\GameBar" /v AllowAutoGameMode /t REG_DWORD /d 1 /f >nul
reg add "HKCU\SOFTWARE\Microsoft\GameBar" /v AutoGameModeEnabled /t REG_DWORD /d 1 /f >nul
echo [2/3] Reduzindo efeitos visuais opcionais...
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\VisualEffects" /v VisualFXSetting /t REG_DWORD /d 2 /f >nul
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced" /v TaskbarAnimations /t REG_DWORD /d 0 /f >nul
echo [3/3] Ativando plano Alto Desempenho quando disponivel...
powercfg /setactive SCHEME_MIN >nul 2>&1
if errorlevel 1 echo [AVISO] Plano Alto Desempenho indisponivel; mantido plano atual.
echo.
echo Concluido. Reinicie ou encerre a sessao para aplicar todos os efeitos.
echo Para restaurar, execute este CMD com o argumento: restore
echo Exemplo: "%~nx0" restore
pause
exit /b 0
:RESTORE
if not exist "%BACKUP%\backup_ok.flag" (echo Backup nao encontrado.& pause&exit /b 1)
echo Restaurando chaves exportadas...
for %%F in (GameConfigStore GameDVR GameBar VisualEffects WindowMetrics ExplorerAdvanced) do if exist "%BACKUP%\%%F.reg" reg import "%BACKUP%\%%F.reg" >nul 2>&1
:: Valores criados em chaves inexistentes podem persistir apos importacao.
:: A restauracao importa os valores antigos, mas nao apaga automaticamente valores novos.
for /f "tokens=4" %%G in ('findstr /r /i "[0-9a-f][0-9a-f][0-9a-f][0-9a-f]-" "%BACKUP%\plano_original.txt"') do powercfg /setactive %%G >nul 2>&1
echo Tentativa de restaurar plano de energia original concluida.
echo Restauracao de valores anteriores concluida. Reinicie a sessao.
pause
exit /b 0
