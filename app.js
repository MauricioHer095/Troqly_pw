document.addEventListener('DOMContentLoaded', () => {
    /* -- Nuevo ------------------------------------- */
    // Antes se detectaba por '.auth-card', pero publicar.html también usa esa tarjeta
    const esFormulario = document.getElementById('form-registro') !== null;
    /* -- Fin nuevo --------------------------------- */
    const esInicio = document.querySelector('.hero') !== null;
    const esAdmin = document.querySelector('.admin-table') !== null;

    comprobarSesion(esAdmin);
    inicializarMenuMovil(); // (v5) menú hamburguesa en celular

    if (esFormulario) {
        inicializarFormulario();
    }

    if (esInicio) {
        inicializarInteractividadInicio();
        cargarArticulosDesdeDB();
        cargarEstadisticas(); // (v3) números reales en el hero
    }

    if (esAdmin) {
        /* -- Nuevo ------------------------------------- */
        // (v4) La lista de usuarios se carga en configurarPanelSegunRol(), ya sabiendo el rol:
        // así el moderador no hace una petición que el servidor le niega (error 403 en consola).
        /* -- Fin nuevo --------------------------------- */
        const btnRefrescar = document.getElementById('btn-refrescar');
        if (btnRefrescar) btnRefrescar.addEventListener('click', cargarUsuariosAdmin);
    }

    /* -- Nuevo ------------------------------------- */
    const esPerfil = document.getElementById('perfil-page') !== null;
    const esPublicar = document.getElementById('form-publicar') !== null;

    if (esAdmin) inicializarPanelAdmin();
    if (esPerfil) inicializarPerfil();
    if (esPublicar) inicializarPublicar();
    /* -- Fin nuevo --------------------------------- */

    /* -- Nuevo ------------------------------------- */
    if (document.getElementById('proponer-page')) inicializarProponer();
    if (document.getElementById('chat-page')) inicializarChat(); // (v3)
    /* -- Fin nuevo --------------------------------- */

    const btnLogout = document.getElementById('btn-logout-admin');
    if (btnLogout) {
        btnLogout.addEventListener('click', cerrarSesion);
    }
});

// ==========================================
// FORMULARIO: MODO LOGIN O REGISTRO & VALIDACIONES REGEX
// ==========================================
function inicializarFormulario() {
    const formReg = document.getElementById('form-registro');
    const formLogin = document.getElementById('form-login');
    const linkIrLogin = document.getElementById('link-ir-login');
    const linkIrRegistro = document.getElementById('link-ir-registro');

    // Detectar modo desde la URL (?mode=login o ?mode=register)
    const urlParams = new URLSearchParams(window.location.search);
    const mode = urlParams.get('mode');

    if (mode === 'login') {
        mostrarLogin();
    } else {
        mostrarRegistro();
    }

    // Cambiar vista desde enlaces del pie de página
    if (linkIrLogin) {
        linkIrLogin.addEventListener('click', (e) => {
            e.preventDefault();
            mostrarLogin();
        });
    }

    if (linkIrRegistro) {
        linkIrRegistro.addEventListener('click', (e) => {
            e.preventDefault();
            mostrarRegistro();
        });
    }

    function mostrarLogin() {
        formReg.classList.add('is-hidden');
        formLogin.classList.remove('is-hidden');
    }

    function mostrarRegistro() {
        formLogin.classList.add('is-hidden');
        formReg.classList.remove('is-hidden');
    }

    // --- Validaciones en tiempo real con REGEX (Crear cuenta) ---
    const inputEmail = document.getElementById('email');
    const inputPassword = document.getElementById('password');
    const inputConfirmar = document.getElementById('confirmar');

    if (inputEmail && inputPassword) {
        inputEmail.addEventListener('input', () => validarEmail(inputEmail));
        
        inputPassword.addEventListener('input', () => {
            validarPassword(inputPassword);
            if (inputConfirmar && inputConfirmar.value.trim() !== '') {
                validarCoincidenciaPassword(inputPassword, inputConfirmar);
            }
        });

        if (inputConfirmar) {
            inputConfirmar.addEventListener('input', () => 
                validarCoincidenciaPassword(inputPassword, inputConfirmar)
            );
        }
    }

    // Envío del Formulario de Registro
    if (formReg) {
        formReg.addEventListener('submit', async (e) => {
            e.preventDefault();
            const esEmailValido = validarEmail(inputEmail);
            const esPassValida = validarPassword(inputPassword);
            const coinciden = inputConfirmar ? validarCoincidenciaPassword(inputPassword, inputConfirmar) : true;

            if (!esEmailValido || !esPassValida || !coinciden) {
                alert('Por favor, corrige los errores en el formulario antes de continuar.');
                return;
            }

            const nuevoUsuario = {
                nombre: document.getElementById('nombre').value,
                fecha_nacimiento: document.getElementById('fecha_nacimiento').value,
                telefono: document.getElementById('telefono').value,
                email: inputEmail.value,
                password: inputPassword.value
            };

            try {
                const resp = await fetch('api.php?action=registro', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(nuevoUsuario)
                });
                const data = await resp.json();

                if (data.status === 'success') {
                    alert('¡Cuenta creada exitosamente en MySQL!');
                    mostrarLogin();
                } else {
                    alert(data.mensaje || 'Error al registrar usuario');
                }
            } catch (err) {
                alert('Error al conectar con la base de datos');
            }
        });
    }

    // Envío del Formulario de Login
    if (formLogin) {
        formLogin.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('login-email').value;
            const password = document.getElementById('login-password').value;

            try {
                const resp = await fetch('api.php?action=login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });
                const data = await resp.json();

                if (data.status === 'success') {
                    alert(`¡Bienvenido, ${data.usuario.nombre}!`);
                    /* -- Nuevo ------------------------------------- */
                    // Si llegó aquí desde "Me interesa" (u otra página protegida), regresa a esa página
                    let volverA = null;
                    try { volverA = sessionStorage.getItem('volverA'); sessionStorage.removeItem('volverA'); } catch (e) {}
                    if (volverA) {
                        window.location.href = volverA;
                        return;
                    }
                    /* -- Fin nuevo --------------------------------- */
                    if (data.usuario.rol === 'admin' || data.usuario.rol === 'moderador') { // (v3) + moderador
                        window.location.href = 'admin.html';
                    } else {
                        window.location.href = 'index.html';
                    }
                /* -- Nuevo ------------------------------------- */
                } else if (data.expulsado && data.puede_apelar) {
                    mostrarApelacionExpulsion(data.mensaje); // (v6) la cuenta expulsada puede apelar
                /* -- Fin nuevo --------------------------------- */
                } else {
                    alert(data.mensaje || 'Credenciales incorrectas');
                }
            } catch (err) {
                alert('Error al conectar con el servidor');
            }
        });
    }
}

// Helpers de validación Regex
function validarEmail(input) {
    const valor = input.value.trim();
    const regexEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    
    if (valor === '') {
        limpiarEstadoValidacion(input);
        return false;
    }

    if (regexEmail.test(valor)) {
        marcarValido(input, 'Correo electrónico válido');
        return true;
    } else {
        marcarInvalido(input, 'Ingresa un correo válido (ejemplo: usuario@dominio.com)');
        return false;
    }
}

function validarPassword(input) {
    const valor = input.value;
    const regexSeguridad = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

    if (valor === '') {
        limpiarEstadoValidacion(input);
        return false;
    }

    if (regexSeguridad.test(valor)) {
        marcarValido(input, 'Contraseña segura');
        return true;
    } else {
        marcarInvalido(input, 'Debe tener al menos 8 caracteres, incluyendo letras y números');
        return false;
    }
}

function validarCoincidenciaPassword(passInput, confirmInput) {
    if (confirmInput.value === '') {
        limpiarEstadoValidacion(confirmInput);
        return false;
    }

    if (passInput.value === confirmInput.value) {
        marcarValido(confirmInput, 'Las contraseñas coinciden');
        return true;
    } else {
        marcarInvalido(confirmInput, 'Las contraseñas no coinciden');
        return false;
    }
}

function marcarValido(input, mensaje) {
    input.classList.remove('is-invalid');
    input.classList.add('is-valid');
    gestionarMensajeError(input, mensaje, true);
}

function marcarInvalido(input, mensaje) {
    input.classList.remove('is-valid');
    input.classList.add('is-invalid');
    gestionarMensajeError(input, mensaje, false);
}

function gestionarMensajeError(input, mensaje, esValido) {
    let msgElement = input.nextElementSibling;
    
    if (!msgElement || (!msgElement.classList.contains('error-message') && !msgElement.classList.contains('success-message'))) {
        msgElement = document.createElement('small');
        input.parentNode.insertBefore(msgElement, input.nextSibling);
    }

    msgElement.textContent = mensaje;
    msgElement.className = esValido ? 'success-message' : 'error-message';
}

function limpiarEstadoValidacion(input) {
    input.classList.remove('is-valid', 'is-invalid');
    const msgElement = input.nextElementSibling;
    if (msgElement && (msgElement.classList.contains('error-message') || msgElement.classList.contains('success-message'))) {
        msgElement.remove();
    }
}

// ==========================================
// SESIONES Y CARGA DE DATOS
// ==========================================
async function comprobarSesion(esPaginaAdmin) {
    try {
        const response = await fetch('api.php?action=check_session');
        const data = await response.json();
        const navActions = document.querySelector('.nav-actions');
        
        if (data.status === 'success') {
            const usuario = data.usuario;
            if (navActions && !esPaginaAdmin) {
                /* -- Nuevo ------------------------------------- */
                // (v3) el moderador también tiene panel (solo Artículos y Reportes)
                const etiquetaPanel = usuario.rol === 'admin' ? 'Panel Admin' : 'Panel Moderador';
                let htmlAdmin = ['admin', 'moderador'].includes(usuario.rol) ? `<a href="admin.html" class="btn btn-outline btn-sm">${etiquetaPanel}</a>` : '';
                /* -- Fin nuevo --------------------------------- */
                /* -- Nuevo ------------------------------------- */
                // Nombre y rol escapados (XSS) + botones de Publicar y Mi perfil
                navActions.innerHTML = `
                    <span class="saludo">Hola, <strong>${escapeHtml(usuario.nombre)}</strong> (${escapeHtml(usuario.rol)})</span>
                    <a href="publicar.html" class="btn btn-primary btn-sm">+ Publicar<span class="solo-escritorio"> artículo</span></a>
                    <a href="chat.html" class="btn btn-outline btn-sm">Chats</a>
                    <a href="perfil.html" class="btn btn-outline btn-sm">Mi perfil</a>
                    ${htmlAdmin}
                    <button type="button" id="btn-logout" class="btn btn-sm btn-danger">Salir</button>
                `;
                /* -- Fin nuevo --------------------------------- */
                document.getElementById('btn-logout').addEventListener('click', cerrarSesion);
            }

            if (esPaginaAdmin && !['admin', 'moderador'].includes(usuario.rol)) { // (v3) + moderador
                alert('Acceso denegado: Se requieren permisos de administrador.');
                window.location.href = 'index.html';
            }

            /* -- Nuevo ------------------------------------- */
            const saludoAdmin = document.getElementById('admin-saludo');
            if (saludoAdmin) saludoAdmin.textContent = `Hola, ${usuario.nombre}`;
            /* -- Fin nuevo --------------------------------- */

            /* -- Nuevo ------------------------------------- */
            // Burbuja con avisos de trueque en el botón "Mi perfil" (inicio, admin, publicar, etc.)
            mostrarAvisoPropuestas(usuario.propuestas_nuevas || 0);
            sesionActual = usuario;

            // (v3) burbuja de chats, panel según rol, botón del hero y formulario con sesión
            mostrarAvisoMensajes((usuario.mensajes_nuevos || 0) + (usuario.notificaciones_nuevas || 0)); // (v5) + avisos de moderación
            if (esPaginaAdmin) configurarPanelSegunRol(usuario.rol);
            ajustarBotonesConSesion(usuario);
            /* -- Fin nuevo --------------------------------- */
            /* -- Nuevo ------------------------------------- */
            iniciarAvisosEmergentes(usuario); // (v6) notificaciones emergentes en todas las páginas
            /* -- Fin nuevo --------------------------------- */
        } else if (esPaginaAdmin) {
            alert('Debe iniciar sesión como Administrador.');
            window.location.href = 'formulario.html?mode=login';
        }
        /* -- Nuevo ------------------------------------- */
        // Páginas marcadas con data-requiere-sesion="true" (perfil y publicar)
        else if (document.body.dataset.requiereSesion === 'true') {
            try { sessionStorage.setItem('volverA', location.pathname.split('/').pop() + location.search); } catch (e) {} // (Nuevo) volver aquí tras iniciar sesión
            alert('Debes iniciar sesión para entrar a esta página.');
            window.location.href = 'formulario.html?mode=login';
        }
        /* -- Fin nuevo --------------------------------- */
    } catch (error) {
        console.error('Error al verificar sesión:', error);
    }
}

async function cerrarSesion() {
    try {
        await fetch('api.php?action=logout', { method: 'POST' });
        window.location.href = 'index.html';
    } catch (error) {
        alert('Error al cerrar sesión');
    }
}

async function cargarArticulosDesdeDB() {
    const gridArticulos = document.querySelector('.articulos-grid');
    if (!gridArticulos) return;

    try {
        const resp = await fetch('api.php?action=obtener_articulos');
        const data = await resp.json();

        /* -- Nuevo ------------------------------------- */
        // Para saber cuáles artículos son tuyos y no mostrarte "Me interesa" en ellos
        let idSesion = null;
        try {
            const ses = await (await fetch('api.php?action=check_session')).json();
            if (ses.status === 'success') idSesion = Number(ses.usuario.id);
        } catch (e) {}
        /* -- Fin nuevo --------------------------------- */

        if (data.status === 'success' && data.articulos.length > 0) {
            gridArticulos.innerHTML = '';
            data.articulos.forEach(art => {
                const card = document.createElement('article');
                card.className = 'producto-card';
                /* -- Nuevo ------------------------------------- */
                // "Me interesa" lleva a proponer.html; si es tuyo o ya se intercambió, se muestra deshabilitado
                let botonTrueque;
                const esMio = idSesion !== null && Number(art.usuario_id) === idSesion;
                if (art.estado === 'intercambiado') {
                    botonTrueque = '<button type="button" class="btn btn-outline btn-full btn-chat" disabled>Ya intercambiado</button>';
                } else if (art.estado === 'en_proceso') { // (v3)
                    botonTrueque = '<button type="button" class="btn btn-outline btn-full btn-chat" disabled>En proceso de trueque</button>';
                } else if (idSesion !== null && Number(art.usuario_id) === idSesion) {
                    botonTrueque = '<button type="button" class="btn btn-outline btn-full btn-chat" disabled>Es tu artículo</button>';
                } else {
                    botonTrueque = `<a href="proponer.html?articulo=${Number(art.id)}" class="btn btn-primary btn-full btn-chat">Me interesa</a>`;
                }
                /* -- Fin nuevo --------------------------------- */
                /* -- Nuevo ------------------------------------- */
                // Todos los datos que vienen de la BD se escapan antes de meterlos al HTML (evita XSS)
                card.innerHTML = `
                    ${htmlImagenTarjeta(art)}
                    <div class="producto-info">
                        ${htmlLeyendasTarjeta(art, esMio)}
                        <h4>${escapeHtml(art.titulo)}</h4>
                        <p class="producto-descripcion" title="${escapeHtml(art.descripcion)}">${escapeHtml(art.descripcion)}</p>
                        <small class="producto-autor">Publicado por: ${escapeHtml(art.autor)}</small>
                        ${botonTrueque}
                    </div>
                `;
                /* -- Fin nuevo --------------------------------- */
                gridArticulos.appendChild(card);
            });
            actualizarTituloArticulos(data.articulos.length);
        }
    } catch (err) {
        console.error('Error al cargar artículos:', err);
    }
}

async function cargarUsuariosAdmin() {
    const tbody = document.getElementById('tabla-usuarios-body');
    if (!tbody) return;

    try {
        const resp = await fetch('api.php?action=obtener_usuarios');
        const data = await resp.json();

        if (data.status === 'success') {
            tbody.innerHTML = '';
            /* -- Nuevo ------------------------------------- */
            // Datos escapados (XSS), id forzado a número y botón "Editar" que abre el diálogo
            usuariosAdmin = {};
            data.usuarios.forEach(u => {
                usuariosAdmin[u.id] = u;
                const id = Number(u.id);
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td><strong>#${id}</strong></td>
                    <td>${escapeHtml(u.nombre)}</td>
                    <td>${escapeHtml(u.email)}</td>
                    <td>${escapeHtml(u.telefono || 'N/A')}</td>
                    <td>${escapeHtml(u.fecha_nacimiento || 'N/A')}</td>
                    <td>${htmlRolUsuario(u)}</td>
                    <td>
                        <div class="acciones-tabla">
                            <button type="button" data-accion="editar-usuario" data-id="${id}" class="btn btn-primary btn-sm">Editar</button>
                            ${botonRolUsuario(u)}
                            <button onclick="eliminarUsuario(${id})" class="btn btn-danger btn-sm">Eliminar</button>
                        </div>
                    </td>
                `;
                /* -- Fin nuevo --------------------------------- */
                tbody.appendChild(tr);
            });
        }
    } catch (err) {
        console.error('Error al cargar usuarios:', err);
    }
}

async function cambiarRolUsuario(id, nuevoRol) {
    // (v4) mensaje con el nombre del rol en español
    if (!confirm(`¿Cambiar el rol a ${nuevoRol === 'moderador' ? 'Moderador' : 'Usuario'}?`)) return;

    try {
        const resp = await fetch('api.php', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, rol: nuevoRol })
        });
        const data = await resp.json();
        if (data.status === 'success') {
            alert(data.mensaje);
            cargarUsuariosAdmin();
        }
        /* -- Nuevo ------------------------------------- */
        else {
            alert(data.mensaje || 'No se pudo cambiar el rol');
        }
        /* -- Fin nuevo --------------------------------- */
    } catch (err) {
        alert('Error al procesar la solicitud PUT');
    }
}

async function eliminarUsuario(id) {
    if (!confirm('¿Eliminar este usuario de MySQL?')) return;

    try {
        const resp = await fetch(`api.php?id=${id}`, { method: 'DELETE' });
        const data = await resp.json();
        if (data.status === 'success') {
            alert(data.mensaje);
            cargarUsuariosAdmin();
        }
        /* -- Nuevo ------------------------------------- */
        else {
            alert(data.mensaje || 'No se pudo eliminar el usuario');
        }
        /* -- Fin nuevo --------------------------------- */
    } catch (err) {
        alert('Error al procesar DELETE');
    }
}

function inicializarInteractividadInicio() {
    const seccionPasos = document.getElementById('como-funciona');
    const btnHeroOutline = document.querySelector('.hero-buttons .btn-outline');
    if (btnHeroOutline && seccionPasos) {
        btnHeroOutline.addEventListener('click', () => {
            seccionPasos.classList.toggle('is-hidden');
            const estaOculto = seccionPasos.classList.contains('is-hidden');
            btnHeroOutline.textContent = estaOculto ? 'Mostrar "Cómo funciona"' : 'Ocultar "Cómo funciona"';
        });
    }
}

function actualizarTituloArticulos(total) {
    const titulo = document.querySelector('.destacados-titulo');
    if (titulo) {
        titulo.textContent = `Artículos Disponibles (${total})`;
    }
}
/* -- Nuevo ------------------------------------- */
// ==========================================
// UTILIDADES COMPARTIDAS
// ==========================================

// Escapa texto antes de meterlo en innerHTML. Sin esto, un título como
// <img src=x onerror="..."> ejecutaría JavaScript en el navegador de quien lo vea (XSS).
function escapeHtml(valor) {
    return String(valor ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

const ETIQUETAS_REVISION = { pendiente: 'Pendiente', aprobado: 'Aprobado', rechazado: 'Desechado' };

function badgeRevision(estado) {
    const clase = ETIQUETAS_REVISION[estado] ? estado : 'pendiente';
    return `<span class="badge badge-${clase}">${ETIQUETAS_REVISION[clase]}</span>`;
}

function formatearFecha(valor, conHora = true) {
    if (!valor) return '—';
    const fecha = new Date(String(valor).replace(' ', 'T'));
    if (isNaN(fecha)) return escapeHtml(valor);
    const opciones = conHora ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'long' };
    return fecha.toLocaleString('es-MX', opciones);
}

// fetch + JSON con manejo de respuestas no válidas
async function llamarApi(url, opciones = {}) {
    const resp = await fetch(url, opciones);
    let data;
    try {
        data = await resp.json();
    } catch (e) {
        data = { status: 'error', mensaje: 'Respuesta no válida del servidor' };
    }
    return { codigo: resp.status, data };
}

function enviarJson(url, metodo, cuerpo) {
    return llamarApi(url, {
        method: metodo,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo)
    });
}

async function cargarCategorias(select, seleccionada) {
    let categorias = ['General'];
    try {
        const { data } = await llamarApi('api.php?action=categorias');
        if (data.status === 'success') categorias = data.categorias;
    } catch (e) {
        console.error('Error al cargar categorías:', e);
    }
    select.innerHTML = categorias
        .map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
        .join('');
    if (seleccionada && categorias.includes(seleccionada)) select.value = seleccionada;
}

// ==========================================
// PANEL DE ADMINISTRADOR: PESTAÑAS, COLA DE ARTÍCULOS Y EDICIÓN
// ==========================================
let usuariosAdmin = {};   // id -> usuario (para llenar el diálogo de edición)
let articulosAdmin = {};  // id -> artículo

function inicializarPanelAdmin() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => mostrarPestanaAdmin(btn.dataset.tab));
    });

    const filtro = document.getElementById('filtro-articulos');
    if (filtro) filtro.addEventListener('change', cargarArticulosAdmin);

    const btnRefrescarArt = document.getElementById('btn-refrescar-articulos');
    if (btnRefrescarArt) btnRefrescarArt.addEventListener('click', cargarArticulosAdmin);

    // Un solo listener por tabla (delegación de eventos) en vez de onclick en cada botón
    const tbodyArticulos = document.getElementById('tabla-articulos-body');
    if (tbodyArticulos) {
        tbodyArticulos.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-accion]');
            if (!btn) return;
            const id = Number(btn.dataset.id);
            switch (btn.dataset.accion) {
                case 'aprobar': revisarArticuloAdmin(id, 'aprobar'); break;
                case 'rechazar': revisarArticuloAdmin(id, 'rechazar'); break;
                case 'editar': abrirDialogoArticulo(id); break;
                case 'eliminar': eliminarArticuloAdmin(id); break;
            }
        });
    }

    const tbodyUsuarios = document.getElementById('tabla-usuarios-body');
    if (tbodyUsuarios) {
        tbodyUsuarios.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-accion="editar-usuario"]');
            if (btn) abrirDialogoUsuario(Number(btn.dataset.id));
        });
    }

    // Botones "Cancelar" de los diálogos
    document.querySelectorAll('[data-cerrar-dialogo]').forEach(btn => {
        btn.addEventListener('click', () => btn.closest('dialog').close());
    });

    const formUsuario = document.getElementById('form-editar-usuario');
    if (formUsuario) formUsuario.addEventListener('submit', guardarUsuarioAdmin);

    const formArticulo = document.getElementById('form-editar-articulo');
    if (formArticulo) formArticulo.addEventListener('submit', guardarArticuloAdmin);

    // Carga la cola aunque la pestaña esté oculta, para mostrar el contador de pendientes
    cargarArticulosAdmin();

    /* -- Nuevo ------------------------------------- */
    inicializarReportesAdmin();
    /* -- Fin nuevo --------------------------------- */
    /* -- Nuevo ------------------------------------- */
    // (v6) pestaña de apelaciones y abrir directo la pestaña que pide la URL (?tab=reportes, botón del toast)
    inicializarApelacionesAdmin();
    /* -- Nuevo ------------------------------------- */
    inicializarPruebasAvisos(); // (v9)
    /* -- Fin nuevo --------------------------------- */
    const pestana = pestanaDesdeUrl();
    if (pestana) mostrarPestanaAdmin(pestana);
    /* -- Fin nuevo --------------------------------- */
}

function mostrarPestanaAdmin(nombre) {
    if (visor.el) cerrarVisor(); // (v10) cambiar de sección cierra el visor
    document.querySelectorAll('.tab-btn').forEach(btn => {
        const activa = btn.dataset.tab === nombre;
        btn.classList.toggle('is-active', activa);
        btn.setAttribute('aria-selected', activa ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach(panel => {
        panel.classList.toggle('is-hidden', panel.id !== `tab-${nombre}`);
    });
}

function actualizarContadorPendientes(total) {
    const contador = document.getElementById('contador-pendientes');
    if (!contador) return;
    contador.textContent = total;
    contador.classList.toggle('is-hidden', !total);
}

async function cargarArticulosAdmin() {
    const tbody = document.getElementById('tabla-articulos-body');
    if (!tbody) return;
    const filtro = document.getElementById('filtro-articulos')?.value || 'pendiente';

    try {
        const { data } = await llamarApi(`api.php?action=admin_articulos&estado=${encodeURIComponent(filtro)}`);
        if (data.status !== 'success') {
            tbody.innerHTML = `<tr><td colspan="8" class="tabla-vacia">${escapeHtml(data.mensaje || 'Error al cargar artículos')}</td></tr>`;
            return;
        }

        actualizarContadorPendientes(data.pendientes);
        articulosAdmin = {};

        if (data.articulos.length === 0) {
            const texto = filtro === 'pendiente' ? 'No hay artículos esperando revisión.' : 'No hay artículos en esta vista.';
            tbody.innerHTML = `<tr><td colspan="8" class="tabla-vacia">${texto}</td></tr>`;
            return;
        }

        tbody.innerHTML = data.articulos.map(a => {
            articulosAdmin[a.id] = a;
            const id = Number(a.id);
            const revision = a.fecha_revision
                ? `${a.revisor ? escapeHtml(a.revisor) : '<em>Sin registro</em>'}<br><small>${formatearFecha(a.fecha_revision)}</small>`
                : '—';
            const btnAprobar = a.estado_revision === 'aprobado' ? ''
                : `<button type="button" class="btn btn-primary btn-sm" data-accion="aprobar" data-id="${id}">Aprobar</button>`;
            const btnRechazar = a.estado_revision === 'rechazado' ? ''
                : `<button type="button" class="btn btn-outline btn-sm" data-accion="rechazar" data-id="${id}">Desechar</button>`;

            /* -- Nuevo ------------------------------------- */
            // (v7) "Editado por su dueño" si volvió a revisión tras una edición; fila resaltada si viene del toast
            const marcaEditado = a.fecha_edicion && a.estado_revision === 'pendiente'
                ? `<br><span class="badge badge-apelacion" title="Editado el ${formatearFecha(a.fecha_edicion)}">✎ Editado por su dueño</span>` : '';
            /* -- Fin nuevo --------------------------------- */
            return `
                <tr data-articulo="${id}"${id === articuloDestacado ? ' class="fila-destacada"' : ''}>
                    <td><strong>#${id}</strong></td>
                    <td>
                        <div class="celda-articulo">
                            ${a.imagen ? `<button type="button" class="visor-disparador miniatura-tabla"${atributosVisor(fotosDeArticulo(a), 0, a.titulo)} aria-label="Ver las fotos de ${escapeHtml(a.titulo)}"><img src="${escapeHtml(a.imagen)}" alt="" loading="lazy" /></button>` : '<span class="miniatura-tabla miniatura-vacia">Sin foto</span>'} <!-- (v10) visor -->
                            <div>
                                <strong>${escapeHtml(a.titulo)}</strong>
                                <div class="celda-descripcion">${escapeHtml(a.descripcion)}</div>
                                <small class="celda-meta">${Number(a.total_imagenes) || 0} foto(s) · ${ETIQUETAS_ESTADO_ARTICULO[a.estado] || escapeHtml(a.estado)}</small>
                            </div>
                        </div>
                    </td>
                    <td>${escapeHtml(a.autor)}</td>
                    <td>${escapeHtml(a.categoria)}</td>
                    <td>${formatearFecha(a.fecha_publicacion)}</td>
                    <td>${badgeRevision(a.estado_revision)}${marcaEditado}</td>
                    <td>${revision}</td>
                    <td>
                        <div class="acciones-tabla">
                            ${btnAprobar}
                            ${btnRechazar}
                            <button type="button" class="btn btn-outline btn-sm" data-accion="editar" data-id="${id}">Editar</button>
                            <button type="button" class="btn btn-danger btn-sm" data-accion="eliminar" data-id="${id}">Eliminar</button>
                        </div>
                    </td>
                </tr>`;
        }).join('');
    } catch (err) {
        console.error('Error al cargar artículos (admin):', err);
    }
}

async function revisarArticuloAdmin(id, decision) {
    if (decision === 'rechazar' && !confirm('¿Desechar este artículo? No aparecerá en el inicio.')) return;

    try {
        const { data } = await enviarJson('api.php?action=revisar_articulo', 'PUT', { id, decision });
        if (data.status !== 'success') alert(data.mensaje || 'No se pudo revisar el artículo');
        cargarArticulosAdmin();
    } catch (err) {
        alert('Error al conectar con el servidor');
    }
}

async function eliminarArticuloAdmin(id) {
    if (!confirm('¿Eliminar este artículo de forma permanente?')) return;

    try {
        const { data } = await llamarApi(`api.php?action=eliminar_articulo&id=${id}`, { method: 'DELETE' });
        if (data.status !== 'success') alert(data.mensaje || 'No se pudo eliminar el artículo');
        cargarArticulosAdmin();
    } catch (err) {
        alert('Error al conectar con el servidor');
    }
}

async function abrirDialogoArticulo(id) {
    const a = articulosAdmin[id];
    const dialogo = document.getElementById('dialogo-articulo');
    if (!a || !dialogo) return;

    document.getElementById('editar-art-id').value = a.id;
    document.getElementById('editar-art-titulo').value = a.titulo;
    document.getElementById('editar-art-descripcion').value = a.descripcion;
    document.getElementById('editar-art-estado').value = a.estado;
    await cargarCategorias(document.getElementById('editar-art-categoria'), a.categoria);
    dialogo.showModal();
}

async function guardarArticuloAdmin(e) {
    e.preventDefault();
    const cuerpo = {
        id: Number(document.getElementById('editar-art-id').value),
        titulo: document.getElementById('editar-art-titulo').value,
        descripcion: document.getElementById('editar-art-descripcion').value,
        categoria: document.getElementById('editar-art-categoria').value,
        estado: document.getElementById('editar-art-estado').value
    };

    try {
        const { data } = await enviarJson('api.php?action=admin_actualizar_articulo', 'PUT', cuerpo);
        if (data.status === 'success') {
            document.getElementById('dialogo-articulo').close();
            cargarArticulosAdmin();
        } else {
            alert(data.mensaje || 'No se pudo guardar el artículo');
        }
    } catch (err) {
        alert('Error al conectar con el servidor');
    }
}

function abrirDialogoUsuario(id) {
    const u = usuariosAdmin[id];
    const dialogo = document.getElementById('dialogo-usuario');
    if (!u || !dialogo) return;

    document.getElementById('editar-usr-id').value = u.id;
    document.getElementById('editar-usr-nombre').value = u.nombre;
    document.getElementById('editar-usr-email').value = u.email;
    document.getElementById('editar-usr-telefono').value = u.telefono || '';
    document.getElementById('editar-usr-fecha').value = u.fecha_nacimiento || '';
    /* -- Nuevo ------------------------------------- */
    // (v4) Solo usuario <-> moderador. A un admin no se le puede cambiar el rol.
    const selectRol = document.getElementById('editar-usr-rol');
    const opcionAdmin = selectRol.querySelector('option[value="admin"]');
    const esAdminObjetivo = u.rol === 'admin';
    opcionAdmin.hidden = !esAdminObjetivo;
    opcionAdmin.disabled = !esAdminObjetivo;
    selectRol.value = u.rol;
    selectRol.disabled = esAdminObjetivo;
    document.getElementById('editar-usr-rol-nota').classList.toggle('is-hidden', !esAdminObjetivo);
    /* -- Fin nuevo --------------------------------- */
    dialogo.showModal();
}

async function guardarUsuarioAdmin(e) {
    e.preventDefault();
    const cuerpo = {
        id: Number(document.getElementById('editar-usr-id').value),
        nombre: document.getElementById('editar-usr-nombre').value,
        email: document.getElementById('editar-usr-email').value,
        telefono: document.getElementById('editar-usr-telefono').value,
        fecha_nacimiento: document.getElementById('editar-usr-fecha').value,
        rol: document.getElementById('editar-usr-rol').value
    };

    try {
        const { data } = await enviarJson('api.php?action=admin_actualizar_usuario', 'PUT', cuerpo);
        if (data.status === 'success') {
            document.getElementById('dialogo-usuario').close();
            cargarUsuariosAdmin();
            cargarArticulosAdmin(); // por si cambió el nombre de un autor
        } else {
            alert(data.mensaje || 'No se pudo guardar el usuario');
        }
    } catch (err) {
        alert('Error al conectar con el servidor');
    }
}

// ==========================================
// PERFIL DEL USUARIO
// ==========================================
function inicializarPerfil() {
    const form = document.getElementById('form-perfil');
    if (form) form.addEventListener('submit', guardarPerfil);
    /* -- Nuevo ------------------------------------- */
    inicializarEditarMiArticulo(); // (v7)
    /* -- Fin nuevo --------------------------------- */
    cargarPerfil();
    /* -- Nuevo ------------------------------------- */
    inicializarPropuestas();
    /* -- Fin nuevo --------------------------------- */
}

async function cargarPerfil() {
    try {
        const { codigo, data } = await llamarApi('api.php?action=mi_perfil');
        if (codigo === 401) return; // comprobarSesion() ya se encarga de mandar al login
        if (data.status !== 'success') {
            alert(data.mensaje || 'No se pudo cargar tu perfil');
            return;
        }

        const p = data.perfil;
        document.getElementById('perfil-titulo').textContent = p.nombre;
        document.getElementById('perfil-meta').textContent =
            `${p.email} · ${p.rol === 'admin' ? 'Administrador' : 'Usuario'} · Miembro desde ${formatearFecha(p.fecha_creacion, false)}`;

        document.getElementById('perfil-nombre').value = p.nombre;
        document.getElementById('perfil-email').value = p.email;
        document.getElementById('perfil-telefono').value = p.telefono || '';
        document.getElementById('perfil-fecha').value = p.fecha_nacimiento || '';

        pintarMisArticulos(data.articulos);
    } catch (err) {
        console.error('Error al cargar perfil:', err);
    }
}

function pintarMisArticulos(articulos) {
    const lista = document.getElementById('lista-mis-articulos');
    if (!lista) return;

    const pendientes = articulos.filter(a => a.estado_revision === 'pendiente').length;
    const resumen = document.getElementById('resumen-mis-articulos');
    if (resumen) {
        resumen.textContent = articulos.length
            ? `${articulos.length} en total · ${pendientes} esperando revisión`
            : '';
    }

    if (articulos.length === 0) {
        lista.innerHTML = `
            <li class="lista-vacia">
                Aún no has publicado artículos.
                <a href="publicar.html" class="link-subrayado">Publica el primero</a>
            </li>`;
        return;
    }

    misArticulos = {}; // (v7)
    lista.innerHTML = articulos.map(a => {
        misArticulos[a.id] = a; // (v7)
        const nota = a.estado_revision === 'rechazado'
            ? '<small class="nota-rechazo">Un administrador desechó este artículo.</small>'
            : '';
        /* -- Nuevo ------------------------------------- */
        // (v7) Editar: solo si sigue disponible (no en proceso ni intercambiado)
        const editado = a.fecha_edicion ? ` · editado ${formatearFecha(a.fecha_edicion)}` : '';
        const btnEditar = a.estado === 'disponible'
            ? `<button type="button" class="btn btn-outline btn-sm" data-editar-articulo="${Number(a.id)}">Editar</button>` : '';
        /* -- Fin nuevo --------------------------------- */
        /* -- Nuevo ------------------------------------- */
        // (v10) miniatura de la foto principal; abre el visor con todas
        const fotos = fotosDeArticulo(a);
        const miniatura = fotos.length
            ? `<button type="button" class="visor-disparador item-articulo-foto"${atributosVisor(fotos, 0, a.titulo)} aria-label="Ver las fotos de ${escapeHtml(a.titulo)}"><img src="${escapeHtml(fotos[0])}" alt="" loading="lazy" />${fotos.length > 1 ? `<span class="foto-contador" aria-hidden="true">${fotos.length}</span>` : ''}</button>`
            : '<span class="item-articulo-foto item-articulo-sin-foto" aria-hidden="true">Sin foto</span>';
        /* -- Fin nuevo --------------------------------- */
        return `
            <li class="item-articulo item-articulo-con-foto">
                ${miniatura}
                <div>
                    <strong>${escapeHtml(a.titulo)}</strong>
                    <small>${escapeHtml(a.categoria)} · enviado ${formatearFecha(a.fecha_publicacion)}${editado}${a.estado !== 'disponible' ? ` · <strong>${ETIQUETAS_ESTADO_ARTICULO[a.estado] || escapeHtml(a.estado)}</strong>` : ''}</small>
                    ${nota}
                </div>
                <div class="item-articulo-acciones">${badgeRevision(a.estado_revision)}${btnEditar}</div>
            </li>`;
    }).join('');
}

async function guardarPerfil(e) {
    e.preventDefault();
    const passActual = document.getElementById('perfil-pass-actual');
    const passNueva = document.getElementById('perfil-pass-nueva');

    if (passNueva.value && !passActual.value) {
        alert('Para cambiar la contraseña escribe también tu contraseña actual.');
        return;
    }

    const cuerpo = {
        nombre: document.getElementById('perfil-nombre').value,
        email: document.getElementById('perfil-email').value,
        telefono: document.getElementById('perfil-telefono').value,
        fecha_nacimiento: document.getElementById('perfil-fecha').value,
        password_actual: passActual.value,
        password_nueva: passNueva.value
    };

    try {
        const { data } = await enviarJson('api.php?action=actualizar_perfil', 'PUT', cuerpo);
        if (data.status === 'success') {
            alert(data.mensaje);
            passActual.value = '';
            passNueva.value = '';
            cargarPerfil();
            comprobarSesion(false); // refresca el saludo del navbar
        } else {
            alert(data.mensaje || 'No se pudo actualizar el perfil');
        }
    } catch (err) {
        alert('Error al conectar con el servidor');
    }
}

// ==========================================
// PUBLICAR ARTÍCULO (entra a la cola de revisión)
// ==========================================
function inicializarPublicar() {
    const form = document.getElementById('form-publicar');
    const descripcion = document.getElementById('publicar-descripcion');
    const contador = document.getElementById('contador-descripcion');

    cargarCategorias(document.getElementById('publicar-categoria'), 'General');

    /* -- Nuevo ------------------------------------- */
    inicializarImagenesPublicar();
    /* -- Fin nuevo --------------------------------- */

    if (descripcion && contador) {
        descripcion.addEventListener('input', () => {
            contador.textContent = `${descripcion.value.length} / 2000`;
        });
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const boton = form.querySelector('button[type="submit"]');
        boton.disabled = true;

        try {
            /* -- Nuevo ------------------------------------- */
            // (v3) Se envía como FormData para incluir las imágenes (principal + secundarias)
            const datos = new FormData();
            datos.append('titulo', document.getElementById('publicar-titulo').value);
            datos.append('categoria', document.getElementById('publicar-categoria').value);
            datos.append('descripcion', descripcion.value);
            if (imagenesArticulo.principal) datos.append('imagen_principal', imagenesArticulo.principal.file);
            imagenesArticulo.secundarias.forEach(img => datos.append('imagenes_secundarias[]', img.file));
            const { data } = await llamarApi('api.php?action=publicar_articulo', { method: 'POST', body: datos });
            /* -- Fin nuevo --------------------------------- */

            if (data.status === 'success') {
                alert(data.mensaje);
                window.location.href = 'perfil.html';
            } else {
                alert(data.mensaje || 'No se pudo publicar el artículo');
            }
        } catch (err) {
            alert('Error al conectar con el servidor');
        } finally {
            boton.disabled = false;
        }
    });
}
/* -- Fin nuevo --------------------------------- */

/* -- Nuevo ------------------------------------- */
// ==========================================
// IMÁGENES DEL ARTÍCULO (v3: ya se suben al servidor junto con el artículo)
// 1 imagen principal + varias secundarias, máximo 10 MB sumando todas.
// ==========================================
const LIMITE_IMAGENES_BYTES = 10 * 1024 * 1024;
const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
/* -- Nuevo ------------------------------------- */
const MAX_IMAGENES_ARTICULO = 5; // (v10) principal + secundarias; el servidor revisa lo mismo
/* -- Fin nuevo --------------------------------- */

// Estado en memoria. Al publicar, estos File se mandan con FormData.
const imagenesArticulo = { principal: null, secundarias: [] };   // cada una: { file, url }

function inicializarImagenesPublicar() {
    const inputPrincipal = document.getElementById('input-imagen-principal');
    const inputSecundarias = document.getElementById('input-imagenes-secundarias');
    if (!inputPrincipal || !inputSecundarias) return;

    document.getElementById('btn-imagen-principal').addEventListener('click', () => inputPrincipal.click());
    document.getElementById('btn-imagenes-secundarias').addEventListener('click', () => inputSecundarias.click());

    inputPrincipal.addEventListener('change', () => {
        agregarImagenes([...inputPrincipal.files], 'principal');
        inputPrincipal.value = '';   // permite volver a elegir el mismo archivo
    });
    inputSecundarias.addEventListener('change', () => {
        agregarImagenes([...inputSecundarias.files], 'secundaria');
        inputSecundarias.value = '';
    });

    // Botones de cada miniatura (quitar / hacer principal) con un solo listener
    document.querySelector('.imagenes-fieldset').addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-img-accion]');
        if (!btn) return;
        const indice = Number(btn.dataset.indice);
        switch (btn.dataset.imgAccion) {
            case 'quitar-principal': quitarImagenPrincipal(); break;
            case 'cambiar-principal': inputPrincipal.click(); break;
            case 'quitar-secundaria': quitarImagenSecundaria(indice); break;
            case 'hacer-principal': promoverAPrincipal(indice); break;
        }
    });

    pintarImagenes();
}

function bytesUsadosImagenes(excluirPrincipal = false) {
    let total = imagenesArticulo.secundarias.reduce((suma, img) => suma + img.file.size, 0);
    if (imagenesArticulo.principal && !excluirPrincipal) total += imagenesArticulo.principal.file.size;
    return total;
}

function formatearMB(bytes) {
    return (bytes / (1024 * 1024)).toFixed(bytes === 0 ? 0 : 1) + ' MB';
}

function agregarImagenes(archivos, destino) {
    const errores = [];
    // Si se reemplaza la principal, su tamaño se libera antes de calcular el espacio
    let usados = bytesUsadosImagenes(destino === 'principal');
    /* -- Nuevo ------------------------------------- */
    // (v10) Cuántas fotos hay (reemplazar la principal no suma una más)
    let cantidad = imagenesArticulo.secundarias.length + (imagenesArticulo.principal && destino !== 'principal' ? 1 : 0);
    let sinLugar = 0;
    /* -- Fin nuevo --------------------------------- */

    for (const file of archivos) {
        if (!TIPOS_IMAGEN.includes(file.type)) {
            errores.push(`"${file.name}" no es una imagen válida (usa JPG, PNG, WEBP o GIF).`);
            continue;
        }
        /* -- Nuevo ------------------------------------- */
        if (cantidad >= MAX_IMAGENES_ARTICULO) {
            sinLugar++;
            continue;
        }
        /* -- Fin nuevo --------------------------------- */
        if (usados + file.size > LIMITE_IMAGENES_BYTES) {
            const libre = Math.max(0, LIMITE_IMAGENES_BYTES - usados);
            errores.push(`"${file.name}" (${formatearMB(file.size)}) excede el límite. Quedan ${formatearMB(libre)} de 10 MB.`);
            continue;
        }

        const imagen = { file, url: URL.createObjectURL(file) };
        usados += file.size;
        cantidad++; // (v10)

        if (destino === 'principal') {
            if (imagenesArticulo.principal) URL.revokeObjectURL(imagenesArticulo.principal.url);
            imagenesArticulo.principal = imagen;
            break;   // la principal es una sola
        }
        imagenesArticulo.secundarias.push(imagen);
    }
    /* -- Nuevo ------------------------------------- */
    if (sinLugar) {
        errores.push(sinLugar === 1
            ? `Una foto no se agregó: un artículo puede tener máximo ${MAX_IMAGENES_ARTICULO} fotos.`
            : `${sinLugar} fotos no se agregaron: un artículo puede tener máximo ${MAX_IMAGENES_ARTICULO} fotos.`);
    }
    /* -- Fin nuevo --------------------------------- */

    mostrarErrorImagenes(errores);
    pintarImagenes();
}

function quitarImagenPrincipal() {
    if (!imagenesArticulo.principal) return;
    URL.revokeObjectURL(imagenesArticulo.principal.url);
    imagenesArticulo.principal = null;
    mostrarErrorImagenes([]);
    pintarImagenes();
}

function quitarImagenSecundaria(indice) {
    const [quitada] = imagenesArticulo.secundarias.splice(indice, 1);
    if (quitada) URL.revokeObjectURL(quitada.url);
    mostrarErrorImagenes([]);
    pintarImagenes();
}

// Intercambia: la secundaria pasa a principal y la principal anterior (si había) pasa a secundaria
function promoverAPrincipal(indice) {
    const elegida = imagenesArticulo.secundarias[indice];
    if (!elegida) return;
    if (imagenesArticulo.principal) {
        imagenesArticulo.secundarias[indice] = imagenesArticulo.principal;
    } else {
        imagenesArticulo.secundarias.splice(indice, 1);
    }
    imagenesArticulo.principal = elegida;
    pintarImagenes();
}

function mostrarErrorImagenes(errores) {
    const caja = document.getElementById('imagenes-error');
    if (!caja) return;
    caja.textContent = errores.join(' ');
    caja.classList.toggle('is-hidden', errores.length === 0);
}

function pintarImagenes() {
    // --- Principal ---
    const contPrincipal = document.getElementById('imagen-principal');
    const btnVacio = document.getElementById('btn-imagen-principal');
    contPrincipal.querySelector('.imagen-principal-preview')?.remove();

    if (imagenesArticulo.principal) {
        btnVacio.classList.add('is-hidden');
        const p = imagenesArticulo.principal;
        const fig = document.createElement('figure');
        fig.className = 'imagen-principal-preview';
        fig.innerHTML = `
            <button type="button" class="visor-disparador" data-visor="publicar" data-visor-indice="0" aria-label="Ver la imagen principal en grande"><img src="${p.url}" alt="Imagen principal del artículo" /></button> <!-- (v10) visor -->
            <figcaption>
                <span class="imagen-nombre">${escapeHtml(p.file.name)} · ${formatearMB(p.file.size)}</span>
                <span class="imagen-acciones">
                    <button type="button" class="btn btn-outline btn-sm" data-img-accion="cambiar-principal">Cambiar</button>
                    <button type="button" class="btn btn-danger btn-sm" data-img-accion="quitar-principal">Quitar</button>
                </span>
            </figcaption>`;
        contPrincipal.appendChild(fig);
    } else {
        btnVacio.classList.remove('is-hidden');
    }

    // --- Secundarias ---
    const contSec = document.getElementById('imagenes-secundarias');
    const btnAgregar = document.getElementById('btn-imagenes-secundarias');
    contSec.querySelectorAll('.imagen-miniatura').forEach(el => el.remove());

    imagenesArticulo.secundarias.forEach((img, i) => {
        const fig = document.createElement('figure');
        fig.className = 'imagen-miniatura';
        fig.title = `${img.file.name} · ${formatearMB(img.file.size)}`;
        fig.innerHTML = `
            <button type="button" class="visor-disparador" data-visor="publicar" data-visor-indice="${i + (imagenesArticulo.principal ? 1 : 0)}" aria-label="Ver la imagen secundaria ${i + 1} en grande"><img src="${img.url}" alt="Imagen secundaria ${i + 1}" /></button> <!-- (v10) visor -->
            <button type="button" class="miniatura-quitar" data-img-accion="quitar-secundaria" data-indice="${i}" aria-label="Quitar imagen ${i + 1}">×</button>
            <button type="button" class="miniatura-principal" data-img-accion="hacer-principal" data-indice="${i}">Hacer principal</button>`;
        contSec.insertBefore(fig, btnAgregar);
    });

    // --- Medidor de espacio ---
    const usados = bytesUsadosImagenes();
    const porcentaje = Math.min(100, (usados / LIMITE_IMAGENES_BYTES) * 100);
    const relleno = document.getElementById('medidor-relleno');
    relleno.style.width = `${porcentaje}%`;
    relleno.classList.toggle('casi-lleno', porcentaje >= 85);
    /* -- Nuevo ------------------------------------- */
    // (v10) + número de fotos; al llegar a 5 ya no se puede agregar
    const cantidad = imagenesArticulo.secundarias.length + (imagenesArticulo.principal ? 1 : 0);
    document.getElementById('medidor-texto').textContent = `${cantidad} de ${MAX_IMAGENES_ARTICULO} fotos · ${formatearMB(usados)} de 10 MB`;
    btnAgregar.disabled = usados >= LIMITE_IMAGENES_BYTES || cantidad >= MAX_IMAGENES_ARTICULO;
    btnVacio.disabled = !imagenesArticulo.principal && cantidad >= MAX_IMAGENES_ARTICULO;
    /* -- Fin nuevo --------------------------------- */
}
/* -- Fin nuevo --------------------------------- */

/* -- Nuevo ------------------------------------- */
// ==========================================
// TRUEQUES: AVISOS, PROPONER Y PROPUESTAS EN EL PERFIL
// ==========================================
let sesionActual = null;   // usuario en sesión (lo llena comprobarSesion)

// Burbuja roja con el número de avisos en todos los botones "Mi perfil" de la página
function mostrarAvisoPropuestas(total) {
    document.querySelectorAll('.nav-actions a[href="perfil.html"]').forEach(enlace => {
        let burbuja = enlace.querySelector('.burbuja-aviso');
        if (!total) {
            burbuja?.remove();
            enlace.removeAttribute('title');
            return;
        }
        if (!burbuja) {
            burbuja = document.createElement('span');
            burbuja.className = 'burbuja-aviso';
            enlace.appendChild(burbuja);
        }
        burbuja.textContent = total > 9 ? '9+' : total;
        enlace.title = total === 1 ? 'Tienes 1 aviso de trueque' : `Tienes ${total} avisos de trueque`;
    });
}

// ---------- proponer.html ----------
let articuloDestino = null;

async function inicializarProponer() {
    const idArticulo = Number(new URLSearchParams(location.search).get('articulo'));
    const aviso = document.getElementById('proponer-aviso');
    const contenido = document.getElementById('proponer-contenido');

    const mostrarAviso = (html) => {
        aviso.innerHTML = html;
        aviso.classList.remove('is-hidden');
        contenido.classList.add('is-hidden');
    };

    if (!idArticulo) {
        mostrarAviso('<p>No se indicó ningún artículo.</p><a href="index.html" class="btn btn-primary btn-sm">Ver artículos</a>');
        return;
    }

    let codigo, data;
    try {
        ({ codigo, data } = await llamarApi(`api.php?action=articulo_para_trueque&id=${idArticulo}`));
    } catch (e) {
        mostrarAviso('<p>Error al conectar con el servidor.</p>');
        return;
    }
    if (codigo === 401) return;   // comprobarSesion() manda al login y luego regresa aquí
    if (data.status !== 'success') {
        mostrarAviso(`<p>${escapeHtml(data.mensaje || 'No se pudo cargar el artículo')}</p><a href="index.html" class="btn btn-primary btn-sm">Ver otros artículos</a>`);
        return;
    }

    const a = data.articulo;
    articuloDestino = a;

    if (data.es_propio) {
        mostrarAviso(`<p><strong>${escapeHtml(a.titulo)}</strong> es tu propio artículo, no puedes proponerte un trueque.</p><a href="index.html" class="btn btn-primary btn-sm">Ver otros artículos</a>`);
        return;
    }
    if (a.estado !== 'disponible') {
        // (v3) "en proceso" con otro usuario o ya intercambiado
        const texto = a.estado === 'en_proceso' ? 'está en proceso de trueque con otro usuario' : 'ya fue intercambiado';
        mostrarAviso(`<p><strong>${escapeHtml(a.titulo)}</strong> ${texto}.</p><a href="index.html" class="btn btn-primary btn-sm">Ver otros artículos</a>`);
        return;
    }

    contenido.classList.remove('is-hidden');
    document.getElementById('destino-categoria').textContent = a.categoria;
    document.getElementById('destino-titulo').textContent = a.titulo;
    document.getElementById('destino-descripcion').textContent = a.descripcion;
    document.getElementById('destino-autor').textContent = `Publicado por ${a.autor}`;
    /* -- Nuevo ------------------------------------- */
    pintarGaleriaDestino(a);
    const cal = a.calificacion_autor;
    if (cal && cal.total) {
        document.getElementById('destino-autor').textContent += ` · ★ ${cal.promedio} (${cal.total} ${cal.total === 1 ? 'reseña' : 'reseñas'})`;
    }
    /* -- Fin nuevo --------------------------------- */
    document.title = `Proponer trueque: ${a.titulo} - Troqly`;

    // Sin artículos para ofrecer: invitar a publicar
    if (data.mis_articulos.length === 0) {
        const detalle = document.getElementById('sin-articulos-detalle');
        if (data.en_revision > 0) {
            detalle.textContent = data.en_revision === 1
                ? 'Tienes 1 artículo esperando la aprobación de un administrador. Cuando lo aprueben podrás ofrecerlo, o publica otro.'
                : `Tienes ${data.en_revision} artículos esperando la aprobación de un administrador. Cuando los aprueben podrás ofrecerlos, o publica otro.`;
        }
        document.getElementById('sin-articulos').classList.remove('is-hidden');
        document.getElementById('resumen-ofrecido').textContent = 'Necesitas publicar un artículo primero';
        return;
    }

    pintarOfrecibles(data.mis_articulos, data.ya_ofrecidos);

    const form = document.getElementById('form-proponer');
    const mensaje = document.getElementById('proponer-mensaje');
    form.classList.remove('is-hidden');
    mensaje.addEventListener('input', () => {
        document.getElementById('contador-mensaje').textContent = `${mensaje.value.length} / 500`;
    });
    form.addEventListener('submit', enviarPropuesta);
}

function pintarOfrecibles(articulos, yaOfrecidos) {
    const lista = document.getElementById('lista-ofrecibles');
    lista.innerHTML = articulos.map(a => {
        const id = Number(a.id);
        const repetido = yaOfrecidos.includes(id);
        return `
            <label class="opcion-ofrecible${repetido ? ' is-disabled' : ''}">
                <input type="radio" name="articulo-ofrecido" value="${id}" ${repetido ? 'disabled' : ''} />
                ${a.imagen ? `<img src="${escapeHtml(a.imagen)}" alt="" class="trueque-categoria trueque-categoria-sm trueque-foto" />` : `<span class="trueque-categoria trueque-categoria-sm">${escapeHtml(a.categoria)}</span>`}
                <span class="opcion-texto">
                    <strong>${escapeHtml(a.titulo)}</strong>
                    <small>${repetido ? 'Ya lo ofreciste por este artículo (pendiente)' : escapeHtml(a.descripcion)}</small>
                </span>
            </label>`;
    }).join('');

    lista.addEventListener('change', (e) => {
        if (e.target.name !== 'articulo-ofrecido') return;
        lista.querySelectorAll('.opcion-ofrecible').forEach(op => op.classList.toggle('is-selected', op.contains(e.target)));
        const elegido = articulos.find(a => Number(a.id) === Number(e.target.value));
        const resumen = document.getElementById('resumen-ofrecido');
        resumen.className = 'trueque-articulo';
        resumen.innerHTML = `
            <div class="trueque-categoria">${escapeHtml(elegido.categoria)}</div>
            <div><h2>${escapeHtml(elegido.titulo)}</h2><small class="trueque-autor">Tu artículo</small></div>`;
        document.getElementById('btn-enviar-propuesta').disabled = false;
    });
}

async function enviarPropuesta(e) {
    e.preventDefault();
    const elegido = document.querySelector('input[name="articulo-ofrecido"]:checked');
    if (!elegido) {
        alert('Elige el artículo que ofreces a cambio.');
        return;
    }
    const boton = document.getElementById('btn-enviar-propuesta');
    boton.disabled = true;

    try {
        const { data } = await enviarJson('api.php?action=proponer_trueque', 'POST', {
            articulo_id: Number(articuloDestino.id),
            articulo_ofrecido_id: Number(elegido.value),
            mensaje: document.getElementById('proponer-mensaje').value
        });
        if (data.status === 'success') {
            alert(data.mensaje);
            window.location.href = `chat.html?propuesta=${Number(data.id)}`; // (v3) directo al chat
            return;
        }
        alert(data.mensaje || 'No se pudo enviar la propuesta');
    } catch (err) {
        alert('Error al conectar con el servidor');
    }
    boton.disabled = false;
}

// ---------- Propuestas en perfil.html ----------
// (v3) "aceptada" ahora es un trueque en proceso; "completada" es un trueque finalizado
const ETIQUETAS_PROPUESTA = { pendiente: 'Pendiente', aceptada: 'En proceso', rechazada: 'Rechazada', cancelada: 'Cancelada', completada: 'Completado' };

function inicializarPropuestas() {
    const seccion = document.getElementById('seccion-propuestas');
    if (!seccion) return;

    seccion.querySelectorAll('[data-tab-propuestas]').forEach(btn => {
        btn.addEventListener('click', () => mostrarPestanaPropuestas(btn.dataset.tabPropuestas));
    });

    seccion.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-propuesta]');
        if (!btn) return;
        const id = Number(btn.dataset.id);
        if (btn.dataset.propuesta === 'aceptar') responderPropuestaUI(id, 'aceptar');
        if (btn.dataset.propuesta === 'rechazar') responderPropuestaUI(id, 'rechazar');
        if (btn.dataset.propuesta === 'cancelar') cancelarPropuestaUI(id);
    });

    cargarPropuestas(true);
}

function mostrarPestanaPropuestas(nombre) {
    document.querySelectorAll('[data-tab-propuestas]').forEach(btn => {
        const activa = btn.dataset.tabPropuestas === nombre;
        btn.classList.toggle('is-active', activa);
        btn.setAttribute('aria-selected', activa ? 'true' : 'false');
    });
    document.getElementById('lista-propuestas-recibidas').classList.toggle('is-hidden', nombre !== 'recibidas');
    document.getElementById('lista-propuestas-enviadas').classList.toggle('is-hidden', nombre !== 'enviadas');
}

async function cargarPropuestas(esPrimeraCarga = false) {
    let codigo, data;
    try {
        ({ codigo, data } = await llamarApi('api.php?action=mis_propuestas'));
    } catch (e) {
        console.error('Error al cargar propuestas:', e);
        return;
    }
    if (codigo === 401 || data.status !== 'success') return;

    const { recibidas, enviadas } = data;
    const pendientesRecibidas = recibidas.filter(p => p.estado === 'pendiente').length;
    const nuevasRecibidas = recibidas.filter(p => p.nueva).length;
    const nuevasEnviadas = enviadas.filter(p => p.nueva).length;

    pintarContador('contador-recibidas', pendientesRecibidas);
    pintarContador('contador-enviadas', nuevasEnviadas);

    document.getElementById('resumen-propuestas').textContent =
        `${pendientesRecibidas} por responder · ${enviadas.filter(p => p.estado === 'pendiente').length} enviadas en espera`;

    // Aviso destacado arriba de la sección
    const aviso = document.getElementById('aviso-propuestas');
    const partes = [];
    if (nuevasRecibidas) partes.push(nuevasRecibidas === 1 ? '<strong>Tienes 1 propuesta nueva</strong> de trueque' : `<strong>Tienes ${nuevasRecibidas} propuestas nuevas</strong> de trueque`);
    if (nuevasEnviadas) partes.push(nuevasEnviadas === 1 ? '1 de tus propuestas tiene respuesta' : `${nuevasEnviadas} de tus propuestas tienen respuesta`);
    aviso.innerHTML = partes.join(' · ');
    aviso.classList.toggle('is-hidden', partes.length === 0);

    document.getElementById('lista-propuestas-recibidas').innerHTML = recibidas.length
        ? recibidas.map(p => tarjetaPropuesta(p, 'recibida')).join('')
        : '<li class="lista-vacia">Aún no te han propuesto ningún trueque.</li>';
    document.getElementById('lista-propuestas-enviadas').innerHTML = enviadas.length
        ? enviadas.map(p => tarjetaPropuesta(p, 'enviada')).join('')
        : '<li class="lista-vacia">No has enviado propuestas. Busca algo que te guste en el <a href="index.html" class="link-subrayado">inicio</a> y presiona "Me interesa".</li>';

    if (esPrimeraCarga) {
        // Si solo hay respuestas nuevas a lo que envié, abrir directo esa pestaña
        if (!nuevasRecibidas && nuevasEnviadas) mostrarPestanaPropuestas('enviadas');
        if (location.hash === '#propuestas' || nuevasRecibidas || nuevasEnviadas) {
            if (location.hash === '#propuestas' && !nuevasRecibidas) mostrarPestanaPropuestas('enviadas');
            document.getElementById('seccion-propuestas').scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        // Ya las vio: dejan de contar como nuevas (la etiqueta "Nueva" se queda en esta vista)
        if (nuevasRecibidas || nuevasEnviadas) {
            try {
                await enviarJson('api.php?action=marcar_propuestas_leidas', 'PUT', {});
                mostrarAvisoPropuestas(0);
            } catch (e) {}
        }
    }
}

function pintarContador(id, total) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = total;
    el.classList.toggle('is-hidden', !total);
}

function tarjetaPropuesta(p, tipo) {
    const id = Number(p.id);
    const esRecibida = tipo === 'recibida';
    // En recibidas: me ofrecen "ofrecido" a cambio de mi "solicitado". En enviadas: al revés.
    const yoDoy = esRecibida ? p.articulo_solicitado : p.articulo_ofrecido;
    const yoRecibo = esRecibida ? p.articulo_ofrecido : p.articulo_solicitado;
    const encabezado = esRecibida
        ? `<strong>${escapeHtml(p.otro_usuario)}</strong> quiere tu artículo`
        : `Propuesta para <strong>${escapeHtml(p.otro_usuario)}</strong>`;

    let acciones = '';
    if (p.estado === 'pendiente' && esRecibida) {
        acciones = `
            <button type="button" class="btn btn-primary btn-sm" data-propuesta="aceptar" data-id="${id}">Concretar trueque</button>
            <button type="button" class="btn btn-outline btn-sm" data-propuesta="rechazar" data-id="${id}">Rechazar</button>`;
    } else if (p.estado === 'pendiente') {
        acciones = `<button type="button" class="btn btn-outline btn-sm" data-propuesta="cancelar" data-id="${id}">Cancelar propuesta</button>`;
    }
    /* -- Nuevo ------------------------------------- */
    // Todas las propuestas tienen su chat (ahí están Cancelar, Concretar, Finalizar y Reportar)
    const sinLeer = p.sin_leer ? ` <span class="contador">${Number(p.sin_leer)}</span>` : '';
    acciones += `<a href="chat.html?propuesta=${id}" class="btn btn-outline btn-sm">Abrir chat${sinLeer}</a>`;
    /* -- Fin nuevo --------------------------------- */

    let contacto = '';
    if (p.contacto) {
        const tel = p.contacto.telefono ? ` · Tel. ${escapeHtml(p.contacto.telefono)}` : '';
        contacto = `<div class="propuesta-contacto">Coordina el intercambio con ${escapeHtml(p.otro_usuario)}: <strong>${escapeHtml(p.contacto.email)}</strong>${tel}</div>`;
    }

    const mensaje = p.mensaje ? `<blockquote class="propuesta-mensaje">"${escapeHtml(p.mensaje)}"</blockquote>` : '';
    const fecha = p.fecha_respuesta && p.estado !== 'pendiente'
        ? `Enviada ${formatearFecha(p.fecha_creacion)} · respondida ${formatearFecha(p.fecha_respuesta)}`
        : `Enviada ${formatearFecha(p.fecha_creacion)}`;

    return `
        <li class="propuesta${p.nueva ? ' is-nueva' : ''}">
            <div class="propuesta-cabecera">
                <span>${encabezado}${p.nueva ? ' <span class="etiqueta-nueva">Nueva</span>' : ''}</span>
                <span class="badge badge-propuesta-${escapeHtml(p.estado)}">${ETIQUETAS_PROPUESTA[p.estado] || escapeHtml(p.estado)}</span>
            </div>
            <div class="propuesta-intercambio">
                <div class="propuesta-lado">
                    <small>Tú das</small>
                    <strong>${escapeHtml(yoDoy.titulo)}</strong>
                    <span>${escapeHtml(yoDoy.categoria)}</span>
                </div>
                <span class="propuesta-flecha" aria-hidden="true">&#8644;</span>
                <div class="propuesta-lado">
                    <small>Recibes</small>
                    <strong>${escapeHtml(yoRecibo.titulo)}</strong>
                    <span>${escapeHtml(yoRecibo.categoria)}</span>
                </div>
            </div>
            ${mensaje}
            ${contacto}
            <div class="propuesta-pie">
                <small>${fecha}</small>
                <div class="acciones-tabla">${acciones}</div>
            </div>
        </li>`;
}

async function responderPropuestaUI(id, decision) {
    const texto = decision === 'aceptar'
        ? '¿Concretar este trueque? Los dos artículos quedarán "en proceso" y las demás propuestas sobre ellos quedarán en espera.'
        : '¿Rechazar esta propuesta?';
    if (!confirm(texto)) return;

    try {
        const { data } = await enviarJson('api.php?action=responder_propuesta', 'PUT', { id, decision });
        alert(data.mensaje || (data.status === 'success' ? 'Listo' : 'No se pudo responder'));
        cargarPropuestas();
        cargarPerfil();   // refresca "Mis artículos" (pueden quedar como intercambiados)
    } catch (e) {
        alert('Error al conectar con el servidor');
    }
}

async function cancelarPropuestaUI(id) {
    if (!confirm('¿Cancelar esta propuesta?')) return;
    try {
        const { data } = await enviarJson('api.php?action=cancelar_propuesta', 'PUT', { id });
        if (data.status !== 'success') alert(data.mensaje || 'No se pudo cancelar');
        cargarPropuestas();
    } catch (e) {
        alert('Error al conectar con el servidor');
    }
}
/* -- Fin nuevo --------------------------------- */

/* -- Nuevo ------------------------------------- */
// ==========================================
// v3: ESTADOS, ESTADÍSTICAS, LEYENDAS, MODERADOR, REPORTES Y CHAT
// ==========================================
const ETIQUETAS_ESTADO_ARTICULO = { disponible: 'Disponible', en_proceso: 'En proceso de trueque', intercambiado: 'Intercambiado' };

// Aviso flotante breve (en lugar de alert) para páginas nuevas como el chat
function mostrarToast(texto, tipo = 'ok') {
    let toast = document.getElementById('toast-troqly');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'toast-troqly';
        toast.setAttribute('role', 'status');
        document.body.appendChild(toast);
    }
    toast.textContent = texto;
    toast.className = `toast toast-${tipo} is-visible`;
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove('is-visible'), 3500);
}

// Burbuja naranja en un botón del menú (Chats o Mi perfil)
function ponerBurbuja(selector, total, tituloUno, tituloVarios) {
    document.querySelectorAll(selector).forEach(enlace => {
        let burbuja = enlace.querySelector('.burbuja-aviso');
        if (!total) {
            burbuja?.remove();
            enlace.removeAttribute('title');
            return;
        }
        if (!burbuja) {
            burbuja = document.createElement('span');
            burbuja.className = 'burbuja-aviso';
            enlace.appendChild(burbuja);
        }
        burbuja.textContent = total > 9 ? '9+' : total;
        enlace.title = total === 1 ? tituloUno : tituloVarios.replace('%n', total);
    });
}

function mostrarAvisoMensajes(total) {
    ponerBurbuja('.nav-actions a[href="chat.html"]', total, 'Tienes 1 mensaje sin leer', 'Tienes %n mensajes sin leer');
}

// Con sesión iniciada: el botón grande del inicio lleva a publicar y el formulario de login ya no aplica
function ajustarBotonesConSesion(usuario) {
    const botonHero = document.querySelector('.hero-buttons .btn-primary');
    if (botonHero) {
        botonHero.href = 'publicar.html';
        botonHero.textContent = 'Publica un artículo →';
    }
    if (document.getElementById('form-registro')) {
        window.location.replace(['admin', 'moderador'].includes(usuario.rol) ? 'admin.html' : 'index.html');
    }
}

// Moderador: el panel solo muestra Artículos y Reportes
function configurarPanelSegunRol(rol) {
    if (rol === 'admin') {
        cargarUsuariosAdmin(); // (v4) solo el admin ve y carga la lista de usuarios
        return;
    }
    if (rol !== 'moderador') return;
    document.querySelector('[data-tab="usuarios"]')?.remove();
    document.getElementById('tab-usuarios')?.remove();
    /* -- Nuevo ------------------------------------- */
    document.querySelector('[data-tab="pruebas"]')?.remove(); // (v9) probar notificaciones: solo admin
    document.getElementById('tab-pruebas')?.remove();
    /* -- Fin nuevo --------------------------------- */
    const logo = document.querySelector('.admin-header .logo');
    if (logo) logo.textContent = 'Troqly | Panel de moderación';
    /* -- Nuevo ------------------------------------- */
    const pestana = pestanaDesdeUrl(); // (v6) respeta ?tab= (si no es "usuarios")
    mostrarPestanaAdmin(pestana && pestana !== 'usuarios' ? pestana : 'articulos');
    /* -- Fin nuevo --------------------------------- */
}

// ---------- Inicio ----------
async function cargarEstadisticas() {
    try {
        const { data } = await llamarApi('api.php?action=estadisticas');
        if (data.status !== 'success') return;
        const poner = (id, valor) => { const el = document.getElementById(id); if (el) el.textContent = valor; };
        poner('stat-usuarios', data.usuarios.toLocaleString('es-MX'));
        poner('stat-trueques', data.trueques.toLocaleString('es-MX'));
        poner('stat-satisfaccion', data.satisfaccion === null ? '—' : `${data.satisfaccion}%`);
        poner('stat-satisfaccion-detalle', data.resenas ? `Satisfacción (${data.resenas} ${data.resenas === 1 ? 'reseña' : 'reseñas'})` : 'Satisfacción (aún sin reseñas)');
    } catch (e) {
        console.error('Error al cargar estadísticas:', e);
    }
}

function htmlImagenTarjeta(art) {
    if (art.imagen) {
        /* -- Nuevo ------------------------------------- */
        // (v10) La foto abre el visor con todas las fotos del artículo
        const fotos = fotosDeArticulo(art);
        const cuantas = fotos.length > 1 ? `<span class="foto-contador" aria-hidden="true">${fotos.length} fotos</span>` : '';
        return `<div class="producto-imagen producto-imagen-foto">
            <button type="button" class="visor-disparador"${atributosVisor(fotos, 0, art.titulo)} aria-label="Ver ${fotos.length === 1 ? 'la foto' : `las ${fotos.length} fotos`} de ${escapeHtml(art.titulo)}"><img src="${escapeHtml(art.imagen)}" alt="${escapeHtml(art.titulo)}" loading="lazy" /></button>${cuantas}
        </div>`;
        /* -- Fin nuevo --------------------------------- */
    }
    return `<div class="producto-imagen">${escapeHtml(art.categoria)}</div>`;
}

function htmlLeyendasTarjeta(art, esMio) {
    const interesados = Number(art.interesados) || 0;
    let html = '';
    if (art.estado === 'en_proceso') {
        html += '<span class="leyenda leyenda-proceso">⏳ En proceso de trueque</span>';
    }
    if (esMio && interesados > 0) {
        html += `<span class="leyenda leyenda-mia"><span class="punto-aviso"></span>${interesados === 1 ? 'Tienes 1 propuesta' : `Tienes propuestas de ${interesados} usuarios`}</span>`;
    } else if (interesados >= 2) {
        html += '<span class="leyenda leyenda-interes">🔥 Este artículo tiene varios usuarios interesados</span>';
    }
    return html ? `<div class="leyendas">${html}</div>` : '';
}

// ---------- Proponer: galería del artículo ----------
function pintarGaleriaDestino(a) {
    const imagenes = a.imagenes || [];
    if (!imagenes.length) return;
    const caja = document.getElementById('destino-categoria');
    /* -- Nuevo ------------------------------------- */
    // (v10) La foto grande abre el visor en la foto que se está viendo
    caja.innerHTML = `<button type="button" class="visor-disparador"${atributosVisor(imagenes, 0, a.titulo)} aria-label="Ver las fotos de ${escapeHtml(a.titulo)} en grande"><img src="${escapeHtml(imagenes[0])}" alt="${escapeHtml(a.titulo)}" /></button>`;
    /* -- Fin nuevo --------------------------------- */
    caja.classList.add('trueque-foto-grande');
    const galeria = document.getElementById('destino-galeria');
    if (!galeria || imagenes.length < 2) return;
    galeria.innerHTML = imagenes.map((ruta, i) =>
        `<button type="button" class="galeria-miniatura${i === 0 ? ' is-active' : ''}" data-ruta="${escapeHtml(ruta)}" aria-label="Ver imagen ${i + 1}"><img src="${escapeHtml(ruta)}" alt="" /></button>`
    ).join('');
    galeria.classList.remove('is-hidden');
    galeria.addEventListener('click', (e) => {
        const btn = e.target.closest('.galeria-miniatura');
        if (!btn) return;
        caja.querySelector('img').src = btn.dataset.ruta;
        galeria.querySelectorAll('.galeria-miniatura').forEach(b => b.classList.toggle('is-active', b === btn));
        caja.querySelector('[data-visor]').dataset.visorIndice = [...galeria.children].indexOf(btn); // (v10)
    });
}

// ---------- Panel: reportes ----------
function inicializarReportesAdmin() {
    const tbody = document.getElementById('tabla-reportes-body');
    if (!tbody) return;
    document.getElementById('filtro-reportes')?.addEventListener('change', cargarReportesAdmin);
    document.getElementById('btn-refrescar-reportes')?.addEventListener('click', cargarReportesAdmin);
    tbody.addEventListener('click', async (e) => {
        // (v5) abrir el diálogo de advertencia
        const btnAdv = e.target.closest('button[data-accion="advertir"]');
        if (btnAdv) {
            abrirDialogoAdvertencia(Number(btnAdv.dataset.id));
            return;
        }
        const btn = e.target.closest('button[data-accion="revisar-reporte"]');
        if (!btn) return;
        btn.disabled = true;
        try {
            const { data } = await enviarJson('api.php?action=revisar_reporte', 'PUT', { id: Number(btn.dataset.id) });
            if (data.status !== 'success') alert(data.mensaje || 'No se pudo actualizar el reporte');
        } catch (err) {
            alert('Error al conectar con el servidor');
        }
        cargarReportesAdmin();
    });
    cargarReportesAdmin();
}

async function cargarReportesAdmin() {
    const tbody = document.getElementById('tabla-reportes-body');
    if (!tbody) return;
    const filtro = document.getElementById('filtro-reportes')?.value || 'pendiente';
    try {
        const { data } = await llamarApi(`api.php?action=reportes&estado=${encodeURIComponent(filtro)}`);
        if (data.status !== 'success') {
            tbody.innerHTML = `<tr><td colspan="8" class="tabla-vacia">${escapeHtml(data.mensaje || 'Error al cargar reportes')}</td></tr>`;
            return;
        }
        const contador = document.getElementById('contador-reportes');
        if (contador) {
            contador.textContent = data.pendientes;
            contador.classList.toggle('is-hidden', !data.pendientes);
        }
        if (!data.reportes.length) {
            tbody.innerHTML = `<tr><td colspan="8" class="tabla-vacia">${filtro === 'pendiente' ? 'No hay reportes pendientes.' : 'No hay reportes en esta vista.'}</td></tr>`;
            return;
        }
        reportesAdmin = {}; // (v5)
        data.reportes.forEach(r => { reportesAdmin[r.id] = r; });
        limiteAdvertencias = data.limite || 3;
        tbody.innerHTML = data.reportes.map(r => {
            const trueque = r.sol_titulo
                ? `${escapeHtml(r.ofr_titulo)} ⇄ ${escapeHtml(r.sol_titulo)}<br><small>${ETIQUETAS_PROPUESTA[r.propuesta_estado] || ''}</small>`
                : '<em>Trueque eliminado</em>';
            /* -- Nuevo ------------------------------------- */
            // (v6) estados de apelación: en apelación / aceptada (reporte deshecho) / rechazada
            const estado = htmlEstadoReporte(r);
            /* -- Fin nuevo --------------------------------- */
            /* -- Nuevo ------------------------------------- */
            // (v5) + botón "Enviar advertencia" (chat no-reply al usuario reportado)
            const accion = htmlAccionesReporte(r);
            /* -- Fin nuevo --------------------------------- */
            return `
                <tr data-reporte="${Number(r.id)}"${Number(r.id) === reporteDestacado ? ' class="fila-destacada"' : ''}>
                    <td>${formatearFecha(r.fecha)}</td>
                    <td>${escapeHtml(r.reportante)}<br><small>${escapeHtml(r.reportante_email)}</small></td>
                    <td>${r.reportado ? `${escapeHtml(r.reportado)}<br><small>${escapeHtml(r.reportado_email)}</small><br>${htmlAdvertenciasReportado(r, data.limite)}` : '<em>Cuenta eliminada</em>'}</td>
                    <td>${trueque}</td>
                    <td><strong>${escapeHtml(r.motivo_texto)}</strong></td>
                    <td><div class="celda-descripcion">${r.descripcion ? escapeHtml(r.descripcion) : '<em>Sin descripción</em>'}</div></td>
                    <td>${estado}</td>
                    <td>${accion}</td>
                </tr>`;
        }).join('');
    } catch (err) {
        console.error('Error al cargar reportes:', err);
    }
}

// ---------- Chat ----------
const estadoChat = { actual: null, ultimoId: 0, ultimoEstado: null, temporizador: null, chats: [] };

async function inicializarChat() {
    const form = document.getElementById('form-mensaje');
    const texto = document.getElementById('chat-texto');

    form.addEventListener('submit', enviarMensajeChat);
    // Enter envía, Shift+Enter hace salto de línea
    texto.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            form.requestSubmit();
        }
    });

    document.getElementById('lista-chats').addEventListener('click', (e) => {
        if (e.target.closest('[data-moderacion]')) { abrirModeracion(); return; } // (v5)
        const item = e.target.closest('[data-chat]');
        if (item) abrirChat(Number(item.dataset.chat));
    });
    // (v5) también el botón "volver" del chat de moderación
    document.querySelectorAll('.chat-volver').forEach(b => b.addEventListener('click', () => {
        document.getElementById('chat-page').classList.remove('viendo-chat');
    }));

    document.getElementById('btn-cancelar-trueque').addEventListener('click', () => confirmarAccionChat('cancelar'));
    document.getElementById('btn-concretar-trueque').addEventListener('click', () => confirmarAccionChat('concretar'));
    document.getElementById('btn-finalizar-trueque').addEventListener('click', () => document.getElementById('dialogo-finalizar').showModal());
    document.getElementById('btn-calificar').addEventListener('click', abrirDialogoCalificar);
    document.getElementById('btn-reportar').addEventListener('click', abrirDialogoReportar);

    document.querySelectorAll('[data-cerrar-dialogo]').forEach(btn => {
        btn.addEventListener('click', () => btn.closest('dialog').close());
    });
    document.getElementById('btn-confirmar-finalizar').addEventListener('click', finalizarTruequeChat);
    document.getElementById('btn-confirmar-accion').addEventListener('click', ejecutarAccionChat);
    document.getElementById('form-calificar').addEventListener('submit', enviarCalificacion);
    document.getElementById('form-reportar').addEventListener('submit', enviarReporte);
    document.getElementById('calificar-estrellas').addEventListener('change', actualizarTextoEstrellas);

    await cargarListaChats();
    const id = Number(new URLSearchParams(location.search).get('propuesta'));
    if (id) {
        abrirChat(id);
    } else if (new URLSearchParams(location.search).get('moderacion')) { // (v5)
        abrirModeracion();
    } else if (estadoChat.chats.length && window.matchMedia('(min-width: 861px)').matches) {
        abrirChat(estadoChat.chats[0].id);
    } else if (estadoChat.hayModeracion && window.matchMedia('(min-width: 861px)').matches) {
        abrirModeracion();
    }

    // Revisa mensajes nuevos cada 5 segundos
    estadoChat.temporizador = setInterval(refrescarChat, 5000);
}

async function cargarListaChats() {
    let data;
    try {
        ({ data } = await llamarApi('api.php?action=mis_chats'));
    } catch (e) {
        return;
    }
    if (data.status !== 'success') return;
    estadoChat.chats = data.chats;
    /* -- Nuevo ------------------------------------- */
    // (v5) Conversación fija "Moderación de Troqly" (solo lectura) arriba de la lista
    const mod = data.moderacion || { total: 0, nuevas: 0 };
    estadoChat.hayModeracion = mod.total > 0;
    mostrarAvisoMensajes(data.mensajes_nuevos + mod.nuevas);
    const itemModeracion = mod.total ? `
            <li>
                <button type="button" class="chat-item chat-item-moderacion${estadoChat.moderacion ? ' is-active' : ''}${mod.nuevas ? ' tiene-nuevos' : ''}" data-moderacion="1">
                    <span class="chat-item-foto chat-item-escudo" aria-hidden="true">🛡</span>
                    <span class="chat-item-texto">
                        <span class="chat-item-fila">
                            <strong>Moderación de Troqly</strong>
                            <span class="badge badge-rechazado">${mod.advertencias}/${mod.limite}</span>
                        </span>
                        <span class="chat-item-articulo">No responder · solo lectura</span>
                        <span class="chat-item-ultimo">${escapeHtml(mod.ultimo_titulo || '')}</span>
                    </span>
                    ${mod.nuevas ? `<span class="contador">${mod.nuevas}</span>` : ''}
                </button>
            </li>` : '';
    /* -- Fin nuevo --------------------------------- */
    const lista = document.getElementById('lista-chats');
    if (!data.chats.length && !mod.total) {
        lista.innerHTML = '<li class="lista-vacia">Aún no tienes conversaciones. Presiona "Me interesa" en un artículo del <a href="index.html" class="link-subrayado">inicio</a> para empezar un trueque.</li>';
        return;
    }
    lista.innerHTML = itemModeracion + data.chats.map(c => { // (v5) + itemModeracion
        const foto = c.imagen_suya
            ? `<img src="${escapeHtml(c.imagen_suya)}" alt="" class="chat-item-foto" />`
            : `<span class="chat-item-foto chat-item-inicial">${escapeHtml((c.otro_usuario || '?').charAt(0).toUpperCase())}</span>`;
        const ultimo = c.ultimo_mensaje ? (c.ultimo_es_sistema ? `<em>${escapeHtml(c.ultimo_mensaje)}</em>` : escapeHtml(c.ultimo_mensaje)) : '';
        return `
            <li>
                <button type="button" class="chat-item${c.id === estadoChat.actual ? ' is-active' : ''}${c.sin_leer ? ' tiene-nuevos' : ''}" data-chat="${c.id}">
                    ${foto}
                    <span class="chat-item-texto">
                        <span class="chat-item-fila">
                            <strong>${escapeHtml(c.otro_usuario)}</strong>
                            <span class="badge badge-propuesta-${escapeHtml(c.estado)}">${ETIQUETAS_PROPUESTA[c.estado] || ''}</span>
                        </span>
                        <span class="chat-item-articulo">${escapeHtml(c.articulo_suyo)} ⇄ ${escapeHtml(c.articulo_mio)}</span>
                        <span class="chat-item-ultimo">${ultimo}</span>
                    </span>
                    ${c.sin_leer ? `<span class="contador">${c.sin_leer}</span>` : ''}
                </button>
            </li>`;
    }).join('');
}

async function abrirChat(id) {
    estadoChat.moderacion = false; // (v5)
    document.getElementById('chat-moderacion').classList.add('is-hidden');
    estadoChat.actual = id;
    estadoChat.ultimoId = 0;
    estadoChat.ultimoEstado = null;
    history.replaceState(null, '', `chat.html?propuesta=${id}`);
    document.getElementById('chat-page').classList.add('viendo-chat');
    document.querySelectorAll('.chat-item').forEach(b => b.classList.toggle('is-active', Number(b.dataset.chat) === id));
    await cargarChat(true);
    cargarListaChats();   // ya se leyeron: actualiza contadores
}

async function cargarChat(forzar = false) {
    const id = estadoChat.actual;
    if (!id) return;
    let codigo, data;
    try {
        ({ codigo, data } = await llamarApi(`api.php?action=chat&propuesta=${id}`));
    } catch (e) {
        return;
    }
    if (codigo === 401) return;
    if (data.status !== 'success') {
        document.getElementById('chat-vacio').textContent = data.mensaje || 'No se pudo abrir la conversación';
        document.getElementById('chat-vacio').classList.remove('is-hidden');
        document.getElementById('chat-contenido').classList.add('is-hidden');
        return;
    }
    const c = data.chat;
    const ultimoId = c.mensajes.length ? c.mensajes[c.mensajes.length - 1].id : 0;
    if (!forzar && ultimoId === estadoChat.ultimoId && c.estado === estadoChat.ultimoEstado) return;
    estadoChat.ultimoId = ultimoId;
    estadoChat.ultimoEstado = c.estado;
    estadoChat.datos = c;
    pintarChat(c);
}

async function refrescarChat() {
    if (document.hidden) return;
    if (estadoChat.moderacion) { // (v5)
        await cargarModeracion(false);
        cargarListaChats();
        return;
    }
    await cargarChat(false);
    cargarListaChats();
}

function fotoArticuloChat(art, conVisor = false) { // (v10) + conVisor
    if (art.imagen && conVisor) {
        return `<button type="button" class="visor-disparador"${atributosVisor([art.imagen], 0, art.titulo)} aria-label="Ver la foto de ${escapeHtml(art.titulo)}"><img src="${escapeHtml(art.imagen)}" alt="" /></button>`;
    }
    return art.imagen
        ? `<img src="${escapeHtml(art.imagen)}" alt="" />`
        : `<span>${escapeHtml(art.titulo.charAt(0).toUpperCase())}</span>`;
}

function pintarChat(c) {
    document.getElementById('chat-moderacion').classList.add('is-hidden'); // (v5)
    document.getElementById('chat-vacio').classList.add('is-hidden');
    document.getElementById('chat-contenido').classList.remove('is-hidden');

    document.getElementById('chat-articulo-suyo').innerHTML =
        `<span class="chat-foto">${fotoArticuloChat(c.articulo_suyo, true)}</span><span><small>${c.soy === 'solicitante' ? 'Te interesa' : 'Te ofrecen'}</small><strong>${escapeHtml(c.articulo_suyo.titulo)}</strong></span>`;
    document.getElementById('chat-articulo-mio').innerHTML =
        `<span class="chat-foto">${fotoArticuloChat(c.articulo_mio, true)}</span><span><small>${c.soy === 'solicitante' ? 'Tú ofreces' : 'Tu artículo'}</small><strong>${escapeHtml(c.articulo_mio.titulo)}</strong></span>`;

    const cal = c.otro_usuario.calificacion;
    document.getElementById('chat-otro').textContent = c.otro_usuario.nombre;
    document.getElementById('chat-otro-cal').textContent = cal && cal.total ? `★ ${cal.promedio} (${cal.total})` : 'Sin reseñas';
    const badge = document.getElementById('chat-estado');
    badge.className = `badge badge-propuesta-${c.estado}`;
    badge.textContent = ETIQUETAS_PROPUESTA[c.estado] || c.estado;

    const aviso = document.getElementById('chat-aviso');
    aviso.textContent = c.aviso || '';
    aviso.classList.toggle('is-hidden', !c.aviso);

    const contacto = document.getElementById('chat-contacto');
    if (c.contacto) {
        const tel = c.contacto.telefono ? ` · Tel. ${c.contacto.telefono}` : '';
        contacto.textContent = `Contacto de ${c.otro_usuario.nombre}: ${c.contacto.email}${tel}`;
    }
    contacto.classList.toggle('is-hidden', !c.contacto);

    // Mensajes: se mantiene el scroll abajo si ya estaba abajo
    const caja = document.getElementById('chat-mensajes');
    const estabaAbajo = caja.scrollHeight - caja.scrollTop - caja.clientHeight < 80;
    caja.innerHTML = c.mensajes.map(m => {
        if (m.tipo === 'sistema') {
            return `<div class="mensaje mensaje-sistema"><span>${escapeHtml(m.texto)}</span><time>${formatearFecha(m.fecha)}</time></div>`;
        }
        return `
            <div class="mensaje ${m.mio ? 'mensaje-mio' : 'mensaje-otro'}">
                ${m.mio ? '' : `<span class="mensaje-autor">${escapeHtml(m.autor || 'Usuario')}</span>`}
                <p>${escapeHtml(m.texto)}</p>
                <time>${formatearFecha(m.fecha)}</time>
            </div>`;
    }).join('') || '<p class="chat-sin-mensajes">Aún no hay mensajes. ¡Saluda!</p>';
    if (estabaAbajo || caja.dataset.chat !== String(c.id)) caja.scrollTop = caja.scrollHeight;
    caja.dataset.chat = String(c.id);

    // Botones del trueque
    const btnCancelar = document.getElementById('btn-cancelar-trueque');
    const btnConcretar = document.getElementById('btn-concretar-trueque');
    const btnFinalizar = document.getElementById('btn-finalizar-trueque');
    const btnCalificar = document.getElementById('btn-calificar');
    const abierto = ['pendiente', 'aceptada'].includes(c.estado);

    btnCancelar.classList.toggle('is-hidden', !c.puedo_cancelar);
    btnConcretar.classList.toggle('is-hidden', !abierto);
    btnFinalizar.classList.toggle('is-hidden', !abierto);

    if (c.estado === 'aceptada') {
        btnConcretar.disabled = true;
        btnConcretar.textContent = 'Concretado ✓';
        btnConcretar.title = 'El trueque ya está en proceso';
    } else {
        btnConcretar.textContent = 'Concretar trueque';
        btnConcretar.disabled = !c.puedo_concretar;
        btnConcretar.title = c.puedo_concretar ? '' : (c.soy === 'solicitante'
            ? `Solo ${c.otro_usuario.nombre} (dueño del artículo) puede concretar el trueque`
            : 'Uno de los artículos está en otro trueque');
    }
    btnFinalizar.disabled = !c.puedo_finalizar;
    btnFinalizar.title = c.puedo_finalizar ? '' : 'Se habilita cuando el trueque se concreta';
    btnCalificar.classList.toggle('is-hidden', !(c.estado === 'completada' && !c.ya_califique));

    const texto = document.getElementById('chat-texto');
    const enviar = document.querySelector('#form-mensaje button');
    texto.disabled = !c.puedo_escribir;
    enviar.disabled = !c.puedo_escribir;
    texto.placeholder = c.puedo_escribir ? 'Escribe un mensaje… (Enter para enviar)' : 'Este trueque se cerró; ya no se pueden enviar mensajes.';
}

async function enviarMensajeChat(e) {
    e.preventDefault();
    const texto = document.getElementById('chat-texto');
    const valor = texto.value.trim();
    if (!valor || !estadoChat.actual) return;
    texto.disabled = true;
    try {
        const { data } = await enviarJson('api.php?action=enviar_mensaje', 'POST', { propuesta_id: estadoChat.actual, texto: valor });
        if (data.status === 'success') {
            texto.value = '';
            await cargarChat(true);
            const caja = document.getElementById('chat-mensajes');
            caja.scrollTop = caja.scrollHeight;
            cargarListaChats();
        } else {
            mostrarToast(data.mensaje || 'No se pudo enviar el mensaje', 'error');
        }
    } catch (err) {
        mostrarToast('Error al conectar con el servidor', 'error');
    }
    texto.disabled = !estadoChat.datos?.puedo_escribir;
    texto.focus();
}

// Confirmación para cancelar o concretar (con un diálogo, no con confirm())
function confirmarAccionChat(accion) {
    const c = estadoChat.datos;
    if (!c) return;
    const dialogo = document.getElementById('dialogo-confirmar');
    const titulo = document.getElementById('confirmar-titulo');
    const texto = document.getElementById('confirmar-texto');
    const boton = document.getElementById('btn-confirmar-accion');
    dialogo.dataset.accion = accion;
    if (accion === 'concretar') {
        titulo.textContent = '¿Concretar el trueque?';
        texto.textContent = `Los dos artículos quedarán "en proceso". Las demás personas interesadas verán un aviso de que el artículo ya está en trueque. Después podrán finalizarlo cuando hagan el intercambio.`;
        boton.textContent = 'Sí, concretar';
        boton.className = 'btn btn-primary btn-sm';
    } else {
        titulo.textContent = '¿Cancelar el trueque?';
        texto.textContent = c.estado === 'aceptada'
            ? 'El trueque en proceso se cancelará y los dos artículos volverán a estar disponibles.'
            : (c.soy === 'solicitante' ? 'Se retirará tu propuesta.' : 'Se rechazará esta propuesta.');
        boton.textContent = 'Sí, cancelar';
        boton.className = 'btn btn-danger btn-sm';
    }
    dialogo.showModal();
}

async function ejecutarAccionChat() {
    const dialogo = document.getElementById('dialogo-confirmar');
    const accion = dialogo.dataset.accion;
    dialogo.close();
    const url = accion === 'concretar'
        ? 'api.php?action=concretar_trueque'
        : 'api.php?action=cancelar_trueque';
    const cuerpo = accion === 'concretar' ? { id: estadoChat.actual, decision: 'aceptar' } : { id: estadoChat.actual };
    try {
        const { data } = await enviarJson(url, 'PUT', cuerpo);
        mostrarToast(data.mensaje || (data.status === 'success' ? 'Listo' : 'No se pudo completar'), data.status === 'success' ? 'ok' : 'error');
    } catch (err) {
        mostrarToast('Error al conectar con el servidor', 'error');
    }
    await cargarChat(true);
    cargarListaChats();
}

async function finalizarTruequeChat() {
    document.getElementById('dialogo-finalizar').close();
    try {
        const { data } = await enviarJson('api.php?action=finalizar_trueque', 'PUT', { id: estadoChat.actual });
        if (data.status !== 'success') {
            mostrarToast(data.mensaje || 'No se pudo finalizar', 'error');
            return;
        }
        mostrarToast(data.mensaje);
        await cargarChat(true);
        cargarListaChats();
        abrirDialogoCalificar();   // pantalla de satisfacción
    } catch (err) {
        mostrarToast('Error al conectar con el servidor', 'error');
    }
}

function abrirDialogoCalificar() {
    const c = estadoChat.datos;
    if (!c || c.ya_califique) return;
    document.getElementById('form-calificar').reset();
    document.getElementById('calificar-a').textContent = c.otro_usuario.nombre;
    actualizarTextoEstrellas();
    document.getElementById('dialogo-calificar').showModal();
}

const TEXTO_ESTRELLAS = { 1: 'Muy mala', 2: 'Mala', 3: 'Regular', 4: 'Buena', 5: '¡Excelente!' };
function actualizarTextoEstrellas() {
    const elegida = document.querySelector('input[name="estrellas"]:checked');
    document.getElementById('estrellas-texto').textContent = elegida ? TEXTO_ESTRELLAS[elegida.value] : 'Elige de 1 a 5 estrellas';
}

async function enviarCalificacion(e) {
    e.preventDefault();
    const elegida = document.querySelector('input[name="estrellas"]:checked');
    if (!elegida) {
        mostrarToast('Elige cuántas estrellas das', 'error');
        return;
    }
    try {
        const { data } = await enviarJson('api.php?action=calificar', 'POST', {
            propuesta_id: estadoChat.actual,
            estrellas: Number(elegida.value),
            comentario: document.getElementById('calificar-comentario').value
        });
        mostrarToast(data.mensaje || 'Listo', data.status === 'success' ? 'ok' : 'error');
        if (data.status === 'success') {
            document.getElementById('dialogo-calificar').close();
            cargarChat(true);
        }
    } catch (err) {
        mostrarToast('Error al conectar con el servidor', 'error');
    }
}

let motivosReporteCache = null;
async function abrirDialogoReportar() {
    const c = estadoChat.datos;
    if (!c) return;
    if (!motivosReporteCache) {
        try {
            const { data } = await llamarApi('api.php?action=motivos_reporte');
            motivosReporteCache = data.motivos || {};
        } catch (e) {
            motivosReporteCache = {};
        }
    }
    document.getElementById('form-reportar').reset();
    document.getElementById('reportar-a').textContent = c.otro_usuario.nombre;
    document.getElementById('reportar-motivos').innerHTML = Object.entries(motivosReporteCache).map(([clave, texto]) => `
        <label class="opcion-radio">
            <input type="radio" name="motivo" value="${escapeHtml(clave)}" required />
            <span>${escapeHtml(texto)}</span>
        </label>`).join('');
    document.getElementById('dialogo-reportar').showModal();
}

async function enviarReporte(e) {
    e.preventDefault();
    const motivo = document.querySelector('input[name="motivo"]:checked');
    if (!motivo) return;
    try {
        const { data } = await enviarJson('api.php?action=reportar', 'POST', {
            propuesta_id: estadoChat.actual,
            motivo: motivo.value,
            descripcion: document.getElementById('reportar-descripcion').value
        });
        mostrarToast(data.mensaje || 'Listo', data.status === 'success' ? 'ok' : 'error');
        if (data.status === 'success') document.getElementById('dialogo-reportar').close();
    } catch (err) {
        mostrarToast('Error al conectar con el servidor', 'error');
    }
}
/* -- Fin nuevo --------------------------------- */

/* -- Nuevo ------------------------------------- */
// (v4) Botón rápido de rol en la tabla de usuarios: solo usuario <-> moderador
function botonRolUsuario(u) {
    const id = Number(u.id);
    if (u.rol === 'admin') return '<span class="rol-fijo">Administrador</span>';
    if (u.rol === 'moderador') {
        return `<button type="button" onclick="cambiarRolUsuario(${id}, 'user')" class="btn btn-outline btn-sm">Quitar moderador</button>`;
    }
    return `<button type="button" onclick="cambiarRolUsuario(${id}, 'moderador')" class="btn btn-outline btn-sm">Hacer moderador</button>`;
}
/* -- Fin nuevo --------------------------------- */

/* -- Nuevo ------------------------------------- */
// ==========================================
// v5: MENÚ DE CELULAR, ADVERTENCIAS Y CHAT DE MODERACIÓN
// ==========================================

// ---------- Menú hamburguesa (≤ 860 px) ----------
function inicializarMenuMovil() {
    const navbar = document.querySelector('.navbar');
    if (!navbar || navbar.querySelector('.nav-toggle')) return;

    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'nav-toggle';
    boton.setAttribute('aria-expanded', 'false');
    boton.setAttribute('aria-label', 'Abrir menú');
    boton.innerHTML = '<span class="nav-toggle-barras" aria-hidden="true"></span>';
    navbar.querySelector('.logo').after(boton);

    const cerrar = () => {
        navbar.classList.remove('menu-abierto');
        boton.setAttribute('aria-expanded', 'false');
        boton.setAttribute('aria-label', 'Abrir menú');
    };
    boton.addEventListener('click', (e) => {
        e.stopPropagation();
        const abierto = navbar.classList.toggle('menu-abierto');
        boton.setAttribute('aria-expanded', abierto ? 'true' : 'false');
        boton.setAttribute('aria-label', abierto ? 'Cerrar menú' : 'Abrir menú');
    });
    // Cerrar al elegir una opción, al tocar fuera, con Escape o al pasar a pantalla grande
    navbar.addEventListener('click', (e) => { if (e.target.closest('.nav-links a, .nav-actions a')) cerrar(); });
    document.addEventListener('click', (e) => { if (!navbar.contains(e.target)) cerrar(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar(); });
    window.matchMedia('(min-width: 861px)').addEventListener('change', (m) => { if (m.matches) cerrar(); });

    // Punto naranja en el botón si hay avisos dentro del menú
    new MutationObserver(() => {
        boton.classList.toggle('tiene-avisos', !!navbar.querySelector('.burbuja-aviso'));
    }).observe(navbar, { childList: true, subtree: true });
}

// ---------- Panel: usuarios y reportes ----------
let reportesAdmin = {};
let limiteAdvertencias = 3;

function htmlRolUsuario(u) {
    const rol = { admin: 'admin', moderador: 'moderador', user: 'user' }[u.rol] || escapeHtml(u.rol);
    let html = `<span class="badge">${rol}</span>`;
    if (Number(u.baneado)) html += ' <span class="badge badge-rechazado">Expulsado</span>';
    else if (Number(u.advertencias)) html += ` <span class="badge badge-pendiente" title="Advertencias">⚠ ${Number(u.advertencias)}/${limiteAdvertencias}</span>`;
    return html;
}

function htmlAdvertenciasReportado(r, limite) {
    if (Number(r.reportado_baneado)) return '<span class="badge badge-rechazado">Expulsado</span>';
    const n = Number(r.reportado_advertencias) || 0;
    return `<span class="badge ${n ? 'badge-pendiente' : 'badge-aprobado'}">⚠ ${n}/${limite || 3} advertencias</span>`;
}

function htmlAccionesReporte(r) {
    const id = Number(r.id);
    const botones = [];
    const puedeAdvertir = r.reportado && !Number(r.reportado_baneado) && !Number(r.advertencia_enviada) && r.reportado_rol !== 'admin'
        && !(r.reportado_rol === 'moderador' && sesionActual?.rol !== 'admin');
    if (Number(r.advertencia_enviada)) botones.push('<span class="badge badge-rechazado">Advertencia enviada</span>');
    else if (puedeAdvertir) botones.push(`<button type="button" class="btn btn-danger btn-sm" data-accion="advertir" data-id="${id}">Enviar advertencia</button>`);
    if (r.estado === 'pendiente') botones.push(`<button type="button" class="btn btn-outline btn-sm" data-accion="revisar-reporte" data-id="${id}">Marcar revisado</button>`);
    return botones.length ? `<div class="acciones-tabla">${botones.join('')}</div>` : '—';
}

function abrirDialogoAdvertencia(idReporte) {
    const r = reportesAdmin[idReporte];
    const dialogo = document.getElementById('dialogo-advertencia');
    if (!r || !dialogo) return;
    const actuales = Number(r.reportado_advertencias) || 0;
    const siguiente = actuales + 1;
    document.getElementById('advertencia-id').value = r.id;
    document.getElementById('advertencia-usuario').textContent = r.reportado;
    document.getElementById('advertencia-conteo').textContent =
        `${r.reportado} lleva ${actuales} de ${limiteAdvertencias} advertencias. Esta será la ${siguiente}.ª.`;
    const final = siguiente >= limiteAdvertencias;
    document.getElementById('advertencia-final').classList.toggle('is-hidden', !final);
    document.getElementById('btn-enviar-advertencia').textContent = final ? 'Enviar y expulsar' : 'Enviar advertencia';
    document.getElementById('advertencia-mensaje').value =
        `Hola ${r.reportado}. Recibimos un reporte sobre tu comportamiento en un trueque (${r.motivo_texto.toLowerCase()}). ` +
        `Te pedimos respetar las reglas de la comunidad y cumplir con lo que acuerdas con otros usuarios.`;
    dialogo.showModal();
}

async function enviarAdvertencia(e) {
    e.preventDefault();
    const boton = document.getElementById('btn-enviar-advertencia');
    boton.disabled = true;
    try {
        const { data } = await enviarJson('api.php?action=advertir_usuario', 'PUT', {
            reporte_id: Number(document.getElementById('advertencia-id').value),
            mensaje: document.getElementById('advertencia-mensaje').value
        });
        alert(data.mensaje || (data.status === 'success' ? 'Listo' : 'No se pudo enviar'));
        if (data.status === 'success') {
            document.getElementById('dialogo-advertencia').close();
            cargarReportesAdmin();
            if (document.getElementById('tabla-usuarios-body')) cargarUsuariosAdmin();
        }
    } catch (err) {
        alert('Error al conectar con el servidor');
    }
    boton.disabled = false;
}

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('form-advertencia')?.addEventListener('submit', enviarAdvertencia);
});

// ---------- Chat de moderación (no-reply) ----------
async function abrirModeracion() {
    estadoChat.moderacion = true;
    estadoChat.actual = null;
    history.replaceState(null, '', 'chat.html?moderacion=1');
    document.getElementById('chat-page').classList.add('viendo-chat');
    document.querySelectorAll('.chat-item').forEach(b => b.classList.toggle('is-active', b.hasAttribute('data-moderacion')));
    document.getElementById('chat-vacio').classList.add('is-hidden');
    document.getElementById('chat-contenido').classList.add('is-hidden');
    document.getElementById('chat-moderacion').classList.remove('is-hidden');
    await cargarModeracion(true);
    cargarListaChats();
}

async function cargarModeracion(forzar) {
    let data;
    try {
        ({ data } = await llamarApi('api.php?action=mis_notificaciones'));
    } catch (e) {
        return;
    }
    if (data.status !== 'success') return;
    const ultimo = data.notificaciones.length ? data.notificaciones[data.notificaciones.length - 1].id : 0;
    if (!forzar && ultimo === estadoChat.ultimoModeracion) return;
    estadoChat.ultimoModeracion = ultimo;

    document.getElementById('moderacion-conteo').textContent = `${data.advertencias}/${data.limite} advertencias`;
    const caja = document.getElementById('moderacion-mensajes');
    caja.innerHTML = data.notificaciones.map(n => `
        <article class="aviso-moderacion${n.nueva ? ' is-nuevo' : ''}">
            <h3>${escapeHtml(n.titulo)}</h3>
            <p>${escapeHtml(n.texto)}</p>
            <time>${formatearFecha(n.fecha)}</time>
        </article>`).join('') || '<p class="chat-sin-mensajes">No tienes avisos de moderación.</p>';
    caja.scrollTop = caja.scrollHeight;
    cargarSanciones(); // (v6) lista de advertencias con su botón "Apelar"
}
/* -- Fin nuevo --------------------------------- */

/* -- Nuevo ------------------------------------- */
// ==========================================
// v6: NOTIFICACIONES EMERGENTES (TOASTS) EN COLA
// ==========================================
// - Cada página con sesión pregunta cada 8 s por eventos nuevos (api.php?action=eventos&desde=ID).
// - Los eventos entran a una cola FIFO: se muestra UNO a la vez, 15 s cada uno, y el siguiente
//   sale cuando el anterior termina o se cierra con la X. Nunca se encima uno con otro.
// - El tiempo se pausa con el cursor encima, con el foco del teclado dentro o con la pestaña oculta.
// - El último id visto se guarda por usuario en localStorage para no repetir avisos al cambiar de página.
const DURACION_AVISO_MS = 15000;
const INTERVALO_EVENTOS_MS = 8000;
const CATEGORIAS_AVISO = {
    propuesta:  { icono: '🔄', etiqueta: 'Propuesta' },
    mensaje:    { icono: '💬', etiqueta: 'Mensaje' },
    trueque:    { icono: '🤝', etiqueta: 'Trueque' },
    articulo:   { icono: '📦', etiqueta: 'Tu artículo' },
    revision:   { icono: '🕑', etiqueta: 'Revisión pendiente' },
    reporte:    { icono: '🚩', etiqueta: 'Reporte' },
    moderacion: { icono: '⚠️', etiqueta: 'Moderación' },
    apelacion:  { icono: '⚖️', etiqueta: 'Apelación' }
};
const avisos = { cola: [], actual: null, ultimo: null, clave: null, temporizador: null, buscando: false, vistos: new Set() };

function iniciarAvisosEmergentes(usuario) {
    if (avisos.temporizador || !usuario) return;
    avisos.clave = `troqly_ultimo_evento_${Number(usuario.id)}`;
    buscarEventosNuevos();
    avisos.temporizador = setInterval(buscarEventosNuevos, INTERVALO_EVENTOS_MS);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) buscarEventosNuevos();
    });
}

function leerUltimoEvento() {
    try {
        const valor = localStorage.getItem(avisos.clave);
        return valor === null || valor === '' ? null : Number(valor);
    } catch (e) {
        return null;
    }
}

function guardarUltimoEvento(valor) {
    try { localStorage.setItem(avisos.clave, String(valor)); } catch (e) { /* sin almacenamiento: solo en memoria */ }
}

async function buscarEventosNuevos() {
    if (avisos.buscando) return;
    avisos.buscando = true;
    try {
        // Otra pestaña pudo haber mostrado ya algunos eventos: se toma el id más alto
        const guardado = leerUltimoEvento();
        if (guardado !== null && (avisos.ultimo === null || guardado > avisos.ultimo)) avisos.ultimo = guardado;

        const desde = avisos.ultimo === null ? '' : avisos.ultimo;
        const { codigo, data } = await llamarApi(`api.php?action=eventos&desde=${desde}`);
        if (codigo === 401) { // la sesión se cerró (o la cuenta fue expulsada)
            clearInterval(avisos.temporizador);
            return;
        }
        if (data.status !== 'success') return;

        data.eventos.forEach(ev => {
            if (avisos.vistos.has(ev.id) || avisoSobraEnEstaPagina(ev)) return;
            avisos.vistos.add(ev.id);
            encolarAviso(ev);
        });
        avisos.ultimo = Math.max(avisos.ultimo ?? 0, Number(data.ultimo) || 0);
        guardarUltimoEvento(avisos.ultimo);
        if (data.eventos.length) refrescarDespuesDeEventos(data.eventos);
    } catch (e) {
        // sin conexión: se intenta otra vez en el siguiente ciclo
    } finally {
        avisos.buscando = false;
    }
}

// Si ya estás viendo esa conversación, el chat se actualiza solo: no hace falta el aviso
function avisoSobraEnEstaPagina(ev) {
    if (!document.getElementById('chat-page') || document.hidden) return false;
    if (estadoChat.actual && ev.url === `chat.html?propuesta=${estadoChat.actual}`) return true;
    return Boolean(estadoChat.moderacion && ev.url.startsWith('chat.html?moderacion'));
}

// Solo se aceptan rutas internas tipo "pagina.html?x=1" (nunca javascript: ni otros dominios)
function urlAvisoSegura(url) {
    return /^[a-z]+\.html(\?[\w=&%-]*)?$/i.test(url || '') ? url : '';
}

function contenedorAvisos() {
    let caja = document.getElementById('avisos-emergentes');
    if (!caja) {
        caja = document.createElement('div');
        caja.id = 'avisos-emergentes';
        caja.className = 'avisos-emergentes';
        caja.setAttribute('aria-live', 'polite');
        document.body.appendChild(caja);
    }
    return caja;
}

function encolarAviso(ev) {
    avisos.cola.push(ev);
    if (!avisos.actual) mostrarSiguienteAviso();
    else actualizarContadorCola();
}

function actualizarContadorCola() {
    const span = avisos.actual?.el.querySelector('.aviso-cola');
    if (!span) return;
    const n = avisos.cola.length;
    span.textContent = n ? ` · ${n} más en espera` : '';
}

function mostrarSiguienteAviso() {
    const ev = avisos.cola.shift();
    if (!ev) return;
    const categoria = CATEGORIAS_AVISO[ev.tipo] || { icono: '🔔', etiqueta: 'Aviso' };
    const tipo = CATEGORIAS_AVISO[ev.tipo] ? ev.tipo : 'general';
    const url = urlAvisoSegura(ev.url);

    const el = document.createElement('div');
    /* -- Nuevo ------------------------------------- */
    // (v9) antes "aviso-${tipo}": chocaba con .aviso-revision y .aviso-moderacion, que ya existían para otras cajas
    el.className = `aviso-emergente aviso-tipo-${tipo}`;
    /* -- Fin nuevo --------------------------------- */
    el.setAttribute('role', 'status');
    el.innerHTML = `
        <span class="aviso-icono" aria-hidden="true">${categoria.icono}</span>
        <div class="aviso-cuerpo">
            <p class="aviso-categoria">${categoria.etiqueta}<span class="aviso-cola"></span></p>
            <p class="aviso-texto">${escapeHtml(ev.mensaje)}</p>
            ${url ? `<a class="btn btn-primary btn-sm aviso-accion" href="${escapeHtml(url)}">${escapeHtml(ev.accion || 'Ver')}</a>` : ''}
        </div>
        <button type="button" class="aviso-cerrar" aria-label="Cerrar notificación">&times;</button>
        <span class="aviso-barra" aria-hidden="true"><span></span></span>`;

    const aviso = { el, restante: DURACION_AVISO_MS, ultimoFrame: null, pausado: false, cerrando: false };
    avisos.actual = aviso;
    contenedorAvisos().appendChild(el);
    actualizarContadorCola();

    el.querySelector('.aviso-cerrar').addEventListener('click', () => cerrarAviso(aviso));
    el.querySelector('.aviso-accion')?.addEventListener('click', (e) => {
        /* -- Nuevo ------------------------------------- */
        // (v10) Con el visor de fotos abierto: se cierra (y se quita su paso del historial) y luego se navega
        if (visor.el) {
            e.preventDefault();
            cerrarAviso(aviso);
            cerrarVisor().then(() => { if (!manejarAccionEnEstaPagina(url)) location.assign(url); });
            return;
        }
        /* -- Fin nuevo --------------------------------- */
        if (manejarAccionEnEstaPagina(url)) e.preventDefault();
        cerrarAviso(aviso);
    });
    // Pausa: cursor encima o foco dentro (teclado)
    const pausar = () => { aviso.pausado = true; el.classList.add('is-pausado'); };
    const reanudar = () => {
        if (el.matches(':hover') || el.contains(document.activeElement)) return;
        aviso.pausado = false;
        el.classList.remove('is-pausado');
    };
    el.addEventListener('mouseenter', pausar);
    el.addEventListener('mouseleave', reanudar);
    el.addEventListener('focusin', pausar);
    el.addEventListener('focusout', () => setTimeout(reanudar, 0));

    // Doble requestAnimationFrame: el navegador pinta primero el estado oculto y luego anima la bajada
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-visible')));
    requestAnimationFrame(t => avanzarTemporizadorAviso(aviso, t));
}

// La barra de abajo se vacía según el tiempo que queda. Se mide con requestAnimationFrame,
// que además se detiene solo cuando la pestaña está oculta (el aviso no "se gasta" sin verse).
function avanzarTemporizadorAviso(aviso, tiempo) {
    if (aviso.cerrando) return;
    if (aviso.ultimoFrame !== null && !aviso.pausado && !document.hidden) {
        aviso.restante -= Math.min(tiempo - aviso.ultimoFrame, 100); // máx. 100 ms por cuadro (al volver a la pestaña)
    }
    aviso.ultimoFrame = tiempo;
    const barra = aviso.el.querySelector('.aviso-barra span');
    if (barra) barra.style.transform = `scaleX(${Math.max(aviso.restante, 0) / DURACION_AVISO_MS})`;
    if (aviso.restante <= 0) {
        cerrarAviso(aviso);
        return;
    }
    requestAnimationFrame(t => avanzarTemporizadorAviso(aviso, t));
}

function cerrarAviso(aviso) {
    if (aviso.cerrando) return;
    aviso.cerrando = true;
    aviso.el.classList.remove('is-visible'); // se oculta hacia arriba (transición CSS)
    // setTimeout y no "transitionend": con "reducir movimiento" no hay transición
    setTimeout(() => {
        aviso.el.remove();
        if (avisos.actual === aviso) avisos.actual = null;
        setTimeout(mostrarSiguienteAviso, 200);
    }, 350);
}

// Si el botón lleva a la página donde ya estás, se cambia la vista sin recargar
function manejarAccionEnEstaPagina(url) {
    if (!url) return false;
    const destino = new URL(url, location.href);
    const pagina = destino.pathname.split('/').pop();
    const actual = location.pathname.split('/').pop() || 'index.html';
    if (pagina !== actual) return false;
    const p = destino.searchParams;

    if (pagina === 'admin.html') {
        const pestana = p.get('tab');
        if (!pestana || !document.querySelector(`.tab-btn[data-tab="${pestana}"]`)) return false;
        history.replaceState(null, '', url);
        mostrarPestanaAdmin(pestana);
        if (pestana === 'articulos') {
            articuloDestacado = Number(p.get('articulo')) || 0; // (v7)
            const filtro = document.getElementById('filtro-articulos');
            if (filtro) filtro.value = 'pendiente';
            cargarArticulosAdmin();
        } else if (pestana === 'reportes') {
            reporteDestacado = Number(p.get('reporte')) || 0;
            const filtro = document.getElementById('filtro-reportes');
            if (filtro) filtro.value = 'pendiente';
            cargarReportesAdmin();
        } else if (pestana === 'apelaciones') {
            apelacionDestacada = Number(p.get('apelacion')) || 0;
            const filtro = document.getElementById('filtro-apelaciones');
            if (filtro) filtro.value = 'pendiente';
            cargarApelacionesAdmin();
        }
        return true;
    }
    if (pagina === 'chat.html' && document.getElementById('chat-page')) {
        if (p.get('propuesta')) { abrirChat(Number(p.get('propuesta'))); return true; }
        if (p.get('moderacion')) { abrirModeracion(); return true; }
    }
    return false;
}

// Con eventos nuevos: burbujas del menú al día y, en el panel, listas recargadas
async function refrescarDespuesDeEventos(eventos) {
    try {
        const { data } = await llamarApi('api.php?action=check_session');
        if (data.status === 'success') {
            mostrarAvisoPropuestas(data.usuario.propuestas_nuevas || 0);
            mostrarAvisoMensajes((data.usuario.mensajes_nuevos || 0) + (data.usuario.notificaciones_nuevas || 0));
        }
    } catch (e) { /* no pasa nada: se actualiza en la siguiente página */ }
    if (!document.querySelector('.admin-table')) return;
    const tipos = new Set(eventos.map(e => e.tipo));
    if (tipos.has('revision')) cargarArticulosAdmin();
    if (tipos.has('reporte') || tipos.has('apelacion')) cargarReportesAdmin();
    if (tipos.has('apelacion')) cargarApelacionesAdmin();
}

// ==========================================
// v6: APELACIONES
// ==========================================
let reporteDestacado = Number(new URLSearchParams(location.search).get('reporte')) || 0;
let apelacionDestacada = Number(new URLSearchParams(location.search).get('apelacion')) || 0;
let apelacionesAdmin = {};

function pestanaDesdeUrl() {
    const pestana = new URLSearchParams(location.search).get('tab');
    return pestana && document.querySelector(`.tab-btn[data-tab="${pestana}"]`) ? pestana : null;
}

const ESTADOS_REPORTE = {
    pendiente: ['badge-pendiente', 'Pendiente'],
    revisado: ['badge-aprobado', 'Revisado'],
    en_apelacion: ['badge-apelacion', 'En apelación'],
    apelacion_aceptada: ['badge-propuesta-cancelada', 'Apelación aceptada · reporte deshecho'],
    apelacion_rechazada: ['badge-rechazado', 'Apelación rechazada · se mantiene']
};

function htmlEstadoReporte(r) {
    const [clase, texto] = ESTADOS_REPORTE[r.estado] || ['badge', r.estado];
    let html = `<span class="badge ${clase}">${escapeHtml(texto)}</span>`;
    if (r.estado !== 'pendiente' && r.revisor) html += `<br><small>${escapeHtml(r.revisor)} · ${formatearFecha(r.fecha_revision)}</small>`;
    if (r.estado === 'en_apelacion') html += `<br><a href="admin.html?tab=apelaciones" class="link-subrayado" data-ir-apelaciones>Ver apelación</a>`;
    return html;
}

// ---------- Mis advertencias (chat de moderación y login de cuenta expulsada) ----------
async function cargarSanciones() {
    const lista = document.getElementById('lista-sanciones');
    if (!lista) return;
    let data;
    try {
        ({ data } = await llamarApi('api.php?action=mis_sanciones'));
    } catch (e) {
        return;
    }
    if (data.status !== 'success') return;
    pintarSanciones(data);
}

function pintarSanciones(data) {
    const lista = document.getElementById('lista-sanciones');
    const contenedor = document.getElementById('moderacion-sanciones');
    if (contenedor) contenedor.classList.toggle('is-hidden', !data.sanciones.length);
    const resumen = document.getElementById('sanciones-resumen');
    if (resumen) resumen.textContent = `(${data.vigentes} de ${data.limite} vigentes)`;
    sancionesActuales = {};
    data.sanciones.forEach(s => { sancionesActuales[s.id] = s; });

    lista.innerHTML = data.sanciones.map((s, i) => {
        let estado;
        if (s.anulada) estado = '<span class="badge badge-aprobado">Anulada · apelación aceptada</span>';
        else if (s.apelacion_estado === 'pendiente') estado = '<span class="badge badge-apelacion">En apelación</span>';
        else if (s.apelacion_estado === 'rechazada') estado = '<span class="badge badge-rechazado">Apelación rechazada</span>';
        else estado = '<span class="badge badge-pendiente">Vigente</span>';
        const boton = s.puede_apelar
            ? `<button type="button" class="btn btn-outline btn-sm" data-apelar="${Number(s.id)}">Apelar</button>`
            : '';
        const respuesta = s.respuesta ? `<p class="sancion-respuesta"><strong>Respuesta:</strong> ${escapeHtml(s.respuesta)}</p>` : '';
        return `
            <li class="sancion${s.anulada ? ' is-anulada' : ''}">
                <div class="sancion-info">
                    <strong>Advertencia ${data.sanciones.length - i}</strong> · ${escapeHtml(s.motivo_texto)}
                    <small>${formatearFecha(s.fecha)}</small>
                    ${respuesta}
                </div>
                <div class="sancion-acciones">${estado}${boton}</div>
            </li>`;
    }).join('') || '<li class="sancion">No tienes advertencias.</li>';
}

let sancionesActuales = {};

function abrirDialogoApelar(idAdvertencia) {
    const s = sancionesActuales[idAdvertencia];
    const dialogo = document.getElementById('dialogo-apelar');
    if (!s || !dialogo) return;
    document.getElementById('form-apelar').reset();
    document.getElementById('apelar-id').value = s.id;
    document.getElementById('apelar-detalle').textContent =
        `Advertencia del ${formatearFecha(s.fecha, false)} · Motivo del reporte: ${s.motivo_texto}.`;
    document.getElementById('apelar-mensaje-original').textContent = s.mensaje || '';
    actualizarContadorApelacion();
    dialogo.showModal();
}

function actualizarContadorApelacion() {
    const texto = document.getElementById('apelar-justificacion');
    const contador = document.getElementById('apelar-contador');
    if (texto && contador) contador.textContent = `${texto.value.trim().length} / 1500 (mínimo 20)`;
}

async function enviarApelacion(e) {
    e.preventDefault();
    const form = e.target;
    const boton = form.querySelector('button[type="submit"]');
    const archivo = document.getElementById('apelar-evidencia').files[0];
    if (archivo && archivo.size > 5 * 1024 * 1024) {
        alert('La evidencia no puede pasar de 5 MB');
        return;
    }
    const datos = new FormData();
    datos.append('advertencia_id', document.getElementById('apelar-id').value);
    datos.append('justificacion', document.getElementById('apelar-justificacion').value);
    if (archivo) datos.append('evidencia', archivo);

    boton.disabled = true;
    try {
        const { data } = await llamarApi('api.php?action=apelar', { method: 'POST', body: datos });
        alert(data.mensaje || (data.status === 'success' ? 'Apelación enviada' : 'No se pudo enviar la apelación'));
        if (data.status === 'success') {
            document.getElementById('dialogo-apelar').close();
            cargarSanciones();
        }
    } catch (err) {
        alert('Error al conectar con el servidor');
    }
    boton.disabled = false;
}

// Login con cuenta expulsada: en vez del formulario se muestran sus advertencias para apelar
function mostrarApelacionExpulsion(mensaje) {
    const panel = document.getElementById('apelacion-expulsion');
    if (!panel) {
        alert(mensaje);
        return;
    }
    document.getElementById('form-login').classList.add('is-hidden');
    document.getElementById('apelacion-expulsion-texto').textContent = mensaje;
    panel.classList.remove('is-hidden');
    cargarSanciones();
}

// ---------- Panel: pestaña "Apelaciones" ----------
function inicializarApelacionesAdmin() {
    const lista = document.getElementById('lista-apelaciones');
    if (!lista) return;
    document.getElementById('filtro-apelaciones')?.addEventListener('change', () => { apelacionDestacada = 0; cargarApelacionesAdmin(); });
    document.getElementById('btn-refrescar-apelaciones')?.addEventListener('click', cargarApelacionesAdmin);
    lista.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-resolver]');
        if (btn) abrirDialogoResolver(Number(btn.dataset.id), btn.dataset.resolver);
    });
    document.getElementById('form-resolver-apelacion')?.addEventListener('submit', enviarResolucionApelacion);
    // "Ver apelación" en la tabla de reportes
    document.getElementById('tabla-reportes-body')?.addEventListener('click', (e) => {
        if (!e.target.closest('[data-ir-apelaciones]')) return;
        e.preventDefault();
        mostrarPestanaAdmin('apelaciones');
    });
    cargarApelacionesAdmin();
}

async function cargarApelacionesAdmin() {
    const lista = document.getElementById('lista-apelaciones');
    if (!lista) return;
    const filtro = document.getElementById('filtro-apelaciones')?.value || 'pendiente';
    let data;
    try {
        ({ data } = await llamarApi(`api.php?action=apelaciones&estado=${encodeURIComponent(filtro)}`));
    } catch (e) {
        return;
    }
    if (data.status !== 'success') {
        lista.innerHTML = `<p class="tabla-vacia">${escapeHtml(data.mensaje || 'Error al cargar apelaciones')}</p>`;
        return;
    }
    const contador = document.getElementById('contador-apelaciones');
    if (contador) {
        contador.textContent = data.pendientes;
        contador.classList.toggle('is-hidden', !data.pendientes);
    }
    apelacionesAdmin = {};
    data.apelaciones.forEach(a => { apelacionesAdmin[a.id] = a; });
    lista.innerHTML = data.apelaciones.map(a => tarjetaApelacion(a, data.limite)).join('')
        || `<p class="tabla-vacia">${filtro === 'pendiente' ? 'No hay apelaciones pendientes.' : 'No hay apelaciones en esta vista.'}</p>`;
    const destacada = lista.querySelector('.is-destacada');
    if (destacada && !document.getElementById('tab-apelaciones').classList.contains('is-hidden')) {
        destacada.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

// Evidencia: solo rutas que el servidor genera (uploads/apelaciones/<32 hex>.ext)
// (v8) o imagen.php?f=<32 hex> cuando la imagen está guardada en la base (Render)
function urlEvidenciaSegura(ruta) {
    /* -- Nuevo ------------------------------------- */
    if (/^imagen\.php\?f=[a-f0-9]{32}$/.test(ruta || '')) return ruta;
    /* -- Fin nuevo --------------------------------- */
    return /^uploads\/apelaciones\/[a-f0-9]{32}\.(jpg|png|webp|gif)$/.test(ruta || '') ? ruta : '';
}

function tarjetaApelacion(a, limite) {
    const id = Number(a.id);
    const claseEstado = { pendiente: 'badge-apelacion', aceptada: 'badge-aprobado', rechazada: 'badge-rechazado' }[a.estado] || 'badge';
    const evidencia = urlEvidenciaSegura(a.evidencia);
    const trueque = a.sol_titulo ? `${escapeHtml(a.ofr_titulo)} ⇄ ${escapeHtml(a.sol_titulo)}` : '<em>Trueque eliminado</em>';
    const afectadoEstado = Number(a.afectado_baneado)
        ? '<span class="badge badge-rechazado">Expulsado</span>'
        : `<span class="badge badge-pendiente">⚠ ${Number(a.afectado_advertencias)}/${limite || 3} vigentes</span>`;

    let pie;
    if (a.estado !== 'pendiente') {
        pie = `<p class="apelacion-auditoria">🧾 Resuelta por <strong>${escapeHtml(a.resolutor || 'cuenta eliminada')}</strong>${a.resolutor_rol ? ` (${escapeHtml(a.resolutor_rol)})` : ''} el ${formatearFecha(a.fecha_resolucion)}</p>`
            + (a.respuesta ? `<p class="apelacion-respuesta"><strong>Comentario:</strong> ${escapeHtml(a.respuesta)}</p>` : '');
    } else if (a.puede_resolver) {
        pie = `<div class="acciones-tabla">
                   <button type="button" class="btn btn-primary btn-sm" data-resolver="aceptar" data-id="${id}">Deshacer reporte (aprobar apelación)</button>
                   <button type="button" class="btn btn-danger btn-sm" data-resolver="rechazar" data-id="${id}">Mantener reporte (rechazar apelación)</button>
               </div>`;
    } else {
        pie = '<p class="apelacion-auditoria">Solo un administrador puede resolver esta apelación.</p>';
    }

    return `
        <article class="apelacion-card${id === apelacionDestacada ? ' is-destacada' : ''}" data-apelacion="${id}">
            <header class="apelacion-cabecera">
                <div>
                    <h3>Apelación de ${escapeHtml(a.afectado)}</h3>
                    <small>${escapeHtml(a.afectado_email)} · ${escapeHtml(a.afectado_rol)} · enviada el ${formatearFecha(a.fecha)}</small>
                </div>
                <div class="apelacion-estados">${afectadoEstado} <span class="badge ${claseEstado}">${escapeHtml(a.estado_texto)}</span></div>
            </header>
            <div class="apelacion-grid">
                <section>
                    <h4>1. Reporte original</h4>
                    <dl>
                        <dt>Reportado por</dt><dd>${a.reportante ? `${escapeHtml(a.reportante)} <small>${escapeHtml(a.reportante_email)}</small>` : '<em>Reporte eliminado</em>'}</dd>
                        <dt>Usuario afectado</dt><dd>${escapeHtml(a.afectado)}</dd>
                        <dt>Fecha</dt><dd>${a.reporte_fecha ? formatearFecha(a.reporte_fecha) : '—'}</dd>
                        <dt>Motivo</dt><dd><strong>${escapeHtml(a.motivo_texto)}</strong></dd>
                        <dt>Pruebas / descripción</dt><dd class="celda-descripcion">${a.reporte_descripcion ? escapeHtml(a.reporte_descripcion) : '<em>Sin descripción</em>'}</dd>
                        <dt>Trueque</dt><dd>${trueque}</dd>
                    </dl>
                </section>
                <section>
                    <h4>2. Sanción aplicada</h4>
                    <dl>
                        <dt>Emitida por</dt><dd>${escapeHtml(a.advertencia_emisor || 'cuenta eliminada')}</dd>
                        <dt>Fecha</dt><dd>${formatearFecha(a.advertencia_fecha)}</dd>
                        <dt>Mensaje enviado</dt><dd class="celda-descripcion">${escapeHtml(a.advertencia_mensaje)}</dd>
                    </dl>
                    ${Number(a.advertencia_anulada) ? '<span class="badge badge-aprobado">Advertencia anulada</span>' : ''}
                </section>
                <section class="apelacion-argumento">
                    <h4>3. Argumento de la apelación</h4>
                    <p class="celda-descripcion">${escapeHtml(a.justificacion)}</p>
                    ${evidencia ? `<a href="${evidencia}" target="_blank" rel="noopener" class="apelacion-evidencia"${atributosVisor([evidencia], 0, 'Evidencia de la apelación')}><img src="${evidencia}" alt="Evidencia adjunta" loading="lazy"><span>Ver evidencia</span></a>` : '<p><small>Sin evidencia adjunta.</small></p>'}
                </section>
            </div>
            <footer class="apelacion-pie">${pie}</footer>
        </article>`;
}

function abrirDialogoResolver(id, decision) {
    const a = apelacionesAdmin[id];
    const dialogo = document.getElementById('dialogo-resolver-apelacion');
    if (!a || !dialogo) return;
    const aceptar = decision === 'aceptar';
    document.getElementById('resolver-id').value = id;
    document.getElementById('resolver-decision').value = decision;
    document.getElementById('resolver-titulo').textContent = aceptar ? 'Deshacer reporte' : 'Mantener reporte';
    document.getElementById('resolver-explicacion').textContent = aceptar
        ? `La advertencia de ${a.afectado} se anula y deja de contar.` + (Number(a.afectado_baneado) ? ' Si con eso baja de 3, su cuenta vuelve a estar activa y su correo se desbloquea.' : '') + ' El caso queda como «Resuelto - Apelación aceptada».'
        : `La advertencia de ${a.afectado} se mantiene y la apelación se cierra como «Resuelto - Apelación rechazada».`;
    document.getElementById('resolver-respuesta').value = '';
    const boton = document.getElementById('btn-confirmar-resolver');
    boton.textContent = aceptar ? 'Aprobar apelación' : 'Rechazar apelación';
    boton.className = `btn btn-sm ${aceptar ? 'btn-primary' : 'btn-danger'}`;
    dialogo.showModal();
}

async function enviarResolucionApelacion(e) {
    e.preventDefault();
    const boton = document.getElementById('btn-confirmar-resolver');
    boton.disabled = true;
    try {
        const { data } = await enviarJson('api.php?action=resolver_apelacion', 'PUT', {
            id: Number(document.getElementById('resolver-id').value),
            decision: document.getElementById('resolver-decision').value,
            respuesta: document.getElementById('resolver-respuesta').value
        });
        alert(data.mensaje || (data.status === 'success' ? 'Listo' : 'No se pudo resolver'));
        if (data.status === 'success') {
            document.getElementById('dialogo-resolver-apelacion').close();
            cargarApelacionesAdmin();
            cargarReportesAdmin();
            if (document.getElementById('tabla-usuarios-body')) cargarUsuariosAdmin();
        }
    } catch (err) {
        alert('Error al conectar con el servidor');
    }
    boton.disabled = false;
}

document.addEventListener('DOMContentLoaded', () => {
    // Diálogo de apelación (chat.html y formulario.html)
    document.getElementById('form-apelar')?.addEventListener('submit', enviarApelacion);
    document.getElementById('apelar-justificacion')?.addEventListener('input', actualizarContadorApelacion);
    document.getElementById('lista-sanciones')?.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-apelar]');
        if (btn) abrirDialogoApelar(Number(btn.dataset.apelar));
    });
    document.getElementById('btn-volver-login')?.addEventListener('click', () => {
        document.getElementById('apelacion-expulsion').classList.add('is-hidden');
        document.getElementById('form-login').classList.remove('is-hidden');
    });
    // formulario.html no tiene el listener genérico de "Cancelar" en diálogos
    document.querySelectorAll('#dialogo-apelar [data-cerrar-dialogo]').forEach(btn => {
        if (!document.getElementById('chat-page')) btn.addEventListener('click', () => btn.closest('dialog').close());
    });
});
/* -- Fin nuevo --------------------------------- */

/* -- Nuevo ------------------------------------- */
// ==========================================
// v7: EL DUEÑO EDITA SU ARTÍCULO → VUELVE A REVISIÓN (y el staff recibe notificación)
// ==========================================
let misArticulos = {};
let articuloDestacado = Number(new URLSearchParams(location.search).get('articulo')) || 0;

function inicializarEditarMiArticulo() {
    document.getElementById('lista-mis-articulos')?.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-editar-articulo]');
        if (btn) abrirDialogoEditarMiArticulo(Number(btn.dataset.editarArticulo));
    });
    document.getElementById('form-editar-mi-articulo')?.addEventListener('submit', guardarMiArticulo);
    document.querySelectorAll('#dialogo-editar-mi-articulo [data-cerrar-dialogo]').forEach(btn => {
        btn.addEventListener('click', () => btn.closest('dialog').close());
    });
    inicializarFotosEdicion(); // (v10)
}

async function abrirDialogoEditarMiArticulo(id) {
    const a = misArticulos[id];
    const dialogo = document.getElementById('dialogo-editar-mi-articulo');
    if (!a || !dialogo) return;
    document.getElementById('mi-art-id').value = a.id;
    document.getElementById('mi-art-titulo').value = a.titulo;
    document.getElementById('mi-art-descripcion').value = a.descripcion;
    await cargarCategorias(document.getElementById('mi-art-categoria'), a.categoria);
    document.getElementById('mi-art-aviso').classList.toggle('is-hidden', a.estado_revision !== 'aprobado');
    cargarFotosEdicion(a); // (v10)
    dialogo.showModal();
}

async function guardarMiArticulo(e) {
    e.preventDefault();
    const boton = e.target.querySelector('button[type="submit"]');
    boton.disabled = true;
    try {
        /* -- Nuevo ------------------------------------- */
        // (v10) Ahora va como FormData (POST) para incluir las fotos: el orden final y las nuevas
        const datos = new FormData();
        datos.append('id', document.getElementById('mi-art-id').value);
        datos.append('titulo', document.getElementById('mi-art-titulo').value);
        datos.append('categoria', document.getElementById('mi-art-categoria').value);
        datos.append('descripcion', document.getElementById('mi-art-descripcion').value);
        let k = 0;
        const orden = fotosEdicion.map(f => {
            if (f.tipo === 'actual') return { tipo: 'actual', ruta: f.ruta };
            datos.append('imagenes_nuevas[]', f.file);
            return { tipo: 'nueva', indice: k++ };
        });
        datos.append('orden', JSON.stringify(orden));
        const { data } = await llamarApi('api.php?action=editar_mi_articulo', { method: 'POST', body: datos });
        /* -- Fin nuevo --------------------------------- */
        if (data.status === 'success') {
            document.getElementById('dialogo-editar-mi-articulo').close();
            mostrarToast(data.mensaje);
            cargarPerfil();
        } else {
            alert(data.mensaje || 'No se pudo guardar');
        }
    } catch (err) {
        alert('Error al conectar con el servidor');
    }
    boton.disabled = false;
}
/* -- Fin nuevo --------------------------------- */

/* -- Nuevo ------------------------------------- */
// ==========================================
// (v9) PANEL ADMIN: PROBAR NOTIFICACIONES
// Usa la misma cola que las notificaciones reales (encolarAviso), pero no toca la base:
// solo se ven en este navegador.
// ==========================================
const MUESTRAS_AVISO = {
    propuesta:  { mensaje: 'Ana López te propuso cambiar su "Calculadora científica" por tu "Libro de Cálculo".', accion: 'Ver propuesta', url: 'perfil.html' },
    mensaje:    { mensaje: 'Carlos Ruiz te escribió: "¿Nos vemos mañana en la biblioteca?"', accion: 'Abrir chat', url: 'chat.html' },
    trueque:    { mensaje: 'Ana López marcó el trueque como completado. ¡No olvides calificarla!', accion: 'Calificar', url: 'perfil.html' },
    articulo:   { mensaje: 'Tu artículo "Mochila Jansport" fue aprobado y ya aparece en el inicio.', accion: 'Ver artículos', url: 'index.html' },
    revision:   { mensaje: 'Hay un artículo nuevo esperando revisión: "Audífonos Sony".', accion: 'Revisar', url: 'admin.html?tab=articulos' },
    reporte:    { mensaje: 'Un usuario reportó el artículo "Tenis Nike" por contenido engañoso.', accion: 'Ver reportes', url: 'admin.html?tab=reportes' },
    moderacion: { mensaje: 'Recibiste una advertencia de moderación por lenguaje inapropiado en el chat.', accion: 'Ver detalle', url: 'chat.html' },
    apelacion:  { mensaje: 'Carlos Ruiz apeló la baja de su artículo "Guitarra acústica".', accion: 'Ver apelaciones', url: 'admin.html?tab=apelaciones' }
};
const MAX_AVISOS_PRUEBA = 10; // por tipo

function inicializarPruebasAvisos() {
    const form = document.getElementById('form-pruebas-avisos');
    const lista = document.getElementById('pruebas-lista-tipos');
    if (!form || !lista) return;

    lista.innerHTML = Object.entries(CATEGORIAS_AVISO).map(([tipo, cat]) => `
        <div class="campo-check pruebas-tipo aviso-tipo-${tipo}">
            <input type="checkbox" id="prueba-tipo-${tipo}" value="${tipo}" checked />
            <label for="prueba-tipo-${tipo}"><span aria-hidden="true">${cat.icono}</span> ${escapeHtml(cat.etiqueta)}</label>
        </div>`).join('');

    const todos = document.getElementById('prueba-todos');
    const casillas = () => [...lista.querySelectorAll('input[type="checkbox"]')];
    const cantidad = document.getElementById('prueba-cantidad');

    const actualizarResumen = () => {
        const marcadas = casillas().filter(c => c.checked).length;
        todos.checked = marcadas === casillas().length;
        todos.indeterminate = marcadas > 0 && !todos.checked;
        const n = Math.min(Math.max(parseInt(cantidad.value, 10) || 0, 0), MAX_AVISOS_PRUEBA);
        const total = marcadas * n;
        document.getElementById('pruebas-resumen').textContent = total
            ? `Se van a lanzar ${total} ${total === 1 ? 'notificación' : 'notificaciones'} (${marcadas} ${marcadas === 1 ? 'tipo' : 'tipos'} × ${n}). Salen una por una; cada una dura ${DURACION_AVISO_MS / 1000} s o hasta que la cierres.`
            : 'Elige al menos un tipo y una cantidad.';
    };

    todos.addEventListener('change', () => {
        casillas().forEach(c => { c.checked = todos.checked; });
        actualizarResumen();
    });
    lista.addEventListener('change', actualizarResumen);
    cantidad.addEventListener('input', actualizarResumen);
    actualizarResumen();

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const tipos = casillas().filter(c => c.checked).map(c => c.value);
        const n = parseInt(cantidad.value, 10);
        if (!tipos.length || !(n >= 1 && n <= MAX_AVISOS_PRUEBA)) {
            document.getElementById('pruebas-resumen').textContent = `Elige al menos un tipo y una cantidad entre 1 y ${MAX_AVISOS_PRUEBA}.`;
            return;
        }
        const conAccion = document.getElementById('prueba-accion').checked;
        const lote = [];
        tipos.forEach(tipo => {
            for (let i = 1; i <= n; i++) {
                const muestra = MUESTRAS_AVISO[tipo] || { mensaje: 'Notificación de prueba.' };
                lote.push({
                    tipo,
                    mensaje: n > 1 ? `${muestra.mensaje} (prueba ${i} de ${n})` : muestra.mensaje,
                    accion: conAccion ? muestra.accion : null,
                    url: conAccion ? muestra.url : null
                });
            }
        });
        if (document.getElementById('prueba-mezclar').checked) {
            for (let i = lote.length - 1; i > 0; i--) { // Fisher-Yates
                const j = Math.floor(Math.random() * (i + 1));
                [lote[i], lote[j]] = [lote[j], lote[i]];
            }
        }
        lote.forEach(encolarAviso);
    });

    document.getElementById('btn-vaciar-avisos').addEventListener('click', () => {
        avisos.cola.length = 0;
        if (avisos.actual) cerrarAviso(avisos.actual);
    });
}
/* -- Fin nuevo --------------------------------- */

/* -- Nuevo ------------------------------------- */
// ==========================================
// (v10) EDITAR MI ARTÍCULO: SUS FOTOS (máximo 5; la primera es la principal)
// ==========================================
let fotosEdicion = [];   // { tipo: 'actual', ruta } | { tipo: 'nueva', file, url }

function inicializarFotosEdicion() {
    const caja = document.getElementById('mi-art-fotos');
    const input = document.getElementById('mi-art-fotos-input');
    if (!caja || !input) return;
    fuentesVisor.edicion = () => fotosEdicion.map(f => f.tipo === 'actual' ? f.ruta : f.url);

    caja.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-foto-accion]');
        if (!btn) return;
        const i = Number(btn.dataset.indice);
        if (btn.dataset.fotoAccion === 'agregar') { input.click(); return; }
        if (btn.dataset.fotoAccion === 'quitar') {
            const [quitada] = fotosEdicion.splice(i, 1);
            if (quitada?.url) URL.revokeObjectURL(quitada.url);
        }
        if (btn.dataset.fotoAccion === 'principal') {
            const [elegida] = fotosEdicion.splice(i, 1);
            fotosEdicion.unshift(elegida);
        }
        errorFotosEdicion('');
        pintarFotosEdicion();
    });

    input.addEventListener('change', () => {
        const errores = [];
        let sinLugar = 0;
        let usados = fotosEdicion.reduce((suma, f) => suma + (f.file ? f.file.size : 0), 0);
        for (const file of input.files) {
            if (!TIPOS_IMAGEN.includes(file.type)) { errores.push(`"${file.name}" no es una imagen válida.`); continue; }
            if (fotosEdicion.length >= MAX_IMAGENES_ARTICULO) { sinLugar++; continue; }
            if (usados + file.size > LIMITE_IMAGENES_BYTES) { errores.push(`"${file.name}" no cabe: las fotos nuevas pueden sumar máximo 10 MB.`); continue; }
            usados += file.size;
            fotosEdicion.push({ tipo: 'nueva', file, url: URL.createObjectURL(file) });
        }
        if (sinLugar) errores.push(`${sinLugar === 1 ? 'Una foto no se agregó' : `${sinLugar} fotos no se agregaron`}: máximo ${MAX_IMAGENES_ARTICULO} por artículo.`);
        input.value = '';
        errorFotosEdicion(errores.join(' '));
        pintarFotosEdicion();
    });

    // Al cerrar el diálogo se liberan las vistas previas de las fotos nuevas
    document.getElementById('dialogo-editar-mi-articulo')?.addEventListener('close', () => {
        fotosEdicion.forEach(f => { if (f.url) URL.revokeObjectURL(f.url); });
        fotosEdicion = [];
    });
}

function cargarFotosEdicion(articulo) {
    fotosEdicion.forEach(f => { if (f.url) URL.revokeObjectURL(f.url); });
    fotosEdicion = fotosDeArticulo(articulo).map(ruta => ({ tipo: 'actual', ruta }));
    errorFotosEdicion(fotosEdicion.length > MAX_IMAGENES_ARTICULO
        ? `Este artículo tiene ${fotosEdicion.length} fotos; quita ${fotosEdicion.length - MAX_IMAGENES_ARTICULO} para poder guardar (máximo ${MAX_IMAGENES_ARTICULO}).` : '');
    pintarFotosEdicion();
}

function errorFotosEdicion(texto) {
    const caja = document.getElementById('mi-art-fotos-error');
    if (!caja) return;
    caja.textContent = texto;
    caja.classList.toggle('is-hidden', !texto);
}

function pintarFotosEdicion() {
    const caja = document.getElementById('mi-art-fotos');
    if (!caja) return;
    const n = fotosEdicion.length;
    caja.innerHTML = fotosEdicion.map((f, i) => {
        const src = f.tipo === 'actual' ? f.ruta : f.url;
        return `
        <figure class="foto-editor${i === 0 ? ' is-principal' : ''}">
            <button type="button" class="visor-disparador" data-visor="edicion" data-visor-indice="${i}" aria-label="Ver la foto ${i + 1} en grande"><img src="${escapeHtml(src)}" alt="Foto ${i + 1}${i === 0 ? ' (principal)' : ''}" /></button>
            ${i === 0 ? '<span class="foto-editor-etiqueta">Principal</span>'
                      : `<button type="button" class="foto-editor-principal" data-foto-accion="principal" data-indice="${i}">Hacer principal</button>`}
            ${f.tipo === 'nueva' ? '<span class="foto-editor-nueva">Nueva</span>' : ''}
            <button type="button" class="miniatura-quitar" data-foto-accion="quitar" data-indice="${i}" aria-label="Quitar la foto ${i + 1}">×</button>
        </figure>`;
    }).join('') + `
        <button type="button" class="imagen-agregar" data-foto-accion="agregar" ${n >= MAX_IMAGENES_ARTICULO ? 'disabled' : ''}>
            <span class="imagen-icono" aria-hidden="true">+</span><span>Agregar</span>
        </button>`;
    const cuenta = document.getElementById('mi-art-fotos-cuenta');
    if (cuenta) {
        cuenta.textContent = `${n} de ${MAX_IMAGENES_ARTICULO}`;
        cuenta.classList.toggle('is-excedido', n > MAX_IMAGENES_ARTICULO);
    }
    const guardar = document.querySelector('#form-editar-mi-articulo button[type="submit"]');
    if (guardar) guardar.disabled = n > MAX_IMAGENES_ARTICULO;
}
/* -- Fin nuevo --------------------------------- */

/* -- Nuevo ------------------------------------- */
// ==========================================
// (v10) VISOR DE FOTOS (lightbox)
// - Cualquier elemento con data-visor lo abre: data-visor='["ruta1","ruta2"]' o el nombre de una
//   fuente registrada en fuentesVisor (las vistas previas que todavía no se suben).
// - Fondo oscuro, flechas, teclado (← → Esc), deslizar con el dedo y puntos abajo (sin miniaturas).
// - Se cierra y se quita del DOM con: X, clic fuera de la foto, Escape, botón/gesto "Atrás"
//   (popstate), ir a otra página o sección. Al recargar siempre empieza cerrado (no se guarda nada).
// ==========================================
const fuentesVisor = {
    publicar: () => [imagenesArticulo.principal, ...imagenesArticulo.secundarias].filter(Boolean).map(img => img.url)
};
const visor = { el: null, fotos: [], indice: 0, conHistorial: false, focoPrevio: null, dialogo: null, esperandoAtras: null, arrastre: null, ignorarClic: false };

// Solo rutas de fotos de Troqly o vistas previas locales (blob:)
function urlFotoSegura(url) {
    return typeof url === 'string' && (
        /^uploads\/(articulos|apelaciones)\/[a-f0-9]{32}\.(jpg|png|webp|gif)$/.test(url) ||
        /^imagen\.php\?f=[a-f0-9]{32}$/.test(url) ||
        url.startsWith('blob:' + location.origin + '/'));
}

function fotosDeArticulo(a) {
    const lista = Array.isArray(a.imagenes) && a.imagenes.length ? a.imagenes : (a.imagen ? [a.imagen] : []);
    return lista.filter(urlFotoSegura);
}

function atributosVisor(fotos, indice, titulo) {
    return ` data-visor="${escapeHtml(JSON.stringify(fotos))}" data-visor-indice="${Number(indice) || 0}" data-visor-titulo="${escapeHtml(titulo || '')}"`;
}

document.addEventListener('click', (e) => {
    const disparador = e.target.closest('[data-visor]');
    if (!disparador || disparador.closest('.visor')) return;
    const valor = disparador.dataset.visor;
    let fotos = [];
    try {
        fotos = valor.startsWith('[') ? JSON.parse(valor) : (fuentesVisor[valor] ? fuentesVisor[valor]() : []);
    } catch (err) { fotos = []; }
    if (!fotos.length) return;
    e.preventDefault();
    abrirVisor(fotos, Number(disparador.dataset.visorIndice) || 0, disparador.dataset.visorTitulo || '');
});

function abrirVisor(fotos, indice = 0, titulo = '') {
    fotos = (fotos || []).filter(urlFotoSegura);
    if (!fotos.length) return;
    if (visor.el) desmontarVisor();

    const el = document.createElement('div');
    el.className = 'visor' + (fotos.length === 1 ? ' visor-una' : '');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', titulo ? `Fotos de ${titulo}` : 'Fotos');
    el.innerHTML = `
        <div class="visor-pista">${fotos.map(() => '<div class="visor-foto"><img alt="" draggable="false" decoding="async" /></div>').join('')}</div>
        <button type="button" class="visor-cerrar" aria-label="Cerrar">&times;</button>
        <button type="button" class="visor-flecha visor-anterior" aria-label="Foto anterior">&#8249;</button>
        <button type="button" class="visor-flecha visor-siguiente" aria-label="Foto siguiente">&#8250;</button>
        <div class="visor-puntos" aria-hidden="true">${fotos.map(() => '<span></span>').join('')}</div>
        <p class="visor-estado sr-only" aria-live="polite"></p>`;
    // src y alt con propiedades (no dentro del HTML): nada de la ruta se interpreta como código
    el.querySelectorAll('.visor-foto img').forEach((img, i) => {
        img.src = fotos[i];
        img.alt = `${titulo || 'Foto'} · foto ${i + 1} de ${fotos.length}`;
    });

    visor.el = el;
    visor.fotos = fotos;
    visor.focoPrevio = document.activeElement;
    // Si hay un <dialog> modal abierto, el visor va DENTRO de él para quedar encima (capa superior)
    visor.dialogo = [...document.querySelectorAll('dialog[open]')].pop() || null;
    (visor.dialogo || document.body).appendChild(el);
    if (visor.dialogo) {
        visor.dialogo.addEventListener('close', alCerrarDialogoDelVisor);
        visor.dialogo.addEventListener('cancel', bloquearCancelDelDialogo);
    }
    document.documentElement.classList.add('visor-abierto');

    el.addEventListener('click', clicEnVisor);
    const pista = el.querySelector('.visor-pista');
    pista.addEventListener('pointerdown', inicioArrastreVisor);
    pista.addEventListener('pointermove', movimientoArrastreVisor);
    pista.addEventListener('pointerup', finArrastreVisor);
    pista.addEventListener('pointercancel', finArrastreVisor);

    // Un paso en el historial: "Atrás" (botón o gesto) cierra el visor en vez de salir de la página
    history.pushState({ troqlyVisor: true }, '', location.href);
    visor.conHistorial = true;

    irAFotoVisor(indice, false);
    requestAnimationFrame(() => el.classList.add('is-visible'));
    el.querySelector('.visor-cerrar').focus({ preventScroll: true });
}

function irAFotoVisor(i, animar = true) {
    if (!visor.el) return;
    const n = visor.fotos.length;
    visor.indice = Math.max(0, Math.min(n - 1, Number(i) || 0));
    const pista = visor.el.querySelector('.visor-pista');
    pista.classList.toggle('sin-animacion', !animar);
    pista.style.transform = `translateX(${-visor.indice * 100}%)`;
    visor.el.querySelectorAll('.visor-puntos span').forEach((p, k) => p.classList.toggle('is-activo', k === visor.indice));
    const anterior = visor.el.querySelector('.visor-anterior');
    const siguiente = visor.el.querySelector('.visor-siguiente');
    anterior.hidden = visor.indice === 0;
    siguiente.hidden = visor.indice === n - 1;
    if (document.activeElement?.hidden) (anterior.hidden ? siguiente : anterior).focus({ preventScroll: true });
    if (document.activeElement?.hidden) visor.el.querySelector('.visor-cerrar').focus({ preventScroll: true });
    visor.el.querySelector('.visor-estado').textContent = n > 1 ? `Foto ${visor.indice + 1} de ${n}` : '';
}

function clicEnVisor(e) {
    if (visor.ignorarClic) { visor.ignorarClic = false; return; } // fue un arrastre, no un clic
    if (e.target.closest('.visor-cerrar')) { cerrarVisor(); return; }
    if (e.target.closest('.visor-anterior')) { irAFotoVisor(visor.indice - 1); return; }
    if (e.target.closest('.visor-siguiente')) { irAFotoVisor(visor.indice + 1); return; }
    if (e.target.tagName === 'IMG') return; // tocar la foto no cierra
    cerrarVisor();                          // tocar el fondo oscuro sí
}

// ---- Deslizar (dedo o mouse) ----
function inicioArrastreVisor(e) {
    if (e.button !== 0 || visor.fotos.length < 2) return;
    visor.arrastre = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), dx: 0, horizontal: null };
}

function movimientoArrastreVisor(e) {
    const a = visor.arrastre;
    if (!a || e.pointerId !== a.id) return;
    const dx = e.clientX - a.x;
    const dy = e.clientY - a.y;
    if (a.horizontal === null) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        a.horizontal = Math.abs(dx) > Math.abs(dy);
        if (!a.horizontal) { visor.arrastre = null; return; }
        // La captura se pide hasta que de verdad es un arrastre: un toque simple sigue siendo clic
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.classList.add('sin-animacion');
    }
    const alBorde = (dx > 0 && visor.indice === 0) || (dx < 0 && visor.indice === visor.fotos.length - 1);
    a.dx = alBorde ? dx * 0.35 : dx; // resistencia en la primera y la última
    e.currentTarget.style.transform = `translateX(calc(${-visor.indice * 100}% + ${a.dx}px))`;
}

function finArrastreVisor(e) {
    const a = visor.arrastre;
    if (!a || e.pointerId !== a.id) return;
    visor.arrastre = null;
    if (!a.horizontal) return;
    visor.ignorarClic = true;
    setTimeout(() => { visor.ignorarClic = false; }, 0);
    const ancho = e.currentTarget.clientWidth || window.innerWidth;
    const rapido = Math.abs(a.dx) / Math.max(1, performance.now() - a.t) > 0.45;
    let destino = visor.indice;
    if (e.type !== 'pointercancel' && (Math.abs(a.dx) > ancho * 0.18 || (rapido && Math.abs(a.dx) > 20))) {
        destino += a.dx < 0 ? 1 : -1;
    }
    irAFotoVisor(destino, true);
}

// ---- Teclado: Escape, flechas y Tab dentro del visor ----
document.addEventListener('keydown', (e) => {
    if (!visor.el) return;
    if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation(); // que no cierre también el diálogo de abajo
        cerrarVisor();
    } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        irAFotoVisor(visor.indice - 1);
    } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        irAFotoVisor(visor.indice + 1);
    } else if (e.key === 'Tab') {
        const botones = [...visor.el.querySelectorAll('button')].filter(b => !b.hidden);
        const i = botones.indexOf(document.activeElement);
        e.preventDefault();
        const siguiente = e.shiftKey ? (i <= 0 ? botones.length - 1 : i - 1) : (i + 1) % botones.length;
        botones[siguiente]?.focus();
    }
}, true);

function bloquearCancelDelDialogo(e) {
    if (visor.el) e.preventDefault();
}

function alCerrarDialogoDelVisor() {
    cerrarVisor();
}

// Quita el visor del DOM y limpia todo lo que dejó (fondo, bloqueo de scroll, listeners). No toca el historial.
function desmontarVisor() {
    if (!visor.el) return;
    visor.el.remove();
    visor.el = null;
    visor.arrastre = null;
    visor.ignorarClic = false;
    document.documentElement.classList.remove('visor-abierto');
    if (visor.dialogo) {
        visor.dialogo.removeEventListener('close', alCerrarDialogoDelVisor);
        visor.dialogo.removeEventListener('cancel', bloquearCancelDelDialogo);
        visor.dialogo = null;
    }
    const foco = visor.focoPrevio;
    visor.focoPrevio = null;
    if (foco && foco.isConnected && typeof foco.focus === 'function') foco.focus({ preventScroll: true });
}

// Cierre normal (X, fondo, Escape, navegación). Si el visor agregó un paso al historial, se regresa.
// Devuelve una promesa que se cumple cuando el historial ya quedó como antes de abrirlo.
function cerrarVisor() {
    const conHistorial = visor.conHistorial;
    visor.conHistorial = false;
    desmontarVisor();
    if (!conHistorial || !(history.state && history.state.troqlyVisor)) return Promise.resolve();
    return new Promise(resolve => {
        const listo = () => { if (visor.esperandoAtras === listo) visor.esperandoAtras = null; resolve(); };
        visor.esperandoAtras = listo;
        history.back();
        setTimeout(listo, 700); // por si el navegador no avisa
    });
}

// Botón o gesto "Atrás": si el visor está abierto, solo se cierra
window.addEventListener('popstate', () => {
    if (visor.esperandoAtras) { visor.esperandoAtras(); return; }
    if (visor.el) {
        visor.conHistorial = false;
        desmontarVisor();
    }
});

// Salir de la página o volver a ella desde la caché del navegador: nunca queda el fondo oscuro pegado
window.addEventListener('pagehide', () => { visor.conHistorial = false; desmontarVisor(); });
window.addEventListener('pageshow', () => { if (visor.el) { visor.conHistorial = false; desmontarVisor(); } });

// Si se recargó con el visor abierto, el paso del historial se limpia: la página siempre empieza sin visor
if (history.state && history.state.troqlyVisor) history.replaceState(null, '', location.href);
/* -- Fin nuevo --------------------------------- */
