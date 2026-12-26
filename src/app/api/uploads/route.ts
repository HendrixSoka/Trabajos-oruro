import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { mediaUploads } from "@/db/schema";
import { requireConfirmedUser } from "@/lib/auth";
import {
  createCloudinarySignedUpload,
  deleteCloudinaryAsset,
  extractCloudinaryAsset,
  getCloudinaryConfig,
  isCloudinaryConfigured,
} from "@/lib/cloudinary";
import { checkRateLimit } from "@/lib/rate-limit";
import { signUploadSchema } from "@/lib/validators";

export async function POST(request: Request) {
  const auth = await requireConfirmedUser();
  if (auth.error) return auth.error;

  try {
    let rate;
    try {
      rate = await checkRateLimit(request, "uploads", 25, 3600);
    } catch (rateError) {
      console.error("Error verificando rate limit en /api/uploads:", rateError);
      return Response.json(
        {
          error:
            "Error interno al verificar el límite de subidas en la base de datos. Intenta nuevamente.",
        },
        { status: 500 }
      );
    }
    if (!rate.allowed) {
      return Response.json(
        { error: "Límite de subida de archivos alcanzado. Intenta más tarde." },
        { status: 429 }
      );
    }

    if (!isCloudinaryConfigured()) {
      return Response.json(
        { error: "El almacenamiento Cloudinary no está configurado en el servidor." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = signUploadSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? "Archivo inválido." },
        { status: 400 }
      );
    }

    const signed = createCloudinarySignedUpload({ kind: parsed.data.kind });
    const fullPublicId = `${signed.fields.folder}/${signed.fields.public_id}`;

    try {
      await db.insert(mediaUploads).values({
        public_id: fullPublicId,
        user_id: auth.user.id,
        resource_type: signed.resourceType,
      });
    } catch (dbError) {
      console.error("Error registrando subida en media_uploads:", dbError);
      return Response.json(
        {
          error:
            "No se pudo registrar la subida en la base de datos. Intenta nuevamente.",
        },
        { status: 500 }
      );
    }

    return Response.json(signed);
  } catch (error) {
    console.error("Error generando firma de Cloudinary:", error);
    return Response.json(
      { error: "Error inesperado al preparar la subida del archivo." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireConfirmedUser();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = z.object({ url: z.string().url() }).safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "URL inválida." }, { status: 400 });
    }

    const config = getCloudinaryConfig();
    if (!config) {
      return Response.json(
        { error: "Cloudinary no está configurado." },
        { status: 503 }
      );
    }

    const asset = extractCloudinaryAsset(parsed.data.url);
    if (!asset || asset.cloudName !== config.cloudName) {
      return Response.json(
        { error: "El archivo no pertenece a este proyecto." },
        { status: 400 }
      );
    }

    if (auth.user.rol !== "admin") {
      const [record] = await db
        .select()
        .from(mediaUploads)
        .where(eq(mediaUploads.public_id, asset.publicId))
        .limit(1);

      if (!record || record.user_id !== auth.user.id) {
        return Response.json(
          { error: "No tienes permiso para eliminar este archivo." },
          { status: 403 }
        );
      }

      const attachedRows = await db.execute<{ attached: boolean }>(sql`
        SELECT (
          EXISTS (
            SELECT 1 FROM resenas
            WHERE ${parsed.data.url} = ANY(urls_fotos_chat)
               OR ${parsed.data.url} = ANY(urls_audios)
          )
          OR EXISTS (
            SELECT 1 FROM apelaciones
            WHERE ${parsed.data.url} = ANY(urls_fotos_chat)
               OR ${parsed.data.url} = ANY(urls_audios)
          )
          OR EXISTS (
            SELECT 1 FROM ofertas_laborales
            WHERE url_imagen_anuncio = ${parsed.data.url}
          )
        ) AS attached
      `);

      if (attachedRows[0]?.attached) {
        return Response.json(
          {
            error:
              "No puedes eliminar un archivo que ya forma parte de una publicación registrada.",
          },
          { status: 403 }
        );
      }
    }

    const deleted = await deleteCloudinaryAsset(parsed.data.url);
    await db
      .delete(mediaUploads)
      .where(eq(mediaUploads.public_id, asset.publicId));

    return Response.json({ ok: deleted });
  } catch (error) {
    console.error("Error eliminando archivo en Cloudinary:", error);
    return Response.json(
      { error: "No se pudo eliminar el archivo." },
      { status: 500 }
    );
  }
}
