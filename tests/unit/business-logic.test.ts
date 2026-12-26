import { describe, expect, it } from "vitest";
import {
  calculateOfferExpirationDate,
  canCreateResenaByAccountAge,
  formatAntiguedad,
  formatAuthorPseudonym,
  formatResumenResenas,
  isApelacionAbierta,
  isOfferActive,
  toPublicApelacion,
  toPublicResena,
  toPublicResultado,
} from "@/lib/business-logic";

describe("Lógica de negocio, seudónimo y reglas", () => {
  it("aplica regla única de vigencia de 2 días basada en creado_en", () => {
    const base = new Date("2026-12-01T12:00:00.000Z");
    const expires = calculateOfferExpirationDate(base);
    expect(expires.toISOString()).toBe("2026-12-03T12:00:00.000Z");

    expect(isOfferActive({ estado: "activa", creado_en: base }, base)).toBe(true);
    expect(
      isOfferActive(
        { estado: "activa", creado_en: base },
        new Date("2026-12-03T12:00:00.000Z")
      )
    ).toBe(true);
    expect(
      isOfferActive(
        { estado: "activa", creado_en: base },
        new Date("2026-12-03T12:00:01.000Z")
      )
    ).toBe(false);
    expect(isOfferActive({ estado: "cerrada", creado_en: base }, base)).toBe(false);
  });

  it("elimina user_id, email y admin_id en respuestas públicas y muestra seudónimo o 'usuario eliminado'", () => {
    const resultado = toPublicResultado({
      id: "res-1",
      apelacion_id: "ap-1",
      resena_id: "ren-1",
      admin_id: "secret-admin-uuid",
      decision: "apelacion_rechazada_denuncia_mantenida",
      motivo_decision: "Evidencia insuficiente para desvirtuar la denuncia.",
      urls_evidencias_admin: [],
      visible_publicamente: true,
      resuelto_en: new Date("2026-12-01T10:00:00.000Z"),
    });
    expect("admin_id" in resultado).toBe(false);

    const apelacion = toPublicApelacion(
      {
        id: "ap-1",
        resena_id: "ren-1",
        user_id: "secret-user-uuid",
        email: "privado@ejemplo.com",
        testimonio: "Descargo formal presentado con documentos.",
        urls_fotos_chat: [],
        urls_audios: [],
        estado: "resuelta",
        creado_en: new Date("2026-12-01T08:00:00.000Z"),
      },
      { resultado, autorSeudonimo: "izumi_345" }
    );
    expect("user_id" in apelacion).toBe(false);
    expect("email" in apelacion).toBe(false);
    expect(apelacion.autor_seudonimo).toBe("izumi_345");

    const resena = toPublicResena(
      {
        id: "ren-1",
        negocio_id: "neg-1",
        user_id: "secret-author-uuid",
        email: "autor@ejemplo.com",
        tipo: 0,
        motivo: "estafa_cobro_indebido",
        testimonio: "Piden dinero adelantado para supuesto carnet.",
        urls_fotos_chat: ["https://res.cloudinary.com/demo/image/upload/v1/a.webp"],
        urls_audios: [],
        fecha_incidente: "2026-10",
        editada: true,
        editada_en: new Date("2026-12-01T07:00:00.000Z"),
        votos_confirmacion: 3,
        votos_invalidacion: 0,
        total_marcas: 1,
        estado_moderacion: "en_revision",
        creado_en: new Date("2026-12-01T06:00:00.000Z"),
      },
      { apelacion, autorSeudonimo: null, currentUserId: "otro-user" }
    );
    expect("user_id" in resena).toBe(false);
    expect("email" in resena).toBe(false);
    expect(resena.autor_seudonimo).toBe("usuario eliminado");
    expect(resena.editada).toBe(true);
    expect(resena.es_mio).toBe(false);
  });

  it("formatea resumen neutro sin puntajes ni etiquetas de riesgo", () => {
    expect(formatResumenResenas(0, 0)).toBe("Sin reseñas");
    expect(formatResumenResenas(1, 1)).toBe("1 recomendación · 1 denuncia");
    expect(formatResumenResenas(3, 2)).toBe("3 recomendaciones · 2 denuncias");
  });

  it("regla 10: limita a 3 reseñas por día en cuentas con menos de 7 días", () => {
    const now = new Date("2026-12-20T12:00:00.000Z");
    const newAccount = new Date("2026-12-18T12:00:00.000Z"); // 2 días
    const oldAccount = new Date("2026-12-01T12:00:00.000Z"); // 19 días

    expect(
      canCreateResenaByAccountAge({
        creado_en: newAccount,
        resenasUltimas24h: 2,
        now,
      })
    ).toEqual({ allowed: true, limit: 3 });

    expect(
      canCreateResenaByAccountAge({
        creado_en: newAccount,
        resenasUltimas24h: 3,
        now,
      })
    ).toEqual({ allowed: false, limit: 3 });

    expect(
      canCreateResenaByAccountAge({
        creado_en: oldAccount,
        resenasUltimas24h: 10,
        now,
      })
    ).toEqual({ allowed: true, limit: null });
  });

  it("identifica apelaciones abiertas y formatea antigüedad / autor", () => {
    expect(isApelacionAbierta("pendiente")).toBe(true);
    expect(isApelacionAbierta("en_revision")).toBe(true);
    expect(isApelacionAbierta("resuelta")).toBe(false);
    expect(formatAuthorPseudonym(null)).toBe("usuario eliminado");
    expect(formatAuthorPseudonym("anu_987")).toBe("anu_987");
    expect(
      formatAntiguedad(
        new Date("2026-12-15T12:00:00.000Z"),
        new Date("2026-12-20T12:00:00.000Z")
      )
    ).toBe("Hace 5 días");
  });
});
