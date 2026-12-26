import { z } from "zod";
import { TIPO_RESENA } from "./business-logic";
import { normalizeBoliviaPhone } from "./phone";

export const MOTIVOS_DENUNCIA = [
  "explotacion_horarios",
  "falta_retraso_pago",
  "maltrato_laboral",
  "estafa_cobro_indebido",
  "condiciones_inseguras",
] as const;

export const MOTIVOS_RECOMENDACION = [
  "buen_trato",
  "pago_puntual",
  "horarios_respetados",
  "buen_ambiente",
  "condiciones_seguras",
] as const;

export const MOTIVOS_RESENA = [
  ...MOTIVOS_DENUNCIA,
  ...MOTIVOS_RECOMENDACION,
] as const;

export const ESTADOS_MODERACION = [
  "publicado",
  "en_revision",
  "oculto",
  "eliminado",
] as const;

export const DECISIONES_RESULTADO = [
  "apelacion_aceptada_denuncia_removida",
  "apelacion_aceptada_con_aclaracion",
  "apelacion_rechazada_denuncia_mantenida",
] as const;

export const DIAS_SEMANA = [
  "lun",
  "mar",
  "mie",
  "jue",
  "vie",
  "sab",
  "dom",
] as const;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const ALLOWED_AUDIO_MIME_TYPES = [
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/m4a",
  "audio/ogg",
  "audio/aac",
  "audio/wav",
  "audio/x-wav",
  "audio/webm",
] as const;

const optionalBoliviaPhone = z
  .string()
  .trim()
  .optional()
  .or(z.literal(""))
  .transform((val) => {
    if (!val) return undefined;
    const normalized = normalizeBoliviaPhone(val);
    return normalized ?? "__INVALID__";
  })
  .refine((val) => val !== "__INVALID__", {
    message:
      "El teléfono debe tener 8 dígitos válidos de Bolivia (iniciando con 6 o 7).",
  });

const timeHHMM = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Formato de hora inválido (HH:MM).");

const mediaUrlArray = (maxItems: number) =>
  z.array(z.string().url("URL de archivo inválida")).max(maxItems).default([]);

const optionalYearMonth = z
  .string()
  .trim()
  .optional()
  .or(z.literal(""))
  .transform((val) => {
    if (!val) return undefined;
    return val;
  })
  .refine(
    (val) => {
      if (val === undefined) return true;
      const match = val.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
      if (!match) return false;
      const now = new Date();
      const year = Number(match[1]);
      const month = Number(match[2]);
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;
      if (year > currentYear) return false;
      if (year === currentYear && month > currentMonth) return false;
      return true;
    },
    {
      message: "Selecciona mes y año",
    }
  );

function validateResenaRules(
  data: {
    tipo: number;
    motivo?: string | null;
    urls_fotos_chat: string[];
    urls_audios: string[];
  },
  ctx: z.RefinementCtx
) {
  if (data.tipo === TIPO_RESENA.DENUNCIA) {
    const totalEvidence =
      data.urls_fotos_chat.length + data.urls_audios.length;
    if (totalEvidence === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "En una denuncia debes adjuntar al menos una evidencia (imagen o audio).",
        path: ["urls_fotos_chat"],
      });
    }
    if (
      !data.motivo ||
      !(MOTIVOS_DENUNCIA as readonly string[]).includes(data.motivo)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Selecciona un motivo válido para la denuncia.",
        path: ["motivo"],
      });
    }
  } else if (
    data.motivo &&
    !(MOTIVOS_RECOMENDACION as readonly string[]).includes(data.motivo)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Selecciona un motivo válido para la recomendación.",
      path: ["motivo"],
    });
  }
}

export const createResenaSchema = z
  .object({
    negocio_id: z.string().uuid().optional(),
    nombre_negocio: z.string().trim().max(160).optional(),
    telefono: optionalBoliviaPhone,
    direccion: z.string().trim().max(300).optional(),
    ciudad: z.string().trim().max(80).default("Oruro"),
    zona_barrio: z.string().trim().max(120).optional(),
    rubro: z.string().trim().max(80).optional(),
    latitud: z.number().min(-90).max(90).optional(),
    longitud: z.number().min(-180).max(180).optional(),
    tipo: z.union([
      z.literal(TIPO_RESENA.DENUNCIA),
      z.literal(TIPO_RESENA.RECOMENDACION),
    ]),
    motivo: z.enum(MOTIVOS_RESENA).optional().nullable(),
    testimonio: z
      .string()
      .trim()
      .min(30, "El testimonio debe tener al menos 30 caracteres.")
      .max(5000, "El testimonio no puede superar los 5000 caracteres."),
    urls_fotos_chat: mediaUrlArray(5),
    urls_audios: mediaUrlArray(3),
    fecha_incidente: optionalYearMonth,
  })
  .refine(
    (data) =>
      Boolean(
        data.negocio_id ||
          data.telefono ||
          (data.nombre_negocio && data.nombre_negocio.length >= 2) ||
          (typeof data.latitud === "number" && typeof data.longitud === "number")
      ),
    {
      message:
        "Debes proporcionar al menos un identificador: teléfono, nombre del negocio o ubicación en el mapa.",
      path: ["nombre_negocio"],
    }
  )
  .superRefine(validateResenaRules);

export const updateResenaSchema = z
  .object({
    tipo: z.union([
      z.literal(TIPO_RESENA.DENUNCIA),
      z.literal(TIPO_RESENA.RECOMENDACION),
    ]),
    motivo: z.enum(MOTIVOS_RESENA).optional().nullable(),
    testimonio: z
      .string()
      .trim()
      .min(30, "El testimonio debe tener al menos 30 caracteres.")
      .max(5000, "El testimonio no puede superar los 5000 caracteres."),
    urls_fotos_chat: mediaUrlArray(5),
    urls_audios: mediaUrlArray(3),
    fecha_incidente: optionalYearMonth,
  })
  .superRefine(validateResenaRules);

export const votarResenaSchema = z.object({
  tipo: z.enum(["confirmacion", "invalidacion"]),
});

export const marcarResenaSchema = z.object({
  motivo: z.string().trim().max(500).optional(),
});

export const createApelacionSchema = z.object({
  resena_id: z.string().uuid("ID de denuncia inválido."),
  testimonio: z
    .string()
    .trim()
    .min(20, "El testimonio de apelación debe tener al menos 20 caracteres.")
    .max(5000, "El testimonio no puede superar los 5000 caracteres."),
  urls_fotos_chat: mediaUrlArray(5),
  urls_audios: mediaUrlArray(3),
});

export const resolverApelacionSchema = z.object({
  decision: z.enum(DECISIONES_RESULTADO),
  motivo_decision: z
    .string()
    .trim()
    .min(10, "El motivo de la decisión debe tener al menos 10 caracteres.")
    .max(3000),
  urls_evidencias_admin: mediaUrlArray(5),
  visible_publicamente: z.boolean().default(true),
});

export const createOfertaSchema = z.object({
  puesto: z
    .string()
    .trim()
    .min(3, "El puesto debe tener al menos 3 caracteres.")
    .max(120),
  descripcion: z
    .string()
    .trim()
    .min(15, "La descripción debe tener al menos 15 caracteres.")
    .max(4000),
  dias_trabajo: z
    .array(z.enum(DIAS_SEMANA))
    .min(1, "Selecciona al menos un día de trabajo.")
    .max(7),
  hora_inicio: timeHHMM,
  hora_fin: timeHHMM,
  sueldo_bs: z
    .number()
    .positive("El sueldo en Bs debe ser mayor a 0.")
    .max(1000000, "Sueldo fuera de rango."),
  telefono_referencia: optionalBoliviaPhone,
  direccion_referencia: z.string().trim().max(300).optional(),
  latitud: z.number().min(-90).max(90).optional(),
  longitud: z.number().min(-180).max(180).optional(),
  url_imagen_anuncio: z.string().url().optional().or(z.literal("")),
});

export const createSugerenciaDuplicadoSchema = z
  .object({
    negocio_origen_id: z.string().uuid("Negocio origen inválido."),
    negocio_destino_id: z.string().uuid("Negocio destino inválido."),
    motivo: z
      .string()
      .trim()
      .min(10, "Explica brevemente por qué son el mismo negocio.")
      .max(1000),
  })
  .refine((d) => d.negocio_origen_id !== d.negocio_destino_id, {
    message: "El negocio origen y destino deben ser distintos.",
    path: ["negocio_destino_id"],
  });

export const resolverDuplicadoSchema = z.object({
  accion: z.enum(["aprobar", "rechazar"]),
});

export const signUploadSchema = z
  .object({
    kind: z.enum(["image", "audio"]),
    contentType: z.string().trim().min(3).max(100),
    sizeBytes: z.number().int().positive(),
    fileName: z.string().trim().min(1).max(200).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.kind === "image") {
      if (data.sizeBytes > MAX_IMAGE_BYTES) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Las imágenes no pueden superar los 5 MB.",
          path: ["sizeBytes"],
        });
      }
      if (
        !(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(
          data.contentType
        )
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Formato de imagen permitido: JPG, PNG o WEBP.",
          path: ["contentType"],
        });
      }
    } else {
      if (data.sizeBytes > MAX_AUDIO_BYTES) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Los audios no pueden superar los 10 MB.",
          path: ["sizeBytes"],
        });
      }
      if (
        !(ALLOWED_AUDIO_MIME_TYPES as readonly string[]).includes(
          data.contentType
        )
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Formato de audio permitido: MP3, M4A, OGG, AAC, WAV o WEBM.",
          path: ["contentType"],
        });
      }
    }
  });
