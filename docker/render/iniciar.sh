#!/bin/sh
# -- Nuevo -------------------------------------
# Archivo nuevo completo (v8). Arranque del contenedor en Render.
# Render dice en qué puerto escuchar con la variable PORT (normalmente 10000).
set -e
PUERTO="${PORT:-10000}"
sed -i "s/^Listen .*/Listen ${PUERTO}/" /etc/apache2/ports.conf
sed -i "s/<VirtualHost \*:[0-9]*>/<VirtualHost *:${PUERTO}>/" /etc/apache2/sites-available/000-default.conf
exec apache2-foreground
# -- Fin nuevo ---------------------------------
