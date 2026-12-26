CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  CREATE TYPE user_rol AS ENUM ('usuario', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE motivo_resena AS ENUM (
    'explotacion_horarios',
    'falta_retraso_pago',
    'maltrato_laboral',
    'estafa_cobro_indebido',
    'condiciones_inseguras',
    'buen_trato',
    'pago_puntual',
    'horarios_respetados',
    'buen_ambiente',
    'condiciones_seguras'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE estado_moderacion AS ENUM ('publicado', 'en_revision', 'oculto', 'eliminado');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE tipo_voto AS ENUM ('confirmacion', 'invalidacion');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE estado_apelacion AS ENUM ('pendiente', 'en_revision', 'resuelta');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE decision_resultado AS ENUM (
    'apelacion_aceptada_denuncia_removida',
    'apelacion_aceptada_con_aclaracion',
    'apelacion_rechazada_denuncia_mantenida'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE estado_oferta AS ENUM ('activa', 'cerrada');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE estado_duplicado AS ENUM ('pendiente', 'aprobada', 'rechazada');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email VARCHAR(255) UNIQUE,
  identity_hash VARCHAR(64),
  seudonimo VARCHAR(64) UNIQUE,
  seudonimo_sugerido VARCHAR(64) UNIQUE,
  seudonimo_confirmado_en TIMESTAMPTZ,
  rol user_rol NOT NULL DEFAULT 'usuario',
  esta_bloqueado BOOLEAN NOT NULL DEFAULT FALSE,
  eliminado_en TIMESTAMPTZ,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS seudonimos_reservados (
  seudonimo VARCHAR(64) PRIMARY KEY,
  motivo VARCHAR(64) NOT NULL DEFAULT 'confirmado',
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS negocios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre VARCHAR(160) NOT NULL,
  nombres_anteriores TEXT[] NOT NULL DEFAULT '{}'::text[],
  direccion TEXT,
  ciudad VARCHAR(80) NOT NULL DEFAULT 'Oruro',
  zona_barrio VARCHAR(120),
  latitud DOUBLE PRECISION,
  longitud DOUBLE PRECISION,
  ubicacion_geo geometry(Point, 4326),
  telefonos_referencia TEXT[] NOT NULL DEFAULT '{}'::text[],
  rubro VARCHAR(80),
  total_recomendaciones INTEGER NOT NULL DEFAULT 0,
  total_denuncias INTEGER NOT NULL DEFAULT 0,
  tiene_denuncias BOOLEAN NOT NULL DEFAULT FALSE,
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS negocios_ubicacion_geo_gist_idx
  ON negocios USING GIST (ubicacion_geo);

CREATE INDEX IF NOT EXISTS negocios_telefonos_gin_idx
  ON negocios USING GIN (telefonos_referencia);

CREATE INDEX IF NOT EXISTS negocios_ciudad_idx
  ON negocios (ciudad);

CREATE TABLE IF NOT EXISTS resenas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id UUID NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  tipo SMALLINT NOT NULL CHECK (tipo IN (0, 1)),
  motivo motivo_resena,
  testimonio TEXT NOT NULL,
  urls_fotos_chat TEXT[] NOT NULL DEFAULT '{}'::text[],
  urls_audios TEXT[] NOT NULL DEFAULT '{}'::text[],
  fecha_incidente VARCHAR(7),
  editada BOOLEAN NOT NULL DEFAULT FALSE,
  editada_en TIMESTAMPTZ,
  votos_confirmacion INTEGER NOT NULL DEFAULT 0,
  votos_invalidacion INTEGER NOT NULL DEFAULT 0,
  total_marcas INTEGER NOT NULL DEFAULT 0,
  estado_moderacion estado_moderacion NOT NULL DEFAULT 'publicado',
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT resenas_negocio_user_uq UNIQUE (negocio_id, user_id),
  CONSTRAINT resenas_tipo_chk CHECK (tipo IN (0, 1))
);

CREATE INDEX IF NOT EXISTS resenas_negocio_idx ON resenas (negocio_id);
CREATE INDEX IF NOT EXISTS resenas_user_idx ON resenas (user_id);
CREATE INDEX IF NOT EXISTS resenas_tipo_idx ON resenas (tipo);
CREATE INDEX IF NOT EXISTS resenas_estado_idx ON resenas (estado_moderacion);

CREATE TABLE IF NOT EXISTS votos_resena (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resena_id UUID NOT NULL REFERENCES resenas(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tipo tipo_voto NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT votos_resena_resena_user_uq UNIQUE (resena_id, user_id)
);

CREATE TABLE IF NOT EXISTS marcas_resena (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resena_id UUID NOT NULL REFERENCES resenas(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  motivo TEXT,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT marcas_resena_resena_user_uq UNIQUE (resena_id, user_id)
);

CREATE INDEX IF NOT EXISTS marcas_resena_resena_idx ON marcas_resena (resena_id);

CREATE TABLE IF NOT EXISTS apelaciones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resena_id UUID NOT NULL UNIQUE REFERENCES resenas(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  testimonio TEXT NOT NULL,
  urls_fotos_chat TEXT[] NOT NULL DEFAULT '{}'::text[],
  urls_audios TEXT[] NOT NULL DEFAULT '{}'::text[],
  estado estado_apelacion NOT NULL DEFAULT 'pendiente',
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS resultados (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  apelacion_id UUID NOT NULL UNIQUE REFERENCES apelaciones(id) ON DELETE CASCADE,
  resena_id UUID NOT NULL REFERENCES resenas(id) ON DELETE CASCADE,
  admin_id UUID REFERENCES users(id) ON DELETE SET NULL,
  decision decision_resultado NOT NULL,
  motivo_decision TEXT NOT NULL,
  urls_evidencias_admin TEXT[] NOT NULL DEFAULT '{}'::text[],
  visible_publicamente BOOLEAN NOT NULL DEFAULT TRUE,
  resuelto_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ofertas_laborales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  negocio_id UUID REFERENCES negocios(id) ON DELETE SET NULL,
  puesto VARCHAR(120) NOT NULL,
  descripcion TEXT NOT NULL,
  dias_trabajo TEXT[] NOT NULL,
  hora_inicio CHAR(5) NOT NULL,
  hora_fin CHAR(5) NOT NULL,
  sueldo_bs NUMERIC(10, 2) NOT NULL CHECK (sueldo_bs > 0),
  telefono_referencia VARCHAR(8),
  direccion_referencia TEXT,
  latitud DOUBLE PRECISION,
  longitud DOUBLE PRECISION,
  ubicacion_geo geometry(Point, 4326),
  url_imagen_anuncio TEXT,
  estado estado_oferta NOT NULL DEFAULT 'activa',
  expira_en TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '2 days'),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ofertas_estado_creado_idx
  ON ofertas_laborales (estado, creado_en);

CREATE INDEX IF NOT EXISTS ofertas_estado_expira_idx
  ON ofertas_laborales (estado, expira_en);

CREATE INDEX IF NOT EXISTS ofertas_telefono_idx
  ON ofertas_laborales (telefono_referencia);

CREATE INDEX IF NOT EXISTS ofertas_ubicacion_geo_gist_idx
  ON ofertas_laborales USING GIST (ubicacion_geo);

CREATE TABLE IF NOT EXISTS sugerencias_duplicado (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_origen_id UUID NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  negocio_destino_id UUID NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  motivo TEXT NOT NULL,
  estado estado_duplicado NOT NULL DEFAULT 'pendiente',
  admin_revisor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resuelto_en TIMESTAMPTZ,
  CONSTRAINT sugerencias_origen_destino_chk CHECK (negocio_origen_id <> negocio_destino_id)
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key VARCHAR(128) PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  reset_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS geocode_cache (
  cache_key VARCHAR(128) PRIMARY KEY,
  payload JSONB NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS resena_creaciones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS resena_creaciones_user_creado_idx
  ON resena_creaciones (user_id, creado_en);

CREATE TABLE IF NOT EXISTS resenas_bloqueos (
  negocio_id UUID NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  identity_hash VARCHAR(64) NOT NULL,
  PRIMARY KEY (negocio_id, identity_hash)
);

CREATE TABLE IF NOT EXISTS cuentas_eliminadas (
  identity_hash VARCHAR(64) PRIMARY KEY,
  eliminado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS media_uploads (
  public_id VARCHAR(255) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resource_type VARCHAR(16) NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS media_uploads_user_idx ON media_uploads (user_id);
