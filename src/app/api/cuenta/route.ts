import { eq } from "drizzle-orm";
import { createClient } from "@supabase/supabase-js";
import { db } from "@/db";
import {
  apelaciones,
  cuentasEliminadas,
  ofertasLaborales,
  resenas,
  resenasBloqueos,
  seudonimosReservados,
  sugerenciasDuplicado,
  users,
} from "@/db/schema";
import { requireAuthenticatedUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function DELETE() {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth.error;

  try {
    const userId = auth.user.id;
    const identityHash = auth.user.identity_hash;
    const seudonimoToReserve =
      auth.user.seudonimo ?? auth.user.seudonimo_sugerido ?? null;

    await db.transaction(async (tx) => {
      if (seudonimoToReserve) {
        await tx
          .insert(seudonimosReservados)
          .values({
            seudonimo: seudonimoToReserve,
            motivo: "eliminado",
          })
          .onConflictDoUpdate({
            target: seudonimosReservados.seudonimo,
            set: { motivo: "eliminado" },
          });
      }

      // Escribir bloqueos (negocio_id, identity_hash) SOLO al eliminar la cuenta,
      // sin fecha, resena_id ni user_id.
      if (identityHash) {
        const userResenas = await tx
          .select({ negocio_id: resenas.negocio_id })
          .from(resenas)
          .where(eq(resenas.user_id, userId));

        const uniqueNegocioIds = Array.from(
          new Set(userResenas.map((r) => r.negocio_id))
        );
        if (uniqueNegocioIds.length > 0) {
          await tx
            .insert(resenasBloqueos)
            .values(
              uniqueNegocioIds.map((negocio_id) => ({
                negocio_id,
                identity_hash: identityHash,
              }))
            )
            .onConflictDoNothing();
        }

        await tx
          .insert(cuentasEliminadas)
          .values({
            identity_hash: identityHash,
            eliminado_en: new Date(),
          })
          .onConflictDoUpdate({
            target: cuentasEliminadas.identity_hash,
            set: { eliminado_en: new Date() },
          });
      }

      // Desvincular autoría para que las reseñas, apelaciones y ofertas
      // queden mostradas como "usuario eliminado".
      await tx
        .update(resenas)
        .set({ user_id: null })
        .where(eq(resenas.user_id, userId));

      await tx
        .update(apelaciones)
        .set({ user_id: null })
        .where(eq(apelaciones.user_id, userId));

      await tx
        .update(ofertasLaborales)
        .set({ user_id: null })
        .where(eq(ofertasLaborales.user_id, userId));

      await tx
        .update(sugerenciasDuplicado)
        .set({ user_id: null })
        .where(eq(sugerenciasDuplicado.user_id, userId));

      await tx
        .update(users)
        .set({
          email: null,
          identity_hash: null,
          seudonimo: null,
          seudonimo_sugerido: null,
          esta_bloqueado: true,
          eliminado_en: new Date(),
        })
        .where(eq(users.id, userId));
    });

    // Cerrar sesión local
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }

    // Si existe SUPABASE_SERVICE_ROLE_KEY, también eliminar la identidad en Supabase Auth
    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (supabaseUrl && serviceRoleKey) {
      const adminClient = createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await adminClient.auth.admin.deleteUser(userId).catch((err) => {
        console.error("No se pudo eliminar usuario en Supabase Auth:", err);
      });
    }

    return Response.json({ ok: true });
  } catch (error) {
    console.error("Error eliminando cuenta:", error);
    return Response.json(
      { error: "No se pudo eliminar la cuenta." },
      { status: 500 }
    );
  }
}
