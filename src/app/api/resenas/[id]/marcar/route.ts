import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { marcasResena, resenas } from "@/db/schema";
import { requireConfirmedUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { marcarResenaSchema } from "@/lib/validators";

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
    const rate = await checkRateLimit(request, "marcas", 20, 3600);
    if (!rate.allowed) {
      return Response.json(
        { error: "Demasiadas marcas enviadas. Intenta más tarde." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = marcarResenaSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? "Motivo inválido." },
        { status: 400 }
      );
    }

    const result = await db.transaction(async (tx) => {
      const [resena] = await tx
        .select({ id: resenas.id, estado_moderacion: resenas.estado_moderacion })
        .from(resenas)
        .where(eq(resenas.id, id))
        .limit(1);

      if (!resena) {
        throw new Error("NOT_FOUND");
      }

      await tx
        .insert(marcasResena)
        .values({
          resena_id: id,
          user_id: auth.user.id,
          motivo: parsed.data.motivo || null,
        })
        .onConflictDoNothing({
          target: [marcasResena.resena_id, marcasResena.user_id],
        });

      const rows = await tx.execute<{
        total_marcas: number;
        estado_moderacion: string;
      }>(sql`
        UPDATE resenas
        SET
          total_marcas = (
            SELECT COUNT(*)::int FROM marcas_resena
            WHERE resena_id = ${id}::uuid
          ),
          estado_moderacion = CASE
            WHEN estado_moderacion = 'publicado' THEN 'en_revision'::estado_moderacion
            ELSE estado_moderacion
          END
        WHERE id = ${id}::uuid
        RETURNING total_marcas, estado_moderacion;
      `);

      return rows[0];
    });

    return Response.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return Response.json({ error: "Reseña no encontrada." }, { status: 404 });
    }
    console.error("Error marcando reseña:", error);
    return Response.json(
      { error: "No se pudo marcar la reseña." },
      { status: 500 }
    );
  }
}
