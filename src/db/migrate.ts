import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";

async function main() {
  const databaseUrl =
    process.env.DATABASE_URL ??
    "postgres://trabajos:trabajos@localhost:5432/trabajos_oruro";

  const isSupabaseDb =
    databaseUrl.includes("supabase.co") ||
    databaseUrl.includes("supabase.com") ||
    process.env.DATABASE_SSL === "true";

  const sql = postgres(databaseUrl, {
    max: 1,
    ...(isSupabaseDb ? { ssl: "require" } : {}),
  });
  const migrationsDir = path.join(process.cwd(), "src", "db", "migrations");
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const fullPath = path.join(migrationsDir, file);
    const content = fs.readFileSync(fullPath, "utf8");
    console.log(`Ejecutando migración: ${file}`);
    await sql.unsafe(content);
  }

  await sql.end();
  console.log("Migraciones completadas.");
}

main().catch((err) => {
  console.error("Error ejecutando migraciones:", err);
  process.exit(1);
});
