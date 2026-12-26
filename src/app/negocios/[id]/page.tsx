import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, Phone, Scale, ShieldAlert, ThumbsUp, User } from "lucide-react";
import { z } from "zod";
import { LeafletMap } from "@/components/mapa/LeafletMap";
import {
  ResenaActions,
  SuggestDuplicateBox,
} from "@/components/negocios/NegocioActionsClient";
import { getCurrentUser } from "@/lib/auth";
import {
  DECISION_LABELS,
  DELETED_USER_LABEL,
  formatResumenResenas,
  MOTIVO_LABELS,
  TIPO_RESENA,
} from "@/lib/business-logic";
import { getCloudinaryDisplayUrl } from "@/lib/cloudinary-url";
import { formatBoliviaPhone } from "@/lib/phone";
import { getNegocioConDetalle } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return { title: "Trabajo no encontrado" };
  }
  const detail = await getNegocioConDetalle(id).catch(() => null);
  if (!detail) return { title: "Trabajo no encontrado" };

  const { negocio } = detail;
  const phonesText = negocio.telefonos_referencia
    .map(formatBoliviaPhone)
    .join(", ");
  const resumen = formatResumenResenas(
    negocio.total_recomendaciones,
    negocio.total_denuncias
  );

  return {
    title: `${negocio.nombre} (${negocio.ciudad}) — Historial Laboral`,
    description: `${resumen}. ${phonesText ? `Teléfonos: ${phonesText}. ` : ""}Consulta reseñas, evidencias y apelaciones en Trabajos Oruro.`,
  };
}

function AuthorLink({ seudonimo }: { seudonimo: string }) {
  if (seudonimo === DELETED_USER_LABEL) {
    return <span className="italic text-slate-500">{DELETED_USER_LABEL}</span>;
  }
  return (
    <Link
      href={`/u/${seudonimo}`}
      className="inline-flex items-center gap-1 font-mono font-semibold text-slate-700 hover:text-blue-700 hover:underline"
    >
      <User className="h-3 w-3" />
      {seudonimo}
    </Link>
  );
}

export default async function NegocioDetallePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tipo?: string }>;
}) {
  const { id } = await params;
  const { tipo: tipoParam } = await searchParams;
  if (!z.string().uuid().safeParse(id).success) {
    notFound();
  }

  const tipoFilter =
    tipoParam === "0" ? 0 : tipoParam === "1" ? 1 : undefined;

  const currentUser = await getCurrentUser().catch(() => null);
  const detail = await getNegocioConDetalle(id, {
    tipo: tipoFilter,
    currentUserId: currentUser?.id ?? null,
  });
  if (!detail) {
    notFound();
  }

  const { negocio, resenas } = detail;
  const hasCoords =
    typeof negocio.latitud === "number" && typeof negocio.longitud === "number";
  const resumen = formatResumenResenas(
    negocio.total_recomendaciones,
    negocio.total_denuncias
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-800">
                {resumen}
              </span>
              {negocio.rubro && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                  {negocio.rubro}
                </span>
              )}
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-slate-900">
              {negocio.nombre}
            </h1>
            {negocio.nombres_anteriores.length > 0 && (
              <p className="mt-1 text-xs text-slate-500">
                Nombres anteriores / asociados:{" "}
                <strong>{negocio.nombres_anteriores.join(", ")}</strong>
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href={`/denunciar?negocioId=${negocio.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
            >
              <ShieldAlert className="h-4 w-4" />
              Denunciar
            </Link>
            <Link
              href={`/recomendar?negocioId=${negocio.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <ThumbsUp className="h-4 w-4" />
              Recomendar
            </Link>
          </div>
        </div>

        <div className="mt-4 space-y-2 text-sm text-slate-600">
          {(negocio.direccion || negocio.zona_barrio || negocio.ciudad) && (
            <p className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
              {[negocio.direccion, negocio.zona_barrio, negocio.ciudad]
                .filter(Boolean)
                .join(" — ")}
            </p>
          )}

          {negocio.telefonos_referencia.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Phone className="h-4 w-4 text-slate-400" />
              {negocio.telefonos_referencia.map((tel) => (
                <span
                  key={tel}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-800"
                >
                  {formatBoliviaPhone(tel)}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
          <strong>Transparencia informativa:</strong> Esta plataforma no emite
          puntajes ni etiquetas de riesgo. Revisa las reseñas, evidencias,
          confirmaciones, invalidaciones y resultados oficiales para{" "}
          <strong>sacar tus propias conclusiones</strong>.
        </div>

        {hasCoords && (
          <div className="mt-4">
            <LeafletMap
              mode="view"
              center={[negocio.latitud!, negocio.longitud!]}
              zoom={16}
              heightClass="h-56"
              markers={[
                {
                  id: negocio.id,
                  nombre: negocio.nombre,
                  direccion: negocio.direccion,
                  zona_barrio: negocio.zona_barrio,
                  latitud: negocio.latitud!,
                  longitud: negocio.longitud!,
                  total_recomendaciones: negocio.total_recomendaciones,
                  total_denuncias: negocio.total_denuncias,
                  tiene_denuncias: negocio.tiene_denuncias,
                },
              ]}
            />
          </div>
        )}
      </div>

      <SuggestDuplicateBox
        negocioOrigenId={negocio.id}
        negocioOrigenNombre={negocio.nombre}
      />

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            Reseñas ({resenas.length})
          </h2>

          <div className="flex flex-wrap gap-1.5">
            <Link
              href={`/negocios/${negocio.id}`}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tipoFilter === undefined
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              Todas
            </Link>
            <Link
              href={`/negocios/${negocio.id}?tipo=1`}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tipoFilter === 1
                  ? "bg-emerald-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-emerald-50"
              }`}
            >
              Recomendaciones ({negocio.total_recomendaciones})
            </Link>
            <Link
              href={`/negocios/${negocio.id}?tipo=0`}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tipoFilter === 0
                  ? "bg-red-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-red-50"
              }`}
            >
              Denuncias ({negocio.total_denuncias})
            </Link>
          </div>
        </div>

        {resenas.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            No hay reseñas públicas para mostrar con este filtro.
          </div>
        ) : (
          resenas.map((r) => {
            const isDenuncia = r.tipo === TIPO_RESENA.DENUNCIA;
            return (
              <article
                key={r.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                        isDenuncia
                          ? "bg-red-50 text-red-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {isDenuncia ? "Denuncia" : "Recomendación"}
                    </span>
                    {r.motivo && (
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {MOTIVO_LABELS[r.motivo] ?? r.motivo}
                      </span>
                    )}
                    {r.editada && (
                      <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        editada
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    {r.estado_moderacion === "en_revision" && (
                      <span className="rounded bg-yellow-100 px-2 py-0.5 font-semibold text-yellow-800">
                        En revisión
                      </span>
                    )}
                    <AuthorLink seudonimo={r.autor_seudonimo} />
                    <span>•</span>
                    <span>
                      {new Date(r.creado_en).toLocaleDateString("es-BO")}
                    </span>
                  </div>
                </div>

                {r.fecha_incidente && (
                  <p className="mt-2 text-xs text-slate-500">
                    Mes y año aproximado: {r.fecha_incidente}
                  </p>
                )}

                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-800">
                  {r.testimonio}
                </p>

                {r.urls_fotos_chat.length > 0 && (
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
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
                          className="h-36 w-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                )}

                {r.urls_audios.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {r.urls_audios.map((url) => (
                      <audio
                        key={url}
                        controls
                        src={url}
                        className="w-full"
                      />
                    ))}
                  </div>
                )}

                <ResenaActions
                  resenaId={r.id}
                  negocioId={negocio.id}
                  tipo={r.tipo}
                  initialConfirmaciones={r.votos_confirmacion}
                  initialInvalidaciones={r.votos_invalidacion}
                  initialMarcas={r.total_marcas}
                  hasApelacion={Boolean(r.apelacion)}
                  tieneApelacionAbierta={Boolean(r.tiene_apelacion_abierta)}
                  esMio={Boolean(r.es_mio)}
                />

                {/* Flujo unidireccional: Denuncia -> Apelación -> Resultado */}
                {r.apelacion && (
                  <div className="mt-4 space-y-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-800">
                        <Scale className="h-4 w-4" />
                        Apelación —{" "}
                        <AuthorLink seudonimo={r.apelacion.autor_seudonimo} />
                      </span>
                      <span className="rounded bg-white px-2 py-0.5 text-xs font-semibold text-blue-700">
                        Estado: {r.apelacion.estado}
                      </span>
                    </div>
                    <p className="whitespace-pre-line text-sm text-slate-800">
                      {r.apelacion.testimonio}
                    </p>

                    {r.apelacion.urls_fotos_chat.length > 0 && (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {r.apelacion.urls_fotos_chat.map((url, idx) => (
                          <a
                            key={url}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="overflow-hidden rounded-lg border border-blue-200"
                          >
                            <img
                              src={getCloudinaryDisplayUrl(url, "image")}
                              alt={`Evidencia de apelación ${idx + 1}`}
                              className="h-28 w-full object-cover"
                            />
                          </a>
                        ))}
                      </div>
                    )}

                    {r.apelacion.urls_audios.length > 0 && (
                      <div className="space-y-2">
                        {r.apelacion.urls_audios.map((url) => (
                          <audio key={url} controls src={url} className="w-full" />
                        ))}
                      </div>
                    )}

                    {r.apelacion.resultado && (
                      <div className="rounded-lg border border-slate-300 bg-white p-3">
                        <p className="text-xs font-bold uppercase text-slate-900">
                          Resultado Oficial:{" "}
                          {DECISION_LABELS[r.apelacion.resultado.decision] ??
                            r.apelacion.resultado.decision}
                        </p>
                        <p className="mt-1 whitespace-pre-line text-sm text-slate-700">
                          {r.apelacion.resultado.motivo_decision}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400">
                          Resuelto el{" "}
                          {new Date(
                            r.apelacion.resultado.resuelto_en
                          ).toLocaleDateString("es-BO")}
                        </p>
                      </div>
                    )}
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
