import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { apelaciones, resenas, resultados } from "@/db/schema";
import { requireAdminUser } from "@/lib/auth";
import { toPublicResultado } from "@/lib/business-logic";
import { recalcNegocioResenaCounts } from "@/lib/resena-stats";
import { resolverApelacionSchema } from "@/lib/validators";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminUser();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return Response.json({ error: "ID de apelación inválido." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = resolverApelacionSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? "Datos inválidos." },
        { status: 400 }
      );
    }

    const res = await db.transaction(async (tx) => {
      const [apelacion] = await tx
        .select()
        .from(apelaciones)
        .where(eq(apelaciones.id, id))
        .limit(1);

      if (!apelacion) {
        throw new Error("NOT_FOUND");
      }

      if (apelacion.estado === "resuelta") {
        throw new Error("ALREADY_RESOLVED");
      }

      const [resultado] = await tx
        .insert(resultados)
        .values({
          apelacion_id: apelacion.id,
          resena_id: apelacion.resena_id,
          admin_id: auth.user.id,
          decision: parsed.data.decision,
          motivo_decision: parsed.data.motivo_decision,
          urls_evidencias_admin: parsed.data.urls_evidencias_admin,
          visible_publicamente: parsed.data.visible_publicamente,
        })
        .returning();

      await tx
        .update(apelaciones)
        .set({ estado: "resuelta", actualizado_en: new Date() })
        .where(eq(apelaciones.id, apelacion.id));

      if (parsed.data.decision === "apelacion_aceptada_denuncia_removida") {
        const [resenaRow] = await tx
          .update(resenas)
          .set({ estado_moderacion: "oculto" })
          .where(eq(resenas.id, apelacion.resena_id))
          .returning({ negocio_id: resenas.negocio_id });

        if (resenaRow) {
          await recalcNegocioResenaCounts(tx, resenaRow.negocio_id);
        }
      }

      return resultado;
    });

    return Response.json(
      {
        resultado: toPublicResultado(res as unknown as Record<string, unknown>),
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return Response.json(
        { error: "Apelación no encontrada." },
        { status: 404 }
      );
    }
    if (error instanceof Error && error.message === "ALREADY_RESOLVED") {
      return Response.json(
        { error: "Esta apelación ya fue resuelta." },
        { status: 409 }
      );
    }
    console.error("Error resolviendo apelación:", error);
    return Response.json(
      { error: "No se pudo resolver la apelación." },
      { status: 500 }
    );
  }
}
