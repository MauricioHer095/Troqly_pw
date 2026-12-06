<?php
// -- Nuevo -------------------------------------
// Archivo nuevo completo (v8).
// Entrega una imagen guardada dentro de la base (tabla archivos_bd): imagen.php?f=<clave de 32 caracteres>.
// Se usa en Render, donde el disco del servidor se borra cada vez que se duerme o se redespliega.
// La clave es aleatoria (como antes el nombre del archivo), así que no se puede adivinar.
require_once __DIR__ . '/config.php';
session_write_close(); // no hace falta la sesión: así no bloquea otras peticiones del mismo usuario

$clave = $_GET['f'] ?? '';
if (!preg_match('/^[a-f0-9]{32}$/', $clave)) {
    http_response_code(404);
    exit;
}

// Si el navegador ya la tiene guardada, no se vuelve a mandar (las imágenes nunca cambian)
if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === "\"$clave\"") {
    http_response_code(304);
    exit;
}

$conn = getDBConnection();
$stmt = $conn->prepare("SELECT mime, datos FROM archivos_bd WHERE clave = ?");
$stmt->bind_param("s", $clave);
$stmt->execute();
$fila = $stmt->get_result()->fetch_assoc();
$stmt->close();
$conn->close();

$tipos = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
if (!$fila || !in_array($fila['mime'], $tipos, true)) {
    http_response_code(404);
    exit;
}

header('Content-Type: ' . $fila['mime']);
header('Content-Length: ' . strlen($fila['datos']));
header('X-Content-Type-Options: nosniff');
header('Cache-Control: public, max-age=31536000, immutable');
header("ETag: \"$clave\"");
echo $fila['datos'];
// -- Fin nuevo ---------------------------------
