-- -- Nuevo -------------------------------------
-- Archivo nuevo completo. Migración v7: el usuario puede editar su artículo y vuelve a revisión.
-- Se puede ejecutar más de una vez sin problema (IF NOT EXISTS).
-- La aplica despliegue\aplicar_migracion_v7.bat en XAMPP y en Docker.

SET NAMES utf8mb4;

-- Fecha de la última edición hecha por el dueño (el panel muestra "Editado")
ALTER TABLE articulos
    ADD COLUMN IF NOT EXISTS fecha_edicion DATETIME NULL;
-- -- Fin nuevo ---------------------------------
