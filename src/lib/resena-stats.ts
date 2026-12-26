import { sql } from "drizzle-orm";
import { db } from "@/db";

type SqlExecutor = Pick<typeof db, "execute">;

export async function recalcNegocioResenaCounts(
  executor: SqlExecutor,
  negocioId: string
): Promise<void> {
  await executor.execute(sql`
    UPDATE negocios
    SET
      total_recomendaciones = (
        SELECT COUNT(*)::int FROM resenas
        WHERE negocio_id = ${negocioId}::uuid
          AND tipo = 1
          AND estado_moderacion IN ('publicado', 'en_revision')
      ),
      total_denuncias = (
        SELECT COUNT(*)::int FROM resenas
        WHERE negocio_id = ${negocioId}::uuid
          AND tipo = 0
          AND estado_moderacion IN ('publicado', 'en_revision')
      ),
      tiene_denuncias = (
        SELECT COUNT(*) > 0 FROM resenas
        WHERE negocio_id = ${negocioId}::uuid
          AND tipo = 0
          AND estado_moderacion IN ('publicado', 'en_revision')
      ),
      actualizado_en = NOW()
    WHERE id = ${negocioId}::uuid
  `);
}
