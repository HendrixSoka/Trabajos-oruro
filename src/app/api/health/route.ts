import { sql } from "drizzle-orm";
import { db } from "@/db";

export async function GET() {
  try {
    await db.execute(sql`SELECT 1`);
    return Response.json({ ok: true, service: "trabajos-oruro" });
  } catch (error) {
    return Response.json(
      { ok: false, error: error instanceof Error ? error.message : "DB error" },
      { status: 500 }
    );
  }
}
