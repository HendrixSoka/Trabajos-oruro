"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LocateFixed, Search } from "lucide-react";
import { LeafletMap, type MapMarkerItem } from "@/components/mapa/LeafletMap";
import {
  formatResumenResenas,
  MOTIVO_LABELS,
  RUBROS_SUGERIDOS,
} from "@/lib/business-logic";
import type { NegocioResumen } from "@/lib/queries";
import { MOTIVOS_RESENA } from "@/lib/validators";

export default function MapaPage() {
  const [negocios, setNegocios] = useState<NegocioResumen[]>([]);
  const [q, setQ] = useState("");
  const [motivo, setMotivo] = useState("");
  const [rubro, setRubro] = useState("");
  const [tipo, setTipo] = useState("");
  const [center, setCenter] = useState<[number, number]>([-17.9647, -67.106]);
  const [loading, setLoading] = useState(true);

  const loadNegocios = async (coords?: { lat: number; lng: number }) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (motivo) params.set("motivo", motivo);
      if (rubro) params.set("rubro", rubro);
      if (tipo === "0" || tipo === "1") params.set("tipo", tipo);
      if (coords) {
        params.set("lat", String(coords.lat));
        params.set("lng", String(coords.lng));
        params.set("radio", "3000");
      }

      const res = await fetch(`/api/negocios/buscar?${params.toString()}`);
      const data = await res.json();
      setNegocios(data.negocios ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/negocios/buscar")
      .then((res) => res.json())
      .then((data) => {
        if (active) setNegocios(data.negocios ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleNearMe = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      setCenter([lat, lng]);
      loadNegocios({ lat, lng });
    });
  };

  const markers: MapMarkerItem[] = negocios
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
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Mapa Interactivo SIG
          </h1>
          <p className="text-sm text-slate-600">
            Explora reseñas de trabajos por zona en Oruro y toda Bolivia.
          </p>
        </div>
        <button
          type="button"
          onClick={handleNearMe}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <LocateFixed className="h-4 w-4 text-blue-600" />
          Cerca de mí (3 km)
        </button>
      </div>

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Teléfono, nombre o zona..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={tipo}
          onChange={(e) => setTipo(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Todas las reseñas</option>
          <option value="1">Con recomendaciones</option>
          <option value="0">Con denuncias</option>
        </select>
        <select
          value={rubro}
          onChange={(e) => setRubro(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Todos los rubros</option>
          {RUBROS_SUGERIDOS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <select
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
        >
          <option value="">Todos los motivos</option>
          {MOTIVOS_RESENA.map((m) => (
            <option key={m} value={m}>
              {MOTIVO_LABELS[m]}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => loadNegocios()}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white sm:col-span-2"
        >
          {loading ? "Filtrando..." : "Aplicar filtros"}
        </button>
      </div>

      <LeafletMap
        mode="view"
        markers={markers}
        center={center}
        zoom={14}
        heightClass="h-[460px]"
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {negocios.map((n) => (
          <Link
            key={n.id}
            href={`/negocios/${n.id}`}
            className="rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-400"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="font-bold text-slate-900">{n.nombre}</span>
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                {formatResumenResenas(
                  n.total_recomendaciones,
                  n.total_denuncias
                )}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {[n.zona_barrio, n.direccion, n.ciudad].filter(Boolean).join(" • ")}
            </p>
            {typeof n.distancia_metros === "number" && (
              <p className="mt-1 text-xs font-medium text-blue-700">
                A {n.distancia_metros} m de ti
              </p>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
