import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireConfirmed = vi.fn();
const mockRequireAuth = vi.fn();
const mockRequireAdmin = vi.fn();
const mockCheckRateLimit = vi.fn();
const mockDbSelect = vi.fn();
const mockDbInsert = vi.fn();
const mockDbUpdate = vi.fn();
const mockDbDelete = vi.fn();
const mockDbExecute = vi.fn();
const mockDbTransaction = vi.fn();
const mockDeleteCloudinaryAssets = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/auth", () => ({
  requireAuthenticatedUser: () => mockRequireAuth(),
  requireConfirmedUser: () => mockRequireConfirmed(),
  requireAdminUser: () => mockRequireAdmin(),
  getCurrentUser: vi.fn().mockResolvedValue(null),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
}));

vi.mock("@/lib/cloudinary", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cloudinary")>(
    "@/lib/cloudinary"
  );
  return {
    ...actual,
    deleteCloudinaryAssets: (...args: unknown[]) =>
      mockDeleteCloudinaryAssets(...args),
  };
});

vi.mock("@/db", () => ({
  db: {
    select: (...args: unknown[]) => mockDbSelect(...args),
    insert: (...args: unknown[]) => mockDbInsert(...args),
    update: (...args: unknown[]) => mockDbUpdate(...args),
    delete: (...args: unknown[]) => mockDbDelete(...args),
    execute: (...args: unknown[]) => mockDbExecute(...args),
    transaction: (...args: unknown[]) => mockDbTransaction(...args),
  },
}));

import { POST as createResena } from "@/app/api/resenas/route";
import {
  PATCH as updateResena,
  DELETE as deleteResena,
} from "@/app/api/resenas/[id]/route";
import { POST as votarResena } from "@/app/api/resenas/[id]/votar/route";
import { POST as marcarResena } from "@/app/api/resenas/[id]/marcar/route";
import { POST as createApelacion } from "@/app/api/apelaciones/route";
import { DELETE as deleteCuenta } from "@/app/api/cuenta/route";
import { GET as listOfertas } from "@/app/api/ofertas/route";
import { POST as confirmarSeudonimo } from "@/app/api/seudonimo/confirmar/route";
import { POST as signUpload, DELETE as deleteUpload } from "@/app/api/uploads/route";
import { GET as getAdminOverview } from "@/app/api/admin/overview/route";

const NEG_ID = "11111111-1111-4111-8111-111111111111";
const RES_ID = "22222222-2222-4222-8222-222222222222";
const USER_1 = {
  id: "u-1",
  identity_hash: "a".repeat(64),
  seudonimo: "izumi_345",
  seudonimo_sugerido: null,
  seudonimo_confirmado_en: new Date("2026-12-01T00:00:00Z"),
  rol: "usuario" as const,
  esta_bloqueado: false,
  eliminado_en: null,
  creado_en: new Date("2026-12-01T00:00:00Z"),
};

function selectChain(result: unknown) {
  return {
    from: () => ({
      where: () => ({
        limit: async () => result,
      }),
      leftJoin: () => ({
        where: () => ({
          orderBy: () => ({
            limit: async () => result,
          }),
        }),
      }),
    }),
  };
}

describe("Integración API — Reglas 1 a 11 y seguridad", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckRateLimit.mockResolvedValue({
      allowed: true,
      remaining: 9,
      resetAt: new Date(),
    });
  });

  it("regla 7 y 11: bloquea publicar/votar/marcar/apelar sin sesión o sin seudónimo confirmado", async () => {
    mockRequireConfirmed.mockResolvedValue({
      error: Response.json({ error: "No autenticado" }, { status: 401 }),
    });

    expect(
      (await createResena(new Request("http://localhost/api/resenas", { method: "POST", body: "{}" }))).status
    ).toBe(401);
    expect(
      (
        await votarResena(
          new Request(`http://localhost/api/resenas/${RES_ID}/votar`, {
            method: "POST",
            body: JSON.stringify({ tipo: "confirmacion" }),
          }),
          { params: Promise.resolve({ id: RES_ID }) }
        )
      ).status
    ).toBe(401);
    expect(
      (
        await marcarResena(
          new Request(`http://localhost/api/resenas/${RES_ID}/marcar`, {
            method: "POST",
            body: JSON.stringify({}),
          }),
          { params: Promise.resolve({ id: RES_ID }) }
        )
      ).status
    ).toBe(401);
    expect(
      (
        await createApelacion(
          new Request("http://localhost/api/apelaciones", {
            method: "POST",
            body: JSON.stringify({}),
          })
        )
      ).status
    ).toBe(401);
  });

  it("regla 10: aplica límite por IP hasheada (429) y límite diario de 3 reseñas para cuentas < 7 días", async () => {
    mockRequireConfirmed.mockResolvedValue({
      user: { ...USER_1, creado_en: new Date() },
    });

    // Rate limit por IP
    mockCheckRateLimit.mockResolvedValueOnce({
      allowed: false,
      remaining: 0,
      resetAt: new Date(),
    });
    const res429Ip = await createResena(
      new Request("http://localhost/api/resenas", { method: "POST", body: "{}" })
    );
    expect(res429Ip.status).toBe(429);

    // Cuenta nueva (< 7 días) con 3 reseñas en últimas 24h
    mockDbSelect
      .mockReturnValueOnce(selectChain([])) // existingResena
      .mockReturnValueOnce(selectChain([])) // resenasBloqueos
      .mockReturnValueOnce(selectChain([])); // cuentasEliminadas
    mockDbExecute.mockResolvedValueOnce([{ total: 3 }]);
    const res429Age = await createResena(
      new Request("http://localhost/api/resenas", {
        method: "POST",
        body: JSON.stringify({
          negocio_id: NEG_ID,
          tipo: 1,
          testimonio: "Excelente trato laboral, pago puntual y horarios cumplidos.",
        }),
      })
    );
    expect(res429Age.status).toBe(429);

    // Verifica que al crear una reseña nueva se registra en resena_creaciones
    mockDbSelect
      .mockReturnValueOnce(selectChain([])) // existingResena
      .mockReturnValueOnce(selectChain([])) // resenasBloqueos
      .mockReturnValueOnce(selectChain([])); // cuentasEliminadas
    mockDbExecute.mockResolvedValueOnce([{ total: 2 }]);
    const insertCreacionValues = vi.fn().mockResolvedValue([]);
    mockDbTransaction.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        select: () => selectChain([{ id: NEG_ID, telefonos_referencia: [] }]),
        insert: () => ({
          values: (vals: unknown) => {
            if (
              typeof vals === "object" &&
              vals !== null &&
              "user_id" in vals &&
              !("negocio_id" in vals)
            ) {
              return insertCreacionValues(vals);
            }
            return {
              returning: async () => [
                {
                  id: RES_ID,
                  negocio_id: NEG_ID,
                  user_id: USER_1.id,
                  tipo: 1,
                  motivo: null,
                  testimonio:
                    "Excelente trato laboral, pago puntual y horarios cumplidos.",
                  urls_fotos_chat: [],
                  urls_audios: [],
                  fecha_incidente: null,
                  editada: false,
                  editada_en: null,
                  votos_confirmacion: 0,
                  votos_invalidacion: 0,
                  total_marcas: 0,
                  estado_moderacion: "publicado",
                  creado_en: new Date(),
                },
              ],
            };
          },
        }),
        execute: async () => [],
      })
    );
    const createdRes = await createResena(
      new Request("http://localhost/api/resenas", {
        method: "POST",
        body: JSON.stringify({
          negocio_id: NEG_ID,
          tipo: 1,
          testimonio: "Excelente trato laboral, pago puntual y horarios cumplidos.",
        }),
      })
    );
    expect(createdRes.status).toBe(201);
    expect(insertCreacionValues).toHaveBeenCalledWith({ user_id: USER_1.id });
  });

  it("caso 3a: cambiar de tipo (PATCH y POST reemplazo) reinicia confirmaciones e invalidaciones", async () => {
    mockRequireConfirmed.mockResolvedValue({ user: USER_1 });
    const deleteVotesWhere = vi.fn().mockResolvedValue([]);
    const updateSetMock = vi.fn().mockReturnValue({
      where: () => ({
        returning: async () => [
          {
            id: RES_ID,
            negocio_id: NEG_ID,
            user_id: USER_1.id,
            tipo: 1,
            motivo: null,
            testimonio: "Cambio de denuncia (sin apelación) a recomendación.",
            urls_fotos_chat: [],
            urls_audios: [],
            fecha_incidente: null,
            editada: true,
            editada_en: new Date(),
            votos_confirmacion: 0,
            votos_invalidacion: 0,
            total_marcas: 0,
            estado_moderacion: "publicado",
            creado_en: new Date(),
          },
        ],
      }),
    });

    mockDbTransaction.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        select: vi
          .fn()
          .mockReturnValueOnce(
            selectChain([
              {
                id: RES_ID,
                negocio_id: NEG_ID,
                user_id: USER_1.id,
                tipo: 0,
                urls_fotos_chat: [],
                urls_audios: [],
              },
            ])
          )
          .mockReturnValueOnce(selectChain([])),
        delete: () => ({ where: deleteVotesWhere }),
        update: () => ({ set: updateSetMock }),
        execute: async () => [],
      })
    );

    const patchRes = await updateResena(
      new Request(`http://localhost/api/resenas/${RES_ID}`, {
        method: "PATCH",
        body: JSON.stringify({
          tipo: 1,
          testimonio: "Cambio de denuncia (sin apelación) a recomendación.",
        }),
      }),
      { params: Promise.resolve({ id: RES_ID }) }
    );
    expect(patchRes.status).toBe(200);
    expect(deleteVotesWhere).toHaveBeenCalledTimes(1);
    expect(updateSetMock).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 1,
        editada: true,
        votos_confirmacion: 0,
        votos_invalidacion: 0,
      })
    );
  });

  it("regla 3: rechaza denuncia sin evidencias en el servidor (400)", async () => {
    mockRequireConfirmed.mockResolvedValue({ user: USER_1 });
    const res = await createResena(
      new Request("http://localhost/api/resenas", {
        method: "POST",
        body: JSON.stringify({
          negocio_id: NEG_ID,
          tipo: 0,
          motivo: "maltrato_laboral",
          testimonio: "Relato de más de treinta caracteres sin adjuntar pruebas.",
        }),
      })
    );
    expect(res.status).toBe(400);
  });

  it("regla 1 y apelación abierta: impide cambiar una denuncia con apelación abierta a recomendación (409)", async () => {
    mockRequireConfirmed.mockResolvedValue({ user: USER_1 });
    mockDbTransaction.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        select: vi
          .fn()
          .mockReturnValueOnce(
            selectChain([
              {
                id: RES_ID,
                negocio_id: NEG_ID,
                user_id: USER_1.id,
                tipo: 0,
                urls_fotos_chat: [],
                urls_audios: [],
              },
            ])
          )
          .mockReturnValueOnce(selectChain([{ estado: "pendiente" }])),
      };
      return cb(tx);
    });

    const res = await updateResena(
      new Request(`http://localhost/api/resenas/${RES_ID}`, {
        method: "PATCH",
        body: JSON.stringify({
          tipo: 1,
          testimonio: "Intentando cambiar una denuncia con apelación abierta.",
        }),
      }),
      { params: Promise.resolve({ id: RES_ID }) }
    );
    expect(res.status).toBe(409);
  });

  it("regla 2: impide borrar reseña ajena (403) o con apelación abierta (409), y limpia archivos si procede", async () => {
    mockRequireConfirmed.mockResolvedValue({ user: USER_1 });

    // Caso ajena
    mockDbTransaction.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        select: () =>
          selectChain([
            {
              id: RES_ID,
              negocio_id: NEG_ID,
              user_id: "otro-usuario",
              urls_fotos_chat: [],
              urls_audios: [],
            },
          ]),
      })
    );
    expect(
      (
        await deleteResena(new Request("http://localhost", { method: "DELETE" }), {
          params: Promise.resolve({ id: RES_ID }),
        })
      ).status
    ).toBe(403);

    // Caso apelación abierta
    mockDbTransaction.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        select: vi
          .fn()
          .mockReturnValueOnce(
            selectChain([
              {
                id: RES_ID,
                negocio_id: NEG_ID,
                user_id: USER_1.id,
                urls_fotos_chat: [],
                urls_audios: [],
              },
            ])
          )
          .mockReturnValueOnce(selectChain([{ estado: "en_revision" }])),
      })
    );
    expect(
      (
        await deleteResena(new Request("http://localhost", { method: "DELETE" }), {
          params: Promise.resolve({ id: RES_ID }),
        })
      ).status
    ).toBe(409);

    // Caso permitido: borra y elimina archivos de Cloudinary
    const mediaUrl = "https://res.cloudinary.com/demo-cloud/image/upload/v1/trabajos-oruro/images/m1.webp";
    mockDbTransaction.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        select: vi
          .fn()
          .mockReturnValueOnce(
            selectChain([
              {
                id: RES_ID,
                negocio_id: NEG_ID,
                user_id: USER_1.id,
                urls_fotos_chat: [mediaUrl],
                urls_audios: [],
              },
            ])
          )
          .mockReturnValueOnce(selectChain([])),
        delete: () => ({ where: async () => [] }),
        execute: async () => [],
      })
    );
    mockDbDelete.mockReturnValueOnce({ where: async () => [] });

    const okRes = await deleteResena(
      new Request("http://localhost", { method: "DELETE" }),
      { params: Promise.resolve({ id: RES_ID }) }
    );
    expect(okRes.status).toBe(200);
    expect(mockDeleteCloudinaryAssets).toHaveBeenCalledWith([mediaUrl]);
  });

  it("regla 4: impide votar en la propia reseña (403)", async () => {
    mockRequireConfirmed.mockResolvedValue({ user: USER_1 });
    mockDbTransaction.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        select: () => selectChain([{ id: RES_ID, user_id: USER_1.id }]),
      })
    );

    const res = await votarResena(
      new Request(`http://localhost/api/resenas/${RES_ID}/votar`, {
        method: "POST",
        body: JSON.stringify({ tipo: "confirmacion" }),
      }),
      { params: Promise.resolve({ id: RES_ID }) }
    );
    expect(res.status).toBe(403);
  });

  it("regla 5: marcar envía la reseña a la cola de moderación sin ocultarla", async () => {
    mockRequireConfirmed.mockResolvedValue({ user: USER_1 });
    mockDbTransaction.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        select: () =>
          selectChain([{ id: RES_ID, estado_moderacion: "publicado" }]),
        insert: () => ({
          values: () => ({
            onConflictDoNothing: async () => [],
          }),
        }),
        execute: async () => [
          { total_marcas: 1, estado_moderacion: "en_revision" },
        ],
      })
    );

    const res = await marcarResena(
      new Request(`http://localhost/api/resenas/${RES_ID}/marcar`, {
        method: "POST",
        body: JSON.stringify({ motivo: "Posible dato personal de tercero" }),
      }),
      { params: Promise.resolve({ id: RES_ID }) }
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.estado_moderacion).toBe("en_revision");
    expect(json.total_marcas).toBe(1);
  });

  it("regla 6: permite apelar solo denuncias (tipo = 0) y rechaza recomendaciones (400)", async () => {
    mockRequireConfirmed.mockResolvedValue({ user: USER_1 });
    mockDbSelect.mockReturnValueOnce(
      selectChain([{ id: RES_ID, tipo: 1 }])
    );

    const badRes = await createApelacion(
      new Request("http://localhost/api/apelaciones", {
        method: "POST",
        body: JSON.stringify({
          resena_id: RES_ID,
          testimonio: "Intento de apelar una recomendación no permitido.",
        }),
      })
    );
    expect(badRes.status).toBe(400);

    mockDbSelect
      .mockReturnValueOnce(selectChain([{ id: RES_ID, tipo: 0 }]))
      .mockReturnValueOnce(selectChain([]));
    mockDbInsert.mockReturnValueOnce({
      values: () => ({
        returning: async () => [
          {
            id: "ap-1",
            resena_id: RES_ID,
            user_id: USER_1.id,
            testimonio: "Presentamos descargo formal con respaldo.",
            urls_fotos_chat: [],
            urls_audios: [],
            estado: "pendiente",
            creado_en: new Date(),
          },
        ],
      }),
    });

    const okRes = await createApelacion(
      new Request("http://localhost/api/apelaciones", {
        method: "POST",
        body: JSON.stringify({
          resena_id: RES_ID,
          testimonio: "Presentamos descargo formal con respaldo.",
        }),
      })
    );
    expect(okRes.status).toBe(201);
    const json = await okRes.json();
    expect(json.apelacion.autor_seudonimo).toBe("izumi_345");
    expect("user_id" in json.apelacion).toBe(false);
  });

  it("regla 8: GET /api/ofertas incluye seudónimo del autor y no expone user_id", async () => {
    const now = new Date();
    mockDbSelect
      .mockReturnValueOnce({
        from: () => ({
          leftJoin: () => ({
            where: () => ({
              orderBy: () => ({
                limit: async () => [
                  {
                    id: "oferta-1",
                    user_id: "privado-user-id",
                    negocio_id: null,
                    puesto: "Auxiliar contable",
                    descripcion: "Registro de facturas y conciliaciones.",
                    dias_trabajo: ["lun", "mar", "mie", "jue", "vie"],
                    hora_inicio: "08:30",
                    hora_fin: "17:30",
                    sueldo_bs: "2800.00",
                    telefono_referencia: "70012345",
                    direccion_referencia: "Calle Bolívar",
                    latitud: null,
                    longitud: null,
                    url_imagen_anuncio: null,
                    estado: "activa",
                    expira_en: new Date(now.getTime() + 2 * 86400_000),
                    creado_en: now,
                    autor_seudonimo: "anu_987",
                  },
                ],
              }),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [],
        }),
      });

    const res = await listOfertas(new Request("http://localhost/api/ofertas?q=Auxiliar"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ofertas[0].autor_seudonimo).toBe("anu_987");
    expect("user_id" in json.ofertas[0]).toBe(false);
  });

  it("regla 9 y caso 3c: DELETE /api/cuenta reserva seudónimo, guarda bloqueos por negocio + cuenta eliminada, y POST /api/resenas bloquea re-reseñar", async () => {
    mockRequireAuth.mockResolvedValue({ user: USER_1 });
    const insertCalls: unknown[] = [];
    const updateCalls: unknown[] = [];

    mockDbTransaction.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        select: () => ({
          from: () => ({
            where: async () => [{ negocio_id: NEG_ID }],
          }),
        }),
        insert: () => ({
          values: (vals: unknown) => {
            insertCalls.push(vals);
            return {
              onConflictDoNothing: async () => [],
              onConflictDoUpdate: async () => [],
            };
          },
        }),
        update: () => ({
          set: (vals: unknown) => {
            updateCalls.push(vals);
            return { where: async () => [] };
          },
        }),
      })
    );

    const res = await deleteCuenta();
    expect(res.status).toBe(200);
    expect(insertCalls).toContainEqual({
      seudonimo: "izumi_345",
      motivo: "eliminado",
    });
    expect(insertCalls).toContainEqual([
      { negocio_id: NEG_ID, identity_hash: USER_1.identity_hash },
    ]);
    expect(insertCalls).toContainEqual(
      expect.objectContaining({ identity_hash: USER_1.identity_hash })
    );
    expect(updateCalls).toContainEqual({ user_id: null });
    expect(updateCalls).toContainEqual(
      expect.objectContaining({
        email: null,
        identity_hash: null,
        seudonimo: null,
        esta_bloqueado: true,
      })
    );

    // Re-registro con mismo identity_hash: bloqueado (409) al intentar reseñar NEG_ID
    mockRequireConfirmed.mockResolvedValue({ user: { ...USER_1, id: "u-2" } });
    mockDbSelect
      .mockReturnValueOnce(selectChain([])) // existingResena
      .mockReturnValueOnce(selectChain([{ negocio_id: NEG_ID }])); // resenasBloqueos
    const blockedRes = await createResena(
      new Request("http://localhost/api/resenas", {
        method: "POST",
        body: JSON.stringify({
          negocio_id: NEG_ID,
          tipo: 1,
          testimonio: "Intentando reseñar el mismo negocio tras eliminar cuenta.",
        }),
      })
    );
    expect(blockedRes.status).toBe(409);
  });

  it("confirmar seudónimo rechaza si ya está reservado y no acepta texto libre", async () => {
    mockRequireAuth.mockResolvedValue({
      user: {
        ...USER_1,
        seudonimo: null,
        seudonimo_sugerido: "izumi_345",
        seudonimo_confirmado_en: null,
      },
    });
    mockDbTransaction.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        select: () => selectChain([{ seudonimo: "izumi_345" }]),
      })
    );

    const res = await confirmarSeudonimo();
    expect(res.status).toBe(409);
  });

  it("restringe /api/admin/overview a administradores (403)", async () => {
    mockRequireAdmin.mockResolvedValue({
      error: Response.json({ error: "Solo admin" }, { status: 403 }),
    });
    const res = await getAdminOverview();
    expect(res.status).toBe(403);
  });

  it("POST /api/uploads y DELETE /api/uploads mantienen control de propiedad sobre resenas", async () => {
    process.env.CLOUDINARY_CLOUD_NAME = "demo-cloud";
    process.env.CLOUDINARY_API_KEY = "123456789012345";
    process.env.CLOUDINARY_API_SECRET = "mi_secreto_test";

    mockRequireConfirmed.mockResolvedValue({ user: USER_1 });
    const mockInsertValues = vi.fn().mockResolvedValue([]);
    mockDbInsert.mockReturnValue({ values: mockInsertValues });

    const signRes = await signUpload(
      new Request("http://localhost/api/uploads", {
        method: "POST",
        body: JSON.stringify({
          kind: "image",
          contentType: "image/webp",
          sizeBytes: 1024,
        }),
      })
    );
    expect(signRes.status).toBe(200);

    mockDbSelect.mockReturnValueOnce(
      selectChain([
        {
          public_id: "trabajos-oruro/images/publicado",
          user_id: USER_1.id,
          resource_type: "image",
        },
      ])
    );
    mockDbExecute.mockResolvedValueOnce([{ attached: true }]);

    const attachedRes = await deleteUpload(
      new Request("http://localhost/api/uploads", {
        method: "DELETE",
        body: JSON.stringify({
          url: "https://res.cloudinary.com/demo-cloud/image/upload/v1/trabajos-oruro/images/publicado.webp",
        }),
      })
    );
    expect(attachedRes.status).toBe(403);
  });
});
