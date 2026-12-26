import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  apelaciones,
  marcasResena,
  negocios,
  ofertasLaborales,
  resenas,
  sugerenciasDuplicado,
  users,
} from "@/db/schema";
import { requireAdminUser } from "@/lib/auth";
import { formatAuthorPseudonym } from "@/lib/business-logic";

export async function GET() {
  const auth = await requireAdminUser();
  if (auth.error) return auth.error;

  try {
    const [
      resenasList,
      marcasList,
      apelacionesList,
      duplicadosList,
      negociosList,
      ofertasList,
      usersList,
    ] = await Promise.all([
      db
        .select({
          id: resenas.id,
          negocio_id: resenas.negocio_id,
          tipo: resenas.tipo,
          motivo: resenas.motivo,
          testimonio: resenas.testimonio,
          editada: resenas.editada,
          votos_confirmacion: resenas.votos_confirmacion,
          votos_invalidacion: resenas.votos_invalidacion,
          total_marcas: resenas.total_marcas,
          estado_moderacion: resenas.estado_moderacion,
          creado_en: resenas.creado_en,
          autor_seudonimo: users.seudonimo,
        })
        .from(resenas)
        .leftJoin(users, eq(resenas.user_id, users.id))
        .orderBy(desc(resenas.total_marcas), desc(resenas.creado_en))
        .limit(100),
      db
        .select({
          id: marcasResena.id,
          resena_id: marcasResena.resena_id,
          motivo: marcasResena.motivo,
          creado_en: marcasResena.creado_en,
          autor_seudonimo: users.seudonimo,
        })
        .from(marcasResena)
        .leftJoin(users, eq(marcasResena.user_id, users.id))
        .orderBy(desc(marcasResena.creado_en))
        .limit(100),
      db
        .select({
          id: apelaciones.id,
          resena_id: apelaciones.resena_id,
          testimonio: apelaciones.testimonio,
          estado: apelaciones.estado,
          creado_en: apelaciones.creado_en,
          autor_seudonimo: users.seudonimo,
        })
        .from(apelaciones)
        .leftJoin(users, eq(apelaciones.user_id, users.id))
        .orderBy(desc(apelaciones.creado_en))
        .limit(100),
      db
        .select({
          id: sugerenciasDuplicado.id,
          negocio_origen_id: sugerenciasDuplicado.negocio_origen_id,
          negocio_destino_id: sugerenciasDuplicado.negocio_destino_id,
          motivo: sugerenciasDuplicado.motivo,
          estado: sugerenciasDuplicado.estado,
          creado_en: sugerenciasDuplicado.creado_en,
          autor_seudonimo: users.seudonimo,
        })
        .from(sugerenciasDuplicado)
        .leftJoin(users, eq(sugerenciasDuplicado.user_id, users.id))
        .orderBy(desc(sugerenciasDuplicado.creado_en))
        .limit(100),
      db
        .select({
          id: negocios.id,
          nombre: negocios.nombre,
          ciudad: negocios.ciudad,
          telefonos_referencia: negocios.telefonos_referencia,
          total_recomendaciones: negocios.total_recomendaciones,
          total_denuncias: negocios.total_denuncias,
          tiene_denuncias: negocios.tiene_denuncias,
        })
        .from(negocios)
        .orderBy(desc(negocios.actualizado_en))
        .limit(100),
      db
        .select({
          id: ofertasLaborales.id,
          puesto: ofertasLaborales.puesto,
          sueldo_bs: ofertasLaborales.sueldo_bs,
          estado: ofertasLaborales.estado,
          expira_en: ofertasLaborales.expira_en,
          autor_seudonimo: users.seudonimo,
        })
        .from(ofertasLaborales)
        .leftJoin(users, eq(ofertasLaborales.user_id, users.id))
        .orderBy(desc(ofertasLaborales.creado_en))
        .limit(100),
      // Nunca exponer email ni datos de Google en API
      db
        .select({
          id: users.id,
          seudonimo: users.seudonimo,
          seudonimo_confirmado_en: users.seudonimo_confirmado_en,
          rol: users.rol,
          esta_bloqueado: users.esta_bloqueado,
          eliminado_en: users.eliminado_en,
          creado_en: users.creado_en,
        })
        .from(users)
        .orderBy(desc(users.creado_en))
        .limit(100),
    ]);

    return Response.json({
      resenas: resenasList.map((r) => ({
        ...r,
        autor_seudonimo: formatAuthorPseudonym(r.autor_seudonimo),
      })),
      marcas: marcasList.map((m) => ({
        ...m,
        autor_seudonimo: formatAuthorPseudonym(m.autor_seudonimo),
      })),
      apelaciones: apelacionesList.map((a) => ({
        ...a,
        autor_seudonimo: formatAuthorPseudonym(a.autor_seudonimo),
      })),
      duplicados: duplicadosList.map((d) => ({
        ...d,
        autor_seudonimo: formatAuthorPseudonym(d.autor_seudonimo),
      })),
      negocios: negociosList,
      ofertas: ofertasList.map((o) => ({
        ...o,
        autor_seudonimo: formatAuthorPseudonym(o.autor_seudonimo),
      })),
      users: usersList.map((u) => ({
        id: u.id,
        seudonimo: u.eliminado_en
          ? "usuario eliminado"
          : u.seudonimo ?? "pendiente de confirmar",
        rol: u.rol,
        esta_bloqueado: u.esta_bloqueado,
        eliminado: Boolean(u.eliminado_en),
        creado_en: u.creado_en,
      })),
    });
  } catch (error) {
    console.error("Error cargando resumen admin:", error);
    return Response.json(
      { error: "Error cargando datos de administración." },
      { status: 500 }
    );
  }
}
