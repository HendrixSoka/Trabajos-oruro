import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  negocios,
  ofertasLaborales,
  resenas,
  sugerenciasDuplicado,
} from "@/db/schema";
import { requireAdminUser } from "@/lib/auth";
import { recalcNegocioResenaCounts } from "@/lib/resena-stats";
import { resolverDuplicadoSchema } from "@/lib/validators";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminUser();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return Response.json({ error: "ID de sugerencia inválido." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = resolverDuplicadoSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? "Acción inválida." },
        { status: 400 }
      );
    }

    const result = await db.transaction(async (tx) => {
      const [sug] = await tx
        .select()
        .from(sugerenciasDuplicado)
        .where(eq(sugerenciasDuplicado.id, id))
        .limit(1);

      if (!sug) {
        throw new Error("NOT_FOUND");
      }

      if (sug.estado !== "pendiente") {
        throw new Error("ALREADY_RESOLVED");
      }

      if (parsed.data.accion === "rechazar") {
        await tx
          .update(sugerenciasDuplicado)
          .set({
            estado: "rechazada",
            admin_revisor_id: auth.user.id,
            resuelto_en: new Date(),
          })
          .where(eq(sugerenciasDuplicado.id, id));
        return { estado: "rechazada" };
      }

      const [origen] = await tx
        .select()
        .from(negocios)
        .where(eq(negocios.id, sug.negocio_origen_id))
        .limit(1);

      const [destino] = await tx
        .select()
        .from(negocios)
        .where(eq(negocios.id, sug.negocio_destino_id))
        .limit(1);

      if (!origen || !destino) {
        throw new Error("NEGOCIO_MISSING");
      }

      // Respetar UNIQUE(negocio_id, user_id): si un usuario reseñó ambos negocios,
      // conservar la reseña del negocio destino y omitir el duplicado del origen.
      const destinoResenas = await tx
        .select({ user_id: resenas.user_id })
        .from(resenas)
        .where(eq(resenas.negocio_id, destino.id));
      const destinoUsers = new Set(
        destinoResenas.map((r) => r.user_id).filter(Boolean) as string[]
      );

      const origenResenas = await tx
        .select({ id: resenas.id, user_id: resenas.user_id })
        .from(resenas)
        .where(eq(resenas.negocio_id, origen.id));

      for (const r of origenResenas) {
        if (r.user_id && destinoUsers.has(r.user_id)) {
          await tx.delete(resenas).where(eq(resenas.id, r.id));
        } else {
          await tx
            .update(resenas)
            .set({ negocio_id: destino.id })
            .where(eq(resenas.id, r.id));
        }
      }

      await tx
        .update(ofertasLaborales)
        .set({ negocio_id: destino.id })
        .where(eq(ofertasLaborales.negocio_id, origen.id));

      const mergedOldNames = Array.from(
        new Set(
          [
            ...destino.nombres_anteriores,
            origen.nombre,
            ...origen.nombres_anteriores,
          ].filter((name) => name && name !== destino.nombre)
        )
      );

      const mergedPhones = Array.from(
        new Set([...destino.telefonos_referencia, ...origen.telefonos_referencia])
      );

      await tx
        .update(negocios)
        .set({
          nombres_anteriores: mergedOldNames,
          telefonos_referencia: mergedPhones,
          actualizado_en: new Date(),
        })
        .where(eq(negocios.id, destino.id));

      await tx
        .update(sugerenciasDuplicado)
        .set({
          estado: "aprobada",
          admin_revisor_id: auth.user.id,
          resuelto_en: new Date(),
        })
        .where(eq(sugerenciasDuplicado.id, id));

      await tx.delete(negocios).where(eq(negocios.id, origen.id));

      await recalcNegocioResenaCounts(tx, destino.id);

      return { estado: "aprobada", negocio_destino_id: destino.id };
    });

    return Response.json(result);
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NOT_FOUND") {
        return Response.json({ error: "Sugerencia no encontrada." }, { status: 404 });
      }
      if (error.message === "ALREADY_RESOLVED") {
        return Response.json(
          { error: "Esta sugerencia ya fue resuelta." },
          { status: 409 }
        );
      }
      if (error.message === "NEGOCIO_MISSING") {
        return Response.json(
          { error: "Uno de los negocios involucrados ya no existe." },
          { status: 404 }
        );
      }
    }
    console.error("Error resolviendo duplicado:", error);
    return Response.json(
      { error: "No se pudo resolver la sugerencia." },
      { status: 500 }
    );
  }
}
