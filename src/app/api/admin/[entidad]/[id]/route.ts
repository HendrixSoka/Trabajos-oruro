import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  mediaUploads,
  negocios,
  ofertasLaborales,
  resenas,
  users,
} from "@/db/schema";
import { requireAdminUser } from "@/lib/auth";
import {
  deleteCloudinaryAssets,
  extractCloudinaryAsset,
} from "@/lib/cloudinary";
import { normalizeBoliviaPhone } from "@/lib/phone";
import { recalcNegocioResenaCounts } from "@/lib/resena-stats";
import { ESTADOS_MODERACION, MOTIVOS_RESENA } from "@/lib/validators";

async function cleanupMediaUrls(urls: string[]) {
  if (urls.length === 0) return;
  await deleteCloudinaryAssets(urls);
  const publicIds = urls
    .map((u) => extractCloudinaryAsset(u)?.publicId)
    .filter((id): id is string => Boolean(id));
  if (publicIds.length > 0) {
    await db
      .delete(mediaUploads)
      .where(inArray(mediaUploads.public_id, publicIds));
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ entidad: string; id: string }> }
) {
  const auth = await requireAdminUser();
  if (auth.error) return auth.error;

  const { entidad, id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return Response.json({ error: "ID inválido." }, { status: 400 });
  }

  try {
    const body = await request.json();

    if (entidad === "negocios") {
      const schema = z.object({
        nombre: z.string().trim().min(1).max(160).optional(),
        direccion: z.string().trim().max(300).nullable().optional(),
        ciudad: z.string().trim().max(80).optional(),
        zona_barrio: z.string().trim().max(120).nullable().optional(),
        rubro: z.string().trim().max(80).nullable().optional(),
        telefonos_referencia: z.array(z.string()).optional(),
      });
      const parsed = schema.safeParse(body);
      if (!parsed.success) {
        return Response.json({ error: "Datos inválidos." }, { status: 400 });
      }

      const phones = parsed.data.telefonos_referencia
        ? parsed.data.telefonos_referencia
            .map((p) => normalizeBoliviaPhone(p))
            .filter((p): p is string => Boolean(p))
        : undefined;

      const [updated] = await db
        .update(negocios)
        .set({
          ...parsed.data,
          ...(phones ? { telefonos_referencia: Array.from(new Set(phones)) } : {}),
          actualizado_en: new Date(),
        })
        .where(eq(negocios.id, id))
        .returning();

      if (!updated) {
        return Response.json({ error: "Negocio no encontrado." }, { status: 404 });
      }
      return Response.json({ item: updated });
    }

    if (entidad === "resenas") {
      const schema = z.object({
        estado_moderacion: z.enum(ESTADOS_MODERACION).optional(),
        motivo: z.enum(MOTIVOS_RESENA).nullable().optional(),
        testimonio: z.string().trim().min(10).max(5000).optional(),
      });
      const parsed = schema.safeParse(body);
      if (!parsed.success) {
        return Response.json({ error: "Datos inválidos." }, { status: 400 });
      }

      const [updated] = await db
        .update(resenas)
        .set(parsed.data)
        .where(eq(resenas.id, id))
        .returning({
          id: resenas.id,
          negocio_id: resenas.negocio_id,
          tipo: resenas.tipo,
          motivo: resenas.motivo,
          estado_moderacion: resenas.estado_moderacion,
        });

      if (!updated) {
        return Response.json({ error: "Reseña no encontrada." }, { status: 404 });
      }
      await recalcNegocioResenaCounts(db, updated.negocio_id);
      return Response.json({ item: updated });
    }

    if (entidad === "ofertas") {
      const schema = z.object({
        puesto: z.string().trim().min(2).max(120).optional(),
        descripcion: z.string().trim().min(5).max(4000).optional(),
        estado: z.enum(["activa", "cerrada"]).optional(),
        sueldo_bs: z.number().positive().optional(),
      });
      const parsed = schema.safeParse(body);
      if (!parsed.success) {
        return Response.json({ error: "Datos inválidos." }, { status: 400 });
      }

      const { sueldo_bs, ...restOferta } = parsed.data;
      const [updated] = await db
        .update(ofertasLaborales)
        .set({
          ...restOferta,
          ...(sueldo_bs !== undefined
            ? { sueldo_bs: sueldo_bs.toFixed(2) }
            : {}),
        })
        .where(eq(ofertasLaborales.id, id))
        .returning({
          id: ofertasLaborales.id,
          puesto: ofertasLaborales.puesto,
          estado: ofertasLaborales.estado,
          sueldo_bs: ofertasLaborales.sueldo_bs,
        });

      if (!updated) {
        return Response.json({ error: "Oferta no encontrada." }, { status: 404 });
      }
      return Response.json({ item: updated });
    }

    if (entidad === "users") {
      const schema = z.object({
        esta_bloqueado: z.boolean().optional(),
        rol: z.enum(["usuario", "admin"]).optional(),
      });
      const parsed = schema.safeParse(body);
      if (!parsed.success) {
        return Response.json({ error: "Datos inválidos." }, { status: 400 });
      }

      const [updated] = await db
        .update(users)
        .set(parsed.data)
        .where(eq(users.id, id))
        .returning({
          id: users.id,
          seudonimo: users.seudonimo,
          rol: users.rol,
          esta_bloqueado: users.esta_bloqueado,
        });

      if (!updated) {
        return Response.json({ error: "Usuario no encontrado." }, { status: 404 });
      }
      return Response.json({ item: updated });
    }

    return Response.json({ error: "Entidad no soportada." }, { status: 400 });
  } catch (error) {
    console.error("Error actualizando entidad admin:", error);
    return Response.json(
      { error: "No se pudo actualizar el registro." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ entidad: string; id: string }> }
) {
  const auth = await requireAdminUser();
  if (auth.error) return auth.error;

  const { entidad, id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return Response.json({ error: "ID inválido." }, { status: 400 });
  }

  try {
    if (entidad === "negocios") {
      const resenaMedia = await db
        .select({
          urls_fotos_chat: resenas.urls_fotos_chat,
          urls_audios: resenas.urls_audios,
        })
        .from(resenas)
        .where(eq(resenas.negocio_id, id));

      const [deleted] = await db
        .delete(negocios)
        .where(eq(negocios.id, id))
        .returning({ id: negocios.id });
      if (!deleted) {
        return Response.json({ error: "Negocio no encontrado." }, { status: 404 });
      }

      const urls = resenaMedia.flatMap((r) => [
        ...r.urls_fotos_chat,
        ...r.urls_audios,
      ]);
      await cleanupMediaUrls(urls);

      return Response.json({ ok: true, id: deleted.id });
    }

    if (entidad === "resenas") {
      const [deleted] = await db
        .delete(resenas)
        .where(eq(resenas.id, id))
        .returning({
          id: resenas.id,
          negocio_id: resenas.negocio_id,
          urls_fotos_chat: resenas.urls_fotos_chat,
          urls_audios: resenas.urls_audios,
        });
      if (!deleted) {
        return Response.json({ error: "Reseña no encontrada." }, { status: 404 });
      }
      await recalcNegocioResenaCounts(db, deleted.negocio_id);
      await cleanupMediaUrls([
        ...deleted.urls_fotos_chat,
        ...deleted.urls_audios,
      ]);
      return Response.json({ ok: true, id: deleted.id });
    }

    if (entidad === "ofertas") {
      const [deleted] = await db
        .delete(ofertasLaborales)
        .where(eq(ofertasLaborales.id, id))
        .returning({
          id: ofertasLaborales.id,
          url_imagen_anuncio: ofertasLaborales.url_imagen_anuncio,
        });
      if (!deleted) {
        return Response.json({ error: "Oferta no encontrada." }, { status: 404 });
      }
      if (deleted.url_imagen_anuncio) {
        await cleanupMediaUrls([deleted.url_imagen_anuncio]);
      }
      return Response.json({ ok: true, id: deleted.id });
    }

    return Response.json({ error: "Entidad no soportada." }, { status: 400 });
  } catch (error) {
    console.error("Error eliminando entidad admin:", error);
    return Response.json(
      { error: "No se pudo eliminar el registro." },
      { status: 500 }
    );
  }
}
