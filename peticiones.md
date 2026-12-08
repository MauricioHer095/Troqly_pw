* El usuario registrado tiene un apartado para ver su perfil, información y eso [resuelto]
* El usuario registrado tiene un botón que lo lleva a poder publicar un articulo [resuelto]
* El panel de administrador tiene dos apartados [resuelto]:
1. Usuarios, modificar y eliminar usuarios [resuelto]
2. Artículos, aprobar o desechar, modificar y eliminar artículos [resuelto]

* El usuario que intente subir un artículo debe esperar a que un administrador acepte su petición antes de publicar, modificación en la db, con una cola de peticiones [resuelto]
* El administrador debe ser el único en aceptar un artículo a publicar en la web, se debe guardar quién aceptó qué artículo a qué hora [resuelto]
* El sitio debe tener seguridad contra SQLi [resuelto]








- Los botones deben quedar bloqueados de alguna forma al tener la sesión iniciada (el boton "Emepzar a troquear ->" manda a crear una cuenta cuanod ya tienes una, debe ,mandar a la pestaña de publicar articulo)
- Arreglar responsive
- El panel de administrador necesita un boton que lo regrese al incio
- El texto arriba de los articulos publicados se dice explicitamente como base de datos, no, articulos publicados.
- Los datos de la pagina principal "4+ Usuarios activos 2+ Intercambios 67% Satisfacción" debe ser como en la base de datos, tipo usuarios regisyrados y poder cambiar conforme la db.
- Debemos poder subir imagenes al añadir un articulo, eso explicalo por ahora como se te ocurre implementarlo.







- rol de moderador, su panel de administrador solo muestra los artciulos.
- notificación  de trueque, aparece un circulo anaranjado o verde que alerta en la pagina principal que tienes una propuesta por tu artiuclo
- Chat de usuarios donde chatean sobre productos, pone el nombre del usuario y articulo
- estados de en proceso completado, en trueque etc.... Cuando un articulo se le proponen varios trueques aparece una leyenda en la pagina principal de: este articulo tiene varios usuarios interesados. Luego si el vendedor acepta uno de los trueques. Se muestra una alerta en el chat que este articulo esta en proceso de trueque a los otros usuarios interesados peor que no se eleigieron apra troquear. Por ultimo en el mismo chat hay dos botones: cancelar trueque, concretar trueque, un boton inicialmente bloqueado que es de Finalizar trueque, que da por finalizado el trueque (al darle clic te muestra por encima dos opciones con una leyenda "algo como: das por finalizado el trueque de manera exitosa, etc.."), cambia el estado de los articulos involucrados a no disponibles y no se muestran en la pantalla de inicio. Al darle finalizar se muestra una pantalla de satisfraccón de 5 estrellas y reseña. Y el ultimo boton que es de reportar, solo texto. por si algo salio mla o te quedo mla el sujeto o esl producto estaba roto o no se parecia el publicado o algo. Varias opciones y un campo de texto pare recibir el reporte. Administradores y moderadores puedes ver esto en su panel de administrador en una nueva pestaña de reportes.
<!-- -- Nuevo ------------------------------------- -->

---

# Ajustes del 28 de noviembre (tarde, v4)

- Responsive total [resuelto]: probado sin scroll horizontal en 320, 360, 375, 414, 600, 768, 820, 1024, 1280 y 1440 px en inicio, registro, perfil, publicar, proponer, chat y panel (admin y moderador). En celular el menú cabe en un renglón, las estadísticas van en 3 columnas y las tablas del panel se deslizan en lugar de aplastarse.
- Imágenes del mismo tamaño [resuelto]: los recuadros crecían para dejar caber la foto completa; ahora todas las fotos se recortan a un recuadro fijo (4:3 en tarjetas) sin importar si la imagen original es vertical, panorámica o diminuta. Las descripciones de las tarjetas se recortan a 3 líneas.
- Roles [resuelto]: el admin solo cambia Usuario ⇄ Moderador ("Hacer moderador" / "Quitar moderador"). Nadie se vuelve admin desde el panel y a un admin no se le cambia el rol (también bloqueado en el servidor).
- Revisión del CSS [resuelto]: `style.css` reorganizado; al inicio del archivo está la lista de errores que se corrigieron (reglas duplicadas que se pisaban, colores sueltos, !important de más, foco con teclado, etc.). Se quitaron los estilos en línea de `admin.html`, `formulario.html` y de las tarjetas en `app.js`.
- Escritorio: `Troqly_iniciar.bat` (abre Docker Desktop, apaga Apache de XAMPP si estorba, levanta los contenedores y abre el navegador) y `credenciales_pw1.txt`.
- Respaldo de antes de estos cambios: `_respaldo_2026-11-28b/`.
<!-- -- Fin nuevo --------------------------------- -->

<!-- -- Nuevo ------------------------------------- -->

---

# Ajustes del 28 de noviembre (mediodía, v5)

- "Cambiar a Admin" no hacía nada [resuelto]: el navegador seguía usando el `app.js` viejo porque nginx le decía que lo guardara 7 días. Ahora HTML/CSS/JS se revalidan siempre (`no-cache`) y las páginas cargan `style.css?v=5` y `app.js?v=5`. **Si vuelves a editar CSS o JS, sube el número (`?v=6`).**
- Pie de página en medio de la pantalla [resuelto]: la página mide al menos el 100% del alto, así que el pie siempre queda abajo.
- Advertencias desde reportes [resuelto]: en la pestaña Reportes hay un botón **Enviar advertencia**. Le llega al usuario en un chat **"Moderación de Troqly"** que es de solo lectura (no se puede responder) y cuenta 1/3, 2/3. **A la 3.ª advertencia la cuenta se expulsa**: no puede iniciar sesión, su sesión abierta se cierra, sus artículos desaparecen del inicio, sus trueques abiertos se cancelan y **su correo y todos los que haya usado antes** quedan bloqueados para registrarse. El moderador no puede advertir a admins ni a otros moderadores; solo el admin puede advertir a un moderador.
- Menú en celular [resuelto]: ahora es un menú ☰ (logo + botón). Al abrirlo muestra los enlaces y los botones a todo lo ancho; el botón ☰ lleva un punto naranja si hay avisos.
- Base de datos: `migracion_v5.sql` (tablas `historial_correos`, `correos_bloqueados`, `advertencias`, `notificaciones` y columnas `baneado`, `fecha_baneo`). Ya se aplicó en XAMPP y en Docker con `despliegue/aplicar_migracion_v5.bat`.
- Respaldo de antes de estos cambios: `_respaldo_2026-11-28c/`.
<!-- -- Fin nuevo --------------------------------- -->




Nuevo 30 de Noviembre

- Notificaciones pop up de lo que sea con un boton que mande a donde sea [resuelto]
- pelación a reporte [resuelto]

<!-- -- Nuevo ------------------------------------- -->

---

# Ajustes del 30 de noviembre (v6)

## 1. Notificaciones emergentes (toasts) [resuelto]
- Bajan desde el borde superior (slide-down) y se van hacia arriba. Duran **15 s** y tienen una **barra de tiempo** abajo que se vacía.
- **Se pausan** con el cursor encima (o con el teclado dentro) y tienen **X** para cerrarlas. Con la pestaña oculta el tiempo no corre.
- **Cola FIFO**: si llegan varias a la vez se muestran **una por una** (nunca encimadas) y el aviso dice "· 2 más en espera".
- Cada una trae **ícono y color por categoría** (propuesta, mensaje, trueque, tu artículo, revisión, reporte, moderación, apelación), el **mensaje** y un **botón de acción** que lleva directo: "Ver propuesta", "Abrir chat", "Revisar artículo", "Ir al reporte" (resalta la fila), "Revisar apelación"… Si ya estás en esa página, cambia de pestaña sin recargar.
- Qué genera aviso: propuesta recibida, mensaje nuevo, propuesta aceptada/rechazada, trueque cancelado/finalizado, artículo aprobado/rechazado, advertencia recibida, apelación resuelta; para admin/moderador: artículo pendiente de revisión, reporte nuevo y apelación nueva.
- Cómo funciona: tabla nueva `eventos`; cada página pregunta cada 8 s por los eventos nuevos (`api.php?action=eventos&desde=ID`). El último visto se guarda por usuario en el navegador, así no se repiten al cambiar de página. Nunca te avisa de lo que hiciste tú.

## 2. Apelaciones [resuelto]
- **Usuario**: en el chat "Moderación de Troqly" ahora está **"Tus advertencias"** con el botón **Apelar** en cada una (justificación de 20 a 1500 caracteres + **evidencia** opcional: una imagen de máx. 5 MB, validada igual que las fotos de artículos). Se puede apelar **una vez** cada advertencia.
- **Cuenta expulsada**: si intenta iniciar sesión con su contraseña correcta, en vez de entrar ve sus advertencias y puede apelarlas desde ahí.
- El reporte cambia a **"En apelación"** (también hay un filtro "En apelación" en la pestaña Reportes).
- **Panel → pestaña "Apelaciones"** (separada de Reportes, con contador): cada tarjeta muestra el historial completo: **reporte original** (quién reportó, a quién, motivo, descripción/pruebas, trueque), **sanción** (quién la puso, cuándo y el mensaje) y **argumento de la apelación** con la evidencia.
  - **Deshacer reporte (aprobar)**: la advertencia se **anula** (deja de contar). Si la cuenta estaba expulsada y baja de 3, **vuelve a estar activa y sus correos se desbloquean**. Queda "Resuelto - Apelación aceptada".
  - **Mantener reporte (rechazar)**: la advertencia sigue; queda "Resuelto - Apelación rechazada".
  - **Auditoría**: se guarda quién resolvió y fecha/hora, y se muestra en la tarjeta. Comentario opcional que le llega al usuario.
  - El moderador no resuelve apelaciones de moderadores (solo el admin) ni la suya propia.
  - Nota: los trueques que se cancelaron al expulsar la cuenta no se reabren.
- Extra: el registro ahora también se valida en el servidor (antes un registro sin fecha daba error 500).

## Base de datos
- `migracion_v6.sql`: tablas `apelaciones` y `eventos`; columnas `anulada` y `fecha_anulacion` en `advertencias`; estados `en_apelacion`, `apelacion_aceptada`, `apelacion_rechazada` en `reportes`. Se aplica con `despliegue/aplicar_migracion_v6.bat` (XAMPP y Docker). También está ya en `db.sql` y en `init.sql` de Docker.
- CSS/JS ahora se cargan con `?v=6`.
- Respaldo de antes de estos cambios: `_respaldo_2026-11-30/`.
<!-- -- Fin nuevo --------------------------------- -->

<!-- -- Nuevo ------------------------------------- -->

---

# Ajustes del 30 de noviembre (tarde, v7)

- **Notificación cuando un artículo entra a revisión** [resuelto]: al admin y a todos los moderadores les sale una notificación emergente cuando alguien **sube** un artículo («Artículo nuevo para revisar: «Lámpara» de Eva») o lo **edita** («Artículo editado, revísalo otra vez…»). El botón «Revisar artículo» abre la pestaña Artículos y resalta esa fila.
- **El usuario puede editar sus artículos** [resuelto]: en «Mi perfil → Mis artículos» hay un botón **Editar** (título, categoría y descripción). Al guardar, el artículo **vuelve a la cola de revisión** (deja de verse en el inicio hasta que lo aprueben) y en el panel aparece con la marca **«✎ Editado por su dueño»**. No se puede editar si está en proceso de trueque o ya se intercambió, ni un artículo ajeno.
- Base de datos: `migracion_v7.sql` (columna `fecha_edicion` en `articulos`), se aplica con `despliegue/aplicar_migracion_v7.bat`. También está en `db.sql` e `init.sql`.
- CSS/JS ahora se cargan con `?v=7`. Respaldo de antes: `_respaldo_2026-11-30b/`.
<!-- -- Fin nuevo --------------------------------- -->

<!-- -- Nuevo ------------------------------------- -->

---

# Publicación en Render (6 de diciembre, v8)

- **Hosting:** Render (plan gratis, contenedor Docker con Apache + PHP). La base va en **TiDB Cloud Starter** (gratis, compatible con MySQL, conexión cifrada). Aiven ya no tiene MySQL gratis y Render solo ofrece PostgreSQL.
- **Imágenes dentro de la base** [resuelto]: en Render el disco se borra cada vez que el servidor se duerme, así que con `ALMACEN_IMAGENES=bd` las fotos y la evidencia de apelaciones se guardan en la tabla `archivos_bd` y se sirven con `imagen.php?f=<clave>`. Máximo 5 MB por imagen (límite de TiDB), 10 MB en total. En XAMPP y en el Docker local siguen en `uploads/`.
- **`config.php` único** para XAMPP, Docker y Render: lee `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, `DB_NAME`, `DB_SSL` (TLS) y `DB_ZONA_HORARIA` de variables de entorno; sin ellas usa los valores de XAMPP.
- Archivos nuevos: `Dockerfile`, `docker/render/` (Apache, PHP y arranque con el puerto de Render), `render.yaml`, `imagen.php`, `migracion_v8.sql`, `.gitignore`, `.dockerignore`, `.htaccess` (bloquea `.git` en XAMPP) y `README.md`.
- Probado contra **TiDB 8.5 con TLS** en Docker: todas las pruebas de la API y del navegador pasaron.
- La carpeta `pw1` ahora es el repositorio de GitHub `MauricioHer095/Troqly_pw` (no se suben `.env`, respaldos ni imágenes de usuarios).
- Respaldo de antes de estos cambios: `_respaldo_2026-12-06/`.
<!-- -- Fin nuevo --------------------------------- -->


<!-- -- Nuevo ------------------------------------- -->
- **Notificaciones sin franja lateral** (6 de diciembre): se quitó la línea de color de la izquierda de las notificaciones emergentes; el color de cada tipo solo queda en la barra que marca el tiempo restante. Versión de CSS/JS subida a `?v=8`.
<!-- -- Fin nuevo --------------------------------- -->

<!-- -- Nuevo ------------------------------------- -->
- **Probar notificaciones en el panel de admin** (6 de diciembre, v9): pestaña nueva, solo para el admin. Se eligen los tipos (o todos), la cantidad por tipo (1 a 10), si llevan botón de acción y si salen en orden mezclado. Usan la misma cola que las notificaciones reales, pero solo se ven en ese navegador: no se guardan en la base. El botón "Quitar todas" vacía la cola.
- Arreglo: las notificaciones de tipo *Revisión* y *Moderación* usaban las clases `.aviso-revision` y `.aviso-moderacion`, que ya existían para otras cajas y les pasaban estilos de más. Ahora las clases son `aviso-tipo-*`. CSS/JS a `?v=9`.
<!-- -- Fin nuevo --------------------------------- -->

<!-- -- Nuevo ------------------------------------- -->
# Galería de fotos y visor (6 de diciembre, v10)

- **Máximo 5 fotos por artículo** [resuelto]: una principal y hasta 4 secundarias. Lo revisan el navegador (deja de agregar al llegar a 5 y avisa cuáles no entraron) y el servidor (`maxImagenesArticulo()` en `api.php`; antes eran 20).
- **Las fotos no se pierden al actualizar** [resuelto]: al editar un artículo desde *Mi perfil* ahora también se editan sus fotos (quitar, elegir la principal y agregar nuevas, sin pasar de 5). Se guarda todo en una sola transacción: si algo falla, el artículo y sus fotos quedan como estaban. Las fotos que se quitan se borran del disco o de la base solo después de guardar. Una foto que no es de ese artículo se rechaza. Funciona igual en XAMPP/Docker (disco) y en Render (fotos dentro de la base).
- **Visor de fotos (lightbox)** [resuelto]: tocar cualquier foto (vista previa al publicar, tarjeta del inicio, *Mi perfil*, editar, proponer trueque, panel y chat) la abre en grande con fondo oscuro. Se pasa de foto con flechas, con ← → o deslizando con el dedo; abajo salen puntos que marcan cuál es y cuántas hay (sin miniaturas).
- **Cierre del visor** [resuelto]: con la X, tocando fuera de la foto, Escape, el botón o gesto *Atrás* (agrega un paso al historial y lo quita al cerrar), al abrir una notificación o cambiar de sección, y al recargar siempre empieza cerrado. Al cerrarse se quita del DOM y se devuelve el scroll.
- La API de inicio, panel y perfil ahora manda la lista `imagenes` de cada artículo. No hace falta migración de base.
- Respaldo: `_respaldo_2026-12-06/*_antes_galeria.*`. CSS/JS a `?v=10`.
<!-- -- Fin nuevo --------------------------------- -->

<!-- -- Nuevo ------------------------------------- -->
# Práctica U3-P2: despliegue en la nube (8 de diciembre)

- Revisión de producción sobre https://troqly-gch5.onrender.com: HTTP redirige a HTTPS (301), cookie de sesión `Secure; HttpOnly; SameSite=Lax`, `config.php`, `.env`, `.git`, `.sql` y `.md` dan 403, la API no manda cabeceras CORS (solo la usa el mismo sitio) y los errores no muestran detalles internos.
- Ajustes: la API responde **400** (antes 200) cuando la acción no existe; Apache en Render manda **HSTS**; `config.php` lee un **`.env`** local si existe (sin pisar las variables de Render/Docker); nuevo **`.env.example`** en la raíz con todas las variables y sin contraseñas.
- Pendiente conocido (plan gratis): las sesiones viven en el disco temporal de Render y se cierran cuando el servidor se duerme o se vuelve a publicar; los datos no se pierden.
<!-- -- Fin nuevo --------------------------------- -->
