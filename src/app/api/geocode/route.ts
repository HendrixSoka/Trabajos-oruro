import { eq } from "drizzle-orm";
import { db } from "@/db";
import { geocodeCache } from "@/db/schema";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return Response.json(
      { error: "Coordenadas lat/lng inválidas." },
      { status: 400 }
    );
  }

  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;

  try {
    const cached = await db
      .select()
      .from(geocodeCache)
      .where(eq(geocodeCache.cache_key, cacheKey))
      .limit(1);

    if (cached[0]) {
      return Response.json(cached[0].payload);
    }
  } catch {
    // Cache read optional if DB unavailable
  }

  try {
    const nominatimUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lng)}&accept-language=es`;

    const res = await fetch(nominatimUrl, {
      headers: {
        "User-Agent": "TrabajosOruro/1.0 (proyecto-social-bolivia)",
      },
      next: { revalidate: 86400 },
    });

    if (!res.ok) {
      return Response.json({
        direccion: "",
        ciudad: "Oruro",
        zona_barrio: "",
      });
    }

    const data = (await res.json()) as {
      display_name?: string;
      address?: {
        road?: string;
        house_number?: string;
        neighbourhood?: string;
        suburb?: string;
        city?: string;
        town?: string;
        village?: string;
      };
    };

    const addr = data.address ?? {};
    const calle = [addr.road, addr.house_number].filter(Boolean).join(" ");
    const payload = {
      direccion: calle || data.display_name || "",
      ciudad: addr.city || addr.town || addr.village || "Oruro",
      zona_barrio: addr.neighbourhood || addr.suburb || "",
    };

    try {
      await db
        .insert(geocodeCache)
        .values({ cache_key: cacheKey, payload })
        .onConflictDoNothing();
    } catch {
      // Cache write optional
    }

    return Response.json(payload);
  } catch {
    return Response.json({
      direccion: "",
      ciudad: "Oruro",
      zona_barrio: "",
    });
  }
}
