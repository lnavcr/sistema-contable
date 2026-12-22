@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Iniciando Sistema Contable en http://localhost:3000
echo (Cierre esta ventana o presione Ctrl+C para detener el servidor)
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000"
node server.js
pause
