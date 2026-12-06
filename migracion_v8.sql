-- -- Nuevo -------------------------------------
-- Archivo nuevo completo. Migración v8: imágenes guardadas dentro de la base (para Render).
-- En Render el disco se borra cuando el servidor se duerme o se redespliega, así que con la variable
-- ALMACEN_IMAGENES=bd las fotos y la evidencia de apelaciones se guardan aquí y se sirven con imagen.php.
-- En XAMPP y en el Docker local no se usa (siguen en uploads/), pero la tabla se crea para que todo sea igual.
-- Se puede ejecutar más de una vez sin problema (IF NOT EXISTS).

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS archivos_bd (
    id INT AUTO_INCREMENT PRIMARY KEY,
    clave CHAR(32) NOT NULL UNIQUE,          -- 32 caracteres aleatorios: imagen.php?f=<clave>
    mime VARCHAR(30) NOT NULL,               -- image/jpeg, image/png, image/webp o image/gif
    tamano INT NOT NULL,
    datos MEDIUMBLOB NOT NULL,               -- la imagen (máximo 5 MB por imagen)
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- -- Fin nuevo ---------------------------------
