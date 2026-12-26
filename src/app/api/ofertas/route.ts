import { sql } from "drizzle-orm";
import { db } from "@/db";
import { ofertasLaborales } from "@/db/schema";
import { getCurrentUser, requireConfirmedUser } from "@/lib/auth";
import { calculateOfferExpirationDate } from "@/lib/business-logic";
import { findCoincidenciasNegocio, listOfertasActivas } from "@/lib/queries";
import { checkRateLimit } from "@/lib/rate-limit";
import { createOfertaSchema } from "@/lib/validators";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? undefined;
    const dia = searchParams.get("dia") ?? undefined;
    const currentUser = await getCurrentUser().catch(() => null);

    const ofertas = await listOfertasActivas({
      q,
      dia,
      currentUserId: currentUser?.id ?? null,
    });

    return Response.json({ ofertas });
  } catch (error) {
    console.error("Error listando ofertas:", error);
    return Response.json(
      { error: "Error al obtener ofertas." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireConfirmedUser();
  if (auth.error) return auth.error;

  try {
    const rate = await checkRateLimit(request, "ofertas", 10, 3600);
    if (!rate.allowed) {
      return Response.json(
        { error: "Demasiadas ofertas publicadas recientemente." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = createOfertaSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? "Datos de oferta inválidos." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const coincidencias = await findCoincidenciasNegocio({
      telefono: input.telefono_referencia,
      latitud: input.latitud,
      longitud: input.longitud,
    });

    const matchedNegocio =
      coincidencias.find((n) => n.tiene_denuncias) ?? coincidencias[0] ?? null;

    const expiraEn = calculateOfferExpirationDate();

    const [created] = await db
      .insert(ofertasLaborales)
      .values({
        user_id: auth.user.id,
        negocio_id: matchedNegocio?.id ?? null,
        puesto: input.puesto,
        descripcion: input.descripcion,
        dias_trabajo: input.dias_trabajo,
        hora_inicio: input.hora_inicio,
        hora_fin: input.hora_fin,
        sueldo_bs: input.sueldo_bs.toFixed(2),
        telefono_referencia: input.telefono_referencia ?? null,
        direccion_referencia: input.direccion_referencia || null,
        latitud: input.latitud ?? null,
        longitud: input.longitud ?? null,
        url_imagen_anuncio: input.url_imagen_anuncio || null,
        estado: "activa",
        expira_en: expiraEn,
      })
      .returning();

    if (
      typeof input.latitud === "number" &&
      typeof input.longitud === "number"
    ) {
      await db.execute(sql`
        UPDATE ofertas_laborales
        SET ubicacion_geo = ST_SetSRID(ST_MakePoint(${input.longitud}, ${input.latitud}), 4326)
        WHERE id = ${created.id}::uuid
      `);
    }

    return Response.json(
      {
        oferta: {
          id: created.id,
          negocio_id: created.negocio_id,
          autor_seudonimo: auth.user.seudonimo,
          puesto: created.puesto,
          estado: created.estado,
          expira_en: created.expira_en.toISOString(),
          alerta_negocio: matchedNegocio?.tiene_denuncias
            ? {
                negocio_id: matchedNegocio.id,
                nombre: matchedNegocio.nombre,
                total_denuncias: matchedNegocio.total_denuncias,
              }
            : null,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error publicando oferta:", error);
    return Response.json(
      { error: "No se pudo publicar la oferta." },
      { status: 500 }
    );
  }
}
