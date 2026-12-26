import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { apelaciones, mediaUploads, resenas, users, votosResena } from "@/db/schema";
import { getCurrentUser, requireConfirmedUser } from "@/lib/auth";
import {
  isApelacionAbierta,
  TIPO_RESENA,
  toPublicResena,
} from "@/lib/business-logic";
import {
  deleteCloudinaryAssets,
  extractCloudinaryAsset,
} from "@/lib/cloudinary";
import { recalcNegocioResenaCounts } from "@/lib/resena-stats";
import { updateResenaSchema } from "@/lib/validators";

async function cleanupUrls(urls: string[]) {
  if (urls.length === 0) return;
  await deleteCloudinaryAssets(urls).catch(() => undefined);
  const publicIds = urls
    .map((u) => extractCloudinaryAsset(u)?.publicId)
    .filter((id): id is string => Boolean(id));
  if (publicIds.length > 0) {
    await db
      .delete(mediaUploads)
      .where(inArray(mediaUploads.public_id, publicIds))
      .catch(() => undefined);
  }
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return Response.json({ error: "ID de reseña inválido." }, { status: 400 });
  }

  const currentUser = await getCurrentUser().catch(() => null);

  const [row] = await db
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
    .where(eq(resenas.id, id))
    .limit(1);

  if (!row || row.estado_moderacion === "eliminado") {
    return Response.json({ error: "Reseña no encontrada." }, { status: 404 });
  }

  return Response.json({
    resena: toPublicResena(row as unknown as Record<string, unknown>, {
      autorSeudonimo: row.autor_seudonimo,
      currentUserId: currentUser?.id ?? null,
    }),
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireConfirmedUser();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return Response.json({ error: "ID de reseña inválido." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateResenaSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? "Datos inválidos." },
        { status: 400 }
      );
    }

    const input = parsed.data;

    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(resenas)
        .where(eq(resenas.id, id))
        .limit(1);

      if (!existing) {
        throw new Error("NOT_FOUND");
      }

      if (existing.user_id !== auth.user.id) {
        throw new Error("FORBIDDEN");
      }

      // Una denuncia con apelación abierta no se puede cambiar a recomendación
      if (
        existing.tipo === TIPO_RESENA.DENUNCIA &&
        input.tipo === TIPO_RESENA.RECOMENDACION
      ) {
        const [apel] = await tx
          .select({ estado: apelaciones.estado })
          .from(apelaciones)
          .where(eq(apelaciones.resena_id, existing.id))
          .limit(1);
        if (apel && isApelacionAbierta(apel.estado)) {
          throw new Error("OPEN_APPEAL_NO_TYPE_CHANGE");
        }
      }

      const typeChanged = existing.tipo !== input.tipo;
      if (typeChanged) {
        await tx
          .delete(votosResena)
          .where(eq(votosResena.resena_id, id));
      }

      const [updated] = await tx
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
        .where(eq(resenas.id, id))
        .returning();

      await recalcNegocioResenaCounts(tx, existing.negocio_id);

      const oldUrls = [...existing.urls_fotos_chat, ...existing.urls_audios];
      const newUrls = [...input.urls_fotos_chat, ...input.urls_audios];
      const removedUrls = oldUrls.filter((u) => !newUrls.includes(u));

      return { updated, removedUrls };
    });

    await cleanupUrls(result.removedUrls);

    return Response.json({
      resena: toPublicResena(
        result.updated as unknown as Record<string, unknown>,
        {
          autorSeudonimo: auth.user.seudonimo,
          currentUserId: auth.user.id,
        }
      ),
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NOT_FOUND") {
        return Response.json({ error: "Reseña no encontrada." }, { status: 404 });
      }
      if (error.message === "FORBIDDEN") {
        return Response.json(
          { error: "Solo el autor puede editar esta reseña." },
          { status: 403 }
        );
      }
      if (error.message === "OPEN_APPEAL_NO_TYPE_CHANGE") {
        return Response.json(
          {
            error:
              "Una denuncia con apelación abierta no se puede cambiar a recomendación.",
          },
          { status: 409 }
        );
      }
    }
    console.error("Error editando reseña:", error);
    return Response.json(
      { error: "No se pudo editar la reseña." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireConfirmedUser();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return Response.json({ error: "ID de reseña inválido." }, { status: 400 });
  }

  try {
    const mediaToDelete = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(resenas)
        .where(eq(resenas.id, id))
        .limit(1);

      if (!existing) {
        throw new Error("NOT_FOUND");
      }

      if (existing.user_id !== auth.user.id) {
        throw new Error("FORBIDDEN");
      }

      const [apel] = await tx
        .select({ estado: apelaciones.estado })
        .from(apelaciones)
        .where(eq(apelaciones.resena_id, existing.id))
        .limit(1);

      if (apel && isApelacionAbierta(apel.estado)) {
        throw new Error("OPEN_APPEAL");
      }

      await tx.delete(resenas).where(eq(resenas.id, id));
      await recalcNegocioResenaCounts(tx, existing.negocio_id);

      return [...existing.urls_fotos_chat, ...existing.urls_audios];
    });

    await cleanupUrls(mediaToDelete);

    return Response.json({ ok: true, id });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NOT_FOUND") {
        return Response.json({ error: "Reseña no encontrada." }, { status: 404 });
      }
      if (error.message === "FORBIDDEN") {
        return Response.json(
          { error: "Solo el autor puede eliminar esta reseña." },
          { status: 403 }
        );
      }
      if (error.message === "OPEN_APPEAL") {
        return Response.json(
          {
            error:
              "No puedes eliminar esta reseña mientras tenga una apelación abierta.",
          },
          { status: 409 }
        );
      }
    }
    console.error("Error eliminando reseña:", error);
    return Response.json(
      { error: "No se pudo eliminar la reseña." },
      { status: 500 }
    );
  }
}
