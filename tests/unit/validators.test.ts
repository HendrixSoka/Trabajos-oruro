import { describe, expect, it } from "vitest";
import {
  createApelacionSchema,
  createOfertaSchema,
  createResenaSchema,
  createSugerenciaDuplicadoSchema,
  MAX_AUDIO_BYTES,
  MAX_IMAGE_BYTES,
  resolverApelacionSchema,
  signUploadSchema,
  updateResenaSchema,
} from "@/lib/validators";

describe("Validadores Zod del proyecto", () => {
  it("regla 3: exige evidencias en denuncias (tipo = 0)", () => {
    const sinEvidencia = createResenaSchema.safeParse({
      telefono: "+591 712-34567",
      tipo: 0,
      motivo: "falta_retraso_pago",
      testimonio:
        "No pagaron el sueldo completo del mes trabajado ni las horas extras acordadas.",
    });
    expect(sinEvidencia.success).toBe(false);

    const conFoto = createResenaSchema.safeParse({
      telefono: "+591 712-34567",
      tipo: 0,
      motivo: "falta_retraso_pago",
      fecha_incidente: "2026-10",
      testimonio:
        "No pagaron el sueldo completo del mes trabajado ni las horas extras acordadas.",
      urls_fotos_chat: ["https://res.cloudinary.com/demo/image/upload/v1/chat.webp"],
    });
    expect(conFoto.success).toBe(true);
    if (conFoto.success) {
      expect(conFoto.data.telefono).toBe("71234567");
    }

    const conAudio = updateResenaSchema.safeParse({
      tipo: 0,
      motivo: "maltrato_laboral",
      testimonio:
        "Actualización de denuncia con audio respaldatorio de lo ocurrido en el local.",
      urls_audios: ["https://res.cloudinary.com/demo/video/upload/v1/prueba.mp3"],
    });
    expect(conAudio.success).toBe(true);
  });

  it("regla 3: permite recomendaciones (tipo = 1) sin evidencias ni motivo", () => {
    const parsed = createResenaSchema.safeParse({
      nombre_negocio: "Café Bolívar",
      tipo: 1,
      testimonio:
        "Pagaron puntual cada mes, respetaron el horario y hubo muy buen ambiente.",
    });
    expect(parsed.success).toBe(true);
  });

  it("valida mes/año, rechaza meses futuros y devuelve error claro sin mencionar formato", () => {
    const badDate = createResenaSchema.safeParse({
      nombre_negocio: "Café Bolívar",
      tipo: 1,
      fecha_incidente: "2026-10-15",
      testimonio:
        "Pagaron puntual cada mes, respetaron el horario y hubo muy buen ambiente.",
    });
    expect(badDate.success).toBe(false);
    if (!badDate.success) {
      expect(badDate.error.issues[0]?.message).toBe("Selecciona mes y año");
    }

    const futureDate = createResenaSchema.safeParse({
      nombre_negocio: "Café Bolívar",
      tipo: 1,
      fecha_incidente: "2099-01",
      testimonio:
        "Pagaron puntual cada mes, respetaron el horario y hubo muy buen ambiente.",
    });
    expect(futureDate.success).toBe(false);
    if (!futureDate.success) {
      expect(futureDate.error.issues[0]?.message).toBe("Selecciona mes y año");
    }
  });

  it("rechaza reseña sin identificadores ni ubicación", () => {
    const parsed = createResenaSchema.safeParse({
      tipo: 1,
      testimonio:
        "Testimonio suficientemente largo de más de treinta caracteres.",
    });
    expect(parsed.success).toBe(false);
  });

  it("valida oferta laboral con 7 botones de días, horario HH:MM y sueldo numérico en Bs", () => {
    const parsed = createOfertaSchema.safeParse({
      puesto: "Cajero de turno tarde",
      descripcion: "Atención al cliente y manejo de caja registradora en tienda.",
      dias_trabajo: ["lun", "mar", "mie", "jue", "vie", "sab"],
      hora_inicio: "14:00",
      hora_fin: "21:30",
      sueldo_bs: 2600,
      telefono_referencia: "65432109",
    });
    expect(parsed.success).toBe(true);
  });

  it("valida flujo Apelación y Resultado sin palabra 'reporte'", () => {
    const apel = createApelacionSchema.safeParse({
      resena_id: "11111111-1111-4111-8111-111111111111",
      testimonio: "Presentamos comprobantes de pago firmados de la planilla.",
    });
    expect(apel.success).toBe(true);

    const res = resolverApelacionSchema.safeParse({
      decision: "apelacion_aceptada_con_aclaracion",
      motivo_decision:
        "Se verificaron los comprobantes presentados en la apelación.",
    });
    expect(res.success).toBe(true);
  });

  it("rechaza sugerencia de duplicado con el mismo origen y destino", () => {
    const sameId = "22222222-2222-4222-8222-222222222222";
    const parsed = createSugerenciaDuplicadoSchema.safeParse({
      negocio_origen_id: sameId,
      negocio_destino_id: sameId,
      motivo: "Son el mismo negocio en la misma dirección.",
    });
    expect(parsed.success).toBe(false);
  });

  it("aplica límites estrictos de 5 MB para imágenes y 10 MB para audios", () => {
    expect(
      signUploadSchema.safeParse({
        kind: "image",
        contentType: "image/webp",
        sizeBytes: MAX_IMAGE_BYTES,
      }).success
    ).toBe(true);

    expect(
      signUploadSchema.safeParse({
        kind: "image",
        contentType: "image/webp",
        sizeBytes: MAX_IMAGE_BYTES + 1,
      }).success
    ).toBe(false);

    expect(
      signUploadSchema.safeParse({
        kind: "audio",
        contentType: "audio/mpeg",
        sizeBytes: MAX_AUDIO_BYTES,
      }).success
    ).toBe(true);

    expect(
      signUploadSchema.safeParse({
        kind: "audio",
        contentType: "audio/mpeg",
        sizeBytes: MAX_AUDIO_BYTES + 1,
      }).success
    ).toBe(false);
  });
});
