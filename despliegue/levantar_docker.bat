@echo off
REM -- Nuevo -------------------------------------
REM (v3) Levanta Troqly en Docker con doble clic. Guarda el resultado en despliegue_log.txt
REM y muestra las direcciones para entrar desde esta computadora y desde otros dispositivos.
chcp 65001 >nul
cd /d "%~dp0"
echo ==== Troqly - despliegue %date% %time% ==== > despliegue_log.txt

if not exist ".env" (
    echo [ERROR] Falta el archivo .env. Copia .env.example como .env y cambia las contrasenas. >> despliegue_log.txt
    echo Falta el archivo .env. Copia .env.example como .env y cambia las contrasenas.
    pause
    exit /b 1
)

where docker >nul 2>&1 || (
    echo [ERROR] No se encontro el comando docker. Abre Docker Desktop. >> despliegue_log.txt
    echo No se encontro docker. Abre Docker Desktop y vuelve a intentarlo.
    pause
    exit /b 1
)

echo Esperando a que Docker Desktop este listo...
set INTENTOS=0
:esperar
docker info >nul 2>&1 && goto listo
set /a INTENTOS+=1
if %INTENTOS% geq 60 (
    echo [ERROR] Docker Desktop no respondio en 2 minutos. >> despliegue_log.txt
    echo Docker Desktop no respondio. Abrelo y espera a que diga "Engine running".
    pause
    exit /b 1
)
timeout /t 2 /nobreak >nul
goto esperar

:listo
echo Construyendo y levantando contenedores (la primera vez tarda unos minutos)...
docker compose up -d --build >> despliegue_log.txt 2>&1
set RESULTADO=%errorlevel%
echo. >> despliegue_log.txt
echo ==== docker compose ps ==== >> despliegue_log.txt
docker compose ps >> despliegue_log.txt 2>&1

set PUERTO=80
for /f "tokens=2 delims==" %%p in ('findstr /b "APP_PORT=" .env') do set PUERTO=%%p

echo. >> despliegue_log.txt
echo ==== Direcciones IPv4 de esta computadora ==== >> despliegue_log.txt
ipconfig | findstr /i "IPv4" >> despliegue_log.txt
echo PUERTO=%PUERTO% >> despliegue_log.txt
echo RESULTADO=%RESULTADO% >> despliegue_log.txt

echo.
if %RESULTADO% neq 0 (
    echo Hubo un error. Revisa despliegue_log.txt
) else (
    echo Listo. Abre http://localhost:%PUERTO%
    echo Desde otro dispositivo de tu red usa http://TU-IP:%PUERTO%  ^(ver abajo^)
    ipconfig | findstr /i "IPv4"
)
echo.
pause
REM -- Fin nuevo ---------------------------------
