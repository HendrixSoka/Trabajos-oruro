"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import { MarkerClusterGroup } from "leaflet.markercluster";
import { formatResumenResenas } from "@/lib/business-logic";

export interface MapMarkerItem {
  id: string;
  nombre: string;
  direccion?: string | null;
  zona_barrio?: string | null;
  latitud: number;
  longitud: number;
  total_recomendaciones: number;
  total_denuncias: number;
  tiene_denuncias: boolean;
}

interface LeafletMapInnerProps {
  mode?: "view" | "picker";
  markers?: MapMarkerItem[];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  selectedPosition?: [number, number] | null;
  onPickLocation?: (lat: number, lng: number) => void;
}

const ORURO_CENTER: [number, number] = [-17.9647, -67.106];

function createPinIcon(
  item: { tiene_denuncias: boolean; total_recomendaciones: number } | null,
  isPicker = false
) {
  const color = isPicker
    ? "#2563eb"
    : !item
      ? "#64748b"
      : item.tiene_denuncias
        ? "#dc2626"
        : item.total_recomendaciones > 0
          ? "#059669"
          : "#64748b";
  return L.divIcon({
    className: "custom-map-pin",
    html: `<div style="width:26px;height:26px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -14],
  });
}

export default function LeafletMapInner({
  mode = "view",
  markers = [],
  center = ORURO_CENTER,
  zoom = 13,
  heightClass = "h-80",
  selectedPosition = null,
  onPickLocation,
}: LeafletMapInnerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const pickerMarkerRef = useRef<L.Marker | null>(null);
  const onPickRef = useRef(onPickLocation);

  useEffect(() => {
    onPickRef.current = onPickLocation;
  }, [onPickLocation]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;

    if (mode === "picker") {
      map.on("click", (ev: L.LeafletMouseEvent) => {
        const { lat, lng } = ev.latlng;
        onPickRef.current?.(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      pickerMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView(center, zoom);
  }, [center, zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode !== "view") return;

    if (layerGroupRef.current) {
      map.removeLayer(layerGroupRef.current);
      layerGroupRef.current = null;
    }

    const group = new MarkerClusterGroup({
      chunkedLoading: true,
      maxClusterRadius: 45,
    });

    for (const item of markers) {
      if (
        typeof item.latitud !== "number" ||
        typeof item.longitud !== "number"
      ) {
        continue;
      }

      const marker = L.marker([item.latitud, item.longitud], {
        icon: createPinIcon(item),
      });

      const resumen = formatResumenResenas(
        item.total_recomendaciones,
        item.total_denuncias
      );
      const statusBadge = `<span style="display:inline-block;padding:2px 8px;border-radius:9999px;background:#f1f5f9;color:#334155;font-weight:600;font-size:11px;">${resumen}</span>`;

      const safeName = item.nombre
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      const safeDir = (item.direccion || item.zona_barrio || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

      marker.bindPopup(`
        <div style="min-width:190px;font-family:sans-serif;">
          <div style="margin-bottom:4px;">${statusBadge}</div>
          <div style="font-weight:700;font-size:14px;color:#0f172a;">${safeName}</div>
          ${
            safeDir
              ? `<div style="font-size:12px;color:#475569;margin-top:2px;">${safeDir}</div>`
              : ""
          }
          <a href="/negocios/${item.id}" style="display:inline-block;margin-top:8px;font-size:12px;font-weight:600;color:#2563eb;text-decoration:underline;">
            Ver ficha completa →
          </a>
        </div>
      `);

      group.addLayer(marker);
    }

    const groupLayer = group as unknown as L.LayerGroup;
    map.addLayer(groupLayer);
    layerGroupRef.current = groupLayer;
  }, [markers, mode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode !== "picker") return;

    if (pickerMarkerRef.current) {
      map.removeLayer(pickerMarkerRef.current);
      pickerMarkerRef.current = null;
    }

    if (selectedPosition) {
      const marker = L.marker(selectedPosition, {
        draggable: true,
        icon: createPinIcon(null, true),
      }).addTo(map);

      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        onPickRef.current?.(
          Number(pos.lat.toFixed(6)),
          Number(pos.lng.toFixed(6))
        );
      });

      pickerMarkerRef.current = marker;
    }
  }, [selectedPosition, mode]);

  return (
    <div
      ref={containerRef}
      className={`w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${heightClass}`}
    />
  );
}
