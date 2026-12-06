# -- Nuevo -------------------------------------
# Archivo nuevo completo (v8). Imagen para publicar Troqly en Render (render.com).
# Render construye esta imagen desde GitHub y le da el puerto en la variable PORT.
# Es UN solo contenedor (Apache + PHP); la base de datos está afuera, en TiDB Cloud.
# (El Docker local de 3 contenedores sigue en la carpeta despliegue/.)
FROM php:8.3-apache

# Extensiones: mysqli (la usa api.php) y opcache. Módulos de Apache: cabeceras y caché.
RUN docker-php-ext-install mysqli opcache \
    && a2enmod headers expires \
    && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"

COPY docker/render/php-troqly.ini "$PHP_INI_DIR/conf.d/zz-troqly.ini"
COPY docker/render/apache-troqly.conf /etc/apache2/conf-available/troqly.conf
COPY docker/render/iniciar.sh /usr/local/bin/iniciar-troqly
RUN a2enconf troqly && chmod +x /usr/local/bin/iniciar-troqly

# Solo los archivos de la aplicación (nada de .sql, .md, despliegue/ ni respaldos)
COPY *.html *.php *.js *.css /var/www/html/
RUN chown -R www-data:www-data /var/www/html

# Valores fijos para Render. Las credenciales de la base (DB_HOST, DB_USER, DB_PASS...) NO van aquí:
# se ponen en el panel de Render → Environment.
ENV ALMACEN_IMAGENES=bd \
    DB_PORT=4000 \
    DB_SSL=1 \
    DB_NAME=troqly_pw \
    DB_ZONA_HORARIA=-06:00 \
    COOKIE_SEGURA=1 \
    PORT=10000

EXPOSE 10000
CMD ["iniciar-troqly"]
# -- Fin nuevo ---------------------------------
