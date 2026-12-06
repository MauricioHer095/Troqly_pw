# Contexto del proyecto: Troqly

> Pega este archivo al inicio de tu conversación con una IA (o adjúntalo) para que entienda el proyecto antes de pedirle cambios.

## 1. Qué es

**Troqly** es una plataforma web de **trueque sin dinero**: los usuarios publican artículos y proponen intercambiarlos por artículos de otros usuarios. Es un proyecto escolar (Ingeniería en Sistemas Computacionales, TecNM Querétaro) hecho en equipo.

## 2. Tecnologías y cómo se ejecuta

- **Frontend:** HTML + CSS + JavaScript puro (sin frameworks). Toda la lógica del navegador está en un solo archivo: `app.js`.
- **Backend:** PHP puro con `mysqli` (sin frameworks). Un solo punto de entrada: `api.php`, que responde JSON.
- **Base de datos:** MySQL/MariaDB.
- **Entorno local:** XAMPP en Windows. Carpeta: `C:\xampp\htdocs\pw1\` → se abre en `http://localhost/pw1/index.html`. La BD se administra con phpMyAdmin (`http://localhost/phpmyadmin`).
- **Base de datos en uso:** `troqly_pw` (definida en `config.php`). Ojo: `db.sql` crea `troqly_db`; es una inconsistencia conocida que falta unificar.

## 3. Estructura de archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | Página de inicio: hero, "Cómo funciona" y la cuadrícula de artículos aprobados con el botón **Me interesa**. |
| `formulario.html` | Registro y login en la misma página (`?mode=login` / `?mode=register`). |
| `perfil.html` | Perfil del usuario: editar sus datos y contraseña, ver sus artículos con su estado y la sección **Propuestas de trueque** (recibidas / enviadas). |
| `publicar.html` | Formulario para publicar un artículo (entra a la cola de revisión). Tiene una sección de imágenes **solo visual** (aún no se suben). |
| `proponer.html` | Página a la que lleva **Me interesa**: eliges cuál de tus artículos ofreces a cambio. |
| `admin.html` | Panel de administrador con dos pestañas: **Usuarios** y **Artículos** (cola de revisión). Encabezado fijo con "← Volver al inicio". |
| `app.js` | Todo el JavaScript. Al cargar detecta en qué página está (por IDs del HTML) y llama a su función `inicializar…()`. |
| `api.php` | API: recibe `?action=...` y el método HTTP (GET/POST/PUT/DELETE); datos en JSON. |
| `config.php` | Conexión a MySQL (`getDBConnection()`) y `session_start()`. |
| `style.css` | Todos los estilos (variables de color en `:root`, verde como color principal). |
| `db.sql` | Script completo para crear la BD desde cero con datos de ejemplo. |
| `migracion.sql`, `migracion_propuestas.sql` | Cambios para una BD que ya existe (ya aplicados en `troqly_pw`). |
| `_respaldo_AAAA-MM-DD/` | Copias de archivos antes de cada ronda de cambios. No se usan en la app. |
| `- El usuario registrado tiene un apartad.md` | Lista de requisitos y pendientes del equipo. |

## 4. Base de datos

- **`roles`**: `id`, `nombre` → `1 = admin`, `2 = user`.
- **`usuarios`**: `id`, `nombre`, `email` (único), `password` (hash bcrypt), `telefono`, `fecha_nacimiento`, `rol_id` → roles, `fecha_creacion`.
- **`articulos`**: `id`, `usuario_id` → usuarios, `titulo`, `descripcion`, `categoria`, `fecha_publicacion`, y dos estados distintos:
  - `estado`: `disponible` / `intercambiado` (si ya se cambió).
  - `estado_revision`: `pendiente` / `aprobado` / `rechazado` (cola de moderación), más `revisado_por` → usuarios (qué admin lo revisó) y `fecha_revision`.
- **`propuestas`** (trueques): `articulo_solicitado_id` (el que me interesa), `articulo_ofrecido_id` (el mío que doy), `solicitante_id`, `receptor_id`, `mensaje`, `estado` (`pendiente` / `aceptada` / `rechazada` / `cancelada`), `leida_receptor` y `leida_solicitante` (para las notificaciones), `fecha_creacion`, `fecha_respuesta`.

Las llaves foráneas borran en cascada (si se elimina un usuario se van sus artículos y propuestas), excepto `revisado_por`, que queda en `NULL`.

Categorías válidas (lista fija en `categoriasPermitidas()` de `api.php`): General, Electrónica, Tecnología, Música, Hogar, Ropa, Libros, Deportes, Juguetes, Otros.

## 5. API (`api.php`)

Todas las respuestas son JSON con `status` (`success` / `error`) y, si aplica, `mensaje`.

**GET**
- `check_session` → usuario en sesión (`id`, `nombre`, `email`, `rol`) + `propuestas_nuevas` (número de avisos sin ver).
- `obtener_articulos` → artículos **aprobados** para el inicio (incluye `usuario_id` y `autor`).
- `mi_perfil` → datos del usuario + sus artículos.
- `articulo_para_trueque&id=` → artículo destino, si es propio, mis artículos ofrecibles, cuántos tengo en revisión.
- `mis_propuestas` → `recibidas` y `enviadas` (el contacto solo se incluye si la propuesta fue aceptada).
- `categorias`.
- *(admin)* `obtener_usuarios`, `admin_articulos&estado=pendiente|aprobado|rechazado|todos`.

**POST**: `login`, `registro`, `logout`, `publicar_articulo`, `proponer_trueque`.

**PUT** (el `action` va en la URL): `actualizar_perfil`, `responder_propuesta` (`decision: aceptar|rechazar`), `cancelar_propuesta`, `marcar_propuestas_leidas`; *(admin)* `cambiar_rol` (por defecto si no hay action), `admin_actualizar_usuario`, `revisar_articulo` (`decision: aprobar|rechazar`), `admin_actualizar_articulo`.

**DELETE** *(admin)*: `eliminar_usuario` (por defecto), `eliminar_articulo` (`&id=`).

Funciones auxiliares en `api.php`: `responder($codigo, $datos)`, `haySesion()`, `esAdmin()`, `validarDatosUsuario()`, `validarDatosArticulo()`, `contarPropuestasNuevas()`.

## 6. Flujos principales (ya funcionan)

1. **Registro / login** con contraseña en bcrypt. Al iniciar sesión se regenera el id de sesión. Si el usuario venía de una página protegida, regresa a ella (`sessionStorage.volverA`).
2. **Publicar artículo** → queda `pendiente` y no aparece en el inicio.
3. **Moderación**: solo un admin aprueba o desecha desde la pestaña Artículos; se guarda quién y cuándo.
4. **Trueque**: en el inicio, **Me interesa** → `proponer.html?articulo=ID` → eliges tu artículo (si no tienes, te invita a publicar) → se crea la propuesta.
   - Al receptor le aparece una **burbuja roja** en "Mi perfil" y la propuesta marcada como **Nueva** en su perfil.
   - **Aceptar**: ambos artículos pasan a `intercambiado`, se rechazan las demás propuestas pendientes sobre ellos y cada uno ve el correo y teléfono del otro.
   - El solicitante recibe aviso de la respuesta y puede **cancelar** mientras siga pendiente.
5. **Panel admin**: editar, cambiar rol y eliminar usuarios; aprobar, desechar, editar y eliminar artículos. Un admin no puede quitarse su propio rol ni borrarse.

## 7. Reglas del código (respétalas al proponer cambios)

- **Seguridad SQL:** toda consulta con datos del usuario usa **sentencias preparadas** (`prepare` + `bind_param`). Nunca concatenar datos en SQL.
- **XSS:** todo dato que venga de la BD y se meta en `innerHTML` pasa por `escapeHtml()` (en `app.js`); para texto simple se usa `textContent`.
- **Permisos en el servidor**, no solo en JS: el id del usuario siempre sale de `$_SESSION`, nunca de lo que mande el navegador.
- **Helpers de JS** que ya existen y se deben reusar: `llamarApi(url, opciones)`, `enviarJson(url, metodo, cuerpo)`, `escapeHtml()`, `formatearFecha()`, `cargarCategorias()`, `comprobarSesion()`, `mostrarAvisoPropuestas()`.
- Las páginas que requieren sesión llevan `<body data-requiere-sesion="true">`.
- **Marcar todo código nuevo** con estos comentarios (el equipo los usa para revisar qué cambió):
  - HTML: `<!-- -- Nuevo ------------------------------------- -->` … `<!-- -- Fin nuevo --------------------------------- -->`
  - JS / CSS: `/* -- Nuevo ------------------------------------- */` … `/* -- Fin nuevo --------------------------------- */`
  - PHP: `// -- Nuevo -------------------------------------` … `// -- Fin nuevo ---------------------------------`
  - SQL: `-- -- Nuevo -------------------------------------` … `-- -- Fin nuevo ---------------------------------`
- Todo el código, comentarios y textos de la interfaz van en **español**.
- Los cambios a la BD se entregan como archivo `migracion_*.sql` y también se agregan a `db.sql`.

## 8. Pendientes

- **Botones del inicio con sesión iniciada:** "Empieza a troquear" (navbar y hero en `index.html`) sigue mandando a crear cuenta aunque ya tengas sesión; debería llevar a `publicar.html`.
- **Estadísticas reales:** "4+ Usuarios activos · 2+ Intercambios · 67% Satisfacción" están escritas a mano en `index.html`; deben salir de la BD (usuarios registrados, propuestas aceptadas, etc.).
- **Subir imágenes de verdad:** la interfaz de `publicar.html` ya existe (1 principal + secundarias, máximo 10 MB en total, solo JPG/PNG/WEBP/GIF), pero no se envían al servidor. Falta: tabla `imagenes_articulo` (`articulo_id`, ruta, `es_principal`, orden), enviar con `FormData` y validar en PHP tipo real y tamaño antes de guardar en `uploads/`. Luego mostrarlas en las tarjetas del inicio (hoy se muestra un recuadro verde con la categoría).
- **Responsive:** revisar el diseño en celular (tablas del admin, navbar con muchos botones).
- **Nombre de la BD:** unificar `troqly_db` (en `db.sql`) y `troqly_pw` (en `config.php`).
- **Botón "Ver Cómo funciona"** del hero solo oculta o muestra la sección; los enlaces del navbar "Categorías" y "Comunidad" no llevan a ningún lado.

<!-- -- Nuevo ------------------------------------- -->
## 9. Actualización v6 (30/11/2026)

> Las secciones de arriba describen la v2; desde entonces se agregaron (ver `peticiones.md`): rol moderador, imágenes, chat por propuesta, estados de trueque, reseñas, reportes, advertencias/expulsión (v5) y, en v6:

- **Notificaciones emergentes**: tabla `eventos` (`destino` usuario/staff/admin, `usuario_id`, `actor_id`, `tipo`, `mensaje`, `url`, `accion`). En PHP se crean con `registrarEvento($conn, $destino, $idUsuario, $tipo, $mensaje, $url, $accion)`; el front las pide con `GET eventos&desde=ID` y las muestra en cola con `encolarAviso()` (`app.js`).
- **Apelaciones**: tabla `apelaciones` (una por advertencia; `estado` pendiente/aceptada/rechazada; `resuelta_por` + `fecha_resolucion` = auditoría). `advertencias.anulada` = no cuenta para la expulsión. Endpoints: `GET mis_sanciones`, `POST apelar` (FormData), `GET apelaciones&estado=pendiente|resueltas|todas`, `PUT resolver_apelacion {id, decision: aceptar|rechazar, respuesta}`.
- Una cuenta expulsada que inicia sesión con la contraseña correcta recibe una "sesión de apelación" (`$_SESSION['apelacion_usuario']`) que solo sirve para `mis_sanciones` y `apelar`.
<!-- -- Fin nuevo --------------------------------- -->
