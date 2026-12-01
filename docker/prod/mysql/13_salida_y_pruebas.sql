-- =====================================================================
-- Gymred - Salida, reingreso con cobro y tipos de prueba
--
--   accesos.hora_salida     cuando el socio registro su salida
--   usuarios.prueba_tipo    'visita' (2 dias, entra a gimnasios)
--                           'app'    (10 dias, solo la app)
--   usuarios.prueba_inicio  cuando empezo su prueba
--
--   Categorias: Bajo y Medio/Alto, las dos con tope de $40 por visita.
--
-- Se puede correr mas de una vez. Textos con comillas simples (Aiven usa
-- ANSI_QUOTES).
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

CALL agregar_columna('accesos', 'hora_salida', 'DATETIME NULL');
CALL agregar_columna('usuarios', 'prueba_tipo', 'ENUM(''visita'',''app'') NULL');
CALL agregar_columna('usuarios', 'prueba_inicio', 'DATETIME NULL');

DROP PROCEDURE IF EXISTS agregar_columna;

-- Categorias nuevas y tope de $40
UPDATE categorias_gimnasio
   SET nombre = 'Bajo', descripcion = 'Gimnasio con herramientas limitadas', tope_por_visita = 40.00
 WHERE nivel = 1;
UPDATE categorias_gimnasio
   SET nombre = 'Medio/Alto', descripcion = 'Tiene peso libre, maquinas y cardio', tope_por_visita = 40.00
 WHERE nivel = 2;

-- Ningun gimnasio puede cobrar mas de $40 por visita
UPDATE contratos_gimnasio SET precio_por_visita = 40.00 WHERE precio_por_visita > 40.00;

-- Textos de los planes con las categorias nuevas
UPDATE planes_plataforma
   SET descripcion = 'Membresia Gymred Esencial: gimnasios Bajo de la red, 15 dias al mes. Si sales y vuelves a entrar el mismo dia no gastas otro dia.'
 WHERE codigo = 'esencial';
UPDATE planes_plataforma
   SET descripcion = 'Membresia Gymred Plus: gimnasios Bajo y Medio/Alto, 30 dias al mes. Si sales y vuelves a entrar el mismo dia no gastas otro dia.'
 WHERE codigo = 'plus';
