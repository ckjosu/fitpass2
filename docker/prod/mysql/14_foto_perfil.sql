-- =====================================================================
-- Gymred - Foto de perfil del socio
--
--   usuarios.foto_perfil        bytes de la imagen (JPG o PNG, max 2 MB)
--   usuarios.foto_tipo          image/jpeg o image/png
--   usuarios.foto_actualizada   cuando la cambio (sirve para que la app
--                               no se quede con la foto vieja en cache)
--
-- Se guarda en la base porque el disco de Render se borra al reiniciar.
-- Se puede correr mas de una vez.
-- =====================================================================

USE gymred;

DROP PROCEDURE IF EXISTS agregar_columna;
DELIMITER //
CREATE PROCEDURE agregar_columna(IN tabla VARCHAR(64), IN columna VARCHAR(64), IN definicion VARCHAR(200))
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'gymred' AND table_name = tabla AND column_name = columna
  ) THEN
    SET @sql = CONCAT('ALTER TABLE ', tabla, ' ADD COLUMN ', columna, ' ', definicion);
    PREPARE p FROM @sql; EXECUTE p; DEALLOCATE PREPARE p;
  END IF;
END //
DELIMITER ;

CALL agregar_columna('usuarios', 'foto_perfil', 'MEDIUMBLOB NULL');
CALL agregar_columna('usuarios', 'foto_tipo', 'VARCHAR(40) NULL');
CALL agregar_columna('usuarios', 'foto_actualizada', 'DATETIME NULL');

DROP PROCEDURE IF EXISTS agregar_columna;
