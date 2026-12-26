import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getNegocioConDetalle } from "@/lib/queries";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return Response.json({ error: "ID de negocio inválido." }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const tipoRaw = searchParams.get("tipo");
  const tipo = tipoRaw === "0" ? 0 : tipoRaw === "1" ? 1 : undefined;
  const currentUser = await getCurrentUser().catch(() => null);

  const data = await getNegocioConDetalle(id, {
    tipo,
    currentUserId: currentUser?.id ?? null,
  });
  if (!data) {
    return Response.json({ error: "Negocio no encontrado." }, { status: 404 });
  }

  return Response.json(data);
}
