@echo off
REM -- Nuevo -------------------------------------
REM (v3) Detiene Troqly en Docker. Los datos y las imagenes subidas se conservan.
cd /d "%~dp0"
docker compose down
echo Contenedores detenidos. Los datos se conservan en los volumenes db_data y uploads_data.
pause
REM -- Fin nuevo ---------------------------------
