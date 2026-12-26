"use client";

import dynamic from "next/dynamic";
import type { MapMarkerItem } from "./LeafletMapInner";

const LeafletMapInner = dynamic(() => import("./LeafletMapInner"), {
  ssr: false,
  loading: () => (
    <div className="flex h-80 w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-500">
      Cargando mapa SIG...
    </div>
  ),
});

export type { MapMarkerItem };

export function LeafletMap(props: {
  mode?: "view" | "picker";
  markers?: MapMarkerItem[];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  selectedPosition?: [number, number] | null;
  onPickLocation?: (lat: number, lng: number) => void;
}) {
  return <LeafletMapInner {...props} />;
}
