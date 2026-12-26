import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { apelaciones, resenas } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isApelacionAbierta } from "@/lib/business-logic";

export async function GET(request: Request) {
  const user = await getCurrentUser().catch(() => null);
  if (!user) {
    return Response.json({ resena: null });
  }

  const { searchParams } = new URL(request.url);
  const negocioId = searchParams.get("negocioId");
  if (!negocioId || !z.string().uuid().safeParse(negocioId).success) {
    return Response.json({ error: "negocioId inválido." }, { status: 400 });
  }

  try {
    const [existing] = await db
      .select({
        id: resenas.id,
        negocio_id: resenas.negocio_id,
        tipo: resenas.tipo,
        motivo: resenas.motivo,
        testimonio: resenas.testimonio,
        urls_fotos_chat: resenas.urls_fotos_chat,
        urls_audios: resenas.urls_audios,
        fecha_incidente: resenas.fecha_incidente,
        editada: resenas.editada,
      })
      .from(resenas)
      .where(
        and(eq(resenas.negocio_id, negocioId), eq(resenas.user_id, user.id))
      )
      .limit(1);

    if (!existing) {
      return Response.json({ resena: null });
    }

    const [apel] = await db
      .select({ estado: apelaciones.estado })
      .from(apelaciones)
      .where(eq(apelaciones.resena_id, existing.id))
      .limit(1);

    return Response.json({
      resena: {
        ...existing,
        tiene_apelacion_abierta: Boolean(apel && isApelacionAbierta(apel.estado)),
      },
    });
  } catch (error) {
    console.error("Error consultando reseña propia:", error);
    return Response.json(
      { error: "No se pudo consultar tu reseña." },
      { status: 500 }
    );
  }
}
