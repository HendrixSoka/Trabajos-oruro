import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { resenas, votosResena } from "@/db/schema";
import { requireConfirmedUser } from "@/lib/auth";
import { votarResenaSchema } from "@/lib/validators";

export async function POST(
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
    const parsed = votarResenaSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? "Voto inválido." },
        { status: 400 }
      );
    }

    const updated = await db.transaction(async (tx) => {
      const [resena] = await tx
        .select()
        .from(resenas)
        .where(eq(resenas.id, id))
        .limit(1);

      if (!resena) {
        throw new Error("NOT_FOUND");
      }

      // Regla 4: nunca votar en la propia reseña
      if (resena.user_id && resena.user_id === auth.user.id) {
        throw new Error("SELF_VOTE");
      }

      const [existingVote] = await tx
        .select()
        .from(votosResena)
        .where(
          and(
            eq(votosResena.resena_id, id),
            eq(votosResena.user_id, auth.user.id)
          )
        )
        .limit(1);

      if (existingVote && existingVote.tipo === parsed.data.tipo) {
        await tx
          .delete(votosResena)
          .where(eq(votosResena.id, existingVote.id));
      } else if (existingVote) {
        await tx
          .update(votosResena)
          .set({ tipo: parsed.data.tipo })
          .where(eq(votosResena.id, existingVote.id));
      } else {
        await tx.insert(votosResena).values({
          resena_id: id,
          user_id: auth.user.id,
          tipo: parsed.data.tipo,
        });
      }

      const rows = await tx.execute<{
        votos_confirmacion: number;
        votos_invalidacion: number;
        estado_moderacion: string;
      }>(sql`
        UPDATE resenas
        SET
          votos_confirmacion = (
            SELECT COUNT(*)::int FROM votos_resena
            WHERE resena_id = ${id}::uuid AND tipo = 'confirmacion'
          ),
          votos_invalidacion = (
            SELECT COUNT(*)::int FROM votos_resena
            WHERE resena_id = ${id}::uuid AND tipo = 'invalidacion'
          )
        WHERE id = ${id}::uuid
        RETURNING votos_confirmacion, votos_invalidacion, estado_moderacion;
      `);

      return rows[0];
    });

    return Response.json(updated);
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NOT_FOUND") {
        return Response.json({ error: "Reseña no encontrada." }, { status: 404 });
      }
      if (error.message === "SELF_VOTE") {
        return Response.json(
          { error: "No puedes votar en tu propia reseña." },
          { status: 403 }
        );
      }
    }
    console.error("Error votando reseña:", error);
    return Response.json(
      { error: "No se pudo registrar el voto." },
      { status: 500 }
    );
  }
}
