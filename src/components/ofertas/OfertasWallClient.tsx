"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Clock,
  MapPin,
  Phone,
  Search,
  User,
  XCircle,
} from "lucide-react";
import { DELETED_USER_LABEL, DIAS_LABELS } from "@/lib/business-logic";
import { getCloudinaryDisplayUrl } from "@/lib/cloudinary-url";
import { formatBoliviaPhone } from "@/lib/phone";
import type { PublicOferta } from "@/lib/queries";
import { DIAS_SEMANA } from "@/lib/validators";

export function OfertasWallClient({
  initialOfertas,
}: {
  initialOfertas: PublicOferta[];
}) {
  const [ofertas, setOfertas] = useState(initialOfertas);
  const [q, setQ] = useState("");
  const [dia, setDia] = useState("");
  const [loading, setLoading] = useState(false);

  const fetchFiltered = async (nextQ: string, nextDia: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (nextQ.trim()) params.set("q", nextQ.trim());
      if (nextDia) params.set("dia", nextDia);
      const res = await fetch(`/api/ofertas?${params.toString()}`);
      const data = await res.json();
      setOfertas(data.ofertas ?? []);
    } finally {
      setLoading(false);
    }
  };

  const closeOwnOffer = async (id: string) => {
    const res = await fetch(`/api/ofertas/${id}/cerrar`, { method: "PATCH" });
    if (res.ok) {
      setOfertas((prev) => prev.filter((o) => o.id !== id));
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar puesto, descripción o teléfono..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={dia}
            onChange={(e) => {
              const v = e.target.value;
              setDia(v);
              fetchFiltered(q, v);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Todos los días</option>
            {DIAS_SEMANA.map((d) => (
              <option key={d} value={d}>
                Incluye día {DIAS_LABELS[d]}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => fetchFiltered(q, dia)}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Filtrar
          </button>
        </div>
      </div>

      {loading ? (
        <p className="text-center text-sm text-slate-500">Cargando ofertas...</p>
      ) : ofertas.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          No hay ofertas laborales activas con esos filtros.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {ofertas.map((oferta) => (
            <article
              key={oferta.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div>
                {oferta.alerta_negocio && (
                  <Link
                    href={`/negocios/${oferta.alerta_negocio.negocio_id}`}
                    className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 hover:bg-red-100"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                    <span>
                      Coincide con trabajo que tiene denuncias (
                      {oferta.alerta_negocio.nombre} —{" "}
                      {oferta.alerta_negocio.total_denuncias}{" "}
                      {oferta.alerta_negocio.total_denuncias === 1
                        ? "denuncia"
                        : "denuncias"}
                      ). Ver ficha →
                    </span>
                  </Link>
                )}

                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-lg font-bold text-slate-900">
                    {oferta.puesto}
                  </h2>
                  <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-700">
                    {oferta.sueldo_bs.toLocaleString("es-BO")} Bs
                  </span>
                </div>

                <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                  <User className="h-3.5 w-3.5" />
                  Publicado por{" "}
                  {oferta.autor_seudonimo === DELETED_USER_LABEL ? (
                    <span className="italic">{DELETED_USER_LABEL}</span>
                  ) : (
                    <Link
                      href={`/u/${oferta.autor_seudonimo}`}
                      className="font-mono font-semibold text-slate-700 hover:underline"
                    >
                      {oferta.autor_seudonimo}
                    </Link>
                  )}
                </p>

                <p className="mt-2 whitespace-pre-line text-sm text-slate-600">
                  {oferta.descripcion}
                </p>

                <div className="mt-4 flex flex-wrap gap-1">
                  {DIAS_SEMANA.map((d) => {
                    const active = oferta.dias_trabajo.includes(d);
                    return (
                      <span
                        key={d}
                        className={`flex h-7 w-7 items-center justify-center rounded-md text-xs font-bold ${
                          active
                            ? "bg-slate-900 text-white"
                            : "bg-slate-100 text-slate-400"
                        }`}
                      >
                        {DIAS_LABELS[d]}
                      </span>
                    );
                  })}
                </div>

                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {oferta.hora_inicio} – {oferta.hora_fin}
                  </span>
                  {oferta.telefono_referencia && (
                    <span className="flex items-center gap-1 font-medium text-slate-800">
                      <Phone className="h-3.5 w-3.5" />
                      {formatBoliviaPhone(oferta.telefono_referencia)}
                    </span>
                  )}
                  {oferta.direccion_referencia && (
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {oferta.direccion_referencia}
                    </span>
                  )}
                </div>

                {oferta.url_imagen_anuncio && (
                  <img
                    src={getCloudinaryDisplayUrl(oferta.url_imagen_anuncio, "image")}
                    alt={`Anuncio ${oferta.puesto}`}
                    className="mt-3 max-h-48 w-full rounded-lg border border-slate-200 object-cover"
                  />
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-400">
                <span>
                  Vigente hasta{" "}
                  {new Date(oferta.expira_en).toLocaleDateString("es-BO")}
                </span>
                {oferta.es_mio && (
                  <button
                    type="button"
                    onClick={() => closeOwnOffer(oferta.id)}
                    className="inline-flex items-center gap-1 font-medium text-red-600 hover:underline"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Cerrar oferta (cubierto)
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
