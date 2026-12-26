import { eq } from "drizzle-orm";
import { db } from "@/db";
import { apelaciones, resenas } from "@/db/schema";
import { requireConfirmedUser } from "@/lib/auth";
import { TIPO_RESENA, toPublicApelacion } from "@/lib/business-logic";
import { checkRateLimit } from "@/lib/rate-limit";
import { createApelacionSchema } from "@/lib/validators";

export async function POST(request: Request) {
  const auth = await requireConfirmedUser();
  if (auth.error) return auth.error;

  try {
    const rate = await checkRateLimit(request, "apelaciones", 5, 3600);
    if (!rate.allowed) {
      return Response.json(
        { error: "Has enviado demasiadas apelaciones recientemente." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = createApelacionSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Datos de apelación inválidos.",
        },
        { status: 400 }
      );
    }

    const { resena_id, testimonio, urls_fotos_chat, urls_audios } = parsed.data;

    const [resena] = await db
      .select()
      .from(resenas)
      .where(eq(resenas.id, resena_id))
      .limit(1);

    if (!resena) {
      return Response.json(
        { error: "La denuncia indicada no existe." },
        { status: 404 }
      );
    }

    // Regla 6: apelaciones solo contra denuncias (tipo = 0)
    if (resena.tipo !== TIPO_RESENA.DENUNCIA) {
      return Response.json(
        { error: "Solo se pueden apelar denuncias." },
        { status: 400 }
      );
    }

    const [existingApelacion] = await db
      .select()
      .from(apelaciones)
      .where(eq(apelaciones.resena_id, resena_id))
      .limit(1);

    if (existingApelacion) {
      return Response.json(
        {
          error:
            "Esta denuncia ya tiene una apelación registrada. El flujo no permite múltiples apelaciones ni hilos.",
        },
        { status: 409 }
      );
    }

    const [created] = await db
      .insert(apelaciones)
      .values({
        resena_id,
        user_id: auth.user.id,
        testimonio,
        urls_fotos_chat,
        urls_audios,
        estado: "pendiente",
      })
      .returning();

    return Response.json(
      {
        apelacion: toPublicApelacion(
          created as unknown as Record<string, unknown>,
          { autorSeudonimo: auth.user.seudonimo }
        ),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error creando apelación:", error);
    return Response.json(
      { error: "No se pudo registrar la apelación." },
      { status: 500 }
    );
  }
}
