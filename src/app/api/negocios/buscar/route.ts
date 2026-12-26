import { searchNegocios } from "@/lib/queries";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? undefined;
    const motivo = searchParams.get("motivo") ?? undefined;
    const rubro = searchParams.get("rubro") ?? undefined;
    const tipoRaw = searchParams.get("tipo");
    const tipo =
      tipoRaw === "0" ? 0 : tipoRaw === "1" ? 1 : undefined;
    const soloConDenuncias = searchParams.get("soloConDenuncias") === "true";
    const soloConRecomendaciones =
      searchParams.get("soloConRecomendaciones") === "true";

    const latRaw = searchParams.get("lat");
    const lngRaw = searchParams.get("lng");
    const radioRaw = searchParams.get("radio");

    const lat = latRaw !== null ? Number(latRaw) : undefined;
    const lng = lngRaw !== null ? Number(lngRaw) : undefined;
    const radioMetros = radioRaw !== null ? Number(radioRaw) : undefined;

    const results = await searchNegocios({
      q,
      motivo,
      rubro,
      tipo,
      soloConDenuncias,
      soloConRecomendaciones,
      lat: lat !== undefined && Number.isFinite(lat) ? lat : undefined,
      lng: lng !== undefined && Number.isFinite(lng) ? lng : undefined,
      radioMetros:
        radioMetros !== undefined && Number.isFinite(radioMetros)
          ? radioMetros
          : undefined,
    });

    return Response.json({ negocios: results });
  } catch (error) {
    console.error("Error buscando negocios:", error);
    return Response.json(
      { error: "Error al buscar negocios." },
      { status: 500 }
    );
  }
}
