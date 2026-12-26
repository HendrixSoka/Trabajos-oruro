import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  apelaciones,
  negocios,
  ofertasLaborales,
  resenas,
  resultados,
  users,
} from "@/db/schema";
import {
  formatAntiguedad,
  formatAuthorPseudonym,
  toPublicApelacion,
  toPublicResena,
  toPublicResultado,
  TIPO_RESENA,
  type PublicResena,
} from "./business-logic";
import { cleanPhoneQuery, normalizeBoliviaPhone } from "./phone";

export interface NegocioResumen {
  id: string;
  nombre: string;
  nombres_anteriores: string[];
  direccion: string | null;
  ciudad: string;
  zona_barrio: string | null;
  latitud: number | null;
  longitud: number | null;
  telefonos_referencia: string[];
  rubro: string | null;
  total_recomendaciones: number;
  total_denuncias: number;
  tiene_denuncias: boolean;
  actualizado_en: string;
  distancia_metros?: number | null;
}

function mapNegocioRow(row: Record<string, unknown>): NegocioResumen {
  return {
    id: String(row.id),
    nombre: String(row.nombre),
    nombres_anteriores: Array.isArray(row.nombres_anteriores)
      ? row.nombres_anteriores.map(String)
      : [],
    direccion: row.direccion ? String(row.direccion) : null,
    ciudad: String(row.ciudad ?? "Oruro"),
    zona_barrio: row.zona_barrio ? String(row.zona_barrio) : null,
    latitud:
      row.latitud !== null && row.latitud !== undefined
        ? Number(row.latitud)
        : null,
    longitud:
      row.longitud !== null && row.longitud !== undefined
        ? Number(row.longitud)
        : null,
    telefonos_referencia: Array.isArray(row.telefonos_referencia)
      ? row.telefonos_referencia.map(String)
      : [],
    rubro: row.rubro ? String(row.rubro) : null,
    total_recomendaciones: Number(row.total_recomendaciones ?? 0),
    total_denuncias: Number(row.total_denuncias ?? 0),
    tiene_denuncias: Boolean(row.tiene_denuncias),
    actualizado_en:
      row.actualizado_en instanceof Date
        ? row.actualizado_en.toISOString()
        : String(row.actualizado_en),
    ...(row.distancia_metros !== undefined
      ? {
          distancia_metros:
            row.distancia_metros !== null
              ? Math.round(Number(row.distancia_metros))
              : null,
        }
      : {}),
  };
}

export async function searchNegocios(params: {
  q?: string;
  lat?: number;
  lng?: number;
  radioMetros?: number;
  motivo?: string;
  rubro?: string;
  tipo?: 0 | 1;
  soloConDenuncias?: boolean;
  soloConRecomendaciones?: boolean;
  limit?: number;
}): Promise<NegocioResumen[]> {
  const conditions = [];
  const limit = Math.min(Math.max(params.limit ?? 100, 1), 300);

  if (params.soloConDenuncias) {
    conditions.push(sql`n.tiene_denuncias = true`);
  }

  if (params.soloConRecomendaciones) {
    conditions.push(sql`n.total_recomendaciones > 0`);
  }

  if (params.tipo === 0 || params.tipo === 1) {
    conditions.push(sql`
      EXISTS (
        SELECT 1 FROM resenas r
        WHERE r.negocio_id = n.id
          AND r.tipo = ${params.tipo}
          AND r.estado_moderacion IN ('publicado', 'en_revision')
      )
    `);
  }

  if (params.rubro) {
    conditions.push(sql`n.rubro ILIKE ${`%${params.rubro}%`}`);
  }

  if (params.motivo) {
    conditions.push(sql`
      EXISTS (
        SELECT 1 FROM resenas r
        WHERE r.negocio_id = n.id
          AND r.motivo = ${params.motivo}::motivo_resena
          AND r.estado_moderacion IN ('publicado', 'en_revision')
      )
    `);
  }

  if (params.q && params.q.trim().length > 0) {
    const text = params.q.trim();
    const phoneDigits = cleanPhoneQuery(text);
    const likeTerm = `%${text}%`;

    if (phoneDigits.length >= 6) {
      conditions.push(sql`
        (
          n.nombre ILIKE ${likeTerm}
          OR COALESCE(n.direccion, '') ILIKE ${likeTerm}
          OR COALESCE(n.zona_barrio, '') ILIKE ${likeTerm}
          OR array_to_string(n.nombres_anteriores, ' ') ILIKE ${likeTerm}
          OR EXISTS (
            SELECT 1 FROM unnest(n.telefonos_referencia) AS tel
            WHERE tel LIKE ${`%${phoneDigits}%`}
          )
        )
      `);
    } else {
      conditions.push(sql`
        (
          n.nombre ILIKE ${likeTerm}
          OR COALESCE(n.direccion, '') ILIKE ${likeTerm}
          OR COALESCE(n.zona_barrio, '') ILIKE ${likeTerm}
          OR COALESCE(n.ciudad, '') ILIKE ${likeTerm}
          OR array_to_string(n.nombres_anteriores, ' ') ILIKE ${likeTerm}
        )
      `);
    }
  }

  const hasCoords =
    typeof params.lat === "number" &&
    typeof params.lng === "number" &&
    Number.isFinite(params.lat) &&
    Number.isFinite(params.lng);

  const radio = params.radioMetros ?? 2000;

  if (hasCoords) {
    conditions.push(sql`
      n.ubicacion_geo IS NOT NULL AND ST_DWithin(
        n.ubicacion_geo::geography,
        ST_SetSRID(ST_MakePoint(${params.lng!}, ${params.lat!}), 4326)::geography,
        ${radio}
      )
    `);
  }

  const whereClause =
    conditions.length > 0
      ? sql`WHERE ${sql.join(conditions, sql` AND `)}`
      : sql``;

  const distanceSelect = hasCoords
    ? sql`ST_Distance(n.ubicacion_geo::geography, ST_SetSRID(ST_MakePoint(${params.lng!}, ${params.lat!}), 4326)::geography) AS distancia_metros`
    : sql`NULL::double precision AS distancia_metros`;

  const orderBy = hasCoords
    ? sql`ORDER BY distancia_metros ASC NULLS LAST, n.actualizado_en DESC`
    : sql`ORDER BY n.actualizado_en DESC`;

  const rows = await db.execute<Record<string, unknown>>(sql`
    SELECT
      n.id,
      n.nombre,
      n.nombres_anteriores,
      n.direccion,
      n.ciudad,
      n.zona_barrio,
      n.latitud,
      n.longitud,
      n.telefonos_referencia,
      n.rubro,
      n.total_recomendaciones,
      n.total_denuncias,
      n.tiene_denuncias,
      n.actualizado_en,
      ${distanceSelect}
    FROM negocios n
    ${whereClause}
    ${orderBy}
    LIMIT ${limit};
  `);

  return rows.map(mapNegocioRow);
}

export async function findCoincidenciasNegocio(params: {
  telefono?: string;
  latitud?: number;
  longitud?: number;
}): Promise<NegocioResumen[]> {
  const normalizedPhone = params.telefono
    ? normalizeBoliviaPhone(params.telefono)
    : null;
  const hasCoords =
    typeof params.latitud === "number" &&
    typeof params.longitud === "number" &&
    Number.isFinite(params.latitud) &&
    Number.isFinite(params.longitud);

  if (!normalizedPhone && !hasCoords) {
    return [];
  }

  const orParts = [];
  if (normalizedPhone) {
    orParts.push(sql`${normalizedPhone} = ANY(n.telefonos_referencia)`);
  }
  if (hasCoords) {
    orParts.push(sql`
      (n.ubicacion_geo IS NOT NULL AND ST_DWithin(
        n.ubicacion_geo::geography,
        ST_SetSRID(ST_MakePoint(${params.longitud!}, ${params.latitud!}), 4326)::geography,
        50
      ))
    `);
  }

  const rows = await db.execute<Record<string, unknown>>(sql`
    SELECT
      n.id,
      n.nombre,
      n.nombres_anteriores,
      n.direccion,
      n.ciudad,
      n.zona_barrio,
      n.latitud,
      n.longitud,
      n.telefonos_referencia,
      n.rubro,
      n.total_recomendaciones,
      n.total_denuncias,
      n.tiene_denuncias,
      n.actualizado_en
    FROM negocios n
    WHERE ${sql.join(orParts, sql` OR `)}
    ORDER BY n.tiene_denuncias DESC, n.total_denuncias DESC, n.actualizado_en DESC
    LIMIT 10;
  `);

  return rows.map(mapNegocioRow);
}

export async function getNegocioConDetalle(
  negocioId: string,
  options?: {
    tipo?: 0 | 1;
    currentUserId?: string | null;
  }
): Promise<{
  negocio: NegocioResumen;
  resenas: PublicResena[];
} | null> {
  const [neg] = await db
    .select()
    .from(negocios)
    .where(eq(negocios.id, negocioId))
    .limit(1);

  if (!neg) return null;

  const whereParts = [
    eq(resenas.negocio_id, negocioId),
    inArray(resenas.estado_moderacion, ["publicado", "en_revision"]),
  ];
  if (options?.tipo === TIPO_RESENA.DENUNCIA || options?.tipo === TIPO_RESENA.RECOMENDACION) {
    whereParts.push(eq(resenas.tipo, options.tipo));
  }

  const resenaRows = await db
    .select({
      id: resenas.id,
      negocio_id: resenas.negocio_id,
      user_id: resenas.user_id,
      tipo: resenas.tipo,
      motivo: resenas.motivo,
      testimonio: resenas.testimonio,
      urls_fotos_chat: resenas.urls_fotos_chat,
      urls_audios: resenas.urls_audios,
      fecha_incidente: resenas.fecha_incidente,
      editada: resenas.editada,
      editada_en: resenas.editada_en,
      votos_confirmacion: resenas.votos_confirmacion,
      votos_invalidacion: resenas.votos_invalidacion,
      total_marcas: resenas.total_marcas,
      estado_moderacion: resenas.estado_moderacion,
      creado_en: resenas.creado_en,
      autor_seudonimo: users.seudonimo,
    })
    .from(resenas)
    .leftJoin(users, eq(resenas.user_id, users.id))
    .where(and(...whereParts))
    .orderBy(desc(resenas.creado_en));

  const resenaIds = resenaRows.map((r) => r.id);

  const apelacionMap = new Map<string, ReturnType<typeof toPublicApelacion>>();
  if (resenaIds.length > 0) {
    const apelRows = await db
      .select({
        id: apelaciones.id,
        resena_id: apelaciones.resena_id,
        testimonio: apelaciones.testimonio,
        urls_fotos_chat: apelaciones.urls_fotos_chat,
        urls_audios: apelaciones.urls_audios,
        estado: apelaciones.estado,
        creado_en: apelaciones.creado_en,
        autor_seudonimo: users.seudonimo,
      })
      .from(apelaciones)
      .leftJoin(users, eq(apelaciones.user_id, users.id))
      .where(inArray(apelaciones.resena_id, resenaIds));

    const resRows = await db
      .select()
      .from(resultados)
      .where(
        and(
          inArray(resultados.resena_id, resenaIds),
          eq(resultados.visible_publicamente, true)
        )
      );

    const resByApelacion = new Map(
      resRows.map((res) => [
        res.apelacion_id,
        toPublicResultado(res as unknown as Record<string, unknown>),
      ])
    );

    for (const apel of apelRows) {
      apelacionMap.set(
        apel.resena_id,
        toPublicApelacion(apel as unknown as Record<string, unknown>, {
          resultado: resByApelacion.get(apel.id) ?? null,
          autorSeudonimo: apel.autor_seudonimo,
        })
      );
    }
  }

  return {
    negocio: {
      id: neg.id,
      nombre: neg.nombre,
      nombres_anteriores: neg.nombres_anteriores,
      direccion: neg.direccion,
      ciudad: neg.ciudad,
      zona_barrio: neg.zona_barrio,
      latitud: neg.latitud,
      longitud: neg.longitud,
      telefonos_referencia: neg.telefonos_referencia,
      rubro: neg.rubro,
      total_recomendaciones: neg.total_recomendaciones,
      total_denuncias: neg.total_denuncias,
      tiene_denuncias: neg.tiene_denuncias,
      actualizado_en: neg.actualizado_en.toISOString(),
    },
    resenas: resenaRows.map((r) =>
      toPublicResena(r as unknown as Record<string, unknown>, {
        apelacion: apelacionMap.get(r.id) ?? null,
        autorSeudonimo: r.autor_seudonimo,
        currentUserId: options?.currentUserId ?? null,
      })
    ),
  };
}

export interface PerfilPublicoUsuario {
  seudonimo: string;
  creado_en: string;
  antiguedad: string;
  total_recomendaciones: number;
  total_denuncias: number;
  resenas: Array<
    PublicResena & {
      negocio_nombre: string;
      negocio_ciudad: string;
    }
  >;
}

export async function getPerfilUsuarioPublico(
  seudonimo: string
): Promise<PerfilPublicoUsuario | null> {
  const [user] = await db
    .select({
      id: users.id,
      seudonimo: users.seudonimo,
      creado_en: users.creado_en,
      eliminado_en: users.eliminado_en,
    })
    .from(users)
    .where(and(eq(users.seudonimo, seudonimo), isNull(users.eliminado_en)))
    .limit(1);

  if (!user || !user.seudonimo) return null;

  const rows = await db
    .select({
      id: resenas.id,
      negocio_id: resenas.negocio_id,
      tipo: resenas.tipo,
      motivo: resenas.motivo,
      testimonio: resenas.testimonio,
      urls_fotos_chat: resenas.urls_fotos_chat,
      urls_audios: resenas.urls_audios,
      fecha_incidente: resenas.fecha_incidente,
      editada: resenas.editada,
      editada_en: resenas.editada_en,
      votos_confirmacion: resenas.votos_confirmacion,
      votos_invalidacion: resenas.votos_invalidacion,
      total_marcas: resenas.total_marcas,
      estado_moderacion: resenas.estado_moderacion,
      creado_en: resenas.creado_en,
      negocio_nombre: negocios.nombre,
      negocio_ciudad: negocios.ciudad,
    })
    .from(resenas)
    .innerJoin(negocios, eq(resenas.negocio_id, negocios.id))
    .where(
      and(
        eq(resenas.user_id, user.id),
        inArray(resenas.estado_moderacion, ["publicado", "en_revision"])
      )
    )
    .orderBy(desc(resenas.creado_en));

  let totalRecomendaciones = 0;
  let totalDenuncias = 0;
  for (const r of rows) {
    if (r.tipo === TIPO_RESENA.RECOMENDACION) totalRecomendaciones++;
    if (r.tipo === TIPO_RESENA.DENUNCIA) totalDenuncias++;
  }

  return {
    seudonimo: user.seudonimo,
    creado_en: user.creado_en.toISOString(),
    antiguedad: formatAntiguedad(user.creado_en),
    total_recomendaciones: totalRecomendaciones,
    total_denuncias: totalDenuncias,
    resenas: rows.map((r) => ({
      ...toPublicResena(r as unknown as Record<string, unknown>, {
        autorSeudonimo: user.seudonimo,
      }),
      negocio_nombre: r.negocio_nombre,
      negocio_ciudad: r.negocio_ciudad,
    })),
  };
}

export interface PublicOferta {
  id: string;
  negocio_id: string | null;
  autor_seudonimo: string;
  puesto: string;
  descripcion: string;
  dias_trabajo: string[];
  hora_inicio: string;
  hora_fin: string;
  sueldo_bs: number;
  telefono_referencia: string | null;
  direccion_referencia: string | null;
  latitud: number | null;
  longitud: number | null;
  url_imagen_anuncio: string | null;
  estado: string;
  expira_en: string;
  creado_en: string;
  es_mio: boolean;
  alerta_negocio: {
    negocio_id: string;
    nombre: string;
    total_denuncias: number;
  } | null;
}

export async function listOfertasActivas(params?: {
  q?: string;
  dia?: string;
  currentUserId?: string | null;
  limit?: number;
}): Promise<PublicOferta[]> {
  const limit = Math.min(Math.max(params?.limit ?? 50, 1), 100);

  const conditions = [
    eq(ofertasLaborales.estado, "activa"),
    sql`${ofertasLaborales.creado_en} >= NOW() - INTERVAL '2 days'`,
  ];

  if (params?.q && params.q.trim().length > 0) {
    const like = `%${params.q.trim()}%`;
    conditions.push(
      sql`(${ofertasLaborales.puesto} ILIKE ${like} OR ${ofertasLaborales.descripcion} ILIKE ${like} OR COALESCE(${ofertasLaborales.telefono_referencia}, '') ILIKE ${like})`
    );
  }

  if (params?.dia) {
    conditions.push(sql`${params.dia} = ANY(${ofertasLaborales.dias_trabajo})`);
  }

  const rows = await db
    .select({
      id: ofertasLaborales.id,
      user_id: ofertasLaborales.user_id,
      negocio_id: ofertasLaborales.negocio_id,
      puesto: ofertasLaborales.puesto,
      descripcion: ofertasLaborales.descripcion,
      dias_trabajo: ofertasLaborales.dias_trabajo,
      hora_inicio: ofertasLaborales.hora_inicio,
      hora_fin: ofertasLaborales.hora_fin,
      sueldo_bs: ofertasLaborales.sueldo_bs,
      telefono_referencia: ofertasLaborales.telefono_referencia,
      direccion_referencia: ofertasLaborales.direccion_referencia,
      latitud: ofertasLaborales.latitud,
      longitud: ofertasLaborales.longitud,
      url_imagen_anuncio: ofertasLaborales.url_imagen_anuncio,
      estado: ofertasLaborales.estado,
      expira_en: ofertasLaborales.expira_en,
      creado_en: ofertasLaborales.creado_en,
      autor_seudonimo: users.seudonimo,
    })
    .from(ofertasLaborales)
    .leftJoin(users, eq(ofertasLaborales.user_id, users.id))
    .where(and(...conditions))
    .orderBy(desc(ofertasLaborales.creado_en))
    .limit(limit);

  const negIds = Array.from(
    new Set(rows.map((r) => r.negocio_id).filter(Boolean) as string[])
  );
  const phones = Array.from(
    new Set(rows.map((r) => r.telefono_referencia).filter(Boolean) as string[])
  );

  const alertByNegId = new Map<
    string,
    { negocio_id: string; nombre: string; total_denuncias: number }
  >();
  const alertByPhone = new Map<
    string,
    { negocio_id: string; nombre: string; total_denuncias: number }
  >();

  if (negIds.length > 0 || phones.length > 0) {
    const matchParts = [];
    if (negIds.length > 0) {
      matchParts.push(inArray(negocios.id, negIds));
    }
    if (phones.length > 0) {
      matchParts.push(
        sql`${negocios.telefonos_referencia} && ARRAY[${sql.join(
          phones.map((p) => sql`${p}`),
          sql`, `
        )}]::text[]`
      );
    }
    const matchedNegs = await db
      .select()
      .from(negocios)
      .where(
        and(
          eq(negocios.tiene_denuncias, true),
          matchParts.length === 1
            ? matchParts[0]
            : sql`(${sql.join(matchParts, sql` OR `)})`
        )
      );

    for (const n of matchedNegs) {
      const info = {
        negocio_id: n.id,
        nombre: n.nombre,
        total_denuncias: n.total_denuncias,
      };
      alertByNegId.set(n.id, info);
      for (const tel of n.telefonos_referencia) {
        alertByPhone.set(tel, info);
      }
    }
  }

  // Cruce espacial (50 m) para ofertas con coordenadas sin coincidencia previa por id/teléfono
  const alertByLocation = new Map<
    string,
    { negocio_id: string; nombre: string; total_denuncias: number }
  >();
  const unMatchedWithCoords = rows.filter(
    (row) =>
      !(row.negocio_id && alertByNegId.has(row.negocio_id)) &&
      !(row.telefono_referencia && alertByPhone.has(row.telefono_referencia)) &&
      typeof row.latitud === "number" &&
      typeof row.longitud === "number"
  );

  for (const row of unMatchedWithCoords) {
    const nearby = await db.execute<Record<string, unknown>>(sql`
      SELECT id, nombre, total_denuncias
      FROM negocios
      WHERE tiene_denuncias = true
        AND ubicacion_geo IS NOT NULL
        AND ST_DWithin(
          ubicacion_geo::geography,
          ST_SetSRID(ST_MakePoint(${row.longitud!}, ${row.latitud!}), 4326)::geography,
          50
        )
      ORDER BY total_denuncias DESC
      LIMIT 1;
    `);
    const hit = nearby[0];
    if (hit) {
      alertByLocation.set(row.id, {
        negocio_id: String(hit.id),
        nombre: String(hit.nombre),
        total_denuncias: Number(hit.total_denuncias ?? 0),
      });
    }
  }

  return rows.map((row) => {
    const alert =
      (row.negocio_id ? alertByNegId.get(row.negocio_id) : undefined) ??
      (row.telefono_referencia
        ? alertByPhone.get(row.telefono_referencia)
        : undefined) ??
      alertByLocation.get(row.id) ??
      null;

    return {
      id: row.id,
      negocio_id: row.negocio_id,
      autor_seudonimo: formatAuthorPseudonym(row.autor_seudonimo),
      puesto: row.puesto,
      descripcion: row.descripcion,
      dias_trabajo: row.dias_trabajo,
      hora_inicio: row.hora_inicio,
      hora_fin: row.hora_fin,
      sueldo_bs: Number(row.sueldo_bs),
      telefono_referencia: row.telefono_referencia,
      direccion_referencia: row.direccion_referencia,
      latitud: row.latitud,
      longitud: row.longitud,
      url_imagen_anuncio: row.url_imagen_anuncio,
      estado: row.estado,
      expira_en: row.expira_en.toISOString(),
      creado_en: row.creado_en.toISOString(),
      es_mio: Boolean(params?.currentUserId && params.currentUserId === row.user_id),
      alerta_negocio: alert,
    };
  });
}
