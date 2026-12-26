-- Activa Row Level Security (RLS) en todas las tablas de negocio/app en el esquema public,
-- sin crear políticas públicas. Con RLS habilitado y sin políticas, los roles `anon` y
-- `authenticated` (PostgREST / Supabase Data API) no pueden leer ni escribir datos.
-- El servidor Next.js continúa operando con privilegios de propietario vía DATABASE_URL.

ALTER TABLE IF EXISTS public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.seudonimos_reservados ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.negocios ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.resenas ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.votos_resena ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.marcas_resena ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.apelaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.resultados ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ofertas_laborales ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.sugerencias_duplicado ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.geocode_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.resena_creaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.resenas_bloqueos ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.cuentas_eliminadas ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.media_uploads ENABLE ROW LEVEL SECURITY;
