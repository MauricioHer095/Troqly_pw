<!-- -- Nuevo ------------------------------------- -->
# Troqly en Docker

```
despliegue/
├── docker-compose.yml        # orquesta nginx + php + db
├── .env / .env.example       # credenciales y nombre único de la BD
├── docker/
│   ├── nginx/ (Dockerfile, default.conf)
│   ├── php/Dockerfile        # PHP 8.3-FPM Alpine con mysqli, pdo_mysql, opcache
│   └── db/init.sql           # esquema + datos de ejemplo (solo primer arranque)
└── src/                      # la aplicación (copia de pw1 con config.php por variables de entorno)
```

## Requisitos
- Docker Desktop (Windows) con Docker Compose v2.
- El puerto 80 libre. Si XAMPP/Apache está encendido, apágalo o cambia `APP_PORT` en `.env` (por ejemplo `APP_PORT=8080`).

## Levantar
```bash
cd C:\xampp\htdocs\pw1\despliegue
docker compose up -d --build
```
La carpeta ya trae un `.env` con contraseñas generadas para desarrollo. En otra máquina, crea el tuyo con `copy .env.example .env` (Windows) o `cp .env.example .env` (Linux/Mac) y cambia las contraseñas.

Abre http://localhost (o http://localhost:APP_PORT).

Cuentas de ejemplo: `admin@admin.com` / `Admin12345`, `mauricio@ejemplo.com` / `Troqly2026` y (v3) `moderador@troqly.com` / `Moderador2026`. Cámbialas desde "Mi perfil".

## Verificar
```bash
docker compose ps                       # los 3 servicios "running"; db "healthy"
curl http://localhost/api.php?action=obtener_articulos
docker compose exec db mariadb -u troqly_app -p troqly_pw -e "SHOW TABLES;"
```

## Depurar
```bash
docker compose logs -f                  # todos los servicios
docker compose logs -f php              # errores de PHP (error_log va aquí)
docker compose logs -f db               # arranque de MariaDB / errores de init.sql
docker compose exec php php -m          # extensiones cargadas (debe salir mysqli)
docker compose exec php sh              # entrar al contenedor de PHP
```

## Detener y reiniciar
```bash
docker compose down                     # detiene; los datos se conservan en el volumen db_data
docker compose down -v                  # detiene y BORRA la base (init.sql vuelve a correr al subir)
docker compose up -d --build            # reconstruye tras cambiar un Dockerfile
```

## Notas
- `init.sql` solo corre cuando el volumen `db_data` está vacío. Si lo cambias, aplica el cambio con una migración o recrea con `docker compose down -v`.
- `src/` está montado como volumen: los cambios en HTML/JS/PHP se ven al recargar, sin reconstruir.
- `src/` es una copia de `pw1/`. Mientras convivan XAMPP y Docker, los cambios que hagas en `pw1/` hay que copiarlos a `src/` (excepto `config.php`, que en `src/` ya lee variables de entorno).
- La base solo es accesible dentro de la red `troqly_net`; no hay puerto expuesto para MariaDB ni PHP.
- (v3) Las imágenes de los artículos se guardan en el volumen `uploads_data` (no en `src/`). `docker compose down -v` también las borra.
- (v3) Si ya habías levantado una versión anterior, la base no se actualiza sola: ejecuta `docker compose down -v` y vuelve a subir (se pierden los datos de prueba).
- Para entrar desde otro dispositivo de tu red (celular, otra laptop), usa la IP de tu computadora: `http://<tu-IP>:APP_PORT`. En Windows la ves con `ipconfig` (Dirección IPv4).
<!-- -- Fin nuevo --------------------------------- -->
