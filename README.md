# Trabajos Oruro — Plataforma de Transparencia y Seguridad Laboral

Plataforma web colaborativa *mobile-first* y **100% gratuita (*Free Tier*)** para Bolivia (con foco inicial en **Oruro**), diseñada para proteger a buscadores de empleo mediante información geográfica (SIG), **reseñas con seudónimo** (recomendaciones y denuncias con evidencias), un muro de ofertas laborales transparentes y un sistema formal de apelaciones.

---

## Documentación del Proyecto

- [prd.md](prd.md) — Documento de Requerimientos de Producto (v6.0) y diagrama de clases.
- [SPECS.md](SPECS.md) — Especificaciones técnicas, esquema PostGIS, reglas de negocio (1–11), generación de seudónimo, seguridad, SEO y plan de pruebas.
- [cuestionario.md](cuestionario.md) — Decisiones de diseño y producto vigentes para el proyecto.

---

## Características Principales

- **Seudónimo Permanente y Privacidad de Google:**
  - Inicio de sesión con **Google OAuth** (Supabase Auth). En el primer ingreso el servidor sugiere un seudónimo único y permanente (`2` o `3` sílabas + `_` + número de `100` a `999`, ej. `izumi_345`). El usuario puede pedir otra sugerencia antes de confirmar, pero no escribir uno propio.
  - Nunca se exponen nombre, correo, foto de Google ni ID de autenticación en HTML, API ni metadatos.
  - Perfil público **`/u/[seudonimo]`** con antigüedad, total de recomendaciones y denuncias, y todas sus reseñas con el negocio reseñado (sin opción de ocultar).
  - Al eliminar una cuenta, sus reseñas quedan como **`usuario eliminado`** y el seudónimo no puede reutilizarse.
- **Reseñas (`tipo`: `1 = recomendación`, `0 = denuncia`) con Formularios Separados:**
  - **`/denunciar`** (`tipo = 0`): evidencias obligatorias (captura censurada o audio) y motivo.
  - **`/recomendar`** (`tipo = 1`): evidencias opcionales y motivos positivos opcionales.
  - Una reseña por usuario y negocio (restricción en base de datos). Si ya existe una reseña propia en ese negocio y el usuario ingresa al otro formulario, se informa que al publicar reemplazará la anterior y quedará marcada como **`editada`**.
  - Una denuncia con apelación abierta (`pendiente` o `en_revision`) no puede cambiarse a recomendación ni borrarse por el autor.
  - Ambas páginas enlazan a **`/pautas`** (recomendaciones no bloqueantes), sin aviso ni confirmación adicional antes de publicar.
- **Transparencia Neutral ("Saca tus propias conclusiones"):**
  - Sin puntajes ni etiquetas de riesgo. Cada negocio muestra **`"X recomendaciones · Y denuncias"`** o **`"Sin reseñas"`**, con filtro por tipo.
- **Buscador y Mapa SIG (Bolivia):**
  - Normalización automática de teléfonos bolivianos (8 dígitos iniciando en `6` o `7`, prefijo `+591`).
  - Mapa interactivo con **Leaflet + MarkerCluster** sobre **OpenStreetMap** y geocodificación inversa (Nominatim / Photon).
  - Sugerencia comunitaria de negocios duplicados con fusión controlada desde `/admin`.
- **Evidencias y Privacidad:**
  - Editor integrado en el navegador para censurar/difuminar datos sensibles antes de subir capturas.
  - Eliminación de metadatos **EXIF** en el cliente.
  - Imágenes hasta **5 MB** y audios hasta **10 MB**.
- **Muro de Ofertas Laborales:**
  - Muestra el seudónimo del autor (no cuentan como reseñas).
  - Días de trabajo con **7 botones** (`Lun`–`Dom`), horario con **selector tipo reloj/alarma** y sueldo numérico en **Bs**.
  - Vigencia pública de **2 días** filtrada directamente en PostgreSQL (o cierre anticipado por el autor) sin eliminación histórica ni tareas cron.
  - Cruce automático por teléfono o ubicación con negocios que tienen **denuncias**.
- **Validación Comunitaria, Marcado y Apelaciones:**
  - Confirmar o invalidar en ambos tipos: un voto por usuario, nunca en la propia reseña.
  - Publicación inmediata. Cualquier usuario con sesión puede **marcar** una reseña para enviarla a la cola de moderación sin ocultarla.
  - Apelaciones **solo contra denuncias (`tipo = 0`)**, por cualquier usuario con sesión, mostrando su seudónimo. Flujo: **`Denuncia -> Apelación -> Resultado`**, sin hilos.
- **Panel Administrativo (`/admin`):**
  - Gestión completa (CRUD) de negocios, reseñas, cola de moderación (marcas), ofertas, resolución de apelaciones, fusión de duplicados y bloqueo de usuarios (mostrando solo seudónimo, nunca correo ni ID de autenticación).

---

## Stack Tecnológico (100% Free Tier)

| Área | Tecnología |
| :--- | :--- |
| **Framework & Lenguaje** | Next.js (App Router) + TypeScript |
| **UI & Estilos** | Tailwind CSS (*Mobile-First*, SSR para SEO) |
| **Base de Datos & SIG** | PostgreSQL + **PostGIS** en Docker (local) / compatible con **Supabase Database** en producción |
| **ORM** | Drizzle ORM + `postgres.js` |
| **Autenticación** | Supabase Auth (**Google OAuth**, free tier) |
| **Object Storage** | Cloudinary (imágenes hasta 5 MB, audios hasta 10 MB; subida firmada y eliminación) |
| **Mapas & Geocodificación** | Leaflet (`react-leaflet` + `leaflet.markercluster`) + OpenStreetMap + Nominatim/Photon |
| **Anti-Spam** | Rate limiting por IP (hash SHA-256) en tabla Postgres + límite de 3 reseñas/día en cuentas `< 7 días` |
| **Ejecución** | Docker Compose: `app` (monolito) + `db` (PostGIS) |
| **Testing** | Vitest (unitarias e integración) + Playwright (E2E) |

---

## Estructura del Repositorio

```text
.
├── src/
│   ├── app/                      # Rutas App Router (SSR, SEO, API Routes)
│   │   ├── api/                  # Endpoints REST (resenas, seudonimo, cuenta, usuarios, ofertas, uploads, admin)
│   │   ├── admin/                # Panel administrativo (/admin)
│   │   ├── apelaciones/nueva/    # Formulario de apelación (solo denuncias)
│   │   ├── bienvenida/           # Selección/confirmación de seudónimo sugerido
│   │   ├── cuenta/               # Acceso al perfil propio y eliminación de cuenta
│   │   ├── denunciar/            # Formulario de denuncia (tipo = 0, evidencias obligatorias)
│   │   ├── recomendar/           # Formulario de recomendación (tipo = 1, evidencias opcionales)
│   │   ├── pautas/               # Recomendaciones de publicación (no bloqueantes)
│   │   ├── u/[seudonimo]/        # Perfil público del usuario
│   │   ├── mapa/                 # Mapa SIG completo
│   │   ├── negocios/[id]/        # Ficha consolidada del negocio (SSR)
│   │   └── ofertas/              # Muro de ofertas y formulario de creación
│   ├── components/
│   │   ├── resenas/              # Formulario reutilizable para /denunciar y /recomendar
│   │   ├── mapa/                 # Componentes Leaflet y clustering
│   │   ├── multimedia/           # Editor de censura canvas y limpiador EXIF
│   │   ├── negocios/             # Acciones de votos, marcado, borrado y duplicados
│   │   └── ofertas/              # Selector de 7 días, selector horario tipo alarma y muro
│   ├── db/
│   │   ├── schema.ts             # Esquema Drizzle + tipos PostGIS
│   │   └── migrations/           # 0000_init.sql (PostGIS + esquema completo)
│   └── lib/
│       ├── pseudonym.ts          # Generador de seudónimo y filtro extensible de palabras
│       ├── phone.ts              # Normalizador de teléfonos Bolivia (+591, 8 dígitos)
│       ├── cloudinary.ts         # Firma, optimización y eliminación en Cloudinary
│       ├── cloudinary-url.ts     # Helper navegador para URLs de visualización Cloudinary
│       ├── rate-limit.ts         # Control anti-spam por IP hasheada
│       ├── business-logic.ts     # Reglas de negocio, conteos y sanitización pública
│       ├── validators.ts         # Esquemas Zod
│       ├── queries.ts            # Consultas SQL/PostGIS y DTOs públicos
│       └── auth.ts               # Helpers de sesión Supabase, seudónimo confirmado y rol admin
├── tests/
│   ├── unit/                     # Pruebas unitarias (Vitest)
│   ├── integration/              # Pruebas API + PostGIS (Vitest)
│   └── e2e/                      # Pruebas End-to-End (Playwright)
├── Dockerfile
├── docker-compose.yml
├── playwright.config.ts
├── prd.md
├── SPECS.md
├── cuestionario.md
└── README.md
```

---

## Variables de Entorno Requeridas (`.env`)

```env
# Postgres + PostGIS (Docker Compose en desarrollo / Supabase Database en producción)
DATABASE_URL=postgres://trabajos:trabajos@db:5432/trabajos_oruro
# En producción con Supabase Database:
# DATABASE_URL=postgresql://postgres.<ref>:<datapassword>@aws-0-<region>.pooler.supabase.com:5432/postgres
# DATABASE_SSL=true

# Supabase Auth
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
# Secreto exclusivo del servidor (opcional para eliminar usuario en Supabase Auth al borrar cuenta):
SUPABASE_SERVICE_ROLE_KEY=

# Cloudinary (Object Storage - secretos exclusivos del servidor)
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

# Seguridad
RATE_LIMIT_SALT=
IDENTITY_HASH_SECRET=

# Sitio / SEO
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

---

## Inicio Rápido y Pruebas

1. Copiar variables de entorno: `cp .env.example .env` y completar Supabase Auth, Cloudinary y `RATE_LIMIT_SALT`.
2. Configurar **Google OAuth** en Supabase (*Authentication → Providers → Google*).
3. Levantar base de datos y aplicación:
   ```bash
   docker compose up --build
   ```
4. Ejecutar migraciones:
   ```bash
   npm run db:migrate
   ```
5. Ejecutar pruebas:
   ```bash
   # Unitarias e integración (Vitest)
   npm run test

   # End-to-End (Playwright)
   npx playwright test
   ```
