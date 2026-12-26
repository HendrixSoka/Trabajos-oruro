import { eq } from "drizzle-orm";
import { db } from "@/db";
import { seudonimosReservados, users } from "@/db/schema";
import { requireAuthenticatedUser } from "@/lib/auth";
import { isValidPseudonymFormat, isPseudonymAllowed } from "@/lib/pseudonym";

export async function POST() {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  if (auth.user.seudonimo && auth.user.seudonimo_confirmado_en) {
    return Response.json({
      seudonimo: auth.user.seudonimo,
      confirmado: true,
    });
  }

  const candidate = auth.user.seudonimo_sugerido;
  if (
    !candidate ||
    !isValidPseudonymFormat(candidate) ||
    !isPseudonymAllowed(candidate)
  ) {
    return Response.json(
      { error: "No hay una sugerencia válida para confirmar. Solicita otra." },
      { status: 400 }
    );
  }

  try {
    const confirmed = await db.transaction(async (tx) => {
      const [reserved] = await tx
        .select({ seudonimo: seudonimosReservados.seudonimo })
        .from(seudonimosReservados)
        .where(eq(seudonimosReservados.seudonimo, candidate))
        .limit(1);

      if (reserved) {
        throw new Error("PSEUDONYM_TAKEN");
      }

      await tx.insert(seudonimosReservados).values({
        seudonimo: candidate,
        motivo: "confirmado",
      });

      const [updated] = await tx
        .update(users)
        .set({
          seudonimo: candidate,
          seudonimo_sugerido: null,
          seudonimo_confirmado_en: new Date(),
        })
        .where(eq(users.id, auth.user.id))
        .returning({ seudonimo: users.seudonimo });

      return updated?.seudonimo ?? candidate;
    });

    return Response.json({ seudonimo: confirmed, confirmado: true });
  } catch (error) {
    const pgCode =
      (error as { code?: string; cause?: { code?: string } })?.code ??
      (error as { cause?: { code?: string } })?.cause?.code;
    if (
      (error instanceof Error && error.message === "PSEUDONYM_TAKEN") ||
      pgCode === "23505"
    ) {
      return Response.json(
        {
          error:
            "Ese seudónimo ya no está disponible. Solicita una nueva sugerencia.",
        },
        { status: 409 }
      );
    }
    console.error("Error confirmando seudónimo:", error);
    return Response.json(
      { error: "No se pudo confirmar el seudónimo." },
      { status: 500 }
    );
  }
}
