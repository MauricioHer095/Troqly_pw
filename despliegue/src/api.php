<?php
header("Content-Type: application/json; charset=UTF-8");
require_once 'config.php';

// -- Nuevo -------------------------------------
// (v5) Si la cuenta fue expulsada mientras tenía la sesión abierta, se cierra aquí
cerrarSesionSiExpulsado();
// -- Fin nuevo ---------------------------------

$method = $_SERVER['REQUEST_METHOD'];
$inputData = json_decode(file_get_contents('php://input'), true) ?? $_POST;

switch ($method) {
    case 'GET':
        handleGet();
        break;
    case 'POST':
        handlePost($inputData);
        break;
    case 'PUT':
        handlePut($inputData);
        break;
    case 'DELETE':
        handleDelete($inputData);
        break;
    default:
        http_response_code(405);
        echo json_encode(["status" => "error", "mensaje" => "Método no permitido"]);
        break;
}

function handleGet() {
    $conn = getDBConnection();
    $action = $_GET['action'] ?? '';

    if ($action === 'check_session') {
        if (isset($_SESSION['usuario'])) {
            // -- Nuevo -------------------------------------
            // Se agrega el número de avisos de trueque sin ver (para la burbuja de "Mi perfil")
            $usuarioSesion = $_SESSION['usuario'];
            $usuarioSesion['propuestas_nuevas'] = contarPropuestasNuevas($conn, (int)$usuarioSesion['id']);
            // (v3) mensajes de chat sin leer, para la burbuja de "Chats"
            $usuarioSesion['mensajes_nuevos'] = contarMensajesNuevos($conn, (int)$usuarioSesion['id']);
            // (v5) avisos del chat de moderación sin leer
            $usuarioSesion['notificaciones_nuevas'] = contarNotificacionesNuevas($conn, (int)$usuarioSesion['id']);
            echo json_encode(["status" => "success", "usuario" => $usuarioSesion]);
            // -- Fin nuevo ---------------------------------
        } else {
            echo json_encode(["status" => "unauthenticated"]);
        }
        $conn->close();
        return;
    }

    if ($action === 'obtener_articulos') {
        // -- Nuevo -------------------------------------
        // Ahora solo se muestran en el inicio los artículos que un admin ya aprobó
        // -- Nuevo -------------------------------------
        // (v3) Los artículos ya intercambiados (trueque finalizado) dejan de mostrarse.
        // Se agrega la imagen principal y cuántos usuarios distintos tienen una propuesta pendiente.
        $result = $conn->query("SELECT a.id, a.titulo, a.descripcion, a.categoria, a.estado, a.usuario_id, u.nombre as autor,
                (SELECT i.ruta FROM imagenes_articulo i WHERE i.articulo_id = a.id ORDER BY i.es_principal DESC, i.orden ASC, i.id ASC LIMIT 1) AS imagen,
                (SELECT COUNT(DISTINCT p.solicitante_id) FROM propuestas p WHERE p.articulo_solicitado_id = a.id AND p.estado = 'pendiente') AS interesados
            FROM articulos a JOIN usuarios u ON a.usuario_id = u.id
            WHERE a.estado_revision = 'aprobado' AND a.estado <> 'intercambiado' AND u.baneado = 0
            ORDER BY a.id DESC"); // (v5) + u.baneado = 0
        // -- Fin nuevo ---------------------------------
        // -- Fin nuevo ---------------------------------
        $articulos = [];
        while ($row = $result->fetch_assoc()) {
            $articulos[] = $row;
        }
        // -- Nuevo -------------------------------------
        agregarListaImagenes($conn, $articulos); // (v10) todas las fotos, para el visor
        // -- Fin nuevo ---------------------------------
        echo json_encode(["status" => "success", "articulos" => $articulos]);
        $conn->close();
        return;
    }

    if ($action === 'obtener_usuarios') {
        if (!isset($_SESSION['usuario']) || $_SESSION['usuario']['rol'] !== 'admin') {
            http_response_code(403);
            echo json_encode(["status" => "error", "mensaje" => "Acceso no autorizado"]);
            $conn->close();
            return;
        }

        // -- Nuevo -------------------------------------
        // (v5) + si está expulsado y cuántas advertencias lleva
        $result = $conn->query("SELECT u.id, u.nombre, u.email, u.telefono, u.fecha_nacimiento, r.nombre as rol, u.baneado,
                                       (SELECT COUNT(*) FROM advertencias a WHERE a.usuario_id = u.id AND a.anulada = 0) AS advertencias
                                FROM usuarios u JOIN roles r ON u.rol_id = r.id ORDER BY u.id ASC");
        // -- Fin nuevo ---------------------------------
        $usuarios = [];
        while ($row = $result->fetch_assoc()) {
            $usuarios[] = $row;
        }
        echo json_encode(["status" => "success", "usuarios" => $usuarios]);
        $conn->close();
        return;
    }

    // -- Nuevo -------------------------------------
    // Perfil del usuario en sesión: sus datos y sus artículos con su estado de revisión
    if ($action === 'mi_perfil') {
        if (!haySesion()) {
            responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
            $conn->close();
            return;
        }
        $idUsuario = (int)$_SESSION['usuario']['id'];

        $stmt = $conn->prepare("SELECT u.id, u.nombre, u.email, u.telefono, u.fecha_nacimiento, u.fecha_creacion, r.nombre AS rol FROM usuarios u JOIN roles r ON u.rol_id = r.id WHERE u.id = ?");
        $stmt->bind_param("i", $idUsuario);
        $stmt->execute();
        $perfil = $stmt->get_result()->fetch_assoc();
        $stmt->close();

        if (!$perfil) {
            // La cuenta se eliminó mientras tenía la sesión abierta
            session_destroy();
            responder(401, ["status" => "error", "mensaje" => "Tu cuenta ya no existe"]);
            $conn->close();
            return;
        }

        $stmt = $conn->prepare("SELECT id, titulo, descripcion, categoria, estado, estado_revision, fecha_publicacion, fecha_revision, fecha_edicion FROM articulos WHERE usuario_id = ? ORDER BY id DESC");
        $stmt->bind_param("i", $idUsuario);
        $stmt->execute();
        $res = $stmt->get_result();
        $articulos = [];
        while ($row = $res->fetch_assoc()) {
            $articulos[] = $row;
        }
        $stmt->close();
        // -- Nuevo -------------------------------------
        agregarListaImagenes($conn, $articulos); // (v10) fotos de cada artículo (miniatura, visor y edición)
        // -- Fin nuevo ---------------------------------

        echo json_encode(["status" => "success", "perfil" => $perfil, "articulos" => $articulos]);
        $conn->close();
        return;
    }

    // Artículos para el panel de admin, filtrados por estado de revisión (por defecto la cola de pendientes)
    if ($action === 'admin_articulos') {
        if (!esModerador()) { // (v3) también el moderador
            responder(403, ["status" => "error", "mensaje" => "Acceso no autorizado"]);
            $conn->close();
            return;
        }

        $filtro = $_GET['estado'] ?? 'pendiente';
        // (v3) + imagen principal y número de imágenes
        $base = "SELECT a.id, a.titulo, a.descripcion, a.categoria, a.estado, a.estado_revision, a.fecha_publicacion, a.fecha_revision, a.fecha_edicion, u.nombre AS autor, rev.nombre AS revisor,
                        (SELECT i.ruta FROM imagenes_articulo i WHERE i.articulo_id = a.id ORDER BY i.es_principal DESC, i.orden ASC LIMIT 1) AS imagen,
                        (SELECT COUNT(*) FROM imagenes_articulo i WHERE i.articulo_id = a.id) AS total_imagenes
                 FROM articulos a
                 JOIN usuarios u ON a.usuario_id = u.id
                 LEFT JOIN usuarios rev ON a.revisado_por = rev.id";

        if (in_array($filtro, ['pendiente', 'aprobado', 'rechazado'], true)) {
            // La cola se atiende en orden de llegada: el más antiguo primero
            $stmt = $conn->prepare($base . " WHERE a.estado_revision = ? ORDER BY a.fecha_publicacion ASC, a.id ASC");
            $stmt->bind_param("s", $filtro);
        } else {
            $stmt = $conn->prepare($base . " ORDER BY a.id DESC");
        }
        $stmt->execute();
        $res = $stmt->get_result();
        $articulos = [];
        while ($row = $res->fetch_assoc()) {
            $articulos[] = $row;
        }
        $stmt->close();
        // -- Nuevo -------------------------------------
        agregarListaImagenes($conn, $articulos); // (v10) para abrir las fotos en el visor
        // -- Fin nuevo ---------------------------------

        $pendientes = (int)$conn->query("SELECT COUNT(*) AS total FROM articulos WHERE estado_revision = 'pendiente'")->fetch_assoc()['total'];

        echo json_encode(["status" => "success", "articulos" => $articulos, "pendientes" => $pendientes]);
        $conn->close();
        return;
    }

    // -- Nuevo -------------------------------------
    // Datos para la página proponer.html: el artículo que me interesa y mis artículos que puedo ofrecer
    if ($action === 'articulo_para_trueque') {
        if (!haySesion()) {
            responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
            $conn->close();
            return;
        }
        $idUsuario = (int)$_SESSION['usuario']['id'];
        $idArticulo = (int)($_GET['id'] ?? 0);

        // Solo artículos aprobados (los pendientes o desechados no se pueden pedir)
        $stmt = $conn->prepare("SELECT a.id, a.titulo, a.descripcion, a.categoria, a.estado, a.usuario_id, u.nombre AS autor
                                FROM articulos a JOIN usuarios u ON a.usuario_id = u.id
                                WHERE a.id = ? AND a.estado_revision = 'aprobado'");
        $stmt->bind_param("i", $idArticulo);
        $stmt->execute();
        $articulo = $stmt->get_result()->fetch_assoc();
        $stmt->close();

        if (!$articulo) {
            responder(404, ["status" => "error", "mensaje" => "El artículo no existe o ya no está publicado"]);
            $conn->close();
            return;
        }

        // -- Nuevo -------------------------------------
        // (v3) galería del artículo y calificación de su dueño
        $articulo['imagenes'] = imagenesDeArticulo($conn, (int)$articulo['id']);
        $articulo['calificacion_autor'] = calificacionUsuario($conn, (int)$articulo['usuario_id']);
        // -- Fin nuevo ---------------------------------

        // Mis artículos que se pueden ofrecer: aprobados y todavía disponibles
        $stmt = $conn->prepare("SELECT id, titulo, descripcion, categoria,
                                       (SELECT i.ruta FROM imagenes_articulo i WHERE i.articulo_id = articulos.id ORDER BY i.es_principal DESC, i.orden ASC LIMIT 1) AS imagen
                                FROM articulos
                                WHERE usuario_id = ? AND estado_revision = 'aprobado' AND estado = 'disponible'
                                ORDER BY id DESC");
        $stmt->bind_param("i", $idUsuario);
        $stmt->execute();
        $res = $stmt->get_result();
        $misArticulos = [];
        while ($row = $res->fetch_assoc()) {
            $misArticulos[] = $row;
        }
        $stmt->close();

        // Cuántos tengo esperando aprobación (para avisar en lugar de decir "no tienes nada")
        $stmt = $conn->prepare("SELECT COUNT(*) AS total FROM articulos WHERE usuario_id = ? AND estado_revision = 'pendiente'");
        $stmt->bind_param("i", $idUsuario);
        $stmt->execute();
        $enRevision = (int)$stmt->get_result()->fetch_assoc()['total'];
        $stmt->close();

        // Artículos míos que ya ofrecí por este mismo artículo y siguen pendientes
        $stmt = $conn->prepare("SELECT articulo_ofrecido_id FROM propuestas
                                WHERE articulo_solicitado_id = ? AND solicitante_id = ? AND estado = 'pendiente'");
        $stmt->bind_param("ii", $idArticulo, $idUsuario);
        $stmt->execute();
        $res = $stmt->get_result();
        $yaOfrecidos = [];
        while ($row = $res->fetch_assoc()) {
            $yaOfrecidos[] = (int)$row['articulo_ofrecido_id'];
        }
        $stmt->close();

        echo json_encode([
            "status" => "success",
            "articulo" => $articulo,
            "es_propio" => (int)$articulo['usuario_id'] === $idUsuario,
            "mis_articulos" => $misArticulos,
            "en_revision" => $enRevision,
            "ya_ofrecidos" => $yaOfrecidos
        ]);
        $conn->close();
        return;
    }

    // Propuestas que recibí y que envié (para el perfil)
    if ($action === 'mis_propuestas') {
        if (!haySesion()) {
            responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
            $conn->close();
            return;
        }
        $idUsuario = (int)$_SESSION['usuario']['id'];

        $base = "SELECT p.id, p.estado, p.mensaje, p.fecha_creacion, p.fecha_respuesta,
                        p.leida_receptor, p.leida_solicitante,
                        (SELECT COUNT(*) FROM mensajes m WHERE m.propuesta_id = p.id
                           AND ((p.solicitante_id = ? AND m.leido_solicitante = 0) OR (p.receptor_id = ? AND m.leido_receptor = 0))) AS sin_leer,
                        sol.id AS sol_id, sol.titulo AS sol_titulo, sol.categoria AS sol_categoria,
                        ofr.id AS ofr_id, ofr.titulo AS ofr_titulo, ofr.categoria AS ofr_categoria, ofr.descripcion AS ofr_descripcion,
                        otro.nombre AS otro_nombre, otro.email AS otro_email, otro.telefono AS otro_telefono
                 FROM propuestas p
                 JOIN articulos sol ON p.articulo_solicitado_id = sol.id
                 JOIN articulos ofr ON p.articulo_ofrecido_id = ofr.id ";

        $recibidas = obtenerPropuestas($conn, $base . "JOIN usuarios otro ON p.solicitante_id = otro.id WHERE p.receptor_id = ?", $idUsuario, 'recibida');
        $enviadas = obtenerPropuestas($conn, $base . "JOIN usuarios otro ON p.receptor_id = otro.id WHERE p.solicitante_id = ?", $idUsuario, 'enviada');

        echo json_encode(["status" => "success", "recibidas" => $recibidas, "enviadas" => $enviadas]);
        $conn->close();
        return;
    }
    // -- Fin nuevo ---------------------------------

    // -- Nuevo -------------------------------------
    // (v3) Estadísticas reales del inicio (público)
    if ($action === 'estadisticas') {
        echo json_encode(["status" => "success"] + obtenerEstadisticas($conn));
        $conn->close();
        return;
    }

    // (v3) Chat: lista de conversaciones y detalle de una
    if ($action === 'mis_chats' || $action === 'chat') {
        if (!haySesion()) {
            responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
            $conn->close();
            return;
        }
        $idUsuario = (int)$_SESSION['usuario']['id'];
        if ($action === 'mis_chats') {
            echo json_encode(["status" => "success", "chats" => listarChats($conn, $idUsuario), "mensajes_nuevos" => contarMensajesNuevos($conn, $idUsuario),
                              "moderacion" => resumenNotificaciones($conn, $idUsuario)]); // (v5)
        } else {
            $chat = detalleChat($conn, (int)($_GET['propuesta'] ?? 0), $idUsuario);
            if ($chat) {
                echo json_encode(["status" => "success", "chat" => $chat]);
            } else {
                responder(404, ["status" => "error", "mensaje" => "La conversación no existe"]);
            }
        }
        $conn->close();
        return;
    }

    // (v5) Chat de moderación (solo lectura)
    if ($action === 'mis_notificaciones') {
        if (!haySesion()) {
            responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
        } else {
            $idUsuario = (int)$_SESSION['usuario']['id'];
            $resumen = resumenNotificaciones($conn, $idUsuario);
            echo json_encode(["status" => "success", "notificaciones" => listarNotificaciones($conn, $idUsuario), "advertencias" => $resumen['advertencias'], "limite" => $resumen['limite']]);
        }
        $conn->close();
        return;
    }

    // (v3) Reportes para el panel (admin y moderador) y motivos para el formulario de reporte
    if ($action === 'reportes') {
        listarReportes($conn);
        $conn->close();
        return;
    }
    if ($action === 'motivos_reporte') {
        echo json_encode(["status" => "success", "motivos" => motivosReporte()]);
        $conn->close();
        return;
    }
    // -- Fin nuevo ---------------------------------

    // -- Nuevo -------------------------------------
    // (v6) Notificaciones emergentes, sanciones del usuario y pestaña de apelaciones
    if ($action === 'eventos') {
        listarEventos($conn);
        $conn->close();
        return;
    }
    if ($action === 'mis_sanciones') {
        listarMisSanciones($conn);
        $conn->close();
        return;
    }
    if ($action === 'apelaciones') {
        listarApelaciones($conn);
        $conn->close();
        return;
    }
    // -- Fin nuevo ---------------------------------

    // Categorías válidas (las usa el formulario de publicar y el de editar)
    if ($action === 'categorias') {
        echo json_encode(["status" => "success", "categorias" => categoriasPermitidas()]);
        $conn->close();
        return;
    }
    // -- Fin nuevo ---------------------------------

    // -- Nuevo -------------------------------------
    http_response_code(400); // (U3-P2) una acción inexistente es un error del cliente, no un 200
    // -- Fin nuevo ---------------------------------
    echo json_encode(["status" => "error", "mensaje" => "Acción GET no válida"]);
    $conn->close();
}

function handlePost($data) {
    $conn = getDBConnection();
    $action = $_GET['action'] ?? ($data['action'] ?? '');

    if ($action === 'login') {
        $email = trim($data['email'] ?? '');
        $password = $data['password'] ?? '';

        $stmt = $conn->prepare("SELECT u.id, u.nombre, u.email, u.password, u.baneado, r.nombre as rol FROM usuarios u JOIN roles r ON u.rol_id = r.id WHERE u.email = ?");
        $stmt->bind_param("s", $email);
        $stmt->execute();
        $res = $stmt->get_result();

        if ($row = $res->fetch_assoc()) {
            // -- Nuevo -------------------------------------
            // (v5) Cuenta expulsada: no entra aunque la contraseña sea correcta
            if ((int)$row['baneado'] === 1 && password_verify($password, $row['password'])) {
                // (v6) No entra, pero puede apelar sus advertencias desde el login ("sesión de apelación")
                session_regenerate_id(true);
                $_SESSION['apelacion_usuario'] = (int)$row['id'];
                responder(403, ["status" => "error", "expulsado" => true, "puede_apelar" => true,
                                "mensaje" => "Tu cuenta fue expulsada de Troqly por acumular 3 advertencias. Si crees que fue un error, puedes apelar."]);
                $stmt->close();
                $conn->close();
                return;
            }
            // -- Fin nuevo ---------------------------------
            // -- Nuevo -------------------------------------
            // Se quitó "|| $password === 'admin'": dejaba entrar a CUALQUIER cuenta con esa contraseña.
            // session_regenerate_id evita que alguien reutilice un id de sesión anterior (fijación de sesión).
            if (password_verify($password, $row['password'])) {
                session_regenerate_id(true);
                $_SESSION['usuario'] = [
                    "id" => (int)$row['id'],
            // -- Fin nuevo ---------------------------------
                    "nombre" => $row['nombre'],
                    "email" => $row['email'],
                    "rol" => $row['rol']
                ];
                echo json_encode(["status" => "success", "mensaje" => "Inicio de sesión correcto", "usuario" => $_SESSION['usuario']]);
                $stmt->close();
                $conn->close();
                return;
            }
        }
        
        http_response_code(401);
        echo json_encode(["status" => "error", "mensaje" => "Credenciales incorrectas"]);
        $stmt->close();
        $conn->close();
        return;
    }

    if ($action === 'registro') {
        $nombre = trim($data['nombre'] ?? '');
        $email = trim($data['email'] ?? '');
        $telefono = trim($data['telefono'] ?? '');
        $fecha_nac = $data['fecha_nacimiento'] ?? '';
        $password = password_hash($data['password'] ?? '', PASSWORD_BCRYPT);
        $rol_id = 2;

        // -- Nuevo -------------------------------------
        // (v6) Validación también en el servidor (antes un registro sin fecha tiraba error 500)
        $errorDatos = validarDatosUsuario($nombre, $email, $telefono, $fecha_nac);
        if (!$errorDatos && $fecha_nac === '') $errorDatos = "La fecha de nacimiento es obligatoria";
        if (!$errorDatos && !preg_match('/^(?=.*[A-Za-z])(?=.*\d).{8,}$/', $data['password'] ?? '')) $errorDatos = "La contraseña debe tener al menos 8 caracteres, con letras y números";
        if ($errorDatos) {
            responder(400, ["status" => "error", "mensaje" => $errorDatos]);
            $conn->close();
            return;
        }
        // -- Fin nuevo ---------------------------------

        // -- Nuevo -------------------------------------
        // (v5) Correos de cuentas expulsadas (y todos los que esas cuentas usaron) no se pueden registrar
        if (correoBloqueado($conn, $email)) {
            responder(403, ["status" => "error", "mensaje" => "Este correo no puede volver a registrarse en Troqly."]);
            $conn->close();
            return;
        }
        // -- Fin nuevo ---------------------------------
        $check = $conn->prepare("SELECT id FROM usuarios WHERE email = ?");
        $check->bind_param("s", $email);
        $check->execute();
        if ($check->get_result()->num_rows > 0) {
            http_response_code(400);
            echo json_encode(["status" => "error", "mensaje" => "El correo ya está registrado en Troqly"]);
            $check->close();
            $conn->close();
            return;
        }
        $check->close();

        $stmt = $conn->prepare("INSERT INTO usuarios (nombre, email, password, telefono, fecha_nacimiento, rol_id) VALUES (?, ?, ?, ?, ?, ?)");
        $stmt->bind_param("sssssi", $nombre, $email, $password, $telefono, $fecha_nac, $rol_id);

        if ($stmt->execute()) {
            guardarEnHistorialCorreos($conn, $conn->insert_id, $email); // (v5)
            echo json_encode(["status" => "success", "mensaje" => "Usuario registrado exitosamente"]);
        } else {
            http_response_code(500);
            echo json_encode(["status" => "error", "mensaje" => "Error al registrar el usuario"]);
        }
        $stmt->close();
        $conn->close();
        return;
    }

    if ($action === 'logout') {
        session_destroy();
        echo json_encode(["status" => "success", "mensaje" => "Sesión cerrada"]);
        $conn->close();
        return;
    }

    // -- Nuevo -------------------------------------
    // Publicar artículo: entra a la cola como 'pendiente' hasta que un admin lo apruebe
    if ($action === 'publicar_articulo') {
        if (!haySesion()) {
            responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión para publicar"]);
            $conn->close();
            return;
        }

        $titulo = trim($data['titulo'] ?? '');
        $descripcion = trim($data['descripcion'] ?? '');
        $categoria = trim($data['categoria'] ?? 'General');

        $error = validarDatosArticulo($titulo, $descripcion, $categoria);
        if ($error) {
            responder(400, ["status" => "error", "mensaje" => $error]);
            $conn->close();
            return;
        }

        // -- Nuevo -------------------------------------
        // (v3) Imágenes: se validan ANTES de guardar nada (tipo real, tamaño total <= 10 MB)
        [$imagenes, $errorImagenes] = validarImagenesSubidas();
        if ($errorImagenes) {
            responder(400, ["status" => "error", "mensaje" => $errorImagenes]);
            $conn->close();
            return;
        }

        // El autor siempre sale de la sesión, nunca de lo que mande el navegador
        $idUsuario = (int)$_SESSION['usuario']['id'];
        $guardadas = [];
        try {
            // Transacción: si falla una imagen, no queda un artículo a medias
            $conn->begin_transaction();
            $stmt = $conn->prepare("INSERT INTO articulos (usuario_id, titulo, descripcion, categoria, estado_revision) VALUES (?, ?, ?, ?, 'pendiente')");
            $stmt->bind_param("isss", $idUsuario, $titulo, $descripcion, $categoria);
            $stmt->execute();
            $idArticulo = $conn->insert_id;
            $stmt->close();
            $guardadas = guardarImagenesArticulo($conn, $idArticulo, $imagenes);
            registrarEvento($conn, 'staff', null, 'revision', "Artículo nuevo para revisar: «" . $titulo . "» de " . $_SESSION['usuario']['nombre'],
                "admin.html?tab=articulos&articulo=$idArticulo", 'Revisar artículo'); // (v6) (v7: + autor y enlace al artículo)
            $conn->commit();
            echo json_encode([
                "status" => "success",
                "mensaje" => "Tu artículo se envió a revisión. Aparecerá en el inicio cuando un administrador o moderador lo apruebe.",
                "id" => $idArticulo,
                "imagenes" => count($guardadas)
            ]);
        } catch (Throwable $e) {
            $conn->rollback();
            borrarArchivosImagen($guardadas, $conn); // (v8: + $conn)
            error_log('Troqly publicar_articulo: ' . $e->getMessage());
            responder(500, ["status" => "error", "mensaje" => "Error al guardar el artículo"]);
        }
        $conn->close();
        return;
        // -- Fin nuevo ---------------------------------
    }
    // -- Fin nuevo ---------------------------------

    // -- Nuevo -------------------------------------
    // Proponer un trueque: ofrezco uno de mis artículos a cambio del artículo de otro usuario
    if ($action === 'proponer_trueque') {
        if (!haySesion()) {
            responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión para proponer un trueque"]);
            $conn->close();
            return;
        }
        $idUsuario = (int)$_SESSION['usuario']['id'];
        $idSolicitado = (int)($data['articulo_id'] ?? 0);
        $idOfrecido = (int)($data['articulo_ofrecido_id'] ?? 0);
        $mensaje = trim($data['mensaje'] ?? '');

        if (mb_strlen($mensaje) > 500) {
            responder(400, ["status" => "error", "mensaje" => "El mensaje no puede pasar de 500 caracteres"]);
            $conn->close();
            return;
        }

        // El artículo que quiero: aprobado, disponible y de OTRO usuario
        $stmt = $conn->prepare("SELECT usuario_id, estado FROM articulos WHERE id = ? AND estado_revision = 'aprobado'");
        $stmt->bind_param("i", $idSolicitado);
        $stmt->execute();
        $solicitado = $stmt->get_result()->fetch_assoc();
        $stmt->close();

        if (!$solicitado) {
            responder(404, ["status" => "error", "mensaje" => "El artículo que te interesa ya no está publicado"]);
            $conn->close();
            return;
        }
        if ((int)$solicitado['usuario_id'] === $idUsuario) {
            responder(400, ["status" => "error", "mensaje" => "No puedes proponer un trueque por tu propio artículo"]);
            $conn->close();
            return;
        }
        if ($solicitado['estado'] !== 'disponible') {
            // (v3) puede estar "en proceso" con otro usuario o ya intercambiado
            responder(400, ["status" => "error", "mensaje" => $solicitado['estado'] === 'en_proceso' ? "Ese artículo está en proceso de trueque con otro usuario" : "Ese artículo ya fue intercambiado"]);
            $conn->close();
            return;
        }

        // Lo que ofrezco: tiene que ser MÍO, aprobado y disponible
        $stmt = $conn->prepare("SELECT id FROM articulos WHERE id = ? AND usuario_id = ? AND estado_revision = 'aprobado' AND estado = 'disponible'");
        $stmt->bind_param("ii", $idOfrecido, $idUsuario);
        $stmt->execute();
        $ofrecidoValido = $stmt->get_result()->num_rows > 0;
        $stmt->close();

        if (!$ofrecidoValido) {
            responder(400, ["status" => "error", "mensaje" => "Elige uno de tus artículos publicados y disponibles"]);
            $conn->close();
            return;
        }

        // Evitar mandar dos veces la misma propuesta
        $stmt = $conn->prepare("SELECT id FROM propuestas WHERE articulo_solicitado_id = ? AND articulo_ofrecido_id = ? AND estado = 'pendiente'");
        $stmt->bind_param("ii", $idSolicitado, $idOfrecido);
        $stmt->execute();
        $duplicada = $stmt->get_result()->num_rows > 0;
        $stmt->close();

        if ($duplicada) {
            responder(400, ["status" => "error", "mensaje" => "Ya enviaste esa misma propuesta y sigue pendiente"]);
            $conn->close();
            return;
        }

        $idReceptor = (int)$solicitado['usuario_id'];
        $mensajeDb = $mensaje === '' ? null : $mensaje;
        $stmt = $conn->prepare("INSERT INTO propuestas (articulo_solicitado_id, articulo_ofrecido_id, solicitante_id, receptor_id, mensaje) VALUES (?, ?, ?, ?, ?)");
        $stmt->bind_param("iiiis", $idSolicitado, $idOfrecido, $idUsuario, $idReceptor, $mensajeDb);

        if ($stmt->execute()) {
            // -- Nuevo -------------------------------------
            // (v3) La propuesta abre un chat: aviso automático + el mensaje del solicitante
            $idPropuesta = $conn->insert_id;
            $titulos = $conn->query("SELECT id, titulo FROM articulos WHERE id IN ($idSolicitado, $idOfrecido)")->fetch_all(MYSQLI_ASSOC);
            $titulo = array_column($titulos, 'titulo', 'id');
            agregarMensajeSistema($conn, $idPropuesta, $_SESSION['usuario']['nombre'] . " propone cambiar su «" . $titulo[$idOfrecido] . "» por tu «" . $titulo[$idSolicitado] . "».");
            if ($mensajeDb !== null) {
                agregarMensajeUsuario($conn, $idPropuesta, $idUsuario, true, $mensajeDb);
            }
            registrarEvento($conn, 'usuario', $idReceptor, 'propuesta', "Nueva propuesta de trueque: " . $_SESSION['usuario']['nombre'] . " quiere tu «" . $titulo[$idSolicitado] . "»",
                "chat.html?propuesta=$idPropuesta", 'Ver propuesta'); // (v6) toast
            echo json_encode(["status" => "success", "mensaje" => "¡Propuesta enviada! Ya pueden platicar por el chat.", "id" => $idPropuesta]);
            // -- Fin nuevo ---------------------------------
        } else {
            responder(500, ["status" => "error", "mensaje" => "Error al guardar la propuesta"]);
        }
        $stmt->close();
        $conn->close();
        return;
    }
    // -- Fin nuevo ---------------------------------

    // -- Nuevo -------------------------------------
    // (v3) Chat, reseñas y reportes
    if ($action === 'enviar_mensaje') {
        enviarMensaje($conn, $data);
        $conn->close();
        return;
    }
    if ($action === 'calificar') {
        calificarTrueque($conn, $data);
        $conn->close();
        return;
    }
    if ($action === 'reportar') {
        crearReporte($conn, $data);
        $conn->close();
        return;
    }
    // -- Nuevo -------------------------------------
    // (v6) Apelar una advertencia (FormData: advertencia_id, justificacion, evidencia opcional)
    // -- Nuevo -------------------------------------
    // (v10) Editar mi artículo con sus fotos (multipart): quitar, reordenar y agregar, máximo 5
    if ($action === 'editar_mi_articulo') {
        editarMiArticuloConImagenes($conn, $data);
        $conn->close();
        return;
    }
    // -- Fin nuevo ---------------------------------

    if ($action === 'apelar') {
        crearApelacion($conn, $data);
        $conn->close();
        return;
    }
    // -- Fin nuevo ---------------------------------
    // -- Fin nuevo ---------------------------------

    // -- Nuevo -------------------------------------
    http_response_code(400); // (U3-P2) una acción inexistente es un error del cliente, no un 200
    // -- Fin nuevo ---------------------------------
    echo json_encode(["status" => "error", "mensaje" => "Acción POST no válida"]);
    $conn->close();
}

// -- Nuevo -------------------------------------
// handlePut ahora reparte según "action". Sin action se comporta como antes (cambiar rol),
// así que el botón "Cambiar a Admin/Usuario" sigue funcionando igual.
function handlePut($data) {
    $action = $_GET['action'] ?? ($data['action'] ?? 'cambiar_rol');

    switch ($action) {
        case 'cambiar_rol':
            handleCambiarRol($data);
            break;
        case 'actualizar_perfil':
            actualizarPerfil($data);
            break;
        // -- Nuevo -------------------------------------
        case 'editar_mi_articulo': // (v7) el dueño edita su artículo → vuelve a revisión
            editarMiArticulo($data);
            break;
        // -- Fin nuevo ---------------------------------
        case 'admin_actualizar_usuario':
            adminActualizarUsuario($data);
            break;
        case 'revisar_articulo':
            revisarArticulo($data);
            break;
        case 'admin_actualizar_articulo':
            adminActualizarArticulo($data);
            break;
        // -- Nuevo -------------------------------------
        // -- Nuevo -------------------------------------
        // (v3) Concretar deja el trueque "en proceso"; cancelar funciona también en proceso
        case 'responder_propuesta':
        case 'concretar_trueque':
            responderPropuestaV3($data);
            break;
        case 'cancelar_propuesta':
        case 'cancelar_trueque':
            cancelarTrueque($data);
            break;
        case 'finalizar_trueque':
            finalizarTrueque($data);
            break;
        case 'revisar_reporte':
            revisarReporte($data);
            break;
        case 'advertir_usuario': // (v5)
            advertirUsuario($data);
            break;
        case 'resolver_apelacion': // (v6)
            resolverApelacion($data);
            break;
        // -- Fin nuevo ---------------------------------
        case 'marcar_propuestas_leidas':
            marcarPropuestasLeidas();
            break;
        // -- Fin nuevo ---------------------------------
        default:
            responder(400, ["status" => "error", "mensaje" => "Acción PUT no válida"]);
    }
}

// Antes se llamaba handlePut
function handleCambiarRol($data) {
// -- Fin nuevo ---------------------------------
    if (!isset($_SESSION['usuario']) || $_SESSION['usuario']['rol'] !== 'admin') {
        http_response_code(403);
        echo json_encode(["status" => "error", "mensaje" => "Acceso restringido solo a Administradores"]);
        return;
    }

    $conn = getDBConnection();
    $id_usuario = intval($data['id'] ?? 0);
    $nuevo_rol_nombre = $data['rol'] ?? 'user';

    // -- Nuevo -------------------------------------
    // (v4) El admin solo cambia entre usuario y moderador; nadie se vuelve admin desde el panel
    // y el rol de un administrador no se toca (así no se queda nadie sin acceso).
    $errorRol = validarCambioDeRol($conn, $id_usuario, $nuevo_rol_nombre);
    if ($errorRol) {
        responder(400, ["status" => "error", "mensaje" => $errorRol]);
        $conn->close();
        return;
    }
    // -- Fin nuevo ---------------------------------

    $stmtRol = $conn->prepare("SELECT id FROM roles WHERE nombre = ?");
    $stmtRol->bind_param("s", $nuevo_rol_nombre);
    $stmtRol->execute();
    $resRol = $stmtRol->get_result();
    if ($rowRol = $resRol->fetch_assoc()) {
        $rol_id = $rowRol['id'];
        
        $stmtUpdate = $conn->prepare("UPDATE usuarios SET rol_id = ? WHERE id = ?");
        $stmtUpdate->bind_param("ii", $rol_id, $id_usuario);
        if ($stmtUpdate->execute()) {
            echo json_encode(["status" => "success", "mensaje" => "Rol de usuario actualizado exitosamente"]);
        } else {
            http_response_code(500);
            echo json_encode(["status" => "error", "mensaje" => "Error al actualizar usuario"]);
        }
        $stmtUpdate->close();
    } else {
        http_response_code(400);
        echo json_encode(["status" => "error", "mensaje" => "Rol especificado no existe"]);
    }

    $stmtRol->close();
    $conn->close();
}

// -- Nuevo -------------------------------------
// handleDelete ahora reparte según "action". Sin action elimina un usuario, como antes.
function handleDelete($data) {
    $action = $_GET['action'] ?? ($data['action'] ?? 'eliminar_usuario');

    switch ($action) {
        case 'eliminar_usuario':
            handleEliminarUsuario($data);
            break;
        case 'eliminar_articulo':
            eliminarArticulo($data);
            break;
        default:
            responder(400, ["status" => "error", "mensaje" => "Acción DELETE no válida"]);
    }
}

// Antes se llamaba handleDelete
function handleEliminarUsuario($data) {
// -- Fin nuevo ---------------------------------
    if (!isset($_SESSION['usuario']) || $_SESSION['usuario']['rol'] !== 'admin') {
        http_response_code(403);
        echo json_encode(["status" => "error", "mensaje" => "Acceso restringido solo a Administradores"]);
        return;
    }

    $conn = getDBConnection();
    $id_usuario = intval($_GET['id'] ?? ($data['id'] ?? 0));

    // -- Nuevo -------------------------------------
    // (int) para que la comparación funcione aunque la sesión guarde el id como texto
    if ($id_usuario === (int)$_SESSION['usuario']['id']) {
    // -- Fin nuevo ---------------------------------
        http_response_code(400);
        echo json_encode(["status" => "error", "mensaje" => "No puedes eliminar tu propia cuenta de administrador mientras tienes sesión activa"]);
        $conn->close();
        return;
    }

    // -- Nuevo -------------------------------------
    $rutas = rutasImagenes($conn, 'usuario', $id_usuario); // imágenes de sus artículos
    // -- Fin nuevo ---------------------------------
    $stmt = $conn->prepare("DELETE FROM usuarios WHERE id = ?");
    $stmt->bind_param("i", $id_usuario);

    if ($stmt->execute()) {
        borrarArchivosImagen($rutas, $conn); // (v3) (v8: + $conn)
        echo json_encode(["status" => "success", "mensaje" => "Usuario eliminado de la Base de Datos"]);
    } else {
        http_response_code(500);
        echo json_encode(["status" => "error", "mensaje" => "Error al eliminar usuario"]);
    }

    $stmt->close();
    $conn->close();
}

// -- Nuevo -------------------------------------
// ============================================================
// FUNCIONES AUXILIARES (permisos, respuestas y validaciones)
// ============================================================
function responder($codigo, $datos) {
    http_response_code($codigo);
    echo json_encode($datos);
}

function haySesion() {
    return isset($_SESSION['usuario']);
}

function esAdmin() {
    return isset($_SESSION['usuario']) && $_SESSION['usuario']['rol'] === 'admin';
}

function categoriasPermitidas() {
    return ['General', 'Electrónica', 'Tecnología', 'Música', 'Hogar', 'Ropa', 'Libros', 'Deportes', 'Juguetes', 'Otros'];
}

// Devuelve el mensaje de error o null si todo es válido
function validarDatosUsuario($nombre, $email, $telefono, $fecha) {
    $largo = mb_strlen($nombre);
    if ($largo < 3 || $largo > 80) return "El nombre debe tener entre 3 y 80 caracteres";
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) return "El correo electrónico no es válido";
    if ($telefono !== '' && !preg_match('/^\d{10}$/', $telefono)) return "El teléfono debe tener 10 dígitos";
    if ($fecha !== '') {
        $d = DateTime::createFromFormat('Y-m-d', $fecha);
        if (!$d || $d->format('Y-m-d') !== $fecha) return "La fecha de nacimiento no es válida";
    }
    return null;
}

function validarDatosArticulo($titulo, $descripcion, $categoria) {
    $lt = mb_strlen($titulo);
    if ($lt < 3 || $lt > 150) return "El título debe tener entre 3 y 150 caracteres";
    $ld = mb_strlen($descripcion);
    if ($ld < 10 || $ld > 2000) return "La descripción debe tener entre 10 y 2000 caracteres";
    if (!in_array($categoria, categoriasPermitidas(), true)) return "Categoría no válida";
    return null;
}

function emailEnUsoPorOtro($conn, $email, $idExcluir) {
    $stmt = $conn->prepare("SELECT id FROM usuarios WHERE email = ? AND id <> ?");
    $stmt->bind_param("si", $email, $idExcluir);
    $stmt->execute();
    $existe = $stmt->get_result()->num_rows > 0;
    $stmt->close();
    return $existe;
}

function existeRegistro($conn, $tabla, $id) {
    // $tabla solo recibe valores fijos escritos en este archivo, nunca datos del usuario
    $stmt = $conn->prepare("SELECT id FROM $tabla WHERE id = ?");
    $stmt->bind_param("i", $id);
    $stmt->execute();
    $existe = $stmt->get_result()->num_rows > 0;
    $stmt->close();
    return $existe;
}

// ============================================================
// PERFIL: el usuario edita sus propios datos (y opcionalmente su contraseña)
// ============================================================
function actualizarPerfil($data) {
    if (!haySesion()) {
        responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
        return;
    }

    $conn = getDBConnection();
    $id = (int)$_SESSION['usuario']['id'];   // siempre el de la sesión, nunca uno enviado por el navegador
    $nombre = trim($data['nombre'] ?? '');
    $email = trim($data['email'] ?? '');
    $telefono = trim($data['telefono'] ?? '');
    $fecha = trim($data['fecha_nacimiento'] ?? '');
    $passActual = $data['password_actual'] ?? '';
    $passNueva = $data['password_nueva'] ?? '';

    $error = validarDatosUsuario($nombre, $email, $telefono, $fecha);
    if ($error) {
        responder(400, ["status" => "error", "mensaje" => $error]);
        $conn->close();
        return;
    }

    if (emailEnUsoPorOtro($conn, $email, $id)) {
        responder(400, ["status" => "error", "mensaje" => "Ese correo ya lo usa otra cuenta"]);
        $conn->close();
        return;
    }
    // (v5) no se puede cambiar a un correo bloqueado
    if (correoBloqueado($conn, $email)) {
        responder(400, ["status" => "error", "mensaje" => "Ese correo está bloqueado en Troqly"]);
        $conn->close();
        return;
    }

    // Cambio de contraseña opcional: exige la contraseña actual
    $nuevoHash = null;
    if ($passNueva !== '') {
        if (!preg_match('/^(?=.*[A-Za-z])(?=.*\d).{8,}$/', $passNueva)) {
            responder(400, ["status" => "error", "mensaje" => "La nueva contraseña debe tener al menos 8 caracteres, con letras y números"]);
            $conn->close();
            return;
        }
        $stmt = $conn->prepare("SELECT password FROM usuarios WHERE id = ?");
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $fila = $stmt->get_result()->fetch_assoc();
        $stmt->close();
        if (!$fila || !password_verify($passActual, $fila['password'])) {
            responder(400, ["status" => "error", "mensaje" => "La contraseña actual no es correcta"]);
            $conn->close();
            return;
        }
        $nuevoHash = password_hash($passNueva, PASSWORD_BCRYPT);
    }

    $telDb = $telefono === '' ? null : $telefono;
    $fechaDb = $fecha === '' ? null : $fecha;

    if ($nuevoHash) {
        $stmt = $conn->prepare("UPDATE usuarios SET nombre = ?, email = ?, telefono = ?, fecha_nacimiento = ?, password = ? WHERE id = ?");
        $stmt->bind_param("sssssi", $nombre, $email, $telDb, $fechaDb, $nuevoHash, $id);
    } else {
        $stmt = $conn->prepare("UPDATE usuarios SET nombre = ?, email = ?, telefono = ?, fecha_nacimiento = ? WHERE id = ?");
        $stmt->bind_param("ssssi", $nombre, $email, $telDb, $fechaDb, $id);
    }

    if ($stmt->execute()) {
        $_SESSION['usuario']['nombre'] = $nombre;
        $_SESSION['usuario']['email'] = $email;
        guardarEnHistorialCorreos($conn, $id, $email); // (v5)
        echo json_encode(["status" => "success", "mensaje" => "Perfil actualizado", "usuario" => $_SESSION['usuario']]);
    } else {
        responder(500, ["status" => "error", "mensaje" => "Error al actualizar el perfil"]);
    }
    $stmt->close();
    $conn->close();
}

// ============================================================
// ADMIN - USUARIOS: modificar datos y rol de cualquier usuario
// ============================================================
function adminActualizarUsuario($data) {
    if (!esAdmin()) {
        responder(403, ["status" => "error", "mensaje" => "Acceso restringido solo a Administradores"]);
        return;
    }

    $conn = getDBConnection();
    $id = (int)($data['id'] ?? 0);
    $nombre = trim($data['nombre'] ?? '');
    $email = trim($data['email'] ?? '');
    $telefono = trim($data['telefono'] ?? '');
    $fecha = trim($data['fecha_nacimiento'] ?? '');
    $rol = $data['rol'] ?? 'user';

    if (!existeRegistro($conn, 'usuarios', $id)) {
        responder(404, ["status" => "error", "mensaje" => "El usuario no existe"]);
        $conn->close();
        return;
    }

    $error = validarDatosUsuario($nombre, $email, $telefono, $fecha);
    if ($error) {
        responder(400, ["status" => "error", "mensaje" => $error]);
        $conn->close();
        return;
    }

    if (emailEnUsoPorOtro($conn, $email, $id)) {
        responder(400, ["status" => "error", "mensaje" => "Ese correo ya lo usa otra cuenta"]);
        $conn->close();
        return;
    }
    // (v5) no se puede cambiar a un correo bloqueado
    if (correoBloqueado($conn, $email)) {
        responder(400, ["status" => "error", "mensaje" => "Ese correo está bloqueado en Troqly"]);
        $conn->close();
        return;
    }

    $esUnoMismo = $id === (int)$_SESSION['usuario']['id'];
    // -- Nuevo -------------------------------------
    // (v4) Mismas reglas de rol que el botón rápido: solo usuario <-> moderador
    $errorRol = validarCambioDeRol($conn, $id, $rol);
    if ($errorRol) {
        responder(400, ["status" => "error", "mensaje" => $errorRol]);
        $conn->close();
        return;
    }
    // -- Fin nuevo ---------------------------------

    $stmtRol = $conn->prepare("SELECT id FROM roles WHERE nombre = ?");
    $stmtRol->bind_param("s", $rol);
    $stmtRol->execute();
    $filaRol = $stmtRol->get_result()->fetch_assoc();
    $stmtRol->close();
    if (!$filaRol) {
        responder(400, ["status" => "error", "mensaje" => "Rol especificado no existe"]);
        $conn->close();
        return;
    }
    $rolId = (int)$filaRol['id'];

    $telDb = $telefono === '' ? null : $telefono;
    $fechaDb = $fecha === '' ? null : $fecha;

    $stmt = $conn->prepare("UPDATE usuarios SET nombre = ?, email = ?, telefono = ?, fecha_nacimiento = ?, rol_id = ? WHERE id = ?");
    $stmt->bind_param("ssssii", $nombre, $email, $telDb, $fechaDb, $rolId, $id);

    if ($stmt->execute()) {
        if ($esUnoMismo) {
            $_SESSION['usuario']['nombre'] = $nombre;
            $_SESSION['usuario']['email'] = $email;
        }
        guardarEnHistorialCorreos($conn, $id, $email); // (v5)
        echo json_encode(["status" => "success", "mensaje" => "Usuario actualizado"]);
    } else {
        responder(500, ["status" => "error", "mensaje" => "Error al actualizar usuario"]);
    }
    $stmt->close();
    $conn->close();
}

// ============================================================
// ADMIN - ARTÍCULOS: aprobar / rechazar (guarda qué admin y a qué hora)
// ============================================================
function revisarArticulo($data) {
    if (!esModerador()) { // (v3) admin o moderador
        responder(403, ["status" => "error", "mensaje" => "Solo un administrador puede revisar artículos"]);
        return;
    }

    $mapa = ['aprobar' => 'aprobado', 'rechazar' => 'rechazado'];
    $decision = $data['decision'] ?? '';
    if (!isset($mapa[$decision])) {
        responder(400, ["status" => "error", "mensaje" => "Decisión no válida (usa 'aprobar' o 'rechazar')"]);
        return;
    }

    $conn = getDBConnection();
    $idArticulo = (int)($data['id'] ?? 0);
    $nuevoEstado = $mapa[$decision];
    $idAdmin = (int)$_SESSION['usuario']['id'];

    $stmt = $conn->prepare("UPDATE articulos SET estado_revision = ?, revisado_por = ?, fecha_revision = NOW() WHERE id = ?");
    $stmt->bind_param("sii", $nuevoEstado, $idAdmin, $idArticulo);
    $stmt->execute();

    if ($stmt->affected_rows > 0) {
        // (v6) toast para el dueño del artículo
        $art = $conn->query("SELECT usuario_id, titulo FROM articulos WHERE id = $idArticulo")->fetch_assoc();
        if ($art) registrarEvento($conn, 'usuario', (int)$art['usuario_id'], 'articulo',
            $nuevoEstado === 'aprobado' ? "Tu artículo «{$art['titulo']}» fue aprobado y ya está publicado" : "Tu artículo «{$art['titulo']}» no fue aprobado",
            $nuevoEstado === 'aprobado' ? "index.html" : "perfil.html", $nuevoEstado === 'aprobado' ? 'Ver en el inicio' : 'Ver mis artículos');
        echo json_encode(["status" => "success", "mensaje" => $nuevoEstado === 'aprobado' ? "Artículo aprobado y publicado" : "Artículo rechazado"]);
    } else {
        responder(404, ["status" => "error", "mensaje" => "El artículo no existe"]);
    }
    $stmt->close();
    $conn->close();
}

// ADMIN - ARTÍCULOS: modificar título, descripción, categoría y estado de intercambio
function adminActualizarArticulo($data) {
    if (!esModerador()) { // (v3) admin o moderador
        responder(403, ["status" => "error", "mensaje" => "Acceso restringido solo a Administradores"]);
        return;
    }

    $conn = getDBConnection();
    $id = (int)($data['id'] ?? 0);
    $titulo = trim($data['titulo'] ?? '');
    $descripcion = trim($data['descripcion'] ?? '');
    $categoria = trim($data['categoria'] ?? 'General');
    $estado = $data['estado'] ?? 'disponible';

    if (!existeRegistro($conn, 'articulos', $id)) {
        responder(404, ["status" => "error", "mensaje" => "El artículo no existe"]);
        $conn->close();
        return;
    }

    $error = validarDatosArticulo($titulo, $descripcion, $categoria);
    if (!$error && !in_array($estado, ['disponible', 'en_proceso', 'intercambiado'], true)) { // (v3) + en_proceso
        $error = "Estado no válido";
    }
    if ($error) {
        responder(400, ["status" => "error", "mensaje" => $error]);
        $conn->close();
        return;
    }

    $stmt = $conn->prepare("UPDATE articulos SET titulo = ?, descripcion = ?, categoria = ?, estado = ? WHERE id = ?");
    $stmt->bind_param("ssssi", $titulo, $descripcion, $categoria, $estado, $id);

    if ($stmt->execute()) {
        echo json_encode(["status" => "success", "mensaje" => "Artículo actualizado"]);
    } else {
        responder(500, ["status" => "error", "mensaje" => "Error al actualizar el artículo"]);
    }
    $stmt->close();
    $conn->close();
}

// ADMIN - ARTÍCULOS: eliminar
function eliminarArticulo($data) {
    if (!esModerador()) { // (v3) admin o moderador
        responder(403, ["status" => "error", "mensaje" => "Acceso restringido solo a Administradores"]);
        return;
    }

    $conn = getDBConnection();
    $id = (int)($_GET['id'] ?? ($data['id'] ?? 0));
    $rutas = rutasImagenes($conn, 'articulo', $id); // (v3) se guardan antes de borrar el registro

    $stmt = $conn->prepare("DELETE FROM articulos WHERE id = ?");
    $stmt->bind_param("i", $id);
    $stmt->execute();

    if ($stmt->affected_rows > 0) {
        borrarArchivosImagen($rutas, $conn); // (v3) también se borran los archivos de imagen (v8: + $conn)
        echo json_encode(["status" => "success", "mensaje" => "Artículo eliminado"]);
    } else {
        responder(404, ["status" => "error", "mensaje" => "El artículo no existe"]);
    }
    $stmt->close();
    $conn->close();
}
// -- Fin nuevo ---------------------------------

// -- Nuevo -------------------------------------
// ============================================================
// PROPUESTAS DE TRUEQUE
// ============================================================

// Número de avisos sin ver: propuestas nuevas que recibí + respuestas a las que envié
function contarPropuestasNuevas($conn, $idUsuario) {
    $stmt = $conn->prepare("SELECT
            (SELECT COUNT(*) FROM propuestas WHERE receptor_id = ? AND leida_receptor = 0) +
            (SELECT COUNT(*) FROM propuestas WHERE solicitante_id = ? AND leida_solicitante = 0) AS total");
    $stmt->bind_param("ii", $idUsuario, $idUsuario);
    $stmt->execute();
    $total = (int)$stmt->get_result()->fetch_assoc()['total'];
    $stmt->close();
    return $total;
}

function obtenerPropuestas($conn, $sql, $idUsuario, $tipo) {
    // (v3) en proceso primero, luego pendientes; 3 parámetros (2 del conteo de mensajes sin leer)
    $stmt = $conn->prepare($sql . " ORDER BY (p.estado = 'aceptada') DESC, (p.estado = 'pendiente') DESC, p.fecha_creacion DESC");
    $stmt->bind_param("iii", $idUsuario, $idUsuario, $idUsuario);
    $stmt->execute();
    $res = $stmt->get_result();
    $lista = [];
    while ($r = $res->fetch_assoc()) {
        $aceptada = in_array($r['estado'], ['aceptada', 'completada'], true); // (v3) en proceso o finalizada
        $lista[] = [
            "id" => (int)$r['id'],
            "estado" => $r['estado'],
            "mensaje" => $r['mensaje'],
            "fecha_creacion" => $r['fecha_creacion'],
            "fecha_respuesta" => $r['fecha_respuesta'],
            "nueva" => $tipo === 'recibida' ? !(int)$r['leida_receptor'] : !(int)$r['leida_solicitante'],
            "sin_leer" => (int)$r['sin_leer'], // (v3) mensajes de chat sin leer
            "articulo_solicitado" => ["id" => (int)$r['sol_id'], "titulo" => $r['sol_titulo'], "categoria" => $r['sol_categoria']],
            "articulo_ofrecido" => ["id" => (int)$r['ofr_id'], "titulo" => $r['ofr_titulo'], "categoria" => $r['ofr_categoria'], "descripcion" => $r['ofr_descripcion']],
            "otro_usuario" => $r['otro_nombre'],
            // Los datos de contacto solo se comparten cuando el trueque se acepta
            "contacto" => $aceptada ? ["email" => $r['otro_email'], "telefono" => $r['otro_telefono']] : null
        ];
    }
    $stmt->close();
    return $lista;
}

// El receptor acepta o rechaza una propuesta pendiente
function responderPropuesta($data) {
    if (!haySesion()) {
        responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
        return;
    }
    $decision = $data['decision'] ?? '';
    if (!in_array($decision, ['aceptar', 'rechazar'], true)) {
        responder(400, ["status" => "error", "mensaje" => "Decisión no válida (usa 'aceptar' o 'rechazar')"]);
        return;
    }

    $conn = getDBConnection();
    $idUsuario = (int)$_SESSION['usuario']['id'];
    $idPropuesta = (int)($data['id'] ?? 0);

    try {
        $conn->begin_transaction();

        // FOR UPDATE bloquea la fila para que dos respuestas al mismo tiempo no choquen
        $stmt = $conn->prepare("SELECT articulo_solicitado_id, articulo_ofrecido_id FROM propuestas
                                WHERE id = ? AND receptor_id = ? AND estado = 'pendiente' FOR UPDATE");
        $stmt->bind_param("ii", $idPropuesta, $idUsuario);
        $stmt->execute();
        $prop = $stmt->get_result()->fetch_assoc();
        $stmt->close();

        if (!$prop) {
            $conn->rollback();
            responder(404, ["status" => "error", "mensaje" => "La propuesta no existe o ya fue respondida"]);
            $conn->close();
            return;
        }

        $sol = (int)$prop['articulo_solicitado_id'];
        $ofr = (int)$prop['articulo_ofrecido_id'];

        if ($decision === 'rechazar') {
            $stmt = $conn->prepare("UPDATE propuestas SET estado = 'rechazada', fecha_respuesta = NOW(), leida_receptor = 1, leida_solicitante = 0 WHERE id = ?");
            $stmt->bind_param("i", $idPropuesta);
            $stmt->execute();
            $stmt->close();
            $conn->commit();
            echo json_encode(["status" => "success", "mensaje" => "Propuesta rechazada"]);
            $conn->close();
            return;
        }

        // Aceptar: los dos artículos deben seguir disponibles
        $stmt = $conn->prepare("SELECT COUNT(*) AS total FROM articulos WHERE id IN (?, ?) AND estado = 'disponible' FOR UPDATE");
        $stmt->bind_param("ii", $sol, $ofr);
        $stmt->execute();
        $disponibles = (int)$stmt->get_result()->fetch_assoc()['total'];
        $stmt->close();

        if ($disponibles < 2) {
            $conn->rollback();
            responder(400, ["status" => "error", "mensaje" => "Uno de los artículos ya fue intercambiado, no se puede aceptar"]);
            $conn->close();
            return;
        }

        $stmt = $conn->prepare("UPDATE propuestas SET estado = 'aceptada', fecha_respuesta = NOW(), leida_receptor = 1, leida_solicitante = 0 WHERE id = ?");
        $stmt->bind_param("i", $idPropuesta);
        $stmt->execute();
        $stmt->close();

        $stmt = $conn->prepare("UPDATE articulos SET estado = 'intercambiado' WHERE id IN (?, ?)");
        $stmt->bind_param("ii", $sol, $ofr);
        $stmt->execute();
        $stmt->close();

        // Cualquier otra propuesta pendiente que use alguno de estos dos artículos ya no se puede cumplir
        $stmt = $conn->prepare("UPDATE propuestas SET estado = 'rechazada', fecha_respuesta = NOW(), leida_solicitante = 0
                                WHERE estado = 'pendiente' AND id <> ?
                                  AND (articulo_solicitado_id IN (?, ?) OR articulo_ofrecido_id IN (?, ?))");
        $stmt->bind_param("iiiii", $idPropuesta, $sol, $ofr, $sol, $ofr);
        $stmt->execute();
        $stmt->close();

        $conn->commit();
        echo json_encode(["status" => "success", "mensaje" => "¡Trueque aceptado! Ya puedes ver los datos de contacto para coordinar el intercambio."]);
    } catch (Throwable $e) {
        $conn->rollback();
        responder(500, ["status" => "error", "mensaje" => "Error al responder la propuesta"]);
    }
    $conn->close();
}

// El solicitante cancela una propuesta que envió y sigue pendiente
function cancelarPropuesta($data) {
    if (!haySesion()) {
        responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
        return;
    }
    $conn = getDBConnection();
    $idUsuario = (int)$_SESSION['usuario']['id'];
    $idPropuesta = (int)($data['id'] ?? 0);

    // leida_receptor = 1: si el receptor no la había visto, ya no le aparece como nueva
    $stmt = $conn->prepare("UPDATE propuestas SET estado = 'cancelada', fecha_respuesta = NOW(), leida_receptor = 1
                            WHERE id = ? AND solicitante_id = ? AND estado = 'pendiente'");
    $stmt->bind_param("ii", $idPropuesta, $idUsuario);
    $stmt->execute();

    if ($stmt->affected_rows > 0) {
        echo json_encode(["status" => "success", "mensaje" => "Propuesta cancelada"]);
    } else {
        responder(404, ["status" => "error", "mensaje" => "La propuesta no existe o ya fue respondida"]);
    }
    $stmt->close();
    $conn->close();
}

// Al abrir el perfil, todo lo que el usuario ya vio deja de contarse como nuevo
function marcarPropuestasLeidas() {
    if (!haySesion()) {
        responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
        return;
    }
    $conn = getDBConnection();
    $idUsuario = (int)$_SESSION['usuario']['id'];

    $stmt = $conn->prepare("UPDATE propuestas SET leida_receptor = 1 WHERE receptor_id = ? AND leida_receptor = 0");
    $stmt->bind_param("i", $idUsuario);
    $stmt->execute();
    $stmt->close();

    $stmt = $conn->prepare("UPDATE propuestas SET leida_solicitante = 1 WHERE solicitante_id = ? AND leida_solicitante = 0");
    $stmt->bind_param("i", $idUsuario);
    $stmt->execute();
    $stmt->close();

    echo json_encode(["status" => "success"]);
    $conn->close();
}
// -- Fin nuevo ---------------------------------

// -- Nuevo -------------------------------------
// ============================================================
// v3: MODERADOR, ESTADÍSTICAS, IMÁGENES, CHAT, TRUEQUE EN PROCESO,
//     RESEÑAS Y REPORTES
// ============================================================

// Admin y moderador pueden moderar artículos y revisar reportes
function esModerador() {
    return isset($_SESSION['usuario']) && in_array($_SESSION['usuario']['rol'], ['admin', 'moderador'], true);
}

function motivosReporte() {
    return [
        'no_se_presento'  => 'No se presentó al intercambio',
        'producto_danado' => 'El producto estaba roto o dañado',
        'no_coincide'     => 'No se parecía a lo publicado',
        'comportamiento'  => 'Comportamiento inapropiado o grosero',
        'fraude'          => 'Intento de fraude o estafa',
        'otro'            => 'Otro motivo'
    ];
}

// Estadísticas reales para el inicio
function obtenerEstadisticas($conn) {
    $usuarios = (int)$conn->query("SELECT COUNT(*) AS t FROM usuarios")->fetch_assoc()['t'];
    $trueques = (int)$conn->query("SELECT COUNT(*) AS t FROM propuestas WHERE estado = 'completada'")->fetch_assoc()['t'];
    $fila = $conn->query("SELECT AVG(estrellas) AS promedio, COUNT(*) AS total FROM resenas")->fetch_assoc();
    $totalResenas = (int)$fila['total'];
    return [
        "usuarios" => $usuarios,
        "trueques" => $trueques,
        "satisfaccion" => $totalResenas ? (int)round(((float)$fila['promedio'] / 5) * 100) : null,
        "resenas" => $totalResenas
    ];
}

// Promedio de estrellas que ha recibido un usuario
function calificacionUsuario($conn, $idUsuario) {
    $stmt = $conn->prepare("SELECT AVG(estrellas) AS promedio, COUNT(*) AS total FROM resenas WHERE calificado_id = ?");
    $stmt->bind_param("i", $idUsuario);
    $stmt->execute();
    $f = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    return ["promedio" => $f['total'] ? round((float)$f['promedio'], 1) : null, "total" => (int)$f['total']];
}

// ---------------- Imágenes ----------------
function carpetaUploads() {
    return __DIR__ . '/uploads/articulos';
}

// Junta los archivos de imagen_principal e imagenes_secundarias[] en una sola lista validada.
// Devuelve [lista, error]. Cada elemento: tmp, tamano, extension, es_principal
function validarImagenesSubidas() {
    $maxArchivos = maxImagenesArticulo(); // (v10) antes 20
    $archivos = [];

    if (!empty($_FILES['imagen_principal']) && $_FILES['imagen_principal']['error'] !== UPLOAD_ERR_NO_FILE) {
        $archivos[] = $_FILES['imagen_principal'] + ['es_principal' => 1];
    }
    if (!empty($_FILES['imagenes_secundarias']) && is_array($_FILES['imagenes_secundarias']['name'])) {
        foreach ($_FILES['imagenes_secundarias']['name'] as $i => $nombre) {
            if ($_FILES['imagenes_secundarias']['error'][$i] === UPLOAD_ERR_NO_FILE) continue;
            $archivos[] = [
                'name' => $nombre,
                'tmp_name' => $_FILES['imagenes_secundarias']['tmp_name'][$i],
                'error' => $_FILES['imagenes_secundarias']['error'][$i],
                'size' => $_FILES['imagenes_secundarias']['size'][$i],
                'es_principal' => 0
            ];
        }
    }

    // -- Nuevo -------------------------------------
    // (v10) La revisión de cada archivo se movió a validarListaImagenes() para usarla también al editar
    [$lista, $error] = validarListaImagenes($archivos, $maxArchivos);
    if ($error) return [[], $error];

    // Si no mandaron principal, la primera secundaria pasa a ser la principal
    if ($lista && !array_filter($lista, fn($x) => $x['es_principal'])) $lista[0]['es_principal'] = 1;
    return [$lista, null];
}

function maxImagenesArticulo() {
    return 5;
}

// Archivos de un input múltiple (name="campo[]") en el mismo formato que los demás
function archivosDeCampo($campo) {
    $archivos = [];
    if (empty($_FILES[$campo]) || !is_array($_FILES[$campo]['name'])) return $archivos;
    foreach ($_FILES[$campo]['name'] as $i => $nombre) {
        if ($_FILES[$campo]['error'][$i] === UPLOAD_ERR_NO_FILE) continue;
        $archivos[] = [
            'name' => $nombre,
            'tmp_name' => $_FILES[$campo]['tmp_name'][$i],
            'error' => $_FILES[$campo]['error'][$i],
            'size' => $_FILES[$campo]['size'][$i],
            'es_principal' => 0
        ];
    }
    return $archivos;
}

// Revisa tipo real, tamaño y cantidad. Devuelve [lista, error]
function validarListaImagenes($archivos, $maxArchivos) {
    $tipos = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif'];
    $limiteTotal = 10 * 1024 * 1024;
    if (count($archivos) > $maxArchivos) return [[], "Un artículo puede tener máximo $maxArchivos imágenes"];
// -- Fin nuevo ---------------------------------

    $total = 0;
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $lista = [];
    foreach ($archivos as $a) {
        if ($a['error'] === UPLOAD_ERR_INI_SIZE || $a['error'] === UPLOAD_ERR_FORM_SIZE) return [[], "Las imágenes pasan del límite de 10 MB"];
        if ($a['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($a['tmp_name'])) return [[], "No se pudo recibir una de las imágenes"];
        // Se revisa el contenido real del archivo, no la extensión que trae el nombre
        $mime = $finfo->file($a['tmp_name']);
        if (!isset($tipos[$mime]) || @getimagesize($a['tmp_name']) === false) {
            return [[], "\"" . basename($a['name']) . "\" no es una imagen válida (usa JPG, PNG, WEBP o GIF)"];
        }
        $total += (int)$a['size'];
        // -- Nuevo -------------------------------------
        // (v8) En la base (Render + TiDB) cada imagen puede pesar máximo 5 MB: TiDB no acepta filas de más de 6 MB
        if (imagenesEnBD() && (int)$a['size'] > limiteImagenBD()) {
            return [[], "\"" . basename($a['name']) . "\" pesa más de 5 MB. Cada imagen puede pesar máximo 5 MB."];
        }
        // -- Fin nuevo ---------------------------------
        $lista[] = ['tmp' => $a['tmp_name'], 'tamano' => (int)$a['size'], 'extension' => $tipos[$mime], 'mime' => $mime, 'es_principal' => $a['es_principal']]; // (v8) + mime
    }
    if ($total > $limiteTotal) return [[], "Las imágenes suman más de 10 MB"];
    return [$lista, null]; // (v10) la principal se decide en quien llama
}

// Mueve las imágenes ya validadas a uploads/articulos y las registra. Devuelve las rutas guardadas.
function guardarImagenesArticulo($conn, $idArticulo, $lista) {
    $carpeta = carpetaUploads();
    if (!imagenesEnBD() && !is_dir($carpeta) && !mkdir($carpeta, 0755, true)) { // (v8) en modo BD no hace falta carpeta
        throw new RuntimeException("No se pudo crear la carpeta de imágenes");
    }
    $guardadas = [];
    $stmt = $conn->prepare("INSERT INTO imagenes_articulo (articulo_id, ruta, es_principal, orden, tamano_bytes) VALUES (?, ?, ?, ?, ?)");
    foreach ($lista as $orden => $img) {
        $ruta = guardarArchivoImagenArticulo($conn, $img); // (v10) se movió a su propia función
        $guardadas[] = $ruta;
        $stmt->bind_param("isiii", $idArticulo, $ruta, $img['es_principal'], $orden, $img['tamano']);
        $stmt->execute();
    }
    $stmt->close();
    return $guardadas;
}

// -- Nuevo -------------------------------------
// (v10) Guarda UNA imagen ya validada (en disco o en la base) y devuelve su ruta pública
function guardarArchivoImagenArticulo($conn, $img) {
    // (v8) En Render el disco se borra al dormirse el servidor: la imagen se guarda dentro de la base
    if (imagenesEnBD()) {
        return guardarArchivoEnBD($conn, $img['tmp'], $img['mime'], $img['tamano']);
    }
    $carpeta = carpetaUploads();
    if (!is_dir($carpeta) && !mkdir($carpeta, 0755, true)) {
        throw new RuntimeException("No se pudo crear la carpeta de imágenes");
    }
    // Nombre aleatorio: nunca se usa el nombre que mandó el usuario
    $nombre = bin2hex(random_bytes(16)) . '.' . $img['extension'];
    if (!move_uploaded_file($img['tmp'], "$carpeta/$nombre")) {
        throw new RuntimeException("No se pudo guardar una imagen");
    }
    return "uploads/articulos/$nombre";
}

// Agrega a cada artículo la lista completa de sus fotos (principal primero). Una sola consulta.
function agregarListaImagenes($conn, array &$articulos) {
    $ids = array_values(array_unique(array_map(fn($a) => (int)$a['id'], $articulos)));
    $mapa = [];
    if ($ids) {
        $res = $conn->query("SELECT articulo_id, ruta FROM imagenes_articulo WHERE articulo_id IN (" . implode(',', $ids) . ")
                             ORDER BY articulo_id, es_principal DESC, orden ASC, id ASC");
        while ($r = $res->fetch_assoc()) $mapa[(int)$r['articulo_id']][] = $r['ruta'];
    }
    foreach ($articulos as &$a) $a['imagenes'] = $mapa[(int)$a['id']] ?? [];
    unset($a);
}
// -- Fin nuevo ---------------------------------

function borrarArchivosImagen($rutas, $conn = null) { // (v8) + $conn para borrar las guardadas en la base
    foreach ($rutas as $ruta) {
        // Solo se borran archivos dentro de uploads/articulos
        if (preg_match('#^uploads/articulos/[a-f0-9]{32}\.(jpg|png|webp|gif)$#', $ruta)) {
            @unlink(__DIR__ . '/' . $ruta);
        }
        // -- Nuevo -------------------------------------
        elseif ($conn) {
            borrarArchivoDeBD($conn, $ruta);
        }
        // -- Fin nuevo ---------------------------------
    }
}

// -- Nuevo -------------------------------------
// (v8) IMÁGENES DENTRO DE LA BASE (modo de Render)
// Con ALMACEN_IMAGENES=bd (variable de entorno) las fotos y la evidencia de apelaciones se guardan en la
// tabla archivos_bd y se sirven con imagen.php?f=<clave>. La clave son 32 caracteres aleatorios, igual
// que antes el nombre del archivo, así que no se pueden adivinar. Sin la variable, todo sigue en disco.
function imagenesEnBD() {
    return getenv('ALMACEN_IMAGENES') === 'bd';
}

function limiteImagenBD() {
    return 5 * 1024 * 1024;
}

// Guarda el archivo subido en archivos_bd y devuelve la ruta pública (imagen.php?f=...)
function guardarArchivoEnBD($conn, $tmp, $mime, $tamano) {
    $clave = bin2hex(random_bytes(16));
    $stmt = $conn->prepare("INSERT INTO archivos_bd (clave, mime, tamano, datos) VALUES (?, ?, ?, ?)");
    $nulo = null;
    $stmt->bind_param("ssib", $clave, $mime, $tamano, $nulo);
    // El contenido se manda en pedazos de 512 KB para no chocar con el tamaño máximo de paquete
    $f = fopen($tmp, 'rb');
    if (!$f) throw new RuntimeException("No se pudo leer una imagen");
    while (!feof($f)) {
        $pedazo = fread($f, 512 * 1024);
        if ($pedazo !== '' && $pedazo !== false) $stmt->send_long_data(3, $pedazo);
    }
    fclose($f);
    $stmt->execute();
    $stmt->close();
    return "imagen.php?f=$clave";
}

function borrarArchivoDeBD($conn, $ruta) {
    if (!preg_match('#^imagen\.php\?f=([a-f0-9]{32})$#', (string)$ruta, $m)) return;
    $stmt = $conn->prepare("DELETE FROM archivos_bd WHERE clave = ?");
    $stmt->bind_param("s", $m[1]);
    $stmt->execute();
    $stmt->close();
}
// -- Fin nuevo ---------------------------------

// Rutas de imágenes de un artículo o de todos los artículos de un usuario (antes de borrarlos)
function rutasImagenes($conn, $columna, $id) {
    $sql = $columna === 'usuario'
        ? "SELECT i.ruta FROM imagenes_articulo i JOIN articulos a ON i.articulo_id = a.id WHERE a.usuario_id = ?"
        : "SELECT ruta FROM imagenes_articulo WHERE articulo_id = ?";
    $stmt = $conn->prepare($sql);
    $stmt->bind_param("i", $id);
    $stmt->execute();
    $res = $stmt->get_result();
    $rutas = [];
    while ($r = $res->fetch_assoc()) $rutas[] = $r['ruta'];
    $stmt->close();
    return $rutas;
}

function imagenesDeArticulo($conn, $idArticulo) {
    $stmt = $conn->prepare("SELECT ruta, es_principal FROM imagenes_articulo WHERE articulo_id = ? ORDER BY es_principal DESC, orden ASC, id ASC");
    $stmt->bind_param("i", $idArticulo);
    $stmt->execute();
    $res = $stmt->get_result();
    $lista = [];
    while ($r = $res->fetch_assoc()) $lista[] = $r['ruta'];
    $stmt->close();
    return $lista;
}

// ---------------- Chat ----------------
function contarMensajesNuevos($conn, $idUsuario) {
    $stmt = $conn->prepare("SELECT COUNT(*) AS total FROM mensajes m JOIN propuestas p ON m.propuesta_id = p.id
                            WHERE (p.solicitante_id = ? AND m.leido_solicitante = 0)
                               OR (p.receptor_id = ? AND m.leido_receptor = 0)");
    $stmt->bind_param("ii", $idUsuario, $idUsuario);
    $stmt->execute();
    $total = (int)$stmt->get_result()->fetch_assoc()['total'];
    $stmt->close();
    return $total;
}

// Mensaje de un usuario: queda leído para quien lo envía y sin leer para el otro
function agregarMensajeUsuario($conn, $idPropuesta, $idRemitente, $esSolicitante, $texto) {
    $leidoSol = $esSolicitante ? 1 : 0;
    $leidoRec = $esSolicitante ? 0 : 1;
    $stmt = $conn->prepare("INSERT INTO mensajes (propuesta_id, remitente_id, tipo, texto, leido_solicitante, leido_receptor) VALUES (?, ?, 'usuario', ?, ?, ?)");
    $stmt->bind_param("iisii", $idPropuesta, $idRemitente, $texto, $leidoSol, $leidoRec);
    $stmt->execute();
    $id = $conn->insert_id;
    $stmt->close();
    return $id;
}

// Aviso automático: lo ven como nuevo los dos participantes
function agregarMensajeSistema($conn, $idPropuesta, $texto) {
    $stmt = $conn->prepare("INSERT INTO mensajes (propuesta_id, remitente_id, tipo, texto) VALUES (?, NULL, 'sistema', ?)");
    $stmt->bind_param("is", $idPropuesta, $texto);
    $stmt->execute();
    $stmt->close();
}

// Propuesta en la que participa el usuario (como solicitante o receptor), con títulos de los artículos
function propuestaDelUsuario($conn, $idPropuesta, $idUsuario, $bloquear = false) {
    $sql = "SELECT p.*, sol.titulo AS sol_titulo, sol.estado AS sol_estado, sol.usuario_id AS sol_dueno,
                   ofr.titulo AS ofr_titulo, ofr.estado AS ofr_estado,
                   us.nombre AS solicitante_nombre, ur.nombre AS receptor_nombre
            FROM propuestas p
            JOIN articulos sol ON p.articulo_solicitado_id = sol.id
            JOIN articulos ofr ON p.articulo_ofrecido_id = ofr.id
            JOIN usuarios us ON p.solicitante_id = us.id
            JOIN usuarios ur ON p.receptor_id = ur.id
            WHERE p.id = ? AND (p.solicitante_id = ? OR p.receptor_id = ?)" . ($bloquear ? " FOR UPDATE" : "");
    $stmt = $conn->prepare($sql);
    $stmt->bind_param("iii", $idPropuesta, $idUsuario, $idUsuario);
    $stmt->execute();
    $p = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    if ($p) $p['soy_solicitante'] = (int)$p['solicitante_id'] === $idUsuario;
    return $p;
}

// Avisa en el chat de las OTRAS propuestas pendientes que usan alguno de estos artículos.
// $plantilla recibe el título del artículo afectado con %s
function avisarOtrosInteresados($conn, $idPropuestaActual, $sol, $ofr, $titulos, $plantilla, $cerrarComo = null) {
    $stmt = $conn->prepare("SELECT id, articulo_solicitado_id, articulo_ofrecido_id FROM propuestas
                            WHERE estado = 'pendiente' AND id <> ?
                              AND (articulo_solicitado_id IN (?, ?) OR articulo_ofrecido_id IN (?, ?))");
    $stmt->bind_param("iiiii", $idPropuestaActual, $sol, $ofr, $sol, $ofr);
    $stmt->execute();
    $res = $stmt->get_result();
    $otras = [];
    while ($r = $res->fetch_assoc()) $otras[] = $r;
    $stmt->close();

    foreach ($otras as $o) {
        $afectado = in_array((int)$o['articulo_solicitado_id'], [$sol, $ofr], true)
            ? (int)$o['articulo_solicitado_id'] : (int)$o['articulo_ofrecido_id'];
        agregarMensajeSistema($conn, (int)$o['id'], sprintf($plantilla, $titulos[$afectado] ?? 'un artículo'));
        if ($cerrarComo) {
            $up = $conn->prepare("UPDATE propuestas SET estado = ?, fecha_respuesta = NOW(), leida_solicitante = 0 WHERE id = ?");
            $idOtra = (int)$o['id'];
            $up->bind_param("si", $cerrarComo, $idOtra);
            $up->execute();
            $up->close();
        }
    }
    return count($otras);
}

// Lista de conversaciones del usuario (para la barra lateral del chat)
function listarChats($conn, $idUsuario) {
    $sql = "SELECT p.id, p.estado, p.solicitante_id,
                   sol.titulo AS sol_titulo, ofr.titulo AS ofr_titulo,
                   sol.id AS sol_id, ofr.id AS ofr_id,
                   IF(p.solicitante_id = ?, ur.nombre, us.nombre) AS otro_nombre,
                   (SELECT texto FROM mensajes m WHERE m.propuesta_id = p.id ORDER BY m.id DESC LIMIT 1) AS ultimo_texto,
                   (SELECT tipo FROM mensajes m WHERE m.propuesta_id = p.id ORDER BY m.id DESC LIMIT 1) AS ultimo_tipo,
                   COALESCE((SELECT MAX(fecha) FROM mensajes m WHERE m.propuesta_id = p.id), p.fecha_creacion) AS ultima_actividad,
                   (SELECT COUNT(*) FROM mensajes m WHERE m.propuesta_id = p.id
                      AND ((p.solicitante_id = ? AND m.leido_solicitante = 0) OR (p.receptor_id = ? AND m.leido_receptor = 0))) AS sin_leer
            FROM propuestas p
            JOIN articulos sol ON p.articulo_solicitado_id = sol.id
            JOIN articulos ofr ON p.articulo_ofrecido_id = ofr.id
            JOIN usuarios us ON p.solicitante_id = us.id
            JOIN usuarios ur ON p.receptor_id = ur.id
            WHERE p.solicitante_id = ? OR p.receptor_id = ?
            ORDER BY ultima_actividad DESC, p.id DESC";
    $stmt = $conn->prepare($sql);
    $stmt->bind_param("iiiii", $idUsuario, $idUsuario, $idUsuario, $idUsuario, $idUsuario);
    $stmt->execute();
    $res = $stmt->get_result();
    $chats = [];
    while ($r = $res->fetch_assoc()) {
        $soySol = (int)$r['solicitante_id'] === $idUsuario;
        $chats[] = [
            "id" => (int)$r['id'],
            "estado" => $r['estado'],
            "otro_usuario" => $r['otro_nombre'],
            // "suyo" = el artículo del otro; "mio" = el mío
            "articulo_suyo" => $soySol ? $r['sol_titulo'] : $r['ofr_titulo'],
            "articulo_mio" => $soySol ? $r['ofr_titulo'] : $r['sol_titulo'],
            "imagen_suya" => imagenesDeArticulo($conn, (int)($soySol ? $r['sol_id'] : $r['ofr_id']))[0] ?? null,
            "ultimo_mensaje" => $r['ultimo_texto'],
            "ultimo_es_sistema" => $r['ultimo_tipo'] === 'sistema',
            "ultima_actividad" => $r['ultima_actividad'],
            "sin_leer" => (int)$r['sin_leer']
        ];
    }
    $stmt->close();
    return $chats;
}

// Detalle de una conversación; al abrirla se marcan como leídos sus mensajes
function detalleChat($conn, $idPropuesta, $idUsuario) {
    $p = propuestaDelUsuario($conn, $idPropuesta, $idUsuario);
    if (!$p) return null;
    $soySol = $p['soy_solicitante'];

    $stmt = $conn->prepare("SELECT m.id, m.tipo, m.texto, m.fecha, m.remitente_id, u.nombre AS autor
                            FROM mensajes m LEFT JOIN usuarios u ON m.remitente_id = u.id
                            WHERE m.propuesta_id = ? ORDER BY m.id ASC");
    $stmt->bind_param("i", $idPropuesta);
    $stmt->execute();
    $res = $stmt->get_result();
    $mensajes = [];
    while ($m = $res->fetch_assoc()) {
        $mensajes[] = [
            "id" => (int)$m['id'],
            "tipo" => $m['tipo'],
            "texto" => $m['texto'],
            "fecha" => $m['fecha'],
            "mio" => (int)$m['remitente_id'] === $idUsuario,
            "autor" => $m['autor']
        ];
    }
    $stmt->close();

    // Marcar como leído todo lo de esta conversación para mí
    $col = $soySol ? 'leido_solicitante' : 'leido_receptor';
    $colProp = $soySol ? 'leida_solicitante' : 'leida_receptor';
    $conn->query("UPDATE mensajes SET $col = 1 WHERE propuesta_id = " . (int)$idPropuesta . " AND $col = 0");
    $conn->query("UPDATE propuestas SET $colProp = 1 WHERE id = " . (int)$idPropuesta);

    $idOtro = (int)($soySol ? $p['receptor_id'] : $p['solicitante_id']);
    $idSuyo = (int)($soySol ? $p['articulo_solicitado_id'] : $p['articulo_ofrecido_id']);
    $idMio = (int)($soySol ? $p['articulo_ofrecido_id'] : $p['articulo_solicitado_id']);

    $stmt = $conn->prepare("SELECT id FROM resenas WHERE propuesta_id = ? AND autor_id = ?");
    $stmt->bind_param("ii", $idPropuesta, $idUsuario);
    $stmt->execute();
    $yaCalifique = $stmt->get_result()->num_rows > 0;
    $stmt->close();

    // Si la propuesta sigue pendiente pero uno de los artículos ya está en otro trueque
    $aviso = null;
    if ($p['estado'] === 'pendiente') {
        if ($p['sol_estado'] === 'en_proceso') $aviso = "«{$p['sol_titulo']}» está en proceso de trueque con otro usuario. Esta propuesta sigue en espera por si ese trueque no se concreta.";
        elseif ($p['ofr_estado'] === 'en_proceso') $aviso = "«{$p['ofr_titulo']}» está en proceso de otro trueque. Esta propuesta sigue en espera.";
    }

    $aceptadaOCompletada = in_array($p['estado'], ['aceptada', 'completada'], true);
    $contacto = null;
    if ($aceptadaOCompletada) {
        $stmt = $conn->prepare("SELECT email, telefono FROM usuarios WHERE id = ?");
        $stmt->bind_param("i", $idOtro);
        $stmt->execute();
        $contacto = $stmt->get_result()->fetch_assoc();
        $stmt->close();
    }

    return [
        "id" => (int)$p['id'],
        "estado" => $p['estado'],
        "soy" => $soySol ? 'solicitante' : 'receptor',
        "otro_usuario" => [
            "nombre" => $soySol ? $p['receptor_nombre'] : $p['solicitante_nombre'],
            "calificacion" => calificacionUsuario($conn, $idOtro)
        ],
        "articulo_suyo" => [
            "id" => $idSuyo,
            "titulo" => $soySol ? $p['sol_titulo'] : $p['ofr_titulo'],
            "estado" => $soySol ? $p['sol_estado'] : $p['ofr_estado'],
            "imagen" => imagenesDeArticulo($conn, $idSuyo)[0] ?? null
        ],
        "articulo_mio" => [
            "id" => $idMio,
            "titulo" => $soySol ? $p['ofr_titulo'] : $p['sol_titulo'],
            "estado" => $soySol ? $p['ofr_estado'] : $p['sol_estado'],
            "imagen" => imagenesDeArticulo($conn, $idMio)[0] ?? null
        ],
        "aviso" => $aviso,
        // Concretar: solo el dueño del artículo pedido, con la propuesta pendiente y ambos artículos libres
        "puedo_concretar" => !$soySol && $p['estado'] === 'pendiente' && $p['sol_estado'] === 'disponible' && $p['ofr_estado'] === 'disponible',
        "puedo_cancelar" => in_array($p['estado'], ['pendiente', 'aceptada'], true),
        "puedo_finalizar" => $p['estado'] === 'aceptada',
        "puedo_escribir" => in_array($p['estado'], ['pendiente', 'aceptada', 'completada'], true),
        "ya_califique" => $yaCalifique,
        "contacto" => $contacto,
        "mensajes" => $mensajes
    ];
}

function enviarMensaje($conn, $data) {
    if (!haySesion()) return responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
    $idUsuario = (int)$_SESSION['usuario']['id'];
    $idPropuesta = (int)($data['propuesta_id'] ?? 0);
    $texto = trim($data['texto'] ?? '');

    $largo = mb_strlen($texto);
    if ($largo < 1 || $largo > 1000) return responder(400, ["status" => "error", "mensaje" => "El mensaje debe tener entre 1 y 1000 caracteres"]);

    $p = propuestaDelUsuario($conn, $idPropuesta, $idUsuario);
    if (!$p) return responder(404, ["status" => "error", "mensaje" => "La conversación no existe"]);
    if (in_array($p['estado'], ['rechazada', 'cancelada'], true)) {
        return responder(400, ["status" => "error", "mensaje" => "Este trueque ya se cerró; no se pueden enviar mensajes"]);
    }

    $id = agregarMensajeUsuario($conn, $idPropuesta, $idUsuario, $p['soy_solicitante'], $texto);
    // (v6) toast para el otro participante
    $idOtro = (int)($p['soy_solicitante'] ? $p['receptor_id'] : $p['solicitante_id']);
    registrarEvento($conn, 'usuario', $idOtro, 'mensaje', "Nuevo mensaje de " . $_SESSION['usuario']['nombre'] . ": " . mb_substr($texto, 0, 60) . (mb_strlen($texto) > 60 ? '…' : ''),
        "chat.html?propuesta=$idPropuesta", 'Abrir chat');
    echo json_encode(["status" => "success", "id" => $id]);
}

// ---------------- Trueque: concretar, cancelar, finalizar ----------------

// Concretar (aceptar) o rechazar. Al concretar el trueque queda "en proceso": los artículos se
// apartan y las demás propuestas sobre ellos siguen en espera con un aviso en su chat.
function responderPropuestaV3($data) {
    if (!haySesion()) return responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
    $decision = $data['decision'] ?? '';
    if (!in_array($decision, ['aceptar', 'rechazar'], true)) {
        return responder(400, ["status" => "error", "mensaje" => "Decisión no válida (usa 'aceptar' o 'rechazar')"]);
    }
    $conn = getDBConnection();
    $idUsuario = (int)$_SESSION['usuario']['id'];
    $idPropuesta = (int)($data['id'] ?? 0);
    $nombre = $_SESSION['usuario']['nombre'];

    try {
        $conn->begin_transaction();
        $p = propuestaDelUsuario($conn, $idPropuesta, $idUsuario, true);
        if (!$p || $p['soy_solicitante'] || $p['estado'] !== 'pendiente') {
            $conn->rollback();
            responder(404, ["status" => "error", "mensaje" => "La propuesta no existe o ya fue respondida"]);
            $conn->close();
            return;
        }
        $sol = (int)$p['articulo_solicitado_id'];
        $ofr = (int)$p['articulo_ofrecido_id'];

        if ($decision === 'rechazar') {
            $conn->query("UPDATE propuestas SET estado = 'rechazada', fecha_respuesta = NOW(), leida_receptor = 1, leida_solicitante = 0 WHERE id = $idPropuesta");
            agregarMensajeSistema($conn, $idPropuesta, "$nombre rechazó la propuesta.");
            registrarEvento($conn, 'usuario', (int)$p['solicitante_id'], 'trueque', "$nombre rechazó tu propuesta por «{$p['sol_titulo']}»", "chat.html?propuesta=$idPropuesta", 'Ver chat'); // (v6)
            $conn->commit();
            echo json_encode(["status" => "success", "mensaje" => "Propuesta rechazada"]);
            $conn->close();
            return;
        }

        $stmt = $conn->prepare("SELECT COUNT(*) AS total FROM articulos WHERE id IN (?, ?) AND estado = 'disponible' FOR UPDATE");
        $stmt->bind_param("ii", $sol, $ofr);
        $stmt->execute();
        $libres = (int)$stmt->get_result()->fetch_assoc()['total'];
        $stmt->close();
        if ($libres < 2) {
            $conn->rollback();
            responder(400, ["status" => "error", "mensaje" => "Uno de los artículos ya está en otro trueque; no se puede concretar ahora"]);
            $conn->close();
            return;
        }

        $conn->query("UPDATE propuestas SET estado = 'aceptada', fecha_respuesta = NOW(), leida_receptor = 1, leida_solicitante = 0 WHERE id = $idPropuesta");
        $conn->query("UPDATE articulos SET estado = 'en_proceso' WHERE id IN ($sol, $ofr)");
        agregarMensajeSistema($conn, $idPropuesta, "$nombre concretó el trueque. Ahora está EN PROCESO: pónganse de acuerdo para hacer el intercambio y, cuando se realice, presionen «Finalizar trueque».");
        avisarOtrosInteresados($conn, $idPropuesta, $sol, $ofr,
            [$sol => $p['sol_titulo'], $ofr => $p['ofr_titulo']],
            "⚠ «%s» está en proceso de trueque con otro usuario. Esta propuesta queda en espera por si ese trueque no se concreta.");
        registrarEvento($conn, 'usuario', (int)$p['solicitante_id'], 'trueque', "¡$nombre aceptó tu propuesta por «{$p['sol_titulo']}»! El trueque está en proceso", "chat.html?propuesta=$idPropuesta", 'Ir al chat'); // (v6)
        $conn->commit();
        echo json_encode(["status" => "success", "mensaje" => "¡Trueque concretado! Está en proceso: coordinen el intercambio por el chat."]);
    } catch (Throwable $e) {
        $conn->rollback();
        error_log('Troqly responderPropuesta: ' . $e->getMessage());
        responder(500, ["status" => "error", "mensaje" => "Error al responder la propuesta"]);
    }
    $conn->close();
}

// Cancelar: pendiente (el solicitante la retira o el receptor la rechaza) o en proceso (cualquiera de los dos)
function cancelarTrueque($data) {
    if (!haySesion()) return responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
    $conn = getDBConnection();
    $idUsuario = (int)$_SESSION['usuario']['id'];
    $idPropuesta = (int)($data['id'] ?? 0);
    $nombre = $_SESSION['usuario']['nombre'];

    try {
        $conn->begin_transaction();
        $p = propuestaDelUsuario($conn, $idPropuesta, $idUsuario, true);
        if (!$p || !in_array($p['estado'], ['pendiente', 'aceptada'], true)) {
            $conn->rollback();
            responder(404, ["status" => "error", "mensaje" => "Este trueque ya no se puede cancelar"]);
            $conn->close();
            return;
        }
        $sol = (int)$p['articulo_solicitado_id'];
        $ofr = (int)$p['articulo_ofrecido_id'];
        // El aviso queda como no leído para el otro participante
        $avisoOtro = $p['soy_solicitante'] ? 'leida_receptor = 0' : 'leida_solicitante = 0';

        if ($p['estado'] === 'pendiente') {
            $nuevo = $p['soy_solicitante'] ? 'cancelada' : 'rechazada';
            $conn->query("UPDATE propuestas SET estado = '$nuevo', fecha_respuesta = NOW(), $avisoOtro WHERE id = $idPropuesta");
            agregarMensajeSistema($conn, $idPropuesta, $p['soy_solicitante'] ? "$nombre retiró la propuesta." : "$nombre rechazó la propuesta.");
        } else {
            $conn->query("UPDATE propuestas SET estado = 'cancelada', fecha_respuesta = NOW(), $avisoOtro WHERE id = $idPropuesta");
            $conn->query("UPDATE articulos SET estado = 'disponible' WHERE id IN ($sol, $ofr) AND estado = 'en_proceso'");
            agregarMensajeSistema($conn, $idPropuesta, "$nombre canceló el trueque. Los dos artículos vuelven a estar disponibles.");
            avisarOtrosInteresados($conn, $idPropuesta, $sol, $ofr,
                [$sol => $p['sol_titulo'], $ofr => $p['ofr_titulo']],
                "✅ «%s» vuelve a estar disponible: el otro trueque se canceló.");
        }
        registrarEvento($conn, 'usuario', (int)($p['soy_solicitante'] ? $p['receptor_id'] : $p['solicitante_id']), 'trueque',
            "$nombre canceló el trueque de «{$p['sol_titulo']}»", "chat.html?propuesta=$idPropuesta", 'Ver chat'); // (v6)
        $conn->commit();
        echo json_encode(["status" => "success", "mensaje" => "Trueque cancelado"]);
    } catch (Throwable $e) {
        $conn->rollback();
        error_log('Troqly cancelarTrueque: ' . $e->getMessage());
        responder(500, ["status" => "error", "mensaje" => "Error al cancelar"]);
    }
    $conn->close();
}

// Finalizar: el intercambio se hizo. Los artículos quedan no disponibles (dejan de verse en el inicio)
// y se cierran las demás propuestas que dependían de ellos.
function finalizarTrueque($data) {
    if (!haySesion()) return responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
    $conn = getDBConnection();
    $idUsuario = (int)$_SESSION['usuario']['id'];
    $idPropuesta = (int)($data['id'] ?? 0);
    $nombre = $_SESSION['usuario']['nombre'];

    try {
        $conn->begin_transaction();
        $p = propuestaDelUsuario($conn, $idPropuesta, $idUsuario, true);
        if (!$p || $p['estado'] !== 'aceptada') {
            $conn->rollback();
            responder(400, ["status" => "error", "mensaje" => "Solo se puede finalizar un trueque que esté en proceso"]);
            $conn->close();
            return;
        }
        $sol = (int)$p['articulo_solicitado_id'];
        $ofr = (int)$p['articulo_ofrecido_id'];
        $avisoOtro = $p['soy_solicitante'] ? 'leida_receptor = 0' : 'leida_solicitante = 0';

        $conn->query("UPDATE propuestas SET estado = 'completada', fecha_finalizacion = NOW(), $avisoOtro WHERE id = $idPropuesta");
        $conn->query("UPDATE articulos SET estado = 'intercambiado' WHERE id IN ($sol, $ofr)");
        agregarMensajeSistema($conn, $idPropuesta, "🎉 $nombre finalizó el trueque con éxito. ¡Gracias por usar Troqly! Califiquen su experiencia.");
        avisarOtrosInteresados($conn, $idPropuesta, $sol, $ofr,
            [$sol => $p['sol_titulo'], $ofr => $p['ofr_titulo']],
            "«%s» ya fue intercambiado con otro usuario, así que esta propuesta se cerró.", 'rechazada');
        registrarEvento($conn, 'usuario', (int)($p['soy_solicitante'] ? $p['receptor_id'] : $p['solicitante_id']), 'trueque',
            "$nombre finalizó el trueque de «{$p['sol_titulo']}». ¡Califica tu experiencia!", "chat.html?propuesta=$idPropuesta", 'Calificar'); // (v6)
        $conn->commit();
        echo json_encode(["status" => "success", "mensaje" => "¡Trueque finalizado con éxito!"]);
    } catch (Throwable $e) {
        $conn->rollback();
        error_log('Troqly finalizarTrueque: ' . $e->getMessage());
        responder(500, ["status" => "error", "mensaje" => "Error al finalizar el trueque"]);
    }
    $conn->close();
}

// ---------------- Reseñas ----------------
function calificarTrueque($conn, $data) {
    if (!haySesion()) return responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
    $idUsuario = (int)$_SESSION['usuario']['id'];
    $idPropuesta = (int)($data['propuesta_id'] ?? 0);
    $estrellas = (int)($data['estrellas'] ?? 0);
    $comentario = trim($data['comentario'] ?? '');

    if ($estrellas < 1 || $estrellas > 5) return responder(400, ["status" => "error", "mensaje" => "Elige de 1 a 5 estrellas"]);
    if (mb_strlen($comentario) > 500) return responder(400, ["status" => "error", "mensaje" => "La reseña no puede pasar de 500 caracteres"]);

    $p = propuestaDelUsuario($conn, $idPropuesta, $idUsuario);
    if (!$p || $p['estado'] !== 'completada') return responder(400, ["status" => "error", "mensaje" => "Solo puedes calificar trueques finalizados"]);

    $idCalificado = (int)($p['soy_solicitante'] ? $p['receptor_id'] : $p['solicitante_id']);
    $comentarioDb = $comentario === '' ? null : $comentario;
    $stmt = $conn->prepare("INSERT IGNORE INTO resenas (propuesta_id, autor_id, calificado_id, estrellas, comentario) VALUES (?, ?, ?, ?, ?)");
    $stmt->bind_param("iiiis", $idPropuesta, $idUsuario, $idCalificado, $estrellas, $comentarioDb);
    $stmt->execute();
    $insertada = $stmt->affected_rows > 0;
    $stmt->close();

    if (!$insertada) return responder(400, ["status" => "error", "mensaje" => "Ya calificaste este trueque"]);
    echo json_encode(["status" => "success", "mensaje" => "¡Gracias por tu calificación!"]);
}

// ---------------- Reportes ----------------
function crearReporte($conn, $data) {
    if (!haySesion()) return responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
    $idUsuario = (int)$_SESSION['usuario']['id'];
    $idPropuesta = (int)($data['propuesta_id'] ?? 0);
    $motivo = $data['motivo'] ?? '';
    $descripcion = trim($data['descripcion'] ?? '');

    if (!array_key_exists($motivo, motivosReporte())) return responder(400, ["status" => "error", "mensaje" => "Elige un motivo"]);
    if ($motivo === 'otro' && mb_strlen($descripcion) < 10) return responder(400, ["status" => "error", "mensaje" => "Describe qué pasó (mínimo 10 caracteres)"]);
    if (mb_strlen($descripcion) > 1000) return responder(400, ["status" => "error", "mensaje" => "La descripción no puede pasar de 1000 caracteres"]);

    $p = propuestaDelUsuario($conn, $idPropuesta, $idUsuario);
    if (!$p) return responder(404, ["status" => "error", "mensaje" => "La conversación no existe"]);

    $idReportado = (int)($p['soy_solicitante'] ? $p['receptor_id'] : $p['solicitante_id']);
    $descDb = $descripcion === '' ? null : $descripcion;
    $stmt = $conn->prepare("INSERT INTO reportes (propuesta_id, reportante_id, reportado_id, motivo, descripcion) VALUES (?, ?, ?, ?, ?)");
    $stmt->bind_param("iiiss", $idPropuesta, $idUsuario, $idReportado, $motivo, $descDb);
    $stmt->execute();
    $idReporte = $conn->insert_id;
    $stmt->close();
    registrarEvento($conn, 'staff', null, 'reporte', "Nuevo reporte generado: " . motivosReporte()[$motivo], "admin.html?tab=reportes&reporte=$idReporte", 'Ir al reporte'); // (v6)
    echo json_encode(["status" => "success", "mensaje" => "Reporte enviado. Un administrador o moderador lo revisará."]);
}

function listarReportes($conn) {
    if (!esModerador()) return responder(403, ["status" => "error", "mensaje" => "Acceso no autorizado"]);
    $filtro = $_GET['estado'] ?? 'pendiente';
    $sql = "SELECT r.id, r.motivo, r.descripcion, r.estado, r.fecha, r.fecha_revision, r.propuesta_id,
                   rep.nombre AS reportante, rep.email AS reportante_email,
                   rdo.nombre AS reportado, rdo.email AS reportado_email,
                   r.reportado_id, rdo.baneado AS reportado_baneado, rdo_rol.nombre AS reportado_rol,
                   (SELECT COUNT(*) FROM advertencias a WHERE a.usuario_id = r.reportado_id AND a.anulada = 0) AS reportado_advertencias, -- (v6) solo vigentes
                   (SELECT COUNT(*) FROM advertencias a WHERE a.reporte_id = r.id) AS advertencia_enviada,
                   rev.nombre AS revisor,
                   sol.titulo AS sol_titulo, ofr.titulo AS ofr_titulo, p.estado AS propuesta_estado
            FROM reportes r
            JOIN usuarios rep ON r.reportante_id = rep.id
            LEFT JOIN usuarios rdo ON r.reportado_id = rdo.id
            LEFT JOIN roles rdo_rol ON rdo.rol_id = rdo_rol.id
            LEFT JOIN usuarios rev ON r.revisado_por = rev.id
            LEFT JOIN propuestas p ON r.propuesta_id = p.id
            LEFT JOIN articulos sol ON p.articulo_solicitado_id = sol.id
            LEFT JOIN articulos ofr ON p.articulo_ofrecido_id = ofr.id";
    if (in_array($filtro, ['pendiente', 'en_apelacion'], true)) { // (v6) + en_apelacion
        $stmt = $conn->prepare($sql . " WHERE r.estado = ? ORDER BY r.fecha ASC");
        $stmt->bind_param("s", $filtro);
    } elseif ($filtro === 'revisado') {
        // (v6) "Revisados" incluye los que ya pasaron por una apelación resuelta
        $stmt = $conn->prepare($sql . " WHERE r.estado IN ('revisado', 'apelacion_aceptada', 'apelacion_rechazada') ORDER BY r.fecha DESC");
    } else {
        $stmt = $conn->prepare($sql . " ORDER BY r.fecha DESC");
    }
    $stmt->execute();
    $res = $stmt->get_result();
    $motivos = motivosReporte();
    $lista = [];
    while ($r = $res->fetch_assoc()) {
        $r['motivo_texto'] = $motivos[$r['motivo']] ?? $r['motivo'];
        $lista[] = $r;
    }
    $stmt->close();
    $pendientes = (int)$conn->query("SELECT COUNT(*) AS t FROM reportes WHERE estado = 'pendiente'")->fetch_assoc()['t'];
    echo json_encode(["status" => "success", "reportes" => $lista, "pendientes" => $pendientes, "limite" => limiteAdvertencias()]); // (v5) + limite
}

function revisarReporte($data) {
    if (!esModerador()) return responder(403, ["status" => "error", "mensaje" => "Acceso no autorizado"]);
    $conn = getDBConnection();
    $id = (int)($data['id'] ?? 0);
    $idRevisor = (int)$_SESSION['usuario']['id'];
    $stmt = $conn->prepare("UPDATE reportes SET estado = 'revisado', revisado_por = ?, fecha_revision = NOW() WHERE id = ? AND estado = 'pendiente'");
    $stmt->bind_param("ii", $idRevisor, $id);
    $stmt->execute();
    $ok = $stmt->affected_rows > 0;
    $stmt->close();
    $conn->close();
    if (!$ok) return responder(404, ["status" => "error", "mensaje" => "El reporte no existe o ya fue revisado"]);
    echo json_encode(["status" => "success", "mensaje" => "Reporte marcado como revisado"]);
}
// -- Fin nuevo ---------------------------------

// -- Nuevo -------------------------------------
// (v4) Reglas para cambiar roles desde el panel:
//  - Solo se puede asignar 'user' o 'moderador' (nunca 'admin').
//  - A un administrador no se le cambia el rol (solo se pueden editar sus datos).
// Devuelve el mensaje de error o null si el cambio es válido.
function validarCambioDeRol($conn, $idUsuario, $rolNuevo) {
    $stmt = $conn->prepare("SELECT r.nombre FROM usuarios u JOIN roles r ON u.rol_id = r.id WHERE u.id = ?");
    $stmt->bind_param("i", $idUsuario);
    $stmt->execute();
    $fila = $stmt->get_result()->fetch_assoc();
    $stmt->close();

    if (!$fila) return "El usuario no existe";
    if ($fila['nombre'] === 'admin') {
        return $rolNuevo === 'admin' ? null : "No se puede cambiar el rol de un administrador";
    }
    if (!in_array($rolNuevo, ['user', 'moderador'], true)) {
        return "Desde el panel solo se puede asignar el rol de usuario o de moderador";
    }
    return null;
}
// -- Fin nuevo ---------------------------------

// -- Nuevo -------------------------------------
// ============================================================
// v5: ADVERTENCIAS, CHAT DE MODERACIÓN (NO-REPLY) Y EXPULSIÓN
// ============================================================
// Límite de advertencias antes de expulsar (función y no const: el archivo se ejecuta de arriba hacia abajo)
function limiteAdvertencias() { return 3; }

// Si la cuenta en sesión fue expulsada (o borrada), se cierra la sesión en cualquier petición
function cerrarSesionSiExpulsado() {
    if (!isset($_SESSION['usuario'])) return;
    $conn = getDBConnection();
    $id = (int)$_SESSION['usuario']['id'];
    $stmt = $conn->prepare("SELECT baneado FROM usuarios WHERE id = ?");
    $stmt->bind_param("i", $id);
    $stmt->execute();
    $fila = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    $conn->close();
    if (!$fila || (int)$fila['baneado'] === 1) {
        $_SESSION = [];
        session_destroy();
    }
}

function correoBloqueado($conn, $email) {
    $stmt = $conn->prepare("SELECT id FROM correos_bloqueados WHERE email = ?");
    $correo = mb_strtolower(trim($email));
    $stmt->bind_param("s", $correo);
    $stmt->execute();
    $bloqueado = $stmt->get_result()->num_rows > 0;
    $stmt->close();
    return $bloqueado;
}

function guardarEnHistorialCorreos($conn, $idUsuario, $email) {
    $correo = mb_strtolower(trim($email));
    $stmt = $conn->prepare("INSERT IGNORE INTO historial_correos (usuario_id, email) VALUES (?, ?)");
    $stmt->bind_param("is", $idUsuario, $correo);
    $stmt->execute();
    $stmt->close();
}

function contarNotificacionesNuevas($conn, $idUsuario) {
    $stmt = $conn->prepare("SELECT COUNT(*) AS t FROM notificaciones WHERE usuario_id = ? AND leida = 0");
    $stmt->bind_param("i", $idUsuario);
    $stmt->execute();
    $t = (int)$stmt->get_result()->fetch_assoc()['t'];
    $stmt->close();
    return $t;
}

function contarAdvertencias($conn, $idUsuario) {
    $stmt = $conn->prepare("SELECT COUNT(*) AS t FROM advertencias WHERE usuario_id = ? AND anulada = 0"); // (v6) las anuladas por apelación no cuentan
    $stmt->bind_param("i", $idUsuario);
    $stmt->execute();
    $t = (int)$stmt->get_result()->fetch_assoc()['t'];
    $stmt->close();
    return $t;
}

function crearNotificacion($conn, $idUsuario, $titulo, $texto, $tipo = 'moderacion') {
    $stmt = $conn->prepare("INSERT INTO notificaciones (usuario_id, tipo, titulo, texto) VALUES (?, ?, ?, ?)");
    $stmt->bind_param("isss", $idUsuario, $tipo, $titulo, $texto);
    $stmt->execute();
    $stmt->close();
}

// Chat de moderación: el usuario solo lo lee; al abrirlo se marcan como leídas
function listarNotificaciones($conn, $idUsuario) {
    $stmt = $conn->prepare("SELECT id, tipo, titulo, texto, leida, fecha FROM notificaciones WHERE usuario_id = ? ORDER BY id ASC");
    $stmt->bind_param("i", $idUsuario);
    $stmt->execute();
    $res = $stmt->get_result();
    $lista = [];
    while ($n = $res->fetch_assoc()) {
        $n['id'] = (int)$n['id'];
        $n['nueva'] = !(int)$n['leida'];
        unset($n['leida']);
        $lista[] = $n;
    }
    $stmt->close();
    $up = $conn->prepare("UPDATE notificaciones SET leida = 1 WHERE usuario_id = ? AND leida = 0");
    $up->bind_param("i", $idUsuario);
    $up->execute();
    $up->close();
    return $lista;
}

function resumenNotificaciones($conn, $idUsuario) {
    $stmt = $conn->prepare("SELECT COUNT(*) AS total, SUM(leida = 0) AS nuevas, MAX(fecha) AS ultima,
                                   (SELECT titulo FROM notificaciones WHERE usuario_id = ? ORDER BY id DESC LIMIT 1) AS ultimo_titulo
                            FROM notificaciones WHERE usuario_id = ?");
    $stmt->bind_param("ii", $idUsuario, $idUsuario);
    $stmt->execute();
    $f = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    return [
        "total" => (int)$f['total'],
        "nuevas" => (int)$f['nuevas'],
        "ultima" => $f['ultima'],
        "ultimo_titulo" => $f['ultimo_titulo'],
        "advertencias" => contarAdvertencias($conn, $idUsuario),
        "limite" => limiteAdvertencias()
    ];
}

// Expulsión: la cuenta queda bloqueada, todos sus correos (actual + historial) ya no pueden
// registrarse y sus trueques abiertos se cancelan (los artículos de la otra persona se liberan).
function expulsarUsuario($conn, $idUsuario, $motivo) {
    $conn->query("UPDATE usuarios SET baneado = 1, fecha_baneo = NOW() WHERE id = " . (int)$idUsuario);
    guardarEnHistorialCorreos($conn, $idUsuario, $conn->query("SELECT email FROM usuarios WHERE id = " . (int)$idUsuario)->fetch_assoc()['email']);

    $stmt = $conn->prepare("INSERT IGNORE INTO correos_bloqueados (email, usuario_id, motivo)
                            SELECT LOWER(email), usuario_id, ? FROM historial_correos WHERE usuario_id = ?");
    $stmt->bind_param("si", $motivo, $idUsuario);
    $stmt->execute();
    $stmt->close();

    $stmt = $conn->prepare("SELECT id, estado, articulo_solicitado_id, articulo_ofrecido_id FROM propuestas
                            WHERE (solicitante_id = ? OR receptor_id = ?) AND estado IN ('pendiente', 'aceptada')");
    $stmt->bind_param("ii", $idUsuario, $idUsuario);
    $stmt->execute();
    $res = $stmt->get_result();
    $abiertas = [];
    while ($r = $res->fetch_assoc()) $abiertas[] = $r;
    $stmt->close();

    foreach ($abiertas as $p) {
        $idP = (int)$p['id'];
        $conn->query("UPDATE propuestas SET estado = 'cancelada', fecha_respuesta = NOW(), leida_solicitante = 0, leida_receptor = 0 WHERE id = $idP");
        if ($p['estado'] === 'aceptada') {
            $conn->query("UPDATE articulos SET estado = 'disponible' WHERE estado = 'en_proceso' AND id IN (" . (int)$p['articulo_solicitado_id'] . ", " . (int)$p['articulo_ofrecido_id'] . ")");
        }
        agregarMensajeSistema($conn, $idP, "La cuenta del otro usuario fue suspendida por la moderación de Troqly. Este trueque se canceló.");
    }
}

// Advertencia desde un reporte: notificación no-reply + conteo; a la 3.ª la cuenta se expulsa
function advertirUsuario($data) {
    if (!esModerador()) return responder(403, ["status" => "error", "mensaje" => "Acceso no autorizado"]);
    $conn = getDBConnection();
    $idReporte = (int)($data['reporte_id'] ?? 0);
    $mensaje = trim($data['mensaje'] ?? '');
    $idModerador = (int)$_SESSION['usuario']['id'];

    if (mb_strlen($mensaje) < 10 || mb_strlen($mensaje) > 1000) {
        responder(400, ["status" => "error", "mensaje" => "El mensaje debe tener entre 10 y 1000 caracteres"]);
        $conn->close();
        return;
    }

    try {
        $conn->begin_transaction();
        $stmt = $conn->prepare("SELECT r.id, r.motivo, r.reportado_id, u.nombre, u.baneado, ro.nombre AS rol
                                FROM reportes r JOIN usuarios u ON r.reportado_id = u.id JOIN roles ro ON u.rol_id = ro.id
                                WHERE r.id = ? FOR UPDATE");
        $stmt->bind_param("i", $idReporte);
        $stmt->execute();
        $rep = $stmt->get_result()->fetch_assoc();
        $stmt->close();

        $error = null;
        if (!$rep) $error = "El reporte no existe o la cuenta reportada ya no existe";
        elseif ((int)$rep['baneado'] === 1) $error = "Esa cuenta ya fue expulsada";
        elseif ($rep['rol'] === 'admin') $error = "No se puede advertir a un administrador";
        elseif ($rep['rol'] === 'moderador' && $_SESSION['usuario']['rol'] !== 'admin') $error = "Solo un administrador puede advertir a un moderador";
        elseif ((int)$rep['reportado_id'] === $idModerador) $error = "No puedes advertirte a ti mismo";
        if (!$error) {
            $ya = $conn->query("SELECT id FROM advertencias WHERE reporte_id = $idReporte")->num_rows;
            if ($ya) $error = "Ya se envió una advertencia por este reporte";
        }
        if ($error) {
            $conn->rollback();
            responder(400, ["status" => "error", "mensaje" => $error]);
            $conn->close();
            return;
        }

        $idUsuario = (int)$rep['reportado_id'];
        $stmt = $conn->prepare("INSERT INTO advertencias (usuario_id, reporte_id, emitida_por, mensaje) VALUES (?, ?, ?, ?)");
        $stmt->bind_param("iiis", $idUsuario, $idReporte, $idModerador, $mensaje);
        $stmt->execute();
        $stmt->close();

        $total = contarAdvertencias($conn, $idUsuario);
        $motivos = motivosReporte();
        $motivoTexto = $motivos[$rep['motivo']] ?? $rep['motivo'];
        $restantes = limiteAdvertencias() - $total;
        $pie = $restantes > 0
            ? "Llevas $total de " . limiteAdvertencias() . " advertencias. Si llegas a " . limiteAdvertencias() . ", tu cuenta se eliminará para siempre y tu correo no podrá volver a registrarse."
            : "Llegaste a " . limiteAdvertencias() . " advertencias: tu cuenta fue expulsada de Troqly.";
        crearNotificacion($conn, $idUsuario,
            "Advertencia $total de " . limiteAdvertencias() . ": recibiste un reporte",
            "Motivo del reporte: $motivoTexto.\n\n$mensaje\n\n$pie\n\nSi crees que es un error, puedes apelar desde «Tus advertencias» en este mismo chat.\n\nEste es un mensaje automático de la moderación de Troqly; no se puede responder."); // (v6) + apelación

        $expulsado = false;
        if ($total >= limiteAdvertencias()) {
            expulsarUsuario($conn, $idUsuario, "Expulsado por acumular " . limiteAdvertencias() . " advertencias");
            $expulsado = true;
        }

        $conn->query("UPDATE reportes SET estado = 'revisado', revisado_por = $idModerador, fecha_revision = NOW() WHERE id = $idReporte");
        if (!$expulsado) registrarEvento($conn, 'usuario', $idUsuario, 'moderacion', "Recibiste una advertencia ($total de " . limiteAdvertencias() . ")", 'chat.html?moderacion=1', 'Ver detalle'); // (v6)
        $conn->commit();
        echo json_encode([
            "status" => "success",
            "advertencias" => $total,
            "expulsado" => $expulsado,
            "mensaje" => $expulsado
                ? "Advertencia enviada. {$rep['nombre']} llegó a " . limiteAdvertencias() . " advertencias y fue expulsado; sus correos quedaron bloqueados."
                : "Advertencia enviada a {$rep['nombre']} ($total de " . limiteAdvertencias() . ")."
        ]);
    } catch (Throwable $e) {
        $conn->rollback();
        error_log('Troqly advertirUsuario: ' . $e->getMessage());
        responder(500, ["status" => "error", "mensaje" => "Error al enviar la advertencia"]);
    }
    $conn->close();
}
// -- Fin nuevo ---------------------------------

// -- Nuevo -------------------------------------
// ============================================================
// v6: NOTIFICACIONES EMERGENTES (TOASTS) Y APELACIONES
// ============================================================

// ---------------- Eventos para toasts ----------------
// Guarda un evento. Cada página abierta pregunta cada pocos segundos por los eventos nuevos
// (id mayor al último que ya mostró) y los enseña en cola, uno por uno.
//  $destino: 'usuario' (necesita $idUsuario), 'staff' (admin + moderadores) o 'admin'
//  $actor: quien provocó el evento; a esa persona no se le muestra
function registrarEvento($conn, $destino, $idUsuario, $tipo, $mensaje, $url, $accion, $actor = null) {
    try {
        $mensaje = mb_substr($mensaje, 0, 255);
        $idUsuario = $idUsuario === null ? null : (int)$idUsuario;
        $actor = $actor === null ? (haySesion() ? (int)$_SESSION['usuario']['id'] : null) : (int)$actor;
        $stmt = $conn->prepare("INSERT INTO eventos (destino, usuario_id, actor_id, tipo, mensaje, url, accion) VALUES (?, ?, ?, ?, ?, ?, ?)");
        $stmt->bind_param("siissss", $destino, $idUsuario, $actor, $tipo, $mensaje, $url, $accion);
        $stmt->execute();
        $stmt->close();
        // Limpieza ocasional: los toasts solo importan "en vivo", no hace falta guardarlos mucho
        if (random_int(1, 50) === 1) $conn->query("DELETE FROM eventos WHERE fecha < NOW() - INTERVAL 7 DAY");
    } catch (Throwable $e) {
        // Un toast nunca debe tumbar la acción principal (por ejemplo, si falta aplicar la migración v6)
        error_log('Troqly registrarEvento: ' . $e->getMessage());
    }
}

// GET eventos&desde=ID → eventos nuevos para quien está en sesión.
// Sin "desde" (primera vez en este navegador) solo devuelve el último id, para no mostrar el historial.
function listarEventos($conn) {
    if (!haySesion()) return responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
    $id = (int)$_SESSION['usuario']['id'];
    $rol = $_SESSION['usuario']['rol'];
    $esStaff = in_array($rol, ['admin', 'moderador'], true) ? 1 : 0;
    $esAdmin = $rol === 'admin' ? 1 : 0;
    $filtro = "(e.usuario_id = ? OR (e.destino = 'staff' AND ? = 1) OR (e.destino = 'admin' AND ? = 1))
               AND (e.actor_id IS NULL OR e.actor_id <> ?)";

    if (!isset($_GET['desde']) || $_GET['desde'] === '') {
        $stmt = $conn->prepare("SELECT COALESCE(MAX(e.id), 0) AS ultimo FROM eventos e WHERE $filtro");
        $stmt->bind_param("iiii", $id, $esStaff, $esAdmin, $id);
        $stmt->execute();
        $ultimo = (int)$stmt->get_result()->fetch_assoc()['ultimo'];
        $stmt->close();
        echo json_encode(["status" => "success", "eventos" => [], "ultimo" => $ultimo]);
        return;
    }

    $desde = (int)$_GET['desde'];
    $stmt = $conn->prepare("SELECT e.id, e.tipo, e.mensaje, e.url, e.accion, e.fecha FROM eventos e
                            WHERE e.id > ? AND $filtro ORDER BY e.id ASC LIMIT 20");
    $stmt->bind_param("iiiii", $desde, $id, $esStaff, $esAdmin, $id);
    $stmt->execute();
    $res = $stmt->get_result();
    $lista = [];
    $ultimo = $desde;
    while ($e = $res->fetch_assoc()) {
        $e['id'] = (int)$e['id'];
        $ultimo = max($ultimo, $e['id']);
        $lista[] = $e;
    }
    $stmt->close();
    echo json_encode(["status" => "success", "eventos" => $lista, "ultimo" => $ultimo]);
}

// -- Nuevo -------------------------------------
// (v7) El dueño edita su artículo (título, categoría, descripción). Como el contenido cambió,
// vuelve a la cola de revisión ('pendiente'), deja de verse en el inicio hasta que lo aprueben
// y al admin y a los moderadores les llega una notificación emergente.
function editarMiArticulo($data) {
    if (!haySesion()) return responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
    $conn = getDBConnection();
    $idUsuario = (int)$_SESSION['usuario']['id'];
    $id = (int)($data['id'] ?? 0);
    $titulo = trim($data['titulo'] ?? '');
    $descripcion = trim($data['descripcion'] ?? '');
    $categoria = trim($data['categoria'] ?? '');

    $error = validarDatosArticulo($titulo, $descripcion, $categoria);
    if ($error) {
        responder(400, ["status" => "error", "mensaje" => $error]);
        $conn->close();
        return;
    }

    $stmt = $conn->prepare("SELECT titulo, descripcion, categoria, estado FROM articulos WHERE id = ? AND usuario_id = ?");
    $stmt->bind_param("ii", $id, $idUsuario);
    $stmt->execute();
    $art = $stmt->get_result()->fetch_assoc();
    $stmt->close();

    $error = null;
    if (!$art) $error = "El artículo no existe o no es tuyo";
    elseif ($art['estado'] !== 'disponible') $error = "No puedes editar un artículo que está en proceso de trueque o ya se intercambió";
    elseif ($art['titulo'] === $titulo && $art['descripcion'] === $descripcion && $art['categoria'] === $categoria) $error = "No cambiaste nada";
    if ($error) {
        responder(400, ["status" => "error", "mensaje" => $error]);
        $conn->close();
        return;
    }

    $stmt = $conn->prepare("UPDATE articulos SET titulo = ?, descripcion = ?, categoria = ?, estado_revision = 'pendiente',
                                   revisado_por = NULL, fecha_revision = NULL, fecha_edicion = NOW()
                            WHERE id = ? AND usuario_id = ?");
    $stmt->bind_param("sssii", $titulo, $descripcion, $categoria, $id, $idUsuario);
    $stmt->execute();
    $stmt->close();

    registrarEvento($conn, 'staff', null, 'revision',
        "Artículo editado, revísalo otra vez: «" . $titulo . "» de " . $_SESSION['usuario']['nombre'],
        "admin.html?tab=articulos&articulo=$id", 'Revisar artículo');
    echo json_encode(["status" => "success", "mensaje" => "Cambios guardados. Tu artículo volvió a revisión y aparecerá en el inicio cuando un moderador lo apruebe."]);
    $conn->close();
}
// -- Fin nuevo ---------------------------------

// -- Nuevo -------------------------------------
// (v10) POST editar_mi_articulo (multipart). Campos: id, titulo, categoria, descripcion,
// orden = JSON con el orden final de las fotos: [{"tipo":"actual","ruta":"..."}, {"tipo":"nueva","indice":0}, ...]
// y los archivos nuevos en imagenes_nuevas[]. La primera foto del orden queda como principal.
// Todo va en una transacción: si algo falla, el artículo y sus fotos quedan como estaban.
function editarMiArticuloConImagenes($conn, $data) {
    if (!haySesion()) return responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
    $idUsuario = (int)$_SESSION['usuario']['id'];
    $id = (int)($data['id'] ?? 0);
    $titulo = trim($data['titulo'] ?? '');
    $descripcion = trim($data['descripcion'] ?? '');
    $categoria = trim($data['categoria'] ?? '');

    $error = validarDatosArticulo($titulo, $descripcion, $categoria);
    if ($error) return responder(400, ["status" => "error", "mensaje" => $error]);

    $stmt = $conn->prepare("SELECT titulo, descripcion, categoria, estado FROM articulos WHERE id = ? AND usuario_id = ?");
    $stmt->bind_param("ii", $id, $idUsuario);
    $stmt->execute();
    $art = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    if (!$art) return responder(400, ["status" => "error", "mensaje" => "El artículo no existe o no es tuyo"]);
    if ($art['estado'] !== 'disponible') {
        return responder(400, ["status" => "error", "mensaje" => "No puedes editar un artículo que está en proceso de trueque o ya se intercambió"]);
    }

    $max = maxImagenesArticulo();
    $actuales = imagenesDeArticulo($conn, $id);
    $orden = json_decode((string)($data['orden'] ?? ''), true);
    if (!is_array($orden)) return responder(400, ["status" => "error", "mensaje" => "No se recibió el orden de las fotos"]);
    if (count($orden) > $max) return responder(400, ["status" => "error", "mensaje" => "Un artículo puede tener máximo $max imágenes"]);

    [$nuevas, $error] = validarListaImagenes(archivosDeCampo('imagenes_nuevas'), $max);
    if ($error) return responder(400, ["status" => "error", "mensaje" => $error]);

    $final = [];
    $usadasActuales = [];
    $usadasNuevas = [];
    foreach ($orden as $item) {
        $tipo = is_array($item) ? ($item['tipo'] ?? '') : '';
        if ($tipo === 'actual') {
            $ruta = (string)($item['ruta'] ?? '');
            // Solo se aceptan fotos que ya son de ESTE artículo (no rutas inventadas ni de otros)
            if (!in_array($ruta, $actuales, true) || isset($usadasActuales[$ruta])) {
                return responder(400, ["status" => "error", "mensaje" => "Una de las fotos no pertenece a este artículo"]);
            }
            $usadasActuales[$ruta] = true;
            $final[] = ['ruta' => $ruta];
        } elseif ($tipo === 'nueva') {
            $k = (int)($item['indice'] ?? -1);
            if (!isset($nuevas[$k]) || isset($usadasNuevas[$k])) {
                return responder(400, ["status" => "error", "mensaje" => "No se pudo recibir una de las fotos nuevas"]);
            }
            $usadasNuevas[$k] = true;
            $final[] = ['nueva' => $k];
        } else {
            return responder(400, ["status" => "error", "mensaje" => "El orden de las fotos no es válido"]);
        }
    }
    if (count($usadasNuevas) !== count($nuevas)) {
        return responder(400, ["status" => "error", "mensaje" => "No se pudo recibir una de las fotos nuevas"]);
    }

    $quitadas = array_values(array_filter($actuales, fn($r) => !isset($usadasActuales[$r])));
    $ordenActuales = array_values(array_map(fn($f) => $f['ruta'], array_filter($final, fn($f) => isset($f['ruta']))));
    $mismasFotos = !$nuevas && !$quitadas && $ordenActuales === $actuales;
    $mismosDatos = $art['titulo'] === $titulo && $art['descripcion'] === $descripcion && $art['categoria'] === $categoria;
    if ($mismasFotos && $mismosDatos) return responder(400, ["status" => "error", "mensaje" => "No cambiaste nada"]);

    $guardadas = [];
    try {
        $conn->begin_transaction();
        $stmt = $conn->prepare("UPDATE articulos SET titulo = ?, descripcion = ?, categoria = ?, estado_revision = 'pendiente',
                                       revisado_por = NULL, fecha_revision = NULL, fecha_edicion = NOW()
                                WHERE id = ? AND usuario_id = ?");
        $stmt->bind_param("sssii", $titulo, $descripcion, $categoria, $id, $idUsuario);
        $stmt->execute();
        $stmt->close();

        if ($quitadas) {
            $stmt = $conn->prepare("DELETE FROM imagenes_articulo WHERE articulo_id = ? AND ruta = ?");
            foreach ($quitadas as $ruta) {
                $stmt->bind_param("is", $id, $ruta);
                $stmt->execute();
            }
            $stmt->close();
        }

        $upd = $conn->prepare("UPDATE imagenes_articulo SET orden = ?, es_principal = ? WHERE articulo_id = ? AND ruta = ?");
        $ins = $conn->prepare("INSERT INTO imagenes_articulo (articulo_id, ruta, es_principal, orden, tamano_bytes) VALUES (?, ?, ?, ?, ?)");
        foreach ($final as $pos => $f) {
            $principal = $pos === 0 ? 1 : 0;
            if (isset($f['ruta'])) {
                $upd->bind_param("iiis", $pos, $principal, $id, $f['ruta']);
                $upd->execute();
            } else {
                $img = $nuevas[$f['nueva']];
                $ruta = guardarArchivoImagenArticulo($conn, $img);
                $guardadas[] = $ruta;
                $ins->bind_param("isiii", $id, $ruta, $principal, $pos, $img['tamano']);
                $ins->execute();
            }
        }
        $upd->close();
        $ins->close();

        registrarEvento($conn, 'staff', null, 'revision',
            "Artículo editado, revísalo otra vez: «" . $titulo . "» de " . $_SESSION['usuario']['nombre'],
            "admin.html?tab=articulos&articulo=$id", 'Revisar artículo');
        $conn->commit();
    } catch (Throwable $e) {
        $conn->rollback();
        borrarArchivosImagen($guardadas, $conn);
        error_log('Troqly editar_mi_articulo: ' . $e->getMessage());
        return responder(500, ["status" => "error", "mensaje" => "Error al guardar los cambios"]);
    }
    // Los archivos de las fotos quitadas se borran hasta que todo quedó guardado
    borrarArchivosImagen($quitadas, $conn);

    echo json_encode([
        "status" => "success",
        "mensaje" => "Cambios guardados. Tu artículo volvió a revisión y aparecerá en el inicio cuando un moderador lo apruebe.",
        "imagenes" => imagenesDeArticulo($conn, $id)
    ]);
}
// -- Fin nuevo ---------------------------------

// ---------------- Apelaciones ----------------
function carpetaApelaciones() {
    return __DIR__ . '/uploads/apelaciones';
}

function etiquetasApelacion() {
    return ['pendiente' => 'En apelación', 'aceptada' => 'Resuelto - Apelación aceptada', 'rechazada' => 'Resuelto - Apelación rechazada'];
}

// Quién puede apelar: el usuario en sesión o, si su cuenta está expulsada, la "sesión de apelación"
// que se abre al intentar iniciar sesión con la contraseña correcta (ver login).
function idUsuarioQueApela($conn) {
    if (haySesion()) return (int)$_SESSION['usuario']['id'];
    if (empty($_SESSION['apelacion_usuario'])) return 0;
    $id = (int)$_SESSION['apelacion_usuario'];
    $fila = $conn->query("SELECT baneado FROM usuarios WHERE id = $id")->fetch_assoc();
    if (!$fila || (int)$fila['baneado'] !== 1) {
        unset($_SESSION['apelacion_usuario']);
        return 0;
    }
    return $id;
}

// GET mis_sanciones → advertencias del usuario con el estado de su apelación (para chat.html y el login expulsado)
function listarMisSanciones($conn) {
    $id = idUsuarioQueApela($conn);
    if (!$id) return responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
    $stmt = $conn->prepare("SELECT a.id, a.mensaje, a.fecha, a.anulada, a.reporte_id, r.motivo, r.descripcion AS reporte_descripcion,
                                   ap.id AS apelacion_id, ap.estado AS apelacion_estado, ap.justificacion, ap.respuesta,
                                   ap.fecha AS apelacion_fecha, ap.fecha_resolucion
                            FROM advertencias a
                            LEFT JOIN reportes r ON a.reporte_id = r.id
                            LEFT JOIN apelaciones ap ON ap.advertencia_id = a.id
                            WHERE a.usuario_id = ? ORDER BY a.id DESC");
    $stmt->bind_param("i", $id);
    $stmt->execute();
    $res = $stmt->get_result();
    $motivos = motivosReporte();
    $etiquetas = etiquetasApelacion();
    $lista = [];
    while ($s = $res->fetch_assoc()) {
        $s['id'] = (int)$s['id'];
        $s['anulada'] = (bool)$s['anulada'];
        $s['motivo_texto'] = $s['motivo'] ? ($motivos[$s['motivo']] ?? $s['motivo']) : 'Reporte eliminado';
        $s['apelacion_texto'] = $s['apelacion_estado'] ? $etiquetas[$s['apelacion_estado']] : null;
        $s['puede_apelar'] = !$s['apelacion_id'] && !$s['anulada'];
        $lista[] = $s;
    }
    $stmt->close();
    $baneado = (int)$conn->query("SELECT baneado FROM usuarios WHERE id = $id")->fetch_assoc()['baneado'];
    echo json_encode(["status" => "success", "sanciones" => $lista, "vigentes" => contarAdvertencias($conn, $id),
                      "limite" => limiteAdvertencias(), "expulsado" => (bool)$baneado]);
}

// Una imagen opcional como evidencia (máx. 5 MB). Devuelve [ruta|null, error|null]
function guardarEvidenciaApelacion($conn = null) { // (v8) + $conn para el modo BD
    if (empty($_FILES['evidencia']) || $_FILES['evidencia']['error'] === UPLOAD_ERR_NO_FILE) return [null, null];
    $a = $_FILES['evidencia'];
    if ($a['error'] === UPLOAD_ERR_INI_SIZE || $a['error'] === UPLOAD_ERR_FORM_SIZE || $a['size'] > 5 * 1024 * 1024) return [null, "La evidencia no puede pasar de 5 MB"];
    if ($a['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($a['tmp_name'])) return [null, "No se pudo recibir la evidencia"];
    $tipos = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif'];
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($a['tmp_name']);
    if (!isset($tipos[$mime]) || @getimagesize($a['tmp_name']) === false) return [null, "La evidencia debe ser una imagen (JPG, PNG, WEBP o GIF)"];
    // -- Nuevo -------------------------------------
    if (imagenesEnBD() && $conn) { // (v8) Render: la evidencia también va dentro de la base
        try {
            return [guardarArchivoEnBD($conn, $a['tmp_name'], $mime, (int)$a['size']), null];
        } catch (Throwable $e) {
            error_log('Troqly evidencia: ' . $e->getMessage());
            return [null, "No se pudo guardar la evidencia"];
        }
    }
    // -- Fin nuevo ---------------------------------
    $carpeta = carpetaApelaciones();
    if (!is_dir($carpeta) && !mkdir($carpeta, 0775, true)) return [null, "No se pudo guardar la evidencia"];
    $nombre = bin2hex(random_bytes(16)) . '.' . $tipos[$mime];
    if (!move_uploaded_file($a['tmp_name'], "$carpeta/$nombre")) return [null, "No se pudo guardar la evidencia"];
    return ["uploads/apelaciones/$nombre", null];
}

// POST apelar (FormData: advertencia_id, justificacion, evidencia opcional)
function crearApelacion($conn, $data) {
    $idUsuario = idUsuarioQueApela($conn);
    if (!$idUsuario) return responder(401, ["status" => "error", "mensaje" => "Debes iniciar sesión"]);
    $idAdvertencia = (int)($data['advertencia_id'] ?? 0);
    $justificacion = trim($data['justificacion'] ?? '');
    $largo = mb_strlen($justificacion);
    if ($largo < 20 || $largo > 1500) return responder(400, ["status" => "error", "mensaje" => "Explica tu apelación con 20 a 1500 caracteres"]);

    $stmt = $conn->prepare("SELECT a.id, a.reporte_id, a.anulada, u.nombre, ro.nombre AS rol,
                                   (SELECT id FROM apelaciones ap WHERE ap.advertencia_id = a.id) AS ya_apelada
                            FROM advertencias a JOIN usuarios u ON a.usuario_id = u.id JOIN roles ro ON u.rol_id = ro.id
                            WHERE a.id = ? AND a.usuario_id = ?");
    $stmt->bind_param("ii", $idAdvertencia, $idUsuario);
    $stmt->execute();
    $adv = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    if (!$adv) return responder(404, ["status" => "error", "mensaje" => "Esa sanción no existe"]);
    if ((int)$adv['anulada']) return responder(400, ["status" => "error", "mensaje" => "Esa advertencia ya fue anulada"]);
    if ($adv['ya_apelada']) return responder(400, ["status" => "error", "mensaje" => "Ya apelaste esta sanción; solo se puede apelar una vez"]);

    [$evidencia, $error] = guardarEvidenciaApelacion($conn); // (v8: + $conn)
    if ($error) return responder(400, ["status" => "error", "mensaje" => $error]);

    try {
        $conn->begin_transaction();
        $idReporte = $adv['reporte_id'] === null ? null : (int)$adv['reporte_id'];
        $stmt = $conn->prepare("INSERT INTO apelaciones (advertencia_id, reporte_id, usuario_id, justificacion, evidencia) VALUES (?, ?, ?, ?, ?)");
        $stmt->bind_param("iiiss", $idAdvertencia, $idReporte, $idUsuario, $justificacion, $evidencia);
        $stmt->execute();
        $idApelacion = $conn->insert_id;
        $stmt->close();
        if ($idReporte) $conn->query("UPDATE reportes SET estado = 'en_apelacion' WHERE id = $idReporte");
        // La apelación de un moderador solo la resuelve un administrador
        registrarEvento($conn, $adv['rol'] === 'moderador' ? 'admin' : 'staff', null, 'apelacion',
            "Nueva apelación de {$adv['nombre']}", "admin.html?tab=apelaciones&apelacion=$idApelacion", 'Revisar apelación', $idUsuario);
        $conn->commit();
        echo json_encode(["status" => "success", "mensaje" => "Apelación enviada. Un administrador o moderador la revisará y te avisaremos en el chat de moderación.", "id" => $idApelacion]);
    } catch (Throwable $e) {
        $conn->rollback();
        if ($evidencia) {
            @unlink(__DIR__ . '/' . $evidencia);
            borrarArchivoDeBD($conn, $evidencia); // (v8) si estaba guardada en la base
        }
        error_log('Troqly crearApelacion: ' . $e->getMessage());
        responder(500, ["status" => "error", "mensaje" => "Error al enviar la apelación"]);
    }
}

// GET apelaciones&estado=pendiente|resueltas|todas → pestaña "Apelaciones" del panel (historial completo)
function listarApelaciones($conn) {
    if (!esModerador()) return responder(403, ["status" => "error", "mensaje" => "Acceso no autorizado"]);
    $filtro = $_GET['estado'] ?? 'pendiente';
    $where = ['pendiente' => "WHERE ap.estado = 'pendiente'", 'resueltas' => "WHERE ap.estado <> 'pendiente'"][$filtro] ?? '';
    $sql = "SELECT ap.id, ap.estado, ap.justificacion, ap.evidencia, ap.respuesta, ap.fecha, ap.fecha_resolucion,
                   ap.usuario_id, afe.nombre AS afectado, afe.email AS afectado_email, afe.baneado AS afectado_baneado, afe_rol.nombre AS afectado_rol,
                   (SELECT COUNT(*) FROM advertencias x WHERE x.usuario_id = ap.usuario_id AND x.anulada = 0) AS afectado_advertencias,
                   adv.mensaje AS advertencia_mensaje, adv.fecha AS advertencia_fecha, adv.anulada AS advertencia_anulada,
                   emi.nombre AS advertencia_emisor,
                   r.id AS reporte_id, r.motivo, r.descripcion AS reporte_descripcion, r.fecha AS reporte_fecha, r.estado AS reporte_estado,
                   rep.nombre AS reportante, rep.email AS reportante_email,
                   sol.titulo AS sol_titulo, ofr.titulo AS ofr_titulo,
                   res.nombre AS resolutor, res_rol.nombre AS resolutor_rol
            FROM apelaciones ap
            JOIN usuarios afe ON ap.usuario_id = afe.id
            JOIN roles afe_rol ON afe.rol_id = afe_rol.id
            JOIN advertencias adv ON ap.advertencia_id = adv.id
            LEFT JOIN usuarios emi ON adv.emitida_por = emi.id
            LEFT JOIN reportes r ON ap.reporte_id = r.id
            LEFT JOIN usuarios rep ON r.reportante_id = rep.id
            LEFT JOIN propuestas p ON r.propuesta_id = p.id
            LEFT JOIN articulos sol ON p.articulo_solicitado_id = sol.id
            LEFT JOIN articulos ofr ON p.articulo_ofrecido_id = ofr.id
            LEFT JOIN usuarios res ON ap.resuelta_por = res.id
            LEFT JOIN roles res_rol ON res.rol_id = res_rol.id
            $where ORDER BY (ap.estado = 'pendiente') DESC, ap.fecha " . ($filtro === 'pendiente' ? 'ASC' : 'DESC');
    $res = $conn->query($sql);
    $motivos = motivosReporte();
    $etiquetas = etiquetasApelacion();
    $lista = [];
    while ($a = $res->fetch_assoc()) {
        $a['motivo_texto'] = $a['motivo'] ? ($motivos[$a['motivo']] ?? $a['motivo']) : 'Reporte eliminado';
        $a['estado_texto'] = $etiquetas[$a['estado']];
        // El moderador no resuelve apelaciones de moderadores ni las suyas
        $a['puede_resolver'] = $a['estado'] === 'pendiente'
            && (int)$a['usuario_id'] !== (int)$_SESSION['usuario']['id']
            && ($a['afectado_rol'] !== 'moderador' || $_SESSION['usuario']['rol'] === 'admin');
        $lista[] = $a;
    }
    $pendientes = (int)$conn->query("SELECT COUNT(*) AS t FROM apelaciones WHERE estado = 'pendiente'")->fetch_assoc()['t'];
    echo json_encode(["status" => "success", "apelaciones" => $lista, "pendientes" => $pendientes, "limite" => limiteAdvertencias()]);
}

// Apelación aceptada con la cuenta expulsada: si ya no llega a 3 advertencias vigentes, vuelve a entrar
// y sus correos se desbloquean. (Los trueques que se cancelaron al expulsarla no se reabren.)
function readmitirSiCorresponde($conn, $idUsuario) {
    $fila = $conn->query("SELECT baneado FROM usuarios WHERE id = " . (int)$idUsuario)->fetch_assoc();
    if (!$fila || (int)$fila['baneado'] !== 1) return false;
    if (contarAdvertencias($conn, $idUsuario) >= limiteAdvertencias()) return false;
    $conn->query("UPDATE usuarios SET baneado = 0, fecha_baneo = NULL WHERE id = " . (int)$idUsuario);
    $conn->query("DELETE FROM correos_bloqueados WHERE usuario_id = " . (int)$idUsuario);
    return true;
}

// PUT resolver_apelacion { id, decision: 'aceptar' | 'rechazar', respuesta }
function resolverApelacion($data) {
    if (!esModerador()) return responder(403, ["status" => "error", "mensaje" => "Acceso no autorizado"]);
    $decision = $data['decision'] ?? '';
    if (!in_array($decision, ['aceptar', 'rechazar'], true)) return responder(400, ["status" => "error", "mensaje" => "Decisión no válida (usa 'aceptar' o 'rechazar')"]);
    $respuesta = trim($data['respuesta'] ?? '');
    if (mb_strlen($respuesta) > 1000) return responder(400, ["status" => "error", "mensaje" => "La respuesta no puede pasar de 1000 caracteres"]);
    $conn = getDBConnection();
    $idApelacion = (int)($data['id'] ?? 0);
    $idResolutor = (int)$_SESSION['usuario']['id'];

    try {
        $conn->begin_transaction();
        $stmt = $conn->prepare("SELECT ap.*, u.nombre, ro.nombre AS rol FROM apelaciones ap
                                JOIN usuarios u ON ap.usuario_id = u.id JOIN roles ro ON u.rol_id = ro.id
                                WHERE ap.id = ? FOR UPDATE");
        $stmt->bind_param("i", $idApelacion);
        $stmt->execute();
        $ap = $stmt->get_result()->fetch_assoc();
        $stmt->close();

        $error = null;
        if (!$ap) $error = "La apelación no existe";
        elseif ($ap['estado'] !== 'pendiente') $error = "Esta apelación ya fue resuelta";
        elseif ((int)$ap['usuario_id'] === $idResolutor) $error = "No puedes resolver tu propia apelación";
        elseif ($ap['rol'] === 'moderador' && $_SESSION['usuario']['rol'] !== 'admin') $error = "Solo un administrador puede resolver la apelación de un moderador";
        if ($error) {
            $conn->rollback();
            responder(400, ["status" => "error", "mensaje" => $error]);
            $conn->close();
            return;
        }

        $idUsuario = (int)$ap['usuario_id'];
        $idReporte = $ap['reporte_id'] === null ? null : (int)$ap['reporte_id'];
        $estado = $decision === 'aceptar' ? 'aceptada' : 'rechazada';
        $respuestaDb = $respuesta === '' ? null : $respuesta;
        $stmt = $conn->prepare("UPDATE apelaciones SET estado = ?, respuesta = ?, resuelta_por = ?, fecha_resolucion = NOW() WHERE id = ?");
        $stmt->bind_param("ssii", $estado, $respuestaDb, $idResolutor, $idApelacion);
        $stmt->execute();
        $stmt->close();

        $readmitido = false;
        if ($decision === 'aceptar') {
            // Deshacer: la advertencia se anula (deja de contar) y, si estaba expulsado, se revisa si vuelve
            $conn->query("UPDATE advertencias SET anulada = 1, fecha_anulacion = NOW() WHERE id = " . (int)$ap['advertencia_id']);
            $readmitido = readmitirSiCorresponde($conn, $idUsuario);
            if ($idReporte) $conn->query("UPDATE reportes SET estado = 'apelacion_aceptada' WHERE id = $idReporte");
            $vigentes = contarAdvertencias($conn, $idUsuario);
            $texto = "Revisamos tu apelación y la aceptamos: la advertencia quedó anulada y ya no cuenta. "
                   . "Ahora tienes $vigentes de " . limiteAdvertencias() . " advertencias vigentes."
                   . ($readmitido ? "\n\nTu cuenta volvió a estar activa y tu correo ya no está bloqueado." : "");
            $titulo = "Apelación aceptada";
        } else {
            if ($idReporte) $conn->query("UPDATE reportes SET estado = 'apelacion_rechazada' WHERE id = $idReporte");
            $texto = "Revisamos tu apelación y decidimos mantener la advertencia. Esta decisión es definitiva.";
            $titulo = "Apelación rechazada";
        }
        if ($respuestaDb) $texto .= "\n\nComentario de la moderación: $respuestaDb";
        $texto .= "\n\nEste es un mensaje automático de la moderación de Troqly; no se puede responder.";
        crearNotificacion($conn, $idUsuario, $titulo, $texto);
        registrarEvento($conn, 'usuario', $idUsuario, 'apelacion', $titulo . ($decision === 'aceptar' ? ': tu advertencia fue anulada' : ''),
            'chat.html?moderacion=1', 'Ver detalle');
        $conn->commit();
        echo json_encode([
            "status" => "success",
            "readmitido" => $readmitido,
            "mensaje" => $decision === 'aceptar'
                ? "Apelación aceptada: la advertencia de {$ap['nombre']} quedó anulada." . ($readmitido ? " Su cuenta volvió a estar activa." : "")
                : "Apelación rechazada: la advertencia de {$ap['nombre']} se mantiene."
        ]);
    } catch (Throwable $e) {
        $conn->rollback();
        error_log('Troqly resolverApelacion: ' . $e->getMessage());
        responder(500, ["status" => "error", "mensaje" => "Error al resolver la apelación"]);
    }
    $conn->close();
}
// -- Fin nuevo ---------------------------------
?>
