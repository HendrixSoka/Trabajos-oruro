export const DELETED_USER_LABEL = "usuario eliminado";

export const OFERTA_VIGENCIA_DIAS = 2;
export const NEW_ACCOUNT_DAYS = 7;
export const NEW_ACCOUNT_DAILY_RESENA_LIMIT = 3;

export const TIPO_RESENA = {
  DENUNCIA: 0,
  RECOMENDACION: 1,
} as const;

export type TipoResenaValue = (typeof TIPO_RESENA)[keyof typeof TIPO_RESENA];

export const MOTIVOS_DENUNCIA_LABELS: Record<string, string> = {
  explotacion_horarios: "Explotación / Horarios excesivos",
  falta_retraso_pago: "Falta o retraso de pago",
  maltrato_laboral: "Maltrato laboral",
  estafa_cobro_indebido: "Estafa / Cobro indebido",
  condiciones_inseguras: "Condiciones inseguras",
};

export const MOTIVOS_RECOMENDACION_LABELS: Record<string, string> = {
  buen_trato: "Buen trato laboral",
  pago_puntual: "Pago puntual y completo",
  horarios_respetados: "Horarios respetados",
  buen_ambiente: "Buen ambiente de trabajo",
  condiciones_seguras: "Condiciones seguras",
};

export const MOTIVO_LABELS: Record<string, string> = {
  ...MOTIVOS_DENUNCIA_LABELS,
  ...MOTIVOS_RECOMENDACION_LABELS,
};

export const DECISION_LABELS: Record<string, string> = {
  apelacion_aceptada_denuncia_removida:
    "Apelación aceptada — Denuncia removida de la vista pública",
  apelacion_aceptada_con_aclaracion:
    "Apelación aceptada con aclaración oficial",
  apelacion_rechazada_denuncia_mantenida:
    "Apelación rechazada — La denuncia se mantiene vigente",
};

export const DIAS_LABELS: Record<string, string> = {
  lun: "L",
  mar: "M",
  mie: "X",
  jue: "J",
  vie: "V",
  sab: "S",
  dom: "D",
};

export const DIAS_FULL_LABELS: Record<string, string> = {
  lun: "Lunes",
  mar: "Martes",
  mie: "Miércoles",
  jue: "Jueves",
  vie: "Viernes",
  sab: "Sábado",
  dom: "Domingo",
};

export const RUBROS_SUGERIDOS = [
  "Restaurante / Comida",
  "Comercio / Tienda",
  "Construcción",
  "Transporte / Delivery",
  "Salud / Farmacia",
  "Educación / Academia",
  "Taller / Mecánica",
  "Limpieza / Mantenimiento",
  "Otro",
] as const;

export function calculateOfferExpirationDate(from = new Date()): Date {
  const expiresAt = new Date(from.getTime());
  expiresAt.setUTCDate(expiresAt.getUTCDate() + OFERTA_VIGENCIA_DIAS);
  return expiresAt;
}

export function isOfferActive(
  oferta: {
    estado: string;
    creado_en: Date | string;
  },
  now = new Date()
): boolean {
  if (oferta.estado !== "activa") return false;
  const creado =
    oferta.creado_en instanceof Date
      ? oferta.creado_en
      : new Date(oferta.creado_en);
  const maxAgeMs = OFERTA_VIGENCIA_DIAS * 24 * 60 * 60 * 1000;
  return now.getTime() - creado.getTime() <= maxAgeMs;
}

export function isNewAccount(
  creadoEn: Date | string,
  now = new Date()
): boolean {
  const created = creadoEn instanceof Date ? creadoEn : new Date(creadoEn);
  const diffMs = now.getTime() - created.getTime();
  return diffMs < NEW_ACCOUNT_DAYS * 24 * 60 * 60 * 1000;
}

export function canCreateResenaByAccountAge(params: {
  creado_en: Date | string;
  resenasUltimas24h: number;
  now?: Date;
}): { allowed: boolean; limit: number | null } {
  if (!isNewAccount(params.creado_en, params.now)) {
    return { allowed: true, limit: null };
  }
  return {
    allowed: params.resenasUltimas24h < NEW_ACCOUNT_DAILY_RESENA_LIMIT,
    limit: NEW_ACCOUNT_DAILY_RESENA_LIMIT,
  };
}

export function isApelacionAbierta(estado: string | null | undefined): boolean {
  return estado === "pendiente" || estado === "en_revision";
}

export function formatResumenResenas(
  totalRecomendaciones: number,
  totalDenuncias: number
): string {
  if (totalRecomendaciones === 0 && totalDenuncias === 0) {
    return "Sin reseñas";
  }
  const recLabel =
    totalRecomendaciones === 1 ? "recomendación" : "recomendaciones";
  const denLabel = totalDenuncias === 1 ? "denuncia" : "denuncias";
  return `${totalRecomendaciones} ${recLabel} · ${totalDenuncias} ${denLabel}`;
}

export function formatAntiguedad(
  creadoEn: Date | string,
  now = new Date()
): string {
  const created = creadoEn instanceof Date ? creadoEn : new Date(creadoEn);
  const diffDays = Math.max(
    0,
    Math.floor((now.getTime() - created.getTime()) / (24 * 60 * 60 * 1000))
  );
  if (diffDays === 0) return "Hoy";
  if (diffDays === 1) return "Hace 1 día";
  if (diffDays < 30) return `Hace ${diffDays} días`;
  const months = Math.floor(diffDays / 30);
  if (months === 1) return "Hace 1 mes";
  if (months < 12) return `Hace ${months} meses`;
  const years = Math.floor(months / 12);
  return years === 1 ? "Hace 1 año" : `Hace ${years} años`;
}

export function formatAuthorPseudonym(
  seudonimo: string | null | undefined
): string {
  if (!seudonimo || !seudonimo.trim()) {
    return DELETED_USER_LABEL;
  }
  return seudonimo;
}

export interface PublicResultado {
  id: string;
  apelacion_id: string;
  resena_id: string;
  decision: string;
  motivo_decision: string;
  urls_evidencias_admin: string[];
  visible_publicamente: boolean;
  resuelto_en: string;
}

export interface PublicApelacion {
  id: string;
  resena_id: string;
  autor_seudonimo: string;
  testimonio: string;
  urls_fotos_chat: string[];
  urls_audios: string[];
  estado: string;
  creado_en: string;
  resultado: PublicResultado | null;
}

export interface PublicResena {
  id: string;
  negocio_id: string;
  tipo: number;
  motivo: string | null;
  testimonio: string;
  urls_fotos_chat: string[];
  urls_audios: string[];
  fecha_incidente: string | null;
  editada: boolean;
  editada_en: string | null;
  votos_confirmacion: number;
  votos_invalidacion: number;
  total_marcas: number;
  estado_moderacion: string;
  autor_seudonimo: string;
  es_mio?: boolean;
  tiene_apelacion_abierta?: boolean;
  creado_en: string;
  apelacion: PublicApelacion | null;
}

/**
 * Elimina cualquier identificador privado (user_id, email, admin_id, google data)
 * y expone únicamente el seudónimo público o "usuario eliminado".
 */
export function toPublicResena(
  row: Record<string, unknown>,
  options?: {
    apelacion?: PublicApelacion | null;
    autorSeudonimo?: string | null;
    currentUserId?: string | null;
  }
): PublicResena {
  const apelacion = options?.apelacion ?? null;
  const rawAutor =
    options?.autorSeudonimo !== undefined
      ? options.autorSeudonimo
      : (row.autor_seudonimo as string | null | undefined);
  const currentUserId = options?.currentUserId ?? null;
  const isOwner = Boolean(
    currentUserId && row.user_id && String(row.user_id) === currentUserId
  );

  return {
    id: String(row.id),
    negocio_id: String(row.negocio_id),
    tipo: Number(row.tipo),
    motivo: row.motivo ? String(row.motivo) : null,
    testimonio: String(row.testimonio),
    urls_fotos_chat: Array.isArray(row.urls_fotos_chat)
      ? row.urls_fotos_chat.map(String)
      : [],
    urls_audios: Array.isArray(row.urls_audios)
      ? row.urls_audios.map(String)
      : [],
    fecha_incidente: row.fecha_incidente ? String(row.fecha_incidente) : null,
    editada: Boolean(row.editada),
    editada_en: row.editada_en
      ? row.editada_en instanceof Date
        ? row.editada_en.toISOString()
        : String(row.editada_en)
      : null,
    votos_confirmacion: Number(row.votos_confirmacion ?? 0),
    votos_invalidacion: Number(row.votos_invalidacion ?? 0),
    total_marcas: Number(row.total_marcas ?? 0),
    estado_moderacion: String(row.estado_moderacion),
    autor_seudonimo: formatAuthorPseudonym(rawAutor),
    es_mio: isOwner,
    tiene_apelacion_abierta: Boolean(
      apelacion && isApelacionAbierta(apelacion.estado)
    ),
    creado_en:
      row.creado_en instanceof Date
        ? row.creado_en.toISOString()
        : String(row.creado_en),
    apelacion,
  };
}

export function toPublicApelacion(
  row: Record<string, unknown>,
  options?: {
    resultado?: PublicResultado | null;
    autorSeudonimo?: string | null;
  }
): PublicApelacion {
  const rawAutor =
    options?.autorSeudonimo !== undefined
      ? options.autorSeudonimo
      : (row.autor_seudonimo as string | null | undefined);

  return {
    id: String(row.id),
    resena_id: String(row.resena_id),
    autor_seudonimo: formatAuthorPseudonym(rawAutor),
    testimonio: String(row.testimonio),
    urls_fotos_chat: Array.isArray(row.urls_fotos_chat)
      ? row.urls_fotos_chat.map(String)
      : [],
    urls_audios: Array.isArray(row.urls_audios)
      ? row.urls_audios.map(String)
      : [],
    estado: String(row.estado),
    creado_en:
      row.creado_en instanceof Date
        ? row.creado_en.toISOString()
        : String(row.creado_en),
    resultado: options?.resultado ?? null,
  };
}

export function toPublicResultado(row: Record<string, unknown>): PublicResultado {
  return {
    id: String(row.id),
    apelacion_id: String(row.apelacion_id),
    resena_id: String(row.resena_id),
    decision: String(row.decision),
    motivo_decision: String(row.motivo_decision),
    urls_evidencias_admin: Array.isArray(row.urls_evidencias_admin)
      ? row.urls_evidencias_admin.map(String)
      : [],
    visible_publicamente: Boolean(row.visible_publicamente),
    resuelto_en:
      row.resuelto_en instanceof Date
        ? row.resuelto_en.toISOString()
        : String(row.resuelto_en),
  };
}
