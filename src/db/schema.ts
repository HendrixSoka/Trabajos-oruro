import {
  boolean,
  char,
  check,
  customType,
  doublePrecision,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const geometryPoint = customType<{ data: string | null; driverData: string | null }>({
  dataType() {
    return "geometry(Point, 4326)";
  },
});

export const userRolEnum = pgEnum("user_rol", ["usuario", "admin"]);

export const motivoResenaEnum = pgEnum("motivo_resena", [
  // Denuncias (tipo = 0)
  "explotacion_horarios",
  "falta_retraso_pago",
  "maltrato_laboral",
  "estafa_cobro_indebido",
  "condiciones_inseguras",
  // Recomendaciones (tipo = 1)
  "buen_trato",
  "pago_puntual",
  "horarios_respetados",
  "buen_ambiente",
  "condiciones_seguras",
]);

export const estadoModeracionEnum = pgEnum("estado_moderacion", [
  "publicado",
  "en_revision",
  "oculto",
  "eliminado",
]);

export const tipoVotoEnum = pgEnum("tipo_voto", ["confirmacion", "invalidacion"]);

export const estadoApelacionEnum = pgEnum("estado_apelacion", [
  "pendiente",
  "en_revision",
  "resuelta",
]);

export const decisionResultadoEnum = pgEnum("decision_resultado", [
  "apelacion_aceptada_denuncia_removida",
  "apelacion_aceptada_con_aclaracion",
  "apelacion_rechazada_denuncia_mantenida",
]);

export const estadoOfertaEnum = pgEnum("estado_oferta", ["activa", "cerrada"]);

export const estadoDuplicadoEnum = pgEnum("estado_duplicado", [
  "pendiente",
  "aprobada",
  "rechazada",
]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey(),
  email: varchar("email", { length: 255 }).unique(),
  identity_hash: varchar("identity_hash", { length: 64 }),
  seudonimo: varchar("seudonimo", { length: 64 }).unique(),
  seudonimo_sugerido: varchar("seudonimo_sugerido", { length: 64 }).unique(),
  seudonimo_confirmado_en: timestamp("seudonimo_confirmado_en", {
    withTimezone: true,
  }),
  rol: userRolEnum("rol").notNull().default("usuario"),
  esta_bloqueado: boolean("esta_bloqueado").notNull().default(false),
  eliminado_en: timestamp("eliminado_en", { withTimezone: true }),
  creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const seudonimosReservados = pgTable("seudonimos_reservados", {
  seudonimo: varchar("seudonimo", { length: 64 }).primaryKey(),
  motivo: varchar("motivo", { length: 64 }).notNull().default("confirmado"),
  creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const negocios = pgTable("negocios", {
  id: uuid("id").defaultRandom().primaryKey(),
  nombre: varchar("nombre", { length: 160 }).notNull(),
  nombres_anteriores: text("nombres_anteriores")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  direccion: text("direccion"),
  ciudad: varchar("ciudad", { length: 80 }).notNull().default("Oruro"),
  zona_barrio: varchar("zona_barrio", { length: 120 }),
  latitud: doublePrecision("latitud"),
  longitud: doublePrecision("longitud"),
  ubicacion_geo: geometryPoint("ubicacion_geo"),
  telefonos_referencia: text("telefonos_referencia")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  rubro: varchar("rubro", { length: 80 }),
  total_recomendaciones: integer("total_recomendaciones").notNull().default(0),
  total_denuncias: integer("total_denuncias").notNull().default(0),
  tiene_denuncias: boolean("tiene_denuncias").notNull().default(false),
  actualizado_en: timestamp("actualizado_en", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const resenas = pgTable(
  "resenas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    negocio_id: uuid("negocio_id")
      .notNull()
      .references(() => negocios.id, { onDelete: "cascade" }),
    user_id: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    /** 0 = denuncia, 1 = recomendacion */
    tipo: smallint("tipo").notNull(),
    motivo: motivoResenaEnum("motivo"),
    testimonio: text("testimonio").notNull(),
    urls_fotos_chat: text("urls_fotos_chat")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    urls_audios: text("urls_audios")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Mes y año en formato YYYY-MM (opcional) */
    fecha_incidente: varchar("fecha_incidente", { length: 7 }),
    editada: boolean("editada").notNull().default(false),
    editada_en: timestamp("editada_en", { withTimezone: true }),
    votos_confirmacion: integer("votos_confirmacion").notNull().default(0),
    votos_invalidacion: integer("votos_invalidacion").notNull().default(0),
    total_marcas: integer("total_marcas").notNull().default(0),
    estado_moderacion: estadoModeracionEnum("estado_moderacion")
      .notNull()
      .default("publicado"),
    creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("resenas_negocio_user_uq").on(table.negocio_id, table.user_id),
    check("resenas_tipo_chk", sql`${table.tipo} IN (0, 1)`),
  ]
);

export const votosResena = pgTable(
  "votos_resena",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    resena_id: uuid("resena_id")
      .notNull()
      .references(() => resenas.id, { onDelete: "cascade" }),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tipo: tipoVotoEnum("tipo").notNull(),
    creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("votos_resena_resena_user_uq").on(table.resena_id, table.user_id)]
);

export const marcasResena = pgTable(
  "marcas_resena",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    resena_id: uuid("resena_id")
      .notNull()
      .references(() => resenas.id, { onDelete: "cascade" }),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    motivo: text("motivo"),
    creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("marcas_resena_resena_user_uq").on(table.resena_id, table.user_id)]
);

export const apelaciones = pgTable("apelaciones", {
  id: uuid("id").defaultRandom().primaryKey(),
  resena_id: uuid("resena_id")
    .notNull()
    .unique()
    .references(() => resenas.id, { onDelete: "cascade" }),
  user_id: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  testimonio: text("testimonio").notNull(),
  urls_fotos_chat: text("urls_fotos_chat")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  urls_audios: text("urls_audios")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  estado: estadoApelacionEnum("estado").notNull().default("pendiente"),
  creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  actualizado_en: timestamp("actualizado_en", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const resultados = pgTable("resultados", {
  id: uuid("id").defaultRandom().primaryKey(),
  apelacion_id: uuid("apelacion_id")
    .notNull()
    .unique()
    .references(() => apelaciones.id, { onDelete: "cascade" }),
  resena_id: uuid("resena_id")
    .notNull()
    .references(() => resenas.id, { onDelete: "cascade" }),
  admin_id: uuid("admin_id").references(() => users.id, { onDelete: "set null" }),
  decision: decisionResultadoEnum("decision").notNull(),
  motivo_decision: text("motivo_decision").notNull(),
  urls_evidencias_admin: text("urls_evidencias_admin")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  visible_publicamente: boolean("visible_publicamente").notNull().default(true),
  resuelto_en: timestamp("resuelto_en", { withTimezone: true }).notNull().defaultNow(),
});

export const ofertasLaborales = pgTable("ofertas_laborales", {
  id: uuid("id").defaultRandom().primaryKey(),
  user_id: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  negocio_id: uuid("negocio_id").references(() => negocios.id, {
    onDelete: "set null",
  }),
  puesto: varchar("puesto", { length: 120 }).notNull(),
  descripcion: text("descripcion").notNull(),
  dias_trabajo: text("dias_trabajo").array().notNull(),
  hora_inicio: char("hora_inicio", { length: 5 }).notNull(),
  hora_fin: char("hora_fin", { length: 5 }).notNull(),
  sueldo_bs: numeric("sueldo_bs", { precision: 10, scale: 2 }).notNull(),
  telefono_referencia: varchar("telefono_referencia", { length: 8 }),
  direccion_referencia: text("direccion_referencia"),
  latitud: doublePrecision("latitud"),
  longitud: doublePrecision("longitud"),
  ubicacion_geo: geometryPoint("ubicacion_geo"),
  url_imagen_anuncio: text("url_imagen_anuncio"),
  estado: estadoOfertaEnum("estado").notNull().default("activa"),
  expira_en: timestamp("expira_en", { withTimezone: true })
    .notNull()
    .default(sql`NOW() + INTERVAL '2 days'`),
  creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const sugerenciasDuplicado = pgTable("sugerencias_duplicado", {
  id: uuid("id").defaultRandom().primaryKey(),
  negocio_origen_id: uuid("negocio_origen_id")
    .notNull()
    .references(() => negocios.id, { onDelete: "cascade" }),
  negocio_destino_id: uuid("negocio_destino_id")
    .notNull()
    .references(() => negocios.id, { onDelete: "cascade" }),
  user_id: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  motivo: text("motivo").notNull(),
  estado: estadoDuplicadoEnum("estado").notNull().default("pendiente"),
  admin_revisor_id: uuid("admin_revisor_id").references(() => users.id, {
    onDelete: "set null",
  }),
  creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  resuelto_en: timestamp("resuelto_en", { withTimezone: true }),
});

export const rateLimits = pgTable("rate_limits", {
  key: varchar("key", { length: 128 }).primaryKey(),
  count: integer("count").notNull().default(0),
  reset_at: timestamp("reset_at", { withTimezone: true }).notNull(),
});

export const geocodeCache = pgTable("geocode_cache", {
  cache_key: varchar("cache_key", { length: 128 }).primaryKey(),
  payload: jsonb("payload").notNull(),
  creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const resenaCreaciones = pgTable("resena_creaciones", {
  id: uuid("id").defaultRandom().primaryKey(),
  user_id: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const resenasBloqueos = pgTable(
  "resenas_bloqueos",
  {
    negocio_id: uuid("negocio_id")
      .notNull()
      .references(() => negocios.id, { onDelete: "cascade" }),
    identity_hash: varchar("identity_hash", { length: 64 }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.negocio_id, table.identity_hash] })]
);

export const cuentasEliminadas = pgTable("cuentas_eliminadas", {
  identity_hash: varchar("identity_hash", { length: 64 }).primaryKey(),
  eliminado_en: timestamp("eliminado_en", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const mediaUploads = pgTable("media_uploads", {
  public_id: varchar("public_id", { length: 255 }).primaryKey(),
  user_id: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  resource_type: varchar("resource_type", { length: 16 }).notNull(),
  creado_en: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});
