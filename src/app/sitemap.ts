import type { MetadataRoute } from "next";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { negocios } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
  ).replace(/\/$/, "");

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, changeFrequency: "daily", priority: 1 },
    { url: `${baseUrl}/mapa`, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/ofertas`, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/pautas`, changeFrequency: "monthly", priority: 0.6 },
  ];

  try {
    const negRows = await db
      .select({ id: negocios.id, actualizado_en: negocios.actualizado_en })
      .from(negocios)
      .orderBy(desc(negocios.actualizado_en))
      .limit(500);

    const negRoutes: MetadataRoute.Sitemap = negRows.map((n) => ({
      url: `${baseUrl}/negocios/${n.id}`,
      lastModified: n.actualizado_en,
      changeFrequency: "weekly",
      priority: 0.8,
    }));

    return [...staticRoutes, ...negRoutes];
  } catch {
    return staticRoutes;
  }
}
