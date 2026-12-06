CREATE DATABASE IF NOT EXISTS troqly_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE troqly_db;

CREATE TABLE IF NOT EXISTS roles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(20) NOT NULL UNIQUE
);

-- -- Nuevo -------------------------------------
-- (v3) se agrega el rol 3 = moderador
-- -- Fin nuevo ---------------------------------
INSERT INTO roles (id, nombre) VALUES (1, 'admin'), (2, 'user'), (3, 'moderador')
ON DUPLICATE KEY UPDATE nombre=VALUES(nombre);

CREATE TABLE IF NOT EXISTS usuarios (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    email VARCHAR(120) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    telefono VARCHAR(15),
    fecha_nacimiento DATE,
    rol_id INT NOT NULL DEFAULT 2,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    -- -- Nuevo -------------------------------------
    -- (v5) cuenta expulsada por acumular 3 advertencias
    baneado TINYINT(1) NOT NULL DEFAULT 0,
    fecha_baneo DATETIME NULL,
    -- -- Fin nuevo ---------------------------------
    FOREIGN KEY (rol_id) REFERENCES roles(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS articulos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    usuario_id INT NOT NULL,
    titulo VARCHAR(150) NOT NULL,
    descripcion TEXT NOT NULL,
    categoria VARCHAR(50) DEFAULT 'General',
    -- -- Nuevo -------------------------------------
    -- (v3) en_proceso = trueque concretado; intercambiado = finalizado (ya no se muestra en el inicio)
    estado ENUM('disponible', 'en_proceso', 'intercambiado') NOT NULL DEFAULT 'disponible',
    -- -- Fin nuevo ---------------------------------
    fecha_publicacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    -- -- Nuevo -------------------------------------
    -- Cola de revisión: todo artículo nuevo entra como 'pendiente' y solo un admin lo aprueba o rechaza.
    -- revisado_por y fecha_revision guardan qué admin lo revisó y a qué hora.
    estado_revision ENUM('pendiente', 'aprobado', 'rechazado') NOT NULL DEFAULT 'pendiente',
    revisado_por INT NULL,
    fecha_revision DATETIME NULL,
    -- -- Nuevo -------------------------------------
    -- (v7) última edición del dueño (vuelve a revisión)
    fecha_edicion DATETIME NULL,
    -- -- Fin nuevo ---------------------------------
    FOREIGN KEY (revisado_por) REFERENCES usuarios(id) ON DELETE SET NULL,
    -- -- Fin nuevo ---------------------------------
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

-- -- Nuevo -------------------------------------
-- Propuestas de trueque
CREATE TABLE IF NOT EXISTS propuestas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    articulo_solicitado_id INT NOT NULL,          -- el artículo que me interesa (del otro usuario)
    articulo_ofrecido_id INT NOT NULL,            -- mi artículo que doy a cambio
    solicitante_id INT NOT NULL,                  -- quien manda la propuesta
    receptor_id INT NOT NULL,                     -- dueño del artículo solicitado
    mensaje VARCHAR(500) NULL,
    -- -- Nuevo -------------------------------------
    -- (v3) aceptada = trueque en proceso; completada = finalizado
    estado ENUM('pendiente', 'aceptada', 'rechazada', 'cancelada', 'completada') NOT NULL DEFAULT 'pendiente',
    -- -- Fin nuevo ---------------------------------
    leida_receptor TINYINT(1) NOT NULL DEFAULT 0,     -- 0 = el receptor tiene una propuesta nueva sin ver
    leida_solicitante TINYINT(1) NOT NULL DEFAULT 1,  -- 0 = el solicitante tiene una respuesta sin ver
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    fecha_respuesta DATETIME NULL,
    -- -- Nuevo -------------------------------------
    fecha_finalizacion DATETIME NULL,
    -- -- Fin nuevo ---------------------------------
    INDEX idx_propuestas_receptor (receptor_id, estado),
    INDEX idx_propuestas_solicitante (solicitante_id, estado),
    FOREIGN KEY (articulo_solicitado_id) REFERENCES articulos(id) ON DELETE CASCADE,
    FOREIGN KEY (articulo_ofrecido_id) REFERENCES articulos(id) ON DELETE CASCADE,
    FOREIGN KEY (solicitante_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (receptor_id) REFERENCES usuarios(id) ON DELETE CASCADE
);
-- -- Fin nuevo ---------------------------------

-- -- Nuevo -------------------------------------
-- (v3) Imágenes, chat, reseñas y reportes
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
    -- -- Nuevo -------------------------------------
    -- (v6) + estados de apelación
    estado ENUM('pendiente', 'revisado', 'en_apelacion', 'apelacion_aceptada', 'apelacion_rechazada') NOT NULL DEFAULT 'pendiente',
    -- -- Fin nuevo ---------------------------------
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

-- -- Nuevo -------------------------------------
-- (v5) Historial de correos, correos bloqueados, advertencias y chat de moderación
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
    -- -- Nuevo -------------------------------------
    -- (v6) anulada = apelación aceptada; ya no cuenta para la expulsión
    anulada TINYINT(1) NOT NULL DEFAULT 0,
    fecha_anulacion DATETIME NULL,
    -- -- Fin nuevo ---------------------------------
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
-- -- Fin nuevo ---------------------------------

-- -- Nuevo -------------------------------------
-- (v6) Apelaciones de advertencias y eventos para las notificaciones emergentes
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

-- -- Nuevo -------------------------------------
-- (v8) Imágenes dentro de la base (Render: ALMACEN_IMAGENES=bd). Ver migracion_v8.sql
CREATE TABLE IF NOT EXISTS archivos_bd (
    id INT AUTO_INCREMENT PRIMARY KEY,
    clave CHAR(32) NOT NULL UNIQUE,
    mime VARCHAR(30) NOT NULL,
    tamano INT NOT NULL,
    datos MEDIUMBLOB NOT NULL,
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- -- Fin nuevo ---------------------------------

-- -- Nuevo -------------------------------------
-- Hash real de bcrypt. Contraseña del admin: Admin12345 (cámbiala al entrar)
-- -- Fin nuevo ---------------------------------
INSERT INTO usuarios (nombre, email, password, telefono, fecha_nacimiento, rol_id) 
VALUES ('Administrador System', 'admin@admin.com', '$2y$10$hpK7UpLP/VA6cGyRURNxm.EATPsMtKZ17sDlw2DZYUTkdfBQpcu8q', '4421234567', '2000-01-01', 1)
ON DUPLICATE KEY UPDATE email=email;

-- -- Nuevo -------------------------------------
-- Hash real de bcrypt. Contraseña de prueba: Troqly2026
-- -- Fin nuevo ---------------------------------
INSERT INTO usuarios (nombre, email, password, telefono, fecha_nacimiento, rol_id) 
VALUES ('Mauricio Hernández', 'mauricio@ejemplo.com', '$2y$10$AeOS753yL6CcTCM7q6R39uxvYLWzu5ZAMu0eUEtSzZBh0ljJ48.je', '4429876543', '2004-11-11', 2)
ON DUPLICATE KEY UPDATE email=email;

-- -- Nuevo -------------------------------------
-- (v3) Cuenta de moderador de ejemplo. Contraseña: Moderador2026
INSERT INTO usuarios (nombre, email, password, telefono, fecha_nacimiento, rol_id)
VALUES ('Moderador Troqly', 'moderador@troqly.com', '$2y$10$dpgiaI/GXpq8ha2H0QsqqeYUyVUR3xX71.8uN0B.CkxRP69CjwNjK', '4420000001', '1999-05-05', 3)
ON DUPLICATE KEY UPDATE email=email;
-- -- Fin nuevo ---------------------------------

-- -- Nuevo -------------------------------------
-- (v5) los correos de ejemplo entran al historial
INSERT IGNORE INTO historial_correos (usuario_id, email) SELECT id, email FROM usuarios;
-- -- Fin nuevo ---------------------------------

-- -- Nuevo -------------------------------------
-- Los artículos de ejemplo se insertan ya aprobados por el admin (id 1) para que se vean en el inicio.
INSERT INTO articulos (usuario_id, titulo, descripcion, categoria, estado_revision, revisado_por, fecha_revision) VALUES
(2, 'Guitarra Acústica Yamaha', 'En excelente estado, busco cambiar por bicicleta urbana o laptop.', 'Música', 'aprobado', 1, NOW()),
(2, 'Consola PS4 Slim 500GB', 'Incluye 2 controles y 3 juegos. Cambio por componentes PC.', 'Electrónica', 'aprobado', 1, NOW()),
(1, 'Monitor Lenovo 24 Pulgadas Full HD', 'Ideal para oficina o estudio. Trueque por smartphone reciente.', 'Tecnología', 'aprobado', 1, NOW());
-- -- Fin nuevo ---------------------------------