import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireAuthenticatedUser } from "@/lib/auth";
import { generateUniquePseudonym } from "@/lib/pseudonym";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  if (auth.user.seudonimo && auth.user.seudonimo_confirmado_en) {
    return Response.json(
      { error: "Tu seudónimo ya fue confirmado y es permanente." },
      { status: 409 }
    );
  }

  try {
    const rate = await checkRateLimit(request, "seudonimo_sugerir", 30, 3600);
    if (!rate.allowed) {
      return Response.json(
        { error: "Demasiadas sugerencias solicitadas. Intenta más tarde." },
        { status: 429 }
      );
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = await generateUniquePseudonym();
      try {
        await db
          .update(users)
          .set({ seudonimo_sugerido: candidate })
          .where(eq(users.id, auth.user.id));

        return Response.json({ seudonimo_sugerido: candidate });
      } catch (err) {
        const pgCode =
          (err as { code?: string; cause?: { code?: string } })?.code ??
          (err as { cause?: { code?: string } })?.cause?.code;
        if (pgCode === "23505" && attempt < 4) continue;
        throw err;
      }
    }

    return Response.json(
      { error: "No se pudo generar otra sugerencia en este momento." },
      { status: 500 }
    );
  } catch (error) {
    console.error("Error sugiriendo seudónimo:", error);
    return Response.json(
      { error: "No se pudo generar una sugerencia de seudónimo." },
      { status: 500 }
    );
  }
}
