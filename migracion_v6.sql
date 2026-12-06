-- -- Nuevo -------------------------------------
-- Archivo nuevo completo. Migración v6 (notificaciones emergentes y apelaciones).
-- Se puede ejecutar más de una vez sin problema (IF NOT EXISTS).
-- La aplica despliegue\aplicar_migracion_v6.bat en XAMPP y en Docker.

SET NAMES utf8mb4;

-- Estados nuevos del reporte mientras se resuelve (y después de resolver) una apelación
ALTER TABLE reportes
    MODIFY estado ENUM('pendiente', 'revisado', 'en_apelacion', 'apelacion_aceptada', 'apelacion_rechazada') NOT NULL DEFAULT 'pendiente';

-- Una advertencia anulada (apelación aceptada) deja de contar para las 3 de la expulsión
ALTER TABLE advertencias
    ADD COLUMN IF NOT EXISTS anulada TINYINT(1) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS fecha_anulacion DATETIME NULL;

-- Apelaciones: el usuario impugna una advertencia (sanción) que salió de un reporte.
-- Solo una por advertencia. resuelta_por + fecha_resolucion = auditoría de quién decidió.
CREATE TABLE IF NOT EXISTS apelaciones (
    id INT AUTO_INCREMENT PRIMARY KEY,
    advertencia_id INT NOT NULL,
    reporte_id INT NULL,
    usuario_id INT NOT NULL,
    justificacion VARCHAR(1500) NOT NULL,
    evidencia VARCHAR(255) NULL,                  -- ruta de una imagen opcional (uploads/apelaciones/...)
    estado ENUM('pendiente', 'aceptada', 'rechazada') NOT NULL DEFAULT 'pendiente',
    respuesta VARCHAR(1000) NULL,                 -- comentario de quien resolvió
    resuelta_por INT NULL,
    fecha_resolucion DATETIME NULL,
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_apelacion_advertencia (advertencia_id),
    INDEX idx_apelaciones_estado (estado),
    FOREIGN KEY (advertencia_id) REFERENCES advertencias(id) ON DELETE CASCADE,
    FOREIGN KEY (reporte_id) REFERENCES reportes(id) ON DELETE SET NULL,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (resuelta_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Eventos para las notificaciones emergentes (toasts). Cada página pregunta por los eventos
-- con id mayor al último que ya mostró. destino: un usuario, todo el staff o solo admins.
CREATE TABLE IF NOT EXISTS eventos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    destino ENUM('usuario', 'staff', 'admin') NOT NULL DEFAULT 'usuario',
    usuario_id INT NULL,                          -- solo si destino = 'usuario'
    actor_id INT NULL,                            -- quién lo provocó (a él no se le muestra)
    tipo VARCHAR(30) NOT NULL,                    -- propuesta, mensaje, trueque, revision, articulo, reporte, moderacion, apelacion
    mensaje VARCHAR(255) NOT NULL,
    url VARCHAR(255) NOT NULL,
    accion VARCHAR(40) NOT NULL,                  -- texto del botón
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_eventos_usuario (usuario_id, id),
    INDEX idx_eventos_destino (destino, id),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (actor_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- -- Fin nuevo ---------------------------------
