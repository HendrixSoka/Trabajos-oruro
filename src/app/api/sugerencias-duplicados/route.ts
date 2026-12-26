import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { negocios, sugerenciasDuplicado } from "@/db/schema";
import { requireConfirmedUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { createSugerenciaDuplicadoSchema } from "@/lib/validators";

export async function POST(request: Request) {
  const auth = await requireConfirmedUser();
  if (auth.error) return auth.error;

  try {
    const rate = await checkRateLimit(request, "duplicados", 10, 3600);
    if (!rate.allowed) {
      return Response.json(
        { error: "Demasiadas sugerencias enviadas." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = createSugerenciaDuplicadoSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? "Datos inválidos." },
        { status: 400 }
      );
    }

    const { negocio_origen_id, negocio_destino_id, motivo } = parsed.data;
    const found = await db
      .select({ id: negocios.id })
      .from(negocios)
      .where(inArray(negocios.id, [negocio_origen_id, negocio_destino_id]));

    if (found.length < 2) {
      return Response.json(
        { error: "Uno o ambos negocios no existen." },
        { status: 404 }
      );
    }

    const [created] = await db
      .insert(sugerenciasDuplicado)
      .values({
        negocio_origen_id,
        negocio_destino_id,
        user_id: auth.user.id,
        motivo,
        estado: "pendiente",
      })
      .returning({
        id: sugerenciasDuplicado.id,
        estado: sugerenciasDuplicado.estado,
        creado_en: sugerenciasDuplicado.creado_en,
      });

    return Response.json({ sugerencia: created }, { status: 201 });
  } catch (error) {
    console.error("Error creando sugerencia de duplicado:", error);
    return Response.json(
      { error: "No se pudo enviar la sugerencia." },
      { status: 500 }
    );
  }
}
