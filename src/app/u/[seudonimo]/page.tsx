import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Calendar, ShieldAlert, ThumbsUp, User } from "lucide-react";
import { MOTIVO_LABELS, TIPO_RESENA } from "@/lib/business-logic";
import { getCloudinaryDisplayUrl } from "@/lib/cloudinary-url";
import { getPerfilUsuarioPublico } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ seudonimo: string }>;
}): Promise<Metadata> {
  const { seudonimo } = await params;
  const decoded = decodeURIComponent(seudonimo).trim().toLowerCase();
  const perfil = await getPerfilUsuarioPublico(decoded).catch(() => null);
  if (!perfil) {
    return { title: "Perfil no encontrado" };
  }
  return {
    title: `${perfil.seudonimo} — Perfil público`,
    description: `${perfil.total_recomendaciones} recomendaciones · ${perfil.total_denuncias} denuncias. Antigüedad: ${perfil.antiguedad}.`,
  };
}

export default async function UsuarioPerfilPage({
  params,
}: {
  params: Promise<{ seudonimo: string }>;
}) {
  const { seudonimo } = await params;
  const decoded = decodeURIComponent(seudonimo).trim().toLowerCase();
  const perfil = await getPerfilUsuarioPublico(decoded);
  if (!perfil) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-900 text-white">
              <User className="h-6 w-6" />
            </span>
            <div>
              <h1 className="font-mono text-2xl font-extrabold text-slate-900">
                {perfil.seudonimo}
              </h1>
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <Calendar className="h-3.5 w-3.5" />
                En la plataforma: {perfil.antiguedad}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
              <ThumbsUp className="h-3.5 w-3.5" />
              {perfil.total_recomendaciones}{" "}
              {perfil.total_recomendaciones === 1
                ? "recomendación"
                : "recomendaciones"}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-700">
              <ShieldAlert className="h-3.5 w-3.5" />
              {perfil.total_denuncias}{" "}
              {perfil.total_denuncias === 1 ? "denuncia" : "denuncias"}
            </span>
          </div>
        </div>
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">
          Reseñas publicadas ({perfil.resenas.length})
        </h2>

        {perfil.resenas.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            Este usuario aún no tiene reseñas publicadas.
          </div>
        ) : (
          perfil.resenas.map((r) => {
            const isDenuncia = r.tipo === TIPO_RESENA.DENUNCIA;
            return (
              <article
                key={r.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        isDenuncia
                          ? "bg-red-50 text-red-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {isDenuncia ? "Denuncia" : "Recomendación"}
                    </span>
                    {r.motivo && (
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {MOTIVO_LABELS[r.motivo] ?? r.motivo}
                      </span>
                    )}
                    {r.editada && (
                      <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        editada
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-400">
                    {new Date(r.creado_en).toLocaleDateString("es-BO")}
                  </span>
                </div>

                <div className="mt-2">
                  <Link
                    href={`/negocios/${r.negocio_id}`}
                    className="text-base font-bold text-blue-700 hover:underline"
                  >
                    {r.negocio_nombre}
                  </Link>
                  <span className="ml-2 text-xs text-slate-500">
                    {r.negocio_ciudad}
                  </span>
                </div>

                {r.fecha_incidente && (
                  <p className="mt-1 text-xs text-slate-500">
                    Mes y año: {r.fecha_incidente}
                  </p>
                )}

                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-800">
                  {r.testimonio}
                </p>

                {r.urls_fotos_chat.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {r.urls_fotos_chat.map((url, idx) => (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="overflow-hidden rounded-lg border border-slate-200"
                      >
                        <img
                          src={getCloudinaryDisplayUrl(url, "image")}
                          alt={`Evidencia ${idx + 1}`}
                          className="h-32 w-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                )}

                {r.urls_audios.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {r.urls_audios.map((url) => (
                      <audio key={url} controls src={url} className="w-full" />
                    ))}
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
