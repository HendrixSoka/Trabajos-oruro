import { findCoincidenciasNegocio } from "@/lib/queries";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const telefono = searchParams.get("telefono") ?? undefined;
    const latRaw = searchParams.get("lat");
    const lngRaw = searchParams.get("lng");

    const latitud = latRaw ? Number(latRaw) : undefined;
    const longitud = lngRaw ? Number(lngRaw) : undefined;

    const coincidencias = await findCoincidenciasNegocio({
      telefono,
      latitud: Number.isFinite(latitud) ? latitud : undefined,
      longitud: Number.isFinite(longitud) ? longitud : undefined,
    });

    return Response.json({ coincidencias });
  } catch (error) {
    console.error("Error buscando coincidencias:", error);
    return Response.json(
      { error: "Error al buscar coincidencias." },
      { status: 500 }
    );
  }
}
