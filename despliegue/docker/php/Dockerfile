# -- Nuevo -------------------------------------
FROM php:8.3-fpm-alpine

# Extensiones: mysqli (la usa api.php), pdo_mysql (pdo ya viene incluido en la imagen) y opcache.
# Las dependencias de compilación se instalan como paquete virtual y se borran al final.
RUN apk add --no-cache --virtual .build-deps $PHPIZE_DEPS \
    && docker-php-ext-install -j"$(nproc)" mysqli pdo_mysql opcache \
    && apk del .build-deps \
    && rm -rf /tmp/* /var/cache/apk/*

# Configuración de PHP: php.ini de producción + ajustes de Troqly
RUN cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && { \
        echo 'expose_php = Off'; \
        echo 'display_errors = Off'; \
        echo 'log_errors = On'; \
        echo 'error_log = /proc/self/fd/2'; \
        echo 'upload_max_filesize = 10M'; \
        echo 'post_max_size = 12M'; \
        echo 'date.timezone = ${TZ}'; \
        echo 'session.cookie_httponly = 1'; \
        echo 'session.cookie_samesite = Lax'; \
        echo 'session.use_strict_mode = 1'; \
        echo 'session.save_path = /var/lib/php/sessions'; \
        echo 'opcache.enable = 1'; \
        echo 'opcache.validate_timestamps = 1'; \
        echo 'opcache.revalidate_freq = 2'; \
    } > "$PHP_INI_DIR/conf.d/zz-troqly.ini"

# MUY IMPORTANTE: PHP-FPM borra las variables de entorno por defecto (clear_env = yes).
# Con clear_env = no, getenv('DB_HOST') etc. funcionan dentro de config.php.
RUN { \
        echo '[www]'; \
        echo 'clear_env = no'; \
    } > /usr/local/etc/php-fpm.d/zz-troqly.conf

# Carpeta de sesiones y permisos para www-data (usuario con el que corre PHP-FPM)
# (v3) + carpeta de imágenes subidas: el volumen uploads_data hereda este dueño (www-data)
RUN mkdir -p /var/lib/php/sessions /var/www/html/uploads/articulos \
    && chown -R www-data:www-data /var/lib/php/sessions /var/www/html \
    && chmod 1733 /var/lib/php/sessions

WORKDIR /var/www/html
EXPOSE 9000
CMD ["php-fpm"]
# -- Fin nuevo ---------------------------------
