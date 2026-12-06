-- -- Nuevo -------------------------------------
-- Archivo nuevo completo.
-- Migración para una base que YA existe (no borra datos).
-- Ejecútala UNA sola vez en phpMyAdmin con tu base seleccionada
-- (la que usa config.php: troqly_pw).

-- 1. Columnas de la cola de revisión de artículos
ALTER TABLE articulos
    ADD COLUMN estado_revision ENUM('pendiente', 'aprobado', 'rechazado') NOT NULL DEFAULT 'pendiente',
    ADD COLUMN revisado_por INT NULL,
    ADD COLUMN fecha_revision DATETIME NULL,
    ADD CONSTRAINT fk_articulos_revisor FOREIGN KEY (revisado_por) REFERENCES usuarios(id) ON DELETE SET NULL;

-- 2. Los artículos que ya estaban publicados quedan como aprobados para que no desaparezcan del inicio
UPDATE articulos SET estado_revision = 'aprobado', fecha_revision = NOW();

-- 3. Hashes reales para las cuentas de ejemplo (el login ya no acepta la contraseña "admin")
--    admin@admin.com      -> Admin12345
--    mauricio@ejemplo.com -> Troqly2026
UPDATE usuarios SET password = '$2y$10$hpK7UpLP/VA6cGyRURNxm.EATPsMtKZ17sDlw2DZYUTkdfBQpcu8q' WHERE email = 'admin@admin.com';
UPDATE usuarios SET password = '$2y$10$AeOS753yL6CcTCM7q6R39uxvYLWzu5ZAMu0eUEtSzZBh0ljJ48.je' WHERE email = 'mauricio@ejemplo.com';
-- -- Fin nuevo ---------------------------------
