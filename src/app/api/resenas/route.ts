import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  apelaciones,
  cuentasEliminadas,
  mediaUploads,
  negocios,
  resenaCreaciones,
  resenas,
  resenasBloqueos,
  votosResena,
} from "@/db/schema";
import { requireConfirmedUser } from "@/lib/auth";
import {
  canCreateResenaByAccountAge,
  isApelacionAbierta,
  TIPO_RESENA,
  toPublicResena,
} from "@/lib/business-logic";
import {
  deleteCloudinaryAssets,
  extractCloudinaryAsset,
} from "@/lib/cloudinary";
import { checkRateLimit } from "@/lib/rate-limit";
import { recalcNegocioResenaCounts } from "@/lib/resena-stats";
import { createResenaSchema } from "@/lib/validators";

async function cleanupRemovedUrls(oldUrls: string[], newUrls: string[]) {
  const removed = oldUrls.filter((u) => !newUrls.includes(u));
  if (removed.length === 0) return;
  await deleteCloudinaryAssets(removed).catch(() => undefined);
  const publicIds = removed
    .map((u) => extractCloudinaryAsset(u)?.publicId)
    .filter((id): id is string => Boolean(id));
  if (publicIds.length > 0) {
    await db
      .delete(mediaUploads)
      .where(inArray(mediaUploads.public_id, publicIds))
      .catch(() => undefined);
  }
}

export async function POST(request: Request) {
  const auth = await requireConfirmedUser();
  if (auth.error) return auth.error;

  try {
    const rate = await checkRateLimit(request, "resenas", 10, 3600);
    if (!rate.allowed) {
      return Response.json(
        { error: "Demasiadas reseñas enviadas. Intenta nuevamente más tarde." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = createResenaSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? "Datos inválidos." },
        { status: 400 }
      );
    }

    const input = parsed.data;

    // Verificar si ya existe una reseña propia en ese negocio (regla 1)
    let existingResena: {
      id: string;
      tipo: number;
      urls_fotos_chat: string[];
      urls_audios: string[];
    } | null = null;

    if (input.negocio_id) {
      const [found] = await db
        .select({
          id: resenas.id,
          tipo: resenas.tipo,
          urls_fotos_chat: resenas.urls_fotos_chat,
          urls_audios: resenas.urls_audios,
        })
        .from(resenas)
        .where(
          and(
            eq(resenas.negocio_id, input.negocio_id),
            eq(resenas.user_id, auth.user.id)
          )
        )
        .limit(1);
      existingResena = found ?? null;
    }

    // Si es una reseña NUEVA:
    // 1) Verificar bloqueo tras eliminación de cuenta anterior (caso 3c)
    // 2) Aplicar límite diario para cuentas < 7 días o re-registradas (regla 10)
    if (!existingResena) {
      if (input.negocio_id && auth.user.identity_hash) {
        const [blocked] = await db
          .select({ negocio_id: resenasBloqueos.negocio_id })
          .from(resenasBloqueos)
          .where(
            and(
              eq(resenasBloqueos.negocio_id, input.negocio_id),
              eq(resenasBloqueos.identity_hash, auth.user.identity_hash)
            )
          )
          .limit(1);

        if (blocked) {
          return Response.json(
            {
              error:
                "No puedes volver a reseñar un negocio que ya reseñaste antes de eliminar tu cuenta.",
            },
            { status: 409 }
          );
        }
      }

      const countRows = await db.execute<{ total: number }>(sql`
        SELECT COUNT(*)::int AS total
        FROM resena_creaciones
        WHERE user_id = ${auth.user.id}::uuid
          AND creado_en >= NOW() - INTERVAL '24 hours'
      `);
      const resenasUltimas24h = Number(countRows[0]?.total ?? 0);

      let effectiveCreatedAt = auth.user.creado_en;
      if (auth.user.identity_hash) {
        const [deletedBefore] = await db
          .select({ eliminado_en: cuentasEliminadas.eliminado_en })
          .from(cuentasEliminadas)
          .where(eq(cuentasEliminadas.identity_hash, auth.user.identity_hash))
          .limit(1);
        if (deletedBefore && deletedBefore.eliminado_en > effectiveCreatedAt) {
          effectiveCreatedAt = deletedBefore.eliminado_en;
        }
      }

      const ageCheck = canCreateResenaByAccountAge({
        creado_en: effectiveCreatedAt,
        resenasUltimas24h,
      });
      if (!ageCheck.allowed) {
        return Response.json(
          {
            error: `Las cuentas con menos de 7 días pueden publicar máximo ${ageCheck.limit} reseñas por día.`,
          },
          { status: 429 }
        );
      }
    }

    const result = await db.transaction(async (tx) => {
      let negocioId = input.negocio_id;

      if (negocioId) {
        const [existingNeg] = await tx
          .select()
          .from(negocios)
          .where(eq(negocios.id, negocioId))
          .limit(1);
        if (!existingNeg) {
          throw new Error("NEGOCIO_NOT_FOUND");
        }

        if (
          input.telefono &&
          !existingNeg.telefonos_referencia.includes(input.telefono)
        ) {
          await tx
            .update(negocios)
            .set({
              telefonos_referencia: [
                ...existingNeg.telefonos_referencia,
                input.telefono,
              ],
              actualizado_en: new Date(),
            })
            .where(eq(negocios.id, negocioId));
        }
      } else {
        const hasCoords =
          typeof input.latitud === "number" &&
          typeof input.longitud === "number";

        const [createdNegocio] = await tx
          .insert(negocios)
          .values({
            nombre: input.nombre_negocio?.trim() || "Negocio sin nombre",
            direccion: input.direccion || null,
            ciudad: input.ciudad || "Oruro",
            zona_barrio: input.zona_barrio || null,
            latitud: hasCoords ? input.latitud! : null,
            longitud: hasCoords ? input.longitud! : null,
            telefonos_referencia: input.telefono ? [input.telefono] : [],
            rubro: input.rubro || null,
            total_recomendaciones: 0,
            total_denuncias: 0,
            tiene_denuncias: false,
          })
          .returning();

        if (hasCoords) {
          await tx.execute(sql`
            UPDATE negocios
            SET ubicacion_geo = ST_SetSRID(ST_MakePoint(${input.longitud!}, ${input.latitud!}), 4326)
            WHERE id = ${createdNegocio.id}::uuid
          `);
        }

        negocioId = createdNegocio.id;
      }

      if (existingResena) {
        // Una denuncia con apelación abierta no se puede cambiar a recomendación
        if (
          existingResena.tipo === TIPO_RESENA.DENUNCIA &&
          input.tipo === TIPO_RESENA.RECOMENDACION
        ) {
          const [apel] = await tx
            .select({ estado: apelaciones.estado })
            .from(apelaciones)
            .where(eq(apelaciones.resena_id, existingResena.id))
            .limit(1);
          if (apel && isApelacionAbierta(apel.estado)) {
            throw new Error("OPEN_APPEAL_NO_TYPE_CHANGE");
          }
        }

        const typeChanged = existingResena.tipo !== input.tipo;
        if (typeChanged) {
          await tx
            .delete(votosResena)
            .where(eq(votosResena.resena_id, existingResena.id));
        }

        const [updatedResena] = await tx
          .update(resenas)
          .set({
            tipo: input.tipo,
            motivo: input.motivo ?? null,
            testimonio: input.testimonio,
            urls_fotos_chat: input.urls_fotos_chat,
            urls_audios: input.urls_audios,
            fecha_incidente: input.fecha_incidente || null,
            editada: true,
            editada_en: new Date(),
            ...(typeChanged
              ? { votos_confirmacion: 0, votos_invalidacion: 0 }
              : {}),
          })
          .where(eq(resenas.id, existingResena.id))
          .returning();

        await recalcNegocioResenaCounts(tx, negocioId);

        return {
          negocioId,
          resena: updatedResena,
          reemplazada: true,
          oldMedia: [
            ...existingResena.urls_fotos_chat,
            ...existingResena.urls_audios,
          ],
          newMedia: [...input.urls_fotos_chat, ...input.urls_audios],
        };
      }

      const [createdResena] = await tx
        .insert(resenas)
        .values({
          negocio_id: negocioId,
          user_id: auth.user.id,
          tipo: input.tipo,
          motivo: input.motivo ?? null,
          testimonio: input.testimonio,
          urls_fotos_chat: input.urls_fotos_chat,
          urls_audios: input.urls_audios,
          fecha_incidente: input.fecha_incidente || null,
          editada: false,
          estado_moderacion: "publicado",
        })
        .returning();

      await tx.insert(resenaCreaciones).values({
        user_id: auth.user.id,
      });

      await recalcNegocioResenaCounts(tx, negocioId);

      return {
        negocioId,
        resena: createdResena,
        reemplazada: false,
        oldMedia: [] as string[],
        newMedia: [] as string[],
      };
    });

    if (result.reemplazada && result.oldMedia.length > 0) {
      await cleanupRemovedUrls(result.oldMedia, result.newMedia);
    }

    return Response.json(
      {
        negocio_id: result.negocioId,
        reemplazada: result.reemplazada,
        resena: toPublicResena(
          result.resena as unknown as Record<string, unknown>,
          {
            autorSeudonimo: auth.user.seudonimo,
            currentUserId: auth.user.id,
          }
        ),
      },
      { status: result.reemplazada ? 200 : 201 }
    );
  } catch (error) {
    const pgCode =
      (error as { code?: string; cause?: { code?: string } })?.code ??
      (error as { cause?: { code?: string } })?.cause?.code;
    if (error instanceof Error && error.message === "NEGOCIO_NOT_FOUND") {
      return Response.json(
        { error: "El negocio seleccionado no existe." },
        { status: 404 }
      );
    }
    if (
      error instanceof Error &&
      error.message === "OPEN_APPEAL_NO_TYPE_CHANGE"
    ) {
      return Response.json(
        {
          error:
            "Una denuncia con apelación abierta no se puede cambiar a recomendación.",
        },
        { status: 409 }
      );
    }
    if (pgCode === "23505") {
      return Response.json(
        { error: "Ya tienes una reseña registrada para este negocio." },
        { status: 409 }
      );
    }
    console.error("Error creando reseña:", error);
    return Response.json(
      { error: "No se pudo registrar la reseña." },
      { status: 500 }
    );
  }
}
