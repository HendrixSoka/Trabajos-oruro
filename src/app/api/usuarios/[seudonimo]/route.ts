import { getPerfilUsuarioPublico } from "@/lib/queries";

export async function GET(
  _request: Request,
  context: { params: Promise<{ seudonimo: string }> }
) {
  const { seudonimo } = await context.params;
  const decoded = decodeURIComponent(seudonimo).trim().toLowerCase();

  if (!/^[a-z]+_[1-9]\d{2}$/.test(decoded)) {
    return Response.json({ error: "Usuario no encontrado." }, { status: 404 });
  }

  try {
    const perfil = await getPerfilUsuarioPublico(decoded);
    if (!perfil) {
      return Response.json({ error: "Usuario no encontrado." }, { status: 404 });
    }

    return Response.json({ perfil });
  } catch (error) {
    console.error("Error obteniendo perfil público:", error);
    return Response.json(
      { error: "No se pudo obtener el perfil." },
      { status: 500 }
    );
  }
}
