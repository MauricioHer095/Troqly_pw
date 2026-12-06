-- -- Nuevo -------------------------------------
-- Archivo nuevo completo. Migración v3 para una base que YA existe (troqly_pw en XAMPP).
-- Ejecútala UNA sola vez en phpMyAdmin con la base seleccionada. No borra datos.
-- Agrega: rol moderador, estado "en proceso" del trueque, imágenes, chat, reseñas y reportes.

SET NAMES utf8mb4;

-- Rol de moderador (solo ve Artículos y Reportes en el panel)
INSERT INTO roles (id, nombre) VALUES (3, 'moderador')
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre);

-- Estados del artículo: disponible -> en_proceso (trueque concretado) -> intercambiado (finalizado, ya no se muestra)
ALTER TABLE articulos
    MODIFY estado ENUM('disponible', 'en_proceso', 'intercambiado') NOT NULL DEFAULT 'disponible';

-- Estados de la propuesta: 'aceptada' ahora significa "en proceso" y se agrega 'completada' (finalizada)
ALTER TABLE propuestas
    MODIFY estado ENUM('pendiente', 'aceptada', 'rechazada', 'cancelada', 'completada') NOT NULL DEFAULT 'pendiente',
    ADD COLUMN fecha_finalizacion DATETIME NULL AFTER fecha_respuesta;

-- Las propuestas aceptadas con la versión anterior ya habían cerrado el intercambio
UPDATE propuestas SET estado = 'completada', fecha_finalizacion = fecha_respuesta WHERE estado = 'aceptada';

-- Imágenes de cada artículo (1 principal + secundarias). Los archivos viven en uploads/articulos/
CREATE TABLE IF NOT EXISTS imagenes_articulo (
    id INT AUTO_INCREMENT PRIMARY KEY,
    articulo_id INT NOT NULL,
    ruta VARCHAR(255) NOT NULL,                   -- ej. uploads/articulos/3f9a...c1.jpg
    es_principal TINYINT(1) NOT NULL DEFAULT 0,
    orden INT NOT NULL DEFAULT 0,
    tamano_bytes INT NOT NULL DEFAULT 0,
    fecha_subida TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_imagenes_articulo (articulo_id, es_principal),
    FOREIGN KEY (articulo_id) REFERENCES articulos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Chat: cada propuesta de trueque es una conversación entre solicitante y receptor
CREATE TABLE IF NOT EXISTS mensajes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    propuesta_id INT NOT NULL,
    remitente_id INT NULL,                        -- NULL = mensaje automático del sistema
    tipo ENUM('usuario', 'sistema') NOT NULL DEFAULT 'usuario',
    texto VARCHAR(1000) NOT NULL,
    leido_solicitante TINYINT(1) NOT NULL DEFAULT 0,
    leido_receptor TINYINT(1) NOT NULL DEFAULT 0,
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_mensajes_propuesta (propuesta_id, id),
    FOREIGN KEY (propuesta_id) REFERENCES propuestas(id) ON DELETE CASCADE,
    FOREIGN KEY (remitente_id) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Calificación de 5 estrellas + reseña al finalizar un trueque (una por persona y trueque)
CREATE TABLE IF NOT EXISTS resenas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    propuesta_id INT NOT NULL,
    autor_id INT NOT NULL,
    calificado_id INT NOT NULL,
    estrellas TINYINT NOT NULL,
    comentario VARCHAR(500) NULL,
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_resena_propuesta_autor (propuesta_id, autor_id),
    CONSTRAINT chk_resenas_estrellas CHECK (estrellas BETWEEN 1 AND 5),
    FOREIGN KEY (propuesta_id) REFERENCES propuestas(id) ON DELETE CASCADE,
    FOREIGN KEY (autor_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (calificado_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reportes que hacen los usuarios desde el chat; los revisan administradores y moderadores
CREATE TABLE IF NOT EXISTS reportes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    propuesta_id INT NULL,
    reportante_id INT NOT NULL,
    reportado_id INT NULL,
    motivo VARCHAR(40) NOT NULL,                  -- clave validada en api.php (motivosReporte())
    descripcion VARCHAR(1000) NULL,
    estado ENUM('pendiente', 'revisado') NOT NULL DEFAULT 'pendiente',
    revisado_por INT NULL,
    fecha_revision DATETIME NULL,
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_reportes_estado (estado),
    FOREIGN KEY (propuesta_id) REFERENCES propuestas(id) ON DELETE SET NULL,
    FOREIGN KEY (reportante_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (reportado_id) REFERENCES usuarios(id) ON DELETE SET NULL,
    FOREIGN KEY (revisado_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- -- Fin nuevo ---------------------------------
