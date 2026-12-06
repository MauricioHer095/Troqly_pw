@echo off
REM -- Nuevo -------------------------------------
REM (v5) Aplica migracion_v5.sql (advertencias, chat de moderacion y expulsion)
REM en la base de XAMPP (troqly_pw) y en la de Docker. Se puede ejecutar mas de una vez.
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "LOG=%~dp0migracion_log.txt"
echo ==== Migracion v5 - %date% %time% ==== > "%LOG%"

echo [1/2] XAMPP (base troqly_pw)...
if not exist "C:\xampp\mysql\bin\mysql.exe" (
    echo       No se encontro XAMPP, se omite.
    echo XAMPP: no encontrado >> "%LOG%"
    goto docker
)
tasklist /fi "imagename eq mysqld.exe" 2>nul | find /i "mysqld.exe" >nul
if errorlevel 1 (
    echo       Encendiendo MySQL de XAMPP...
    start "" /min "C:\xampp\mysql_start.bat"
    timeout /t 8 /nobreak >nul
)
"C:\xampp\mysql\bin\mysql.exe" -u root troqly_pw < "%~dp0..\migracion_v5.sql" >> "%LOG%" 2>&1
if errorlevel 1 (
    echo       [ERROR] Revisa migracion_log.txt
    echo XAMPP: ERROR >> "%LOG%"
) else (
    echo       Listo.
    echo XAMPP: OK >> "%LOG%"
)

:docker
echo [2/2] Docker...
docker compose ps --status running 2>nul | find "troqly_db" >nul
if errorlevel 1 (
    echo       Los contenedores no estan corriendo; se aplicara al iniciar con init.sql solo si la base es nueva.
    echo       Ejecuta primero Troqly_iniciar.bat y vuelve a correr este archivo.
    echo DOCKER: contenedores apagados >> "%LOG%"
    goto fin
)
docker compose exec -T db sh -c "mariadb -uroot -p$MARIADB_ROOT_PASSWORD $MARIADB_DATABASE" < "docker\db\migracion_v5.sql" >> "%LOG%" 2>&1
if errorlevel 1 (
    echo       [ERROR] Revisa migracion_log.txt
    echo DOCKER: ERROR >> "%LOG%"
) else (
    echo       Listo.
    echo DOCKER: OK >> "%LOG%"
)

:fin
echo.
echo Resultado guardado en %LOG%
timeout /t 5 >nul
REM -- Fin nuevo ---------------------------------
