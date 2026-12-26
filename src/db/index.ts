import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString =
  process.env.DATABASE_URL ??
  "postgres://trabajos:trabajos@localhost:5432/trabajos_oruro";

const globalForDb = globalThis as unknown as {
  pgClient: ReturnType<typeof postgres> | undefined;
};

const isSupabaseDb =
  connectionString.includes("supabase.co") ||
  connectionString.includes("supabase.com") ||
  process.env.DATABASE_SSL === "true";

export const pgClient =
  globalForDb.pgClient ??
  postgres(connectionString, {
    max: 10, prepare: false,
    idle_timeout: 20,
    connect_timeout: 10,
    ...(isSupabaseDb ? { ssl: "require" } : {}),
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.pgClient = pgClient;
}

export const db = drizzle(pgClient, { schema });
