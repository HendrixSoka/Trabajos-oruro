# Especificaciones Técnicas y Funcionales (`SPECS.md`) — Trabajos Oruro

**Versión:** 2.0 (Reseñas con Seudónimo)  
**Ámbito geográfico:** Bolivia (foco inicial: Oruro)  
**Moneda:** Bolivianos (`Bs`)  
**Modelo operativo:** 100% *Free Tier* ($0/mes)

---

## 1. Principios de Diseño e Identidad

1. **Privacidad de la Cuenta Google:** Nunca se exponen nombre, correo, foto de Google ni ID de autenticación en HTML, API ni metadatos. Tampoco se persisten nombre ni foto de Google.
2. **Seudónimo Único y Permanente:** En el primer ingreso, el servidor genera un seudónimo (`2` o `3` sílabas + `_` + número de `100` a `999`, ej. `izumi_345`, `anu_987`). El usuario puede pedir otra sugerencia antes de confirmar, pero no escribir uno propio. La unicidad se garantiza en la base de datos (incluyendo seudónimos de cuentas eliminadas en `seudonimos_reservados`).
3. **No existen cuentas ni roles de dueño de negocio:** Solo existen roles `usuario` y `admin`.
4. **Perfil Público (`/u/[seudonimo]`):** Muestra antigüedad, total de recomendaciones y denuncias, y todas sus reseñas con el negocio reseñado. Sin opción de ocultar.
5. **Transparencia Neutral:** Sin puntajes ni etiquetas de riesgo. Cada negocio muestra **`"X recomendaciones · Y denuncias"`** o **`"Sin reseñas"`**, con filtro por tipo.
6. **Flujo Unidireccional (`Denuncia -> Apelación -> Resultado`):** Apelaciones solo contra denuncias (`tipo = 0`), por cualquier usuario con sesión, mostrando su seudónimo. Sin hilos de discusión.
7. **Formularios Separados (sin selector de tipo):**
   * **`/denunciar`** (`tipo = 0`): evidencias obligatorias, motivo obligatorio.
   * **`/recomendar`** (`tipo = 1`): evidencias opcionales, motivo positivo opcional.
   * Ambos enlazan a **`/pautas`** y publican sin aviso ni confirmación adicional.
   * Si el usuario ya tiene una reseña del mismo negocio y abre la otra página, se le informa que al publicar reemplazará la anterior y quedará marcada como `editada`.
   * Una denuncia con apelación abierta (`pendiente` o `en_revision`) no puede cambiarse a recomendación.

---

## 2. Generación del Seudónimo (`src/lib/pseudonym.ts`)

* **Formato:** `2` o `3` sílabas aleatorias concatenadas + `"_"` + entero aleatorio entre `100` y `999` (`^[a-z]+_[1-9]\d{2}$`).
* **Sílabas permitidas:**
  `a i u e o ka ki ku ke ko sa su se so ta chi te to na ni nu ne no ha hi fu he ho ma mi mu me mo ya yu yo ra ri ru re ro wa ga gi gu ge go za ji zu ze zo da de do ba bi bu be bo pa pi pu pe po`
* **Filtro extensible (`BLOCKED_SUBSTRINGS`):** Descarta cualquier seudónimo cuya parte alfabética contenga (en minúsculas):
  `ano, puta, puto, pene, poto, pito, teta, kaka, kaga, pichi, chichi, bobo`
* **Unicidad en BD:** Al generar y confirmar se verifica contra `users.seudonimo`, `users.seudonimo_sugerido` y `seudonimos_reservados`. Si hay colisión, el servidor reintenta automáticamente.

---

## 3. Reglas de Negocio (1 a 11)

1. **Una reseña por usuario y negocio (`UNIQUE (negocio_id, user_id)`):** Editable por su autor, incluso el tipo (salvo denuncia con apelación abierta), marcándola con `editada = true`.
2. **Borrado por el autor:** El autor puede eliminar su reseña y sus archivos en Cloudinary, salvo que exista una apelación abierta (`pendiente` o `en_revision`).
3. **Evidencias:** Obligatorias en denuncias (`tipo = 0`, al menos 1 imagen o audio) y opcionales en recomendaciones (`tipo = 1`). Se mantienen censura en `<canvas>`, limpieza EXIF en cliente y límites (imagen **5 MB**, audio **10 MB**).
4. **Votos:** Confirmar o invalidar en ambos tipos; un voto por usuario (`UNIQUE (resena_id, user_id)`), nunca en la propia reseña.
5. **Publicación inmediata y marcado:** Cualquier usuario con sesión puede **marcar** una reseña (`marcas_resena`); entra a la cola de moderación (`estado_moderacion = 'en_revision'`) sin ocultarse automáticamente.
6. **Apelaciones:** Solo contra denuncias (`tipo = 0`), por cualquier usuario con sesión, mostrando su seudónimo. Flujo `Denuncia -> Apelación -> Resultado`, sin hilos.
7. **Lectura vs. Escritura:** Leer no requiere cuenta. Publicar, editar, borrar, votar, marcar, sugerir duplicados, publicar ofertas y apelar sí requieren cuenta con seudónimo confirmado.
8. **Ofertas laborales:** Muestran el seudónimo del autor (o `usuario eliminado`) y no cuentan como reseñas. Vigencia pública de **2 días** filtrada en PostgreSQL (`estado = 'activa' AND creado_en >= NOW() - INTERVAL '2 days'`). El cruce por teléfono o ubicación (≤ 50 m) considera las **denuncias** (`tiene_denuncias`).
9. **Eliminación de cuenta:** Sus reseñas (y apelaciones/ofertas) quedan mostradas como **`usuario eliminado`**, sus datos privados se eliminan/anonimizan y su seudónimo se registra en `seudonimos_reservados` para impedir su reutilización. Además, al eliminar la cuenta se registra un hash HMAC-SHA256 del identificador de Google (`sub`) con `IDENTITY_HASH_SECRET`: (a) en `resenas_bloqueos (negocio_id, identity_hash)` (sin fecha, `resena_id` ni `user_id`) para los negocios reseñados hasta ese momento, impidiendo volver a reseñarlos si se re-registra; y (b) en `cuentas_eliminadas (identity_hash, eliminado_en)` para aplicar de nuevo el límite de cuenta nueva al re-registrarse. Borrar una reseña con la cuenta activa sí permite publicar otra.
10. **Límites anti-spam:** Cuentas con menos de **7 días** de antigüedad: máximo **3 reseñas por día**. Se mantiene el rate limiting por IP hasheada (`SHA-256(ip + RATE_LIMIT_SALT)`).
11. **Validación en servidor:** Todos los permisos y reglas se validan en los Route Handlers y la base de datos, no solo en la interfaz.

---

## 4. Esquema de Base de Datos (PostgreSQL + PostGIS)

* `users`: `id` (UUID PK), `email` (nullable UNIQUE — privado), `seudonimo` (UNIQUE nullable hasta confirmar), `seudonimo_sugerido` (UNIQUE nullable), `seudonimo_confirmado_en` (TIMESTAMPTZ nullable), `rol` (`'usuario' | 'admin'`), `esta_bloqueado` (BOOL), `eliminado_en` (TIMESTAMPTZ nullable), `creado_en` (TIMESTAMPTZ).
* `seudonimos_reservados`: `seudonimo` (PK), `motivo`, `creado_en`.
* `negocios`: `id`, `nombre`, `nombres_anteriores[]`, `direccion`, `ciudad`, `zona_barrio`, `latitud`, `longitud`, `ubicacion_geo` (`GEOMETRY(Point, 4326)` con índice `GIST`), `telefonos_referencia[]` (índice `GIN`), `rubro`, `total_recomendaciones`, `total_denuncias`, `tiene_denuncias`, `actualizado_en`.
* `resenas`: `id`, `negocio_id` (FK CASCADE), `user_id` (FK nullable SET NULL), `tipo` (`SMALLINT CHECK (tipo IN (0, 1))`), `motivo` (enum nullable para recomendaciones, obligatorio en denuncias), `testimonio`, `urls_fotos_chat[]`, `urls_audios[]`, `fecha_incidente` (`VARCHAR(7)` `YYYY-MM`, opcional), `editada` (BOOL), `editada_en` (TIMESTAMPTZ nullable), `votos_confirmacion`, `votos_invalidacion`, `total_marcas`, `estado_moderacion` (`'publicado' | 'en_revision' | 'oculto' | 'eliminado'`), `creado_en`. **Restricción:** `UNIQUE (negocio_id, user_id)`.
* `votos_resena`: `id`, `resena_id` (FK CASCADE), `user_id` (FK CASCADE), `tipo` (`'confirmacion' | 'invalidacion'`), `creado_en`. **Restricción:** `UNIQUE (resena_id, user_id)`.
* `marcas_resena`: `id`, `resena_id` (FK CASCADE), `user_id` (FK CASCADE), `motivo`, `creado_en`. **Restricción:** `UNIQUE (resena_id, user_id)`.
* `apelaciones`: `id`, `resena_id` (FK UNIQUE CASCADE), `user_id` (FK nullable SET NULL), `testimonio`, `urls_fotos_chat[]`, `urls_audios[]`, `estado` (`'pendiente' | 'en_revision' | 'resuelta'`), `creado_en`, `actualizado_en`.
* `resultados`: `id`, `apelacion_id` (FK UNIQUE CASCADE), `resena_id` (FK CASCADE), `admin_id` (FK nullable SET NULL), `decision` (`'apelacion_aceptada_denuncia_removida' | 'apelacion_aceptada_con_aclaracion' | 'apelacion_rechazada_denuncia_mantenida'`), `motivo_decision`, `urls_evidencias_admin[]`, `visible_publicamente`, `resuelto_en`.
* `ofertas_laborales`: `id`, `user_id` (FK nullable SET NULL), `negocio_id` (FK nullable SET NULL), `puesto`, `descripcion`, `dias_trabajo[]`, `hora_inicio`, `hora_fin`, `sueldo_bs`, `telefono_referencia`, `direccion_referencia`, `latitud`, `longitud`, `url_imagen_anuncio`, `estado`, `expira_en`, `creado_en`.
* `sugerencias_duplicado`, `rate_limits`, `geocode_cache`, `media_uploads`.

---

## 5. Rutas y Endpoints

### Páginas (App Router)
* `/` — Buscador rápido, mapa SIG y ofertas recientes.
* `/mapa` — Mapa SIG completo con filtros por tipo de reseña, motivo y rubro.
* `/negocios/[id]` — Ficha del negocio (`"X recomendaciones · Y denuncias"` / `"Sin reseñas"`), filtro por tipo, enlaces `"Denunciar"` y `"Recomendar"`, apelaciones y sugerencia de duplicados.
* `/denunciar` — Formulario de denuncia (`tipo = 0`, evidencias obligatorias) con enlace a `/pautas`.
* `/recomendar` — Formulario de recomendación (`tipo = 1`, evidencias opcionales) con enlace a `/pautas`.
* `/pautas` — Recomendaciones de publicación (no bloqueantes).
* `/u/[seudonimo]` — Perfil público con antigüedad, conteos y todas sus reseñas.
* `/bienvenida` — Confirmación de seudónimo sugerido en primer ingreso.
* `/cuenta` — Enlace al perfil propio y eliminación de cuenta.
* `/ofertas` & `/ofertas/nueva` — Muro de ofertas (2 días) con seudónimo y cruce con denuncias.
* `/apelaciones/nueva?resenaId=...` — Apelación formal contra una denuncia.
* `/admin` — Panel administrativo completo (incluye cola de reseñas marcadas).

### API Endpoints
* `POST /api/seudonimo/sugerir` & `POST /api/seudonimo/confirmar`
* `DELETE /api/cuenta`
* `GET /api/usuarios/[seudonimo]`
* `GET /api/negocios/buscar`, `GET /api/negocios/coincidencias`, `GET /api/negocios/[id]`
* `GET /api/resenas/mia?negocioId=...`, `POST /api/resenas`
* `PATCH /api/resenas/[id]`, `DELETE /api/resenas/[id]`
* `POST /api/resenas/[id]/votar`
* `POST /api/resenas/[id]/marcar`
* `POST /api/apelaciones`
* `GET /api/ofertas`, `POST /api/ofertas`, `PATCH /api/ofertas/[id]/cerrar`
* `POST /api/sugerencias-duplicados`
* `POST /api/uploads`, `DELETE /api/uploads`
* `GET /api/admin/overview`, `PATCH/DELETE /api/admin/[entidad]/[id]`, `POST /api/admin/apelaciones/[id]/resolver`, `POST /api/admin/duplicados/[id]/resolver`

---

## 6. Pruebas (Vitest y Playwright)

* **Unitarias (Vitest):**
  * Generador de seudónimo (formato, sílabas, lista prohibida extensible, reintentos por colisión).
  * Normalización de teléfonos Bolivia, vigencia de ofertas (2 días), sanitización pública sin PII (email/nombre/foto/user_id).
  * Validadores Zod (evidencias obligatorias en denuncias, opcionales en recomendaciones, mes/año `YYYY-MM`, límites 5 MB / 10 MB).
* **Integración (Vitest):**
  * Reglas 1–11 (unicidad usuario+negocio, edición y cambio de tipo con bloqueo por apelación abierta, borrado y limpieza de archivos, prohibición de autovoto, marcado a moderación, apelación solo a denuncias con seudónimo, autenticación requerida, ofertas con seudónimo y cruce con denuncias por teléfono y ubicación, eliminación de cuenta con `usuario eliminado` y no reutilización de seudónimo, límite 3/día en cuentas `< 7 días`, validaciones en servidor).
  * Consultas espaciales PostGIS (`ST_DWithin` 50 m).
* **End-to-End (Playwright):**
  * Verificación de `/`, `/mapa`, `/ofertas`, `/ofertas/nueva`, `/denunciar`, `/recomendar`, `/pautas`, redirección de `/admin` y ausencia de la palabra `"reporte"` en la interfaz.
