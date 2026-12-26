"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Briefcase, MapPin } from "lucide-react";
import { LeafletMap } from "@/components/mapa/LeafletMap";
import { MediaUploader } from "@/components/multimedia/MediaUploader";
import { AlarmClockPicker } from "@/components/ofertas/AlarmClockPicker";
import { DaysPicker } from "@/components/ofertas/DaysPicker";

export default function NuevaOfertaPage() {
  const router = useRouter();

  const [puesto, setPuesto] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [diasTrabajo, setDiasTrabajo] = useState<string[]>([
    "lun",
    "mar",
    "mie",
    "jue",
    "vie",
  ]);
  const [horaInicio, setHoraInicio] = useState("08:30");
  const [horaFin, setHoraFin] = useState("18:00");
  const [sueldoBs, setSueldoBs] = useState("");
  const [telefono, setTelefono] = useState("");
  const [direccion, setDireccion] = useState("");
  const [position, setPosition] = useState<[number, number] | null>(null);
  const [images, setImages] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/ofertas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          puesto,
          descripcion,
          dias_trabajo: diasTrabajo,
          hora_inicio: horaInicio,
          hora_fin: horaFin,
          sueldo_bs: Number(sueldoBs),
          telefono_referencia: telefono || undefined,
          direccion_referencia: direccion || undefined,
          latitud: position?.[0],
          longitud: position?.[1],
          url_imagen_anuncio: images[0] || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo publicar la oferta.");
        return;
      }

      router.push("/ofertas");
      router.refresh();
    } catch {
      setError("Error de conexión al publicar la oferta.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900">
          <Briefcase className="h-6 w-6 text-amber-600" />
          Publicar Oferta Laboral
        </h1>
        <p className="text-sm text-slate-600">
          Las ofertas dejan de mostrarse públicamente tras 2 días o antes si
          marcas el puesto como cubierto.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Puesto ofrecido *
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={puesto}
              onChange={(e) => setPuesto(e.target.value)}
              placeholder="Ej. Ayudante de cocina / Vendedor"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Sueldo en Bolivianos (Bs) *
            </label>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              value={sueldoBs}
              onChange={(e) => setSueldoBs(e.target.value)}
              placeholder="Ej. 2500"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Descripción de tareas y requisitos *
          </label>
          <textarea
            required
            minLength={15}
            rows={4}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Detalla funciones, modalidad de pago (diario/mensual) y condiciones..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold text-slate-700">
            Días de trabajo (selecciona los 7 botones según corresponda) *
          </label>
          <DaysPicker value={diasTrabajo} onChange={setDiasTrabajo} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <AlarmClockPicker
            label="Hora de entrada"
            value={horaInicio}
            onChange={setHoraInicio}
          />
          <AlarmClockPicker
            label="Hora de salida"
            value={horaFin}
            onChange={setHoraFin}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Celular / WhatsApp de referencia (8 dígitos Bolivia)
            </label>
            <input
              type="tel"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="Ej. 71234567"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Dirección referencial
            </label>
            <input
              type="text"
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              placeholder="Av. 6 de Octubre y Caro"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <MapPin className="h-4 w-4 text-blue-600" />
            Ubicación aproximada en mapa (opcional)
          </label>
          <LeafletMap
            mode="picker"
            selectedPosition={position}
            onPickLocation={(lat, lng) => setPosition([lat, lng])}
            heightClass="h-56"
          />
        </div>

        <MediaUploader
          images={images}
          onImagesChange={setImages}
          maxImages={1}
          allowAudio={false}
          title="Foto del anuncio (opcional)"
          description="Sube una imagen del anuncio si lo deseas (máx. 5 MB, sin metadatos EXIF)."
          imageAltPrefix="Anuncio"
          fileNamePrefix="anuncio"
        />

        <button
          type="submit"
          disabled={submitting || diasTrabajo.length === 0}
          className="w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {submitting ? "Publicando..." : "Publicar oferta (vigente 2 días)"}
        </button>
      </form>
    </div>
  );
}
