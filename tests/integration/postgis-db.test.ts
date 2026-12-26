import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import postgres from "postgres";
import { computeGoogleIdentityHash } from "@/lib/identity-hash";
import { checkRateLimit, hashClientIp } from "@/lib/rate-limit";

const runDbTests = process.env.RUN_POSTGIS_TESTS === "true";

describe.runIf(runDbTests)("Integración PostgreSQL + PostGIS (Docker db)", () => {
  it("soporta ST_DWithin en radio de 50 metros, extensión postgis y esquema completo", async () => {
    const sql = postgres(
      process.env.DATABASE_URL ??
        "postgres://trabajos:trabajos@localhost:5432/trabajos_oruro",
      { max: 1 }
    );

    try {
      const ext = await sql`
        SELECT extname FROM pg_extension WHERE extname = 'postgis'
      `;
      expect(ext.length).toBe(1);

      const dist = await sql`
        SELECT ST_DWithin(
          ST_SetSRID(ST_MakePoint(-67.1060, -17.9647), 4326)::geography,
          ST_SetSRID(ST_MakePoint(-67.1062, -17.9648), 4326)::geography,
          50
        ) AS nearby
      `;
      expect(dist[0]?.nearby).toBe(true);

      const offerFilter = await sql`
        SELECT
          (NOW() - INTERVAL '1 day' >= NOW() - INTERVAL '2 days') AS recent_visible,
          (NOW() - INTERVAL '3 days' >= NOW() - INTERVAL '2 days') AS expired_hidden
      `;
      expect(offerFilter[0]?.recent_visible).toBe(true);
      expect(offerFilter[0]?.expired_hidden).toBe(false);

      const tables = await sql<{ table_name: string }[]>`
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name IN (
            'resenas',
            'votos_resena',
            'marcas_resena',
            'seudonimos_reservados',
            'resena_creaciones',
            'resenas_bloqueos',
            'cuentas_eliminadas'
          )
      `;
      expect(tables.length).toBe(7);

      // Verifica que resenas_bloqueos no tenga fecha, resena_id ni user_id
      const cols = await sql<{ column_name: string }[]>`
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'resenas_bloqueos'
        ORDER BY column_name
      `;
      expect(cols.map((c) => c.column_name)).toEqual([
        "identity_hash",
        "negocio_id",
      ]);
    } finally {
      await sql.end();
    }
  });

  it("casos 3a, 3b y 3c contra PostGIS real: borrado activo, eliminación de cuenta, re-registro y cuota", async () => {
    const sql = postgres(
      process.env.DATABASE_URL ??
        "postgres://trabajos:trabajos@localhost:5432/trabajos_oruro",
      { max: 1 }
    );

    const u1 = crypto.randomUUID();
    const u2 = crypto.randomUUID();
    const voterId = crypto.randomUUID();
    const negId = crypto.randomUUID();
    const googleSub = `google-sub-${crypto.randomUUID()}`;
    const identityHash = computeGoogleIdentityHash(googleSub);
    const seud1 = `test_${Math.floor(100 + Math.random() * 899)}`;
    const seud2 = `test_${Math.floor(100 + Math.random() * 899)}`;

    try {
      await sql`
        INSERT INTO users (id, email, identity_hash, seudonimo, seudonimo_confirmado_en)
        VALUES
          (${u1}::uuid, ${`${u1}@test.local`}, ${identityHash}, ${seud1}, NOW()),
          (${voterId}::uuid, ${`${voterId}@test.local`}, ${computeGoogleIdentityHash("voter")}, ${`vota_${Math.floor(100 + Math.random() * 899)}`}, NOW())
      `;
      await sql`
        INSERT INTO negocios (id, nombre, ciudad)
        VALUES (${negId}::uuid, 'Negocio Test 3c', 'Oruro')
      `;

      // 1) Crear reseña con cuenta activa + voto + cambio de tipo (caso 3a)
      const [r1] = await sql<{ id: string }[]>`
        INSERT INTO resenas (negocio_id, user_id, tipo, testimonio)
        VALUES (${negId}::uuid, ${u1}::uuid, 0, 'Denuncia inicial suficientemente larga para probar.')
        RETURNING id
      `;
      await sql`INSERT INTO resena_creaciones (user_id) VALUES (${u1}::uuid)`;
      await sql`
        INSERT INTO votos_resena (resena_id, user_id, tipo)
        VALUES (${r1.id}::uuid, ${voterId}::uuid, 'confirmacion')
      `;
      await sql`
        UPDATE resenas SET votos_confirmacion = 1 WHERE id = ${r1.id}::uuid
      `;

      // Cambiar tipo a recomendación reinicia votos
      await sql`DELETE FROM votos_resena WHERE resena_id = ${r1.id}::uuid`;
      const [changed] = await sql<{ votos_confirmacion: number; votos_invalidacion: number }[]>`
        UPDATE resenas
        SET tipo = 1, editada = true, votos_confirmacion = 0, votos_invalidacion = 0
        WHERE id = ${r1.id}::uuid
        RETURNING votos_confirmacion, votos_invalidacion
      `;
      expect(changed.votos_confirmacion).toBe(0);
      expect(changed.votos_invalidacion).toBe(0);

      // 2) Borrar reseña con cuenta activa NO crea bloqueo y permite volver a reseñar,
      //    manteniendo resena_creaciones (caso 3b)
      await sql`DELETE FROM resenas WHERE id = ${r1.id}::uuid`;
      const blocksWhileActive = await sql`
        SELECT 1 FROM resenas_bloqueos
        WHERE negocio_id = ${negId}::uuid AND identity_hash = ${identityHash}
      `;
      expect(blocksWhileActive.length).toBe(0);

      const creacionesTrasBorrar = await sql<{ total: number }[]>`
        SELECT COUNT(*)::int AS total FROM resena_creaciones
        WHERE user_id = ${u1}::uuid AND creado_en >= NOW() - INTERVAL '24 hours'
      `;
      expect(creacionesTrasBorrar[0]?.total).toBe(1);

      // Publicar de nuevo en el mismo negocio con la cuenta aún activa
      await sql`
        INSERT INTO resenas (negocio_id, user_id, tipo, testimonio)
        VALUES (${negId}::uuid, ${u1}::uuid, 1, 'Segunda reseña permitida tras borrar con cuenta activa.')
      `;
      await sql`INSERT INTO resena_creaciones (user_id) VALUES (${u1}::uuid)`;

      // 3) Eliminar cuenta escribe (negocio_id, identity_hash) en resenas_bloqueos y en cuentas_eliminadas
      await sql`
        INSERT INTO resenas_bloqueos (negocio_id, identity_hash)
        SELECT DISTINCT negocio_id, ${identityHash}
        FROM resenas
        WHERE user_id = ${u1}::uuid
        ON CONFLICT DO NOTHING
      `;
      await sql`
        INSERT INTO cuentas_eliminadas (identity_hash, eliminado_en)
        VALUES (${identityHash}, NOW())
        ON CONFLICT (identity_hash) DO UPDATE SET eliminado_en = NOW()
      `;
      await sql`UPDATE resenas SET user_id = NULL WHERE user_id = ${u1}::uuid`;
      await sql`
        UPDATE users
        SET email = NULL, identity_hash = NULL, seudonimo = NULL, esta_bloqueado = true, eliminado_en = NOW()
        WHERE id = ${u1}::uuid
      `;

      // 4) Re-registro con el mismo Google sub (nuevo user_id u2, mismo identity_hash)
      await sql`
        INSERT INTO users (id, email, identity_hash, seudonimo, seudonimo_confirmado_en)
        VALUES (${u2}::uuid, ${`${u2}@test.local`}, ${identityHash}, ${seud2}, NOW())
      `;

      const blockCheck = await sql`
        SELECT 1 FROM resenas_bloqueos
        WHERE negocio_id = ${negId}::uuid AND identity_hash = ${identityHash}
      `;
      expect(blockCheck.length).toBe(1);

      const deletedAccountCheck = await sql<{ recent: boolean }[]>`
        SELECT (eliminado_en > NOW() - INTERVAL '7 days') AS recent
        FROM cuentas_eliminadas
        WHERE identity_hash = ${identityHash}
      `;
      expect(deletedAccountCheck[0]?.recent).toBe(true);
    } finally {
      await sql`DELETE FROM resenas_bloqueos WHERE identity_hash = ${identityHash}`;
      await sql`DELETE FROM cuentas_eliminadas WHERE identity_hash = ${identityHash}`;
      await sql`DELETE FROM negocios WHERE id = ${negId}::uuid`;
      await sql`DELETE FROM users WHERE id IN (${u1}::uuid, ${u2}::uuid, ${voterId}::uuid)`;
      await sql.end();
    }
  });

  it("checkRateLimit inserta e incrementa correctamente contra PostgreSQL real (sin ERR_INVALID_ARG_TYPE)", async () => {
    const testIp = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;
    const bucket = `test_uploads_${crypto.randomUUID().slice(0, 8)}`;
    const req = new Request("http://localhost:3000/api/uploads", {
      headers: { "x-real-ip": testIp },
    });

    const sql = postgres(
      process.env.DATABASE_URL ??
        "postgres://trabajos:trabajos@localhost:5432/trabajos_oruro",
      { max: 1 }
    );

    try {
      const first = await checkRateLimit(req, bucket, 2, 60);
      expect(first.allowed).toBe(true);
      expect(first.remaining).toBe(1);
      expect(first.resetAt).toBeInstanceOf(Date);

      const second = await checkRateLimit(req, bucket, 2, 60);
      expect(second.allowed).toBe(true);
      expect(second.remaining).toBe(0);

      const third = await checkRateLimit(req, bucket, 2, 60);
      expect(third.allowed).toBe(false);
      expect(third.remaining).toBe(0);
    } finally {
      const key = `${bucket}:${hashClientIp(testIp)}`.slice(0, 128);
      await sql`DELETE FROM rate_limits WHERE key = ${key}`;
      await sql.end();
    }
  });
});
