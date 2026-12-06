@echo off
REM -- Nuevo -------------------------------------
REM Sincroniza las contrasenas de MariaDB (volumen db_data) con las del .env actual.
REM MariaDB solo lee las contrasenas del .env la PRIMERA vez que crea la base; si despues
REM se cambian en .env, PHP usa la nueva y la base sigue con la vieja -> "Error de conexion".
REM No borra datos. Resultado en reparar_db_log.txt (sin mostrar contrasenas).
chcp 65001 >nul
cd /d "%~dp0"
set LOG=reparar_db_log.txt
echo ==== Reparar DB %date% %time% ==== > %LOG%

for /f "usebackq eol=# tokens=1,* delims==" %%a in (".env") do set "%%a=%%b"
for /f "usebackq eol=# tokens=1,* delims==" %%a in (".env.example") do set "OLD_%%a=%%b"

docker compose ps >> %LOG% 2>&1

docker compose exec -T db mariadb -utroqly_app -p%DB_PASSWORD% -e "SELECT 1" >nul 2>&1
if not errorlevel 1 (
  echo APP_NUEVA: OK - la contrasena de la app ya coincide >> %LOG%
  goto red
)
echo APP_NUEVA: FALLA >> %LOG%

set ROOTPW=
docker compose exec -T db mariadb -uroot -p%DB_ROOT_PASSWORD% -e "SELECT 1" >nul 2>&1
if not errorlevel 1 set "ROOTPW=%DB_ROOT_PASSWORD%" & echo ROOT_NUEVA: OK >> %LOG%
if not defined ROOTPW (
  docker compose exec -T db mariadb -uroot -p%OLD_DB_ROOT_PASSWORD% -e "SELECT 1" >nul 2>&1
  if not errorlevel 1 set "ROOTPW=%OLD_DB_ROOT_PASSWORD%"
)
if not defined ROOTPW (
  echo ROOT: FALLA con la nueva y con la de .env.example >> %LOG%
  goto red
)
echo ROOT: entro, actualizando contrasenas... >> %LOG%
docker compose exec -T db mariadb -uroot -p%ROOTPW% -e "ALTER USER 'troqly_app'@'%%' IDENTIFIED BY '%DB_PASSWORD%'; ALTER USER 'root'@'%%' IDENTIFIED BY '%DB_ROOT_PASSWORD%'; ALTER USER 'root'@'localhost' IDENTIFIED BY '%DB_ROOT_PASSWORD%'; FLUSH PRIVILEGES;" >> %LOG% 2>&1
docker compose exec -T db mariadb -utroqly_app -p%DB_PASSWORD% -e "SELECT COUNT(*) AS articulos FROM %DB_DATABASE%.articulos" >> %LOG% 2>&1
if errorlevel 1 (echo RESULTADO: SIGUE FALLANDO >> %LOG%) else (echo RESULTADO: OK >> %LOG%)

:red
echo. >> %LOG%
echo ---- IPs de esta laptop ---- >> %LOG%
ipconfig | findstr /i "IPv4 adaptador adapter" >> %LOG%
echo ---- Perfil de red ---- >> %LOG%
powershell -NoProfile -Command "Get-NetConnectionProfile | Format-Table Name,InterfaceAlias,NetworkCategory -AutoSize | Out-String -Width 200" >> %LOG% 2>&1
echo ---- Reglas de firewall puerto 80 / Docker ---- >> %LOG%
powershell -NoProfile -Command "Get-NetFirewallRule -Enabled True -Direction Inbound | Where-Object { $_.DisplayName -match 'Troqly|Docker|com.docker|vpnkit|Apache|HTTP' } | Format-Table DisplayName,Action,Profile -AutoSize | Out-String -Width 200" >> %LOG% 2>&1
echo ---- Puerto 80 escuchando ---- >> %LOG%
netstat -ano | findstr ":80 " | findstr LISTENING >> %LOG%
echo LISTO >> %LOG%
REM -- Fin nuevo ---------------------------------
