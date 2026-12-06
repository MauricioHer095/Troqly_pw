-- -- Nuevo -------------------------------------
-- Archivo nuevo completo.
-- Propuestas de trueque: un usuario ofrece uno de SUS artículos a cambio del artículo de otro.
-- Ejecútala UNA sola vez en phpMyAdmin con tu base seleccionada (troqly_pw). No borra datos.

CREATE TABLE IF NOT EXISTS propuestas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    articulo_solicitado_id INT NOT NULL,          -- el artículo que me interesa (del otro usuario)
    articulo_ofrecido_id INT NOT NULL,            -- mi artículo que doy a cambio
    solicitante_id INT NOT NULL,                  -- quien manda la propuesta
    receptor_id INT NOT NULL,                     -- dueño del artículo solicitado
    mensaje VARCHAR(500) NULL,
    estado ENUM('pendiente', 'aceptada', 'rechazada', 'cancelada') NOT NULL DEFAULT 'pendiente',
    leida_receptor TINYINT(1) NOT NULL DEFAULT 0,     -- 0 = el receptor tiene una propuesta nueva sin ver
    leida_solicitante TINYINT(1) NOT NULL DEFAULT 1,  -- 0 = el solicitante tiene una respuesta sin ver
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    fecha_respuesta DATETIME NULL,
    INDEX idx_propuestas_receptor (receptor_id, estado),
    INDEX idx_propuestas_solicitante (solicitante_id, estado),
    FOREIGN KEY (articulo_solicitado_id) REFERENCES articulos(id) ON DELETE CASCADE,
    FOREIGN KEY (articulo_ofrecido_id) REFERENCES articulos(id) ON DELETE CASCADE,
    FOREIGN KEY (solicitante_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (receptor_id) REFERENCES usuarios(id) ON DELETE CASCADE
);
-- -- Fin nuevo ---------------------------------
