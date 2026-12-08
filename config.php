<?php
// -- Nuevo -------------------------------------
// (v8) Un solo config.php para los tres lugares donde corre Troqly:
// - XAMPP: no hay variables de entorno, se usan los valores locales (localhost, root sin contraseña).
// - Docker local (despliegue/): docker-compose.yml define DB_HOST=db, DB_NAME, DB_USER y DB_PASS.
// - Render + TiDB Cloud: las variables se ponen en el panel de Render (Environment). TiDB pide
//   puerto 4000 y conexión cifrada (TLS), por eso existen DB_PORT y DB_SSL.
// Las contraseñas reales nunca se escriben en este archivo.
// -- Nuevo -------------------------------------
// (U3-P2) En XAMPP no hay panel de variables de entorno: si existe un archivo .env junto a este
// archivo, se cargan sus valores (CLAVE=valor). Nunca reemplaza variables que ya vengan del
// servidor (Render o Docker). El .env no se sube a GitHub (.gitignore) y Apache lo bloquea (.htaccess).
(function () {
    $archivo = __DIR__ . '/.env';
    if (!is_readable($archivo)) return;
    foreach (file($archivo, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $linea) {
        $linea = trim($linea);
        if ($linea === '' || $linea[0] === '#' || strpos($linea, '=') === false) continue;
        [$clave, $valor] = array_map('trim', explode('=', $linea, 2));
        if (!preg_match('/^[A-Z][A-Z0-9_]*$/', $clave)) continue;
        $valor = trim($valor, "\"'");
        if (getenv($clave) === false) putenv("$clave=$valor");
    }
})();
// -- Fin nuevo ---------------------------------

function variableEntorno($nombre, $respaldo) {
    $valor = getenv($nombre);
    return ($valor === false || $valor === '') ? $respaldo : $valor;
}

define('DB_HOST', variableEntorno('DB_HOST', 'localhost'));
define('DB_PORT', (int)variableEntorno('DB_PORT', '3306'));
define('DB_USER', variableEntorno('DB_USER', 'root'));
define('DB_PASS', getenv('DB_PASS') !== false ? getenv('DB_PASS') : '');   // XAMPP: root sin contraseña
define('DB_NAME', variableEntorno('DB_NAME', 'troqly_pw'));
define('DB_SSL', variableEntorno('DB_SSL', '0') === '1');                    // TiDB Cloud: DB_SSL=1
define('DB_SSL_CA', variableEntorno('DB_SSL_CA', '/etc/ssl/certs/ca-certificates.crt'));
// Opcional: DB_ZONA_HORARIA=-06:00 (ver getDBConnection)

function getDBConnection() {
    // Desde PHP 8.1 mysqli lanza una excepción si no puede conectar, así que se atrapa aquí
    // para responder JSON. El detalle técnico va al log del servidor, no al navegador.
    try {
        $conn = mysqli_init();
        if (DB_SSL) {
            // Verifica el certificado del servidor con los certificados raíz del sistema
            $conn->ssl_set(null, null, DB_SSL_CA, null, null);
        }
        $conn->real_connect(DB_HOST, DB_USER, DB_PASS, DB_NAME, DB_PORT, null, DB_SSL ? MYSQLI_CLIENT_SSL : 0);
    } catch (mysqli_sql_exception $e) {
        error_log('Troqly - error de conexión a la BD: ' . $e->getMessage());
        http_response_code(500);
        echo json_encode(["status" => "error", "mensaje" => "Error de conexión a la Base de Datos"]);
        exit;
    }
    if ($conn->connect_error) {
        http_response_code(500);
        echo json_encode(["status" => "error", "mensaje" => "Error de conexión a la Base de Datos"]);
        exit;
    }
    $conn->set_charset("utf8mb4");
    // TiDB Cloud trabaja en UTC: con DB_ZONA_HORARIA=-06:00 las fechas (NOW()) quedan en hora de México
    $zona = getenv('DB_ZONA_HORARIA');
    if ($zona && preg_match('/^[+-]\d{2}:\d{2}$/', $zona)) {
        $conn->query("SET time_zone = '$zona'");
    }
    return $conn;
}
// -- Fin nuevo ---------------------------------

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
?>
