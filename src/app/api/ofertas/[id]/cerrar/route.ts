import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { ofertasLaborales } from "@/db/schema";
import { requireAuthenticatedUser } from "@/lib/auth";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return Response.json({ error: "ID de oferta inválido." }, { status: 400 });
  }

  const [oferta] = await db
    .select()
    .from(ofertasLaborales)
    .where(eq(ofertasLaborales.id, id))
    .limit(1);

  if (!oferta) {
    return Response.json({ error: "Oferta no encontrada." }, { status: 404 });
  }

  if (oferta.user_id !== auth.user.id && auth.user.rol !== "admin") {
    return Response.json(
      { error: "No tienes permisos para cerrar esta oferta." },
      { status: 403 }
    );
  }

  await db
    .update(ofertasLaborales)
    .set({ estado: "cerrada" })
    .where(eq(ofertasLaborales.id, id));

  return Response.json({ ok: true, estado: "cerrada" });
}
