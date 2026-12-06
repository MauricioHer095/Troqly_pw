-- -- Nuevo -------------------------------------
-- Archivo nuevo completo. Migración v5 (advertencias, chat de moderación y expulsión).
-- Se puede ejecutar más de una vez sin problema (IF NOT EXISTS / INSERT IGNORE).
-- La aplica despliegue\aplicar_migracion_v5.bat en XAMPP y en Docker.

SET NAMES utf8mb4;

-- Cuenta expulsada: no puede iniciar sesión y sus artículos dejan de mostrarse
ALTER TABLE usuarios
    ADD COLUMN IF NOT EXISTS baneado TINYINT(1) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS fecha_baneo DATETIME NULL;

-- Historial de todos los correos que ha usado cada cuenta (registro + cambios de correo)
CREATE TABLE IF NOT EXISTS historial_correos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    usuario_id INT NOT NULL,
    email VARCHAR(120) NOT NULL,
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_historial_usuario_email (usuario_id, email),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Correos que ya no pueden registrarse (cuentas expulsadas por 3 advertencias)
CREATE TABLE IF NOT EXISTS correos_bloqueados (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(120) NOT NULL UNIQUE,
    usuario_id INT NULL,
    motivo VARCHAR(255) NULL,
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Advertencias que un admin o moderador envía a partir de un reporte (3 = expulsión)
CREATE TABLE IF NOT EXISTS advertencias (
    id INT AUTO_INCREMENT PRIMARY KEY,
    usuario_id INT NOT NULL,
    reporte_id INT NULL,
    emitida_por INT NULL,
    mensaje VARCHAR(1000) NOT NULL,
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_advertencia_reporte (reporte_id),
    INDEX idx_advertencias_usuario (usuario_id),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (reporte_id) REFERENCES reportes(id) ON DELETE SET NULL,
    FOREIGN KEY (emitida_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Chat "no responder" de moderación: avisos que el usuario solo puede leer
CREATE TABLE IF NOT EXISTS notificaciones (
    id INT AUTO_INCREMENT PRIMARY KEY,
    usuario_id INT NOT NULL,
    tipo VARCHAR(30) NOT NULL DEFAULT 'moderacion',
    titulo VARCHAR(150) NOT NULL,
    texto VARCHAR(1500) NOT NULL,
    leida TINYINT(1) NOT NULL DEFAULT 0,
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notificaciones_usuario (usuario_id, leida),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Los correos actuales pasan a ser el primer registro del historial
INSERT IGNORE INTO historial_correos (usuario_id, email) SELECT id, email FROM usuarios;
-- -- Fin nuevo ---------------------------------
