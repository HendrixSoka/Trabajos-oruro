"use client";

import { useState } from "react";
import Link from "next/link";
import { MapPin, Phone, Search } from "lucide-react";
import { LeafletMap, type MapMarkerItem } from "@/components/mapa/LeafletMap";
import { formatResumenResenas } from "@/lib/business-logic";
import { formatBoliviaPhone } from "@/lib/phone";
import type { NegocioResumen } from "@/lib/queries";

export function HomeSearchClient({
  initialNegocios,
}: {
  initialNegocios: NegocioResumen[];
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<NegocioResumen[]>(initialNegocios);
  const [loading, setLoading] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(
        `/api/negocios/buscar?q=${encodeURIComponent(query.trim())}`
      );
      const data = await res.json();
      setResults(data.negocios ?? []);
    } finally {
      setLoading(false);
    }
  };

  const markers: MapMarkerItem[] = results
    .filter(
      (n) => typeof n.latitud === "number" && typeof n.longitud === "number"
    )
    .map((n) => ({
      id: n.id,
      nombre: n.nombre,
      direccion: n.direccion,
      zona_barrio: n.zona_barrio,
      latitud: n.latitud!,
      longitud: n.longitud!,
      total_recomendaciones: n.total_recomendaciones,
      total_denuncias: n.total_denuncias,
      tiene_denuncias: n.tiene_denuncias,
    }));

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSearch}
        className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row"
      >
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Busca por celular (ej. 70012345), nombre del trabajo, calle o zona..."
            className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {loading ? "Buscando..." : "Verificar"}
        </button>
      </form>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Trabajos y números consultados ({results.length})
            </h2>
            <Link
              href="/mapa"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Ver mapa completo →
            </Link>
          </div>

          {results.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
              No se encontraron trabajos con esa búsqueda. Si conoces algún caso,
              puedes{" "}
              <Link
                href="/denunciar"
                className="font-semibold text-amber-700 underline"
              >
                publicar una denuncia
              </Link>{" "}
              o{" "}
              <Link
                href="/recomendar"
                className="font-semibold text-emerald-700 underline"
              >
                una recomendación
              </Link>
              .
            </div>
          ) : (
            <div className="space-y-2.5">
              {results.slice(0, 8).map((n) => (
                <Link
                  key={n.id}
                  href={`/negocios/${n.id}`}
                  className="block rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 hover:shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-slate-900">{n.nombre}</h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {[n.zona_barrio, n.direccion, n.ciudad]
                          .filter(Boolean)
                          .join(" • ")}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                      {formatResumenResenas(
                        n.total_recomendaciones,
                        n.total_denuncias
                      )}
                    </span>
                  </div>
                  {n.telefonos_referencia.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-600">
                      {n.telefonos_referencia.map((tel) => (
                        <span
                          key={tel}
                          className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-mono"
                        >
                          <Phone className="h-3 w-3" />
                          {formatBoliviaPhone(tel)}
                        </span>
                      ))}
                    </div>
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
              <MapPin className="h-4 w-4 text-amber-600" />
              Mapa SIG de Oruro / Bolivia
            </h2>
            <span className="text-xs text-slate-500">
              Rojo: con denuncias • Verde: solo recomendaciones • Gris: sin reseñas
            </span>
          </div>
          <LeafletMap mode="view" markers={markers} heightClass="h-96" />
        </div>
      </div>
    </div>
  );
}
