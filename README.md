# Troqly

Plataforma web de **trueque sin dinero**: publicas un artículo, otros usuarios te proponen cambiarlo por uno suyo, lo platican en un chat y concretan el intercambio. Proyecto escolar de Ingeniería en Sistemas Computacionales (TecNM Campus Querétaro).

**Hecho con:** HTML, CSS y JavaScript puro · PHP 8 con `mysqli` · MySQL / MariaDB (TiDB Cloud en producción).

## Qué hace
- Registro e inicio de sesión (contraseñas con bcrypt).
- Publicar artículos con foto principal y secundarias (10 MB en total). Cada artículo pasa por una **cola de revisión** de admin o moderador; si el dueño lo edita, vuelve a revisión.
- **Me interesa** → eliges qué artículo ofreces → se abre un **chat** por propuesta con los botones Cancelar, Concretar y Finalizar trueque.
- Estados del trueque (pendiente, en proceso, completado), calificación de 5 estrellas y reseña.
- **Reportes**, advertencias en un chat de moderación de solo lectura y **expulsión** a las 3 advertencias (con bloqueo de correos). Las advertencias se pueden **apelar**.
- **Notificaciones emergentes** en cola (propuestas, mensajes, revisiones, reportes, apelaciones).
- Roles: administrador, moderador y usuario. Diseño responsive con menú ☰ en celular.

## Estructura
| Archivo / carpeta | Qué es |
|---|---|
| `index.html`, `formulario.html`, `perfil.html`, `publicar.html`, `proponer.html`, `chat.html`, `admin.html` | Páginas |
| `app.js`, `style.css` | Todo el JavaScript y todos los estilos |
| `api.php` | API: método HTTP + `?action=`, responde JSON |
| `imagen.php` | Entrega las imágenes guardadas dentro de la base (modo Render) |
| `config.php` | Conexión a la base (lee variables de entorno; sin ellas usa XAMPP) |
| `db.sql`, `migracion*.sql` | Base completa y migraciones por versión |
| `despliegue/` | Docker local con 3 contenedores (nginx + php-fpm + mariadb) |
| `Dockerfile`, `docker/render/`, `render.yaml` | Publicación en Render (1 contenedor Apache + PHP) |

## Correrlo en tu computadora
- **XAMPP:** copia la carpeta a `C:\xampp\htdocs\pw1`, importa `db.sql` en phpMyAdmin y abre `http://localhost/pw1/`.
- **Docker:** en `despliegue/`, copia `.env.example` como `.env`, cambia las contraseñas y ejecuta `docker compose up -d --build`. Abre `http://localhost/`.
<!-- -- Nuevo ------------------------------------- -->
- **Variables de entorno en XAMPP (opcional):** copia `.env.example` (el de la raíz) como `.env` y cambia los valores; `config.php` lo lee solo. Sin `.env` usa `localhost`, `root` sin contraseña y `troqly_pw`. El `.env` nunca se sube a GitHub.
<!-- -- Fin nuevo --------------------------------- -->

## Publicarlo en Render + TiDB Cloud
Render no tiene MySQL, así que la base vive en **TiDB Cloud Starter** (gratis y compatible con MySQL).

1. **TiDB Cloud:** crea un cluster *Starter* en AWS `us-east-1`. En *Connect* genera una contraseña y anota *Host*, *Port* (4000) y *User*. En *SQL Editor* ejecuta el script de la base (crea `troqly_pw` y sus tablas).
2. **Render:** *New → Web Service* (o *Blueprint* con `render.yaml`), elige este repositorio, *Runtime: Docker*, plan *Free*, región *Virginia*.
3. En *Environment* agrega: `DB_HOST`, `DB_USER` y `DB_PASS` con los datos de TiDB. El resto (`DB_PORT=4000`, `DB_SSL=1`, `DB_NAME=troqly_pw`, `ALMACEN_IMAGENES=bd`, zona horaria) ya viene en el `Dockerfile`.
4. Cada `git push` a `main` vuelve a publicar.

**Detalles del plan gratis de Render:** el servidor se duerme tras 15 minutos sin visitas y tarda cerca de un minuto en despertar; al despertar, las sesiones abiertas se cierran. Por eso las imágenes se guardan dentro de la base (`archivos_bd`, máximo 5 MB por imagen) y no en el disco.

## Seguridad
Sentencias preparadas en todas las consultas, `escapeHtml()` contra XSS, permisos revisados en el servidor con el usuario de la sesión, conexión cifrada (TLS) a la base, cookies de sesión `HttpOnly`/`Secure`/`SameSite=Lax`, HTTPS obligatorio (redirección 301 y HSTS) y bloqueo de `config.php`, `.sql`, `.md` y archivos ocultos.
