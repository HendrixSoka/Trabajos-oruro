"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, MapPin, ShieldAlert, ThumbsUp } from "lucide-react";
import { LeafletMap } from "@/components/mapa/LeafletMap";
import { MediaUploader } from "@/components/multimedia/MediaUploader";
import {
  MonthYearPicker,
  parseYearMonth,
} from "@/components/resenas/MonthYearPicker";
import {
  MOTIVOS_DENUNCIA_LABELS,
  MOTIVOS_RECOMENDACION_LABELS,
  RUBROS_SUGERIDOS,
  TIPO_RESENA,
} from "@/lib/business-logic";
import type { NegocioResumen } from "@/lib/queries";
import { MOTIVOS_DENUNCIA, MOTIVOS_RECOMENDACION } from "@/lib/validators";

interface ExistingOwnResena {
  id: string;
  negocio_id: string;
  tipo: number;
  motivo: string | null;
  testimonio: string;
  urls_fotos_chat: string[];
  urls_audios: string[];
  fecha_incidente: string | null;
  editada: boolean;
  tiene_apelacion_abierta: boolean;
}

export function ResenaFormClient({ tipo }: { tipo: 0 | 1 }) {
  const isDenuncia = tipo === TIPO_RESENA.DENUNCIA;
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedNegocioId = searchParams.get("negocioId") ?? "";

  const [negocioId, setNegocioId] = useState(preselectedNegocioId);
  const [nombreNegocio, setNombreNegocio] = useState("");
  const [telefono, setTelefono] = useState("");
  const [ciudad, setCiudad] = useState("Oruro");
  const [zonaBarrio, setZonaBarrio] = useState("");
  const [direccion, setDireccion] = useState("");
  const [rubro, setRubro] = useState("");
  const [position, setPosition] = useState<[number, number] | null>(null);
  const [motivo, setMotivo] = useState<string>(
    isDenuncia ? MOTIVOS_DENUNCIA[0] : ""
  );
  const [fechaYear, setFechaYear] = useState("");
  const [fechaMonth, setFechaMonth] = useState("");
  const [testimonio, setTestimonio] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [audios, setAudios] = useState<string[]>([]);

  const [existingOwn, setExistingOwn] = useState<ExistingOwnResena | null>(null);
  const [coincidencias, setCoincidencias] = useState<NegocioResumen[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!negocioId) return;
    let active = true;
    fetch(`/api/resenas/mia?negocioId=${encodeURIComponent(negocioId)}`)
      .then((res) => (res.ok ? res.json() : { resena: null }))
      .then((data) => {
        if (!active) return;
        const found: ExistingOwnResena | null = data.resena ?? null;
        setExistingOwn(found);
        if (found && found.tipo === tipo) {
          setMotivo(found.motivo ?? (isDenuncia ? MOTIVOS_DENUNCIA[0] : ""));
          const parsedDate = parseYearMonth(found.fecha_incidente ?? "");
          setFechaYear(parsedDate.year);
          setFechaMonth(parsedDate.month);
          setTestimonio(found.testimonio);
          setImages(found.urls_fotos_chat ?? []);
          setAudios(found.urls_audios ?? []);
        }
      })
      .catch(() => {
        if (active) setExistingOwn(null);
      });
    return () => {
      active = false;
    };
  }, [negocioId, tipo, isDenuncia]);

  const activeExistingOwn =
    negocioId && existingOwn?.negocio_id === negocioId ? existingOwn : null;

  useEffect(() => {
    const clean = telefono.replace(/\D/g, "");
    const timer = setTimeout(async () => {
      if (clean.length < 8 && !position) {
        setCoincidencias([]);
        return;
      }
      const params = new URLSearchParams();
      if (clean.length >= 8) params.set("telefono", clean);
      if (position) {
        params.set("lat", String(position[0]));
        params.set("lng", String(position[1]));
      }
      const res = await fetch(`/api/negocios/coincidencias?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setCoincidencias(data.coincidencias ?? []);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [telefono, position]);

  const handlePickLocation = async (lat: number, lng: number) => {
    setPosition([lat, lng]);
    try {
      const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
      if (res.ok) {
        const geo = await res.json();
        if (geo.direccion && !direccion) setDireccion(geo.direccion);
        if (geo.zona_barrio && !zonaBarrio) setZonaBarrio(geo.zona_barrio);
        if (geo.ciudad) setCiudad(geo.ciudad);
      }
    } catch {
      // Geocoding is best-effort
    }
  };

  const blockedTypeChange = Boolean(
    activeExistingOwn &&
      activeExistingOwn.tipo === TIPO_RESENA.DENUNCIA &&
      activeExistingOwn.tiene_apelacion_abierta &&
      tipo === TIPO_RESENA.RECOMENDACION
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    if (isDenuncia && images.length + audios.length === 0) {
      setError(
        "En una denuncia debes adjuntar al menos una evidencia (imagen o audio)."
      );
      setSubmitting(false);
      return;
    }

    const hasPartialDate =
      (fechaYear !== "" && fechaMonth === "") ||
      (fechaYear === "" && fechaMonth !== "");
    if (hasPartialDate) {
      setError("Selecciona mes y año");
      setSubmitting(false);
      return;
    }

    const fechaIncidente =
      fechaYear && fechaMonth ? `${fechaYear}-${fechaMonth}` : undefined;

    try {
      const res = await fetch("/api/resenas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          negocio_id: negocioId || undefined,
          nombre_negocio: nombreNegocio || undefined,
          telefono: telefono || undefined,
          direccion: direccion || undefined,
          ciudad: ciudad || "Oruro",
          zona_barrio: zonaBarrio || undefined,
          rubro: rubro || undefined,
          latitud: position?.[0],
          longitud: position?.[1],
          tipo,
          motivo: motivo || undefined,
          testimonio,
          urls_fotos_chat: images,
          urls_audios: audios,
          fecha_incidente: fechaIncidente || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error ??
            (isDenuncia
              ? "No se pudo registrar la denuncia."
              : "No se pudo registrar la recomendación.")
        );
        return;
      }

      router.push(`/negocios/${data.negocio_id}`);
      router.refresh();
    } catch {
      setError(
        isDenuncia
          ? "Error de conexión al enviar la denuncia."
          : "Error de conexión al enviar la recomendación."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const motivosList = isDenuncia ? MOTIVOS_DENUNCIA : MOTIVOS_RECOMENDACION;
  const motivosLabels = isDenuncia
    ? MOTIVOS_DENUNCIA_LABELS
    : MOTIVOS_RECOMENDACION_LABELS;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900">
          {isDenuncia ? (
            <ShieldAlert className="h-6 w-6 text-amber-600" />
          ) : (
            <ThumbsUp className="h-6 w-6 text-emerald-600" />
          )}
          {isDenuncia ? "Registrar Denuncia" : "Registrar Recomendación"}
        </h1>
        <p className="text-sm text-slate-600">
          Se publicará con tu seudónimo público y será visible en tu perfil.{" "}
          <Link
            href="/pautas"
            className="font-semibold text-blue-600 underline hover:text-blue-800"
          >
            Lee las pautas antes de publicar
          </Link>
          .
        </p>
      </div>

      {activeExistingOwn && !blockedTypeChange && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {activeExistingOwn.tipo !== tipo ? (
            <>
              Ya tienes una{" "}
              <strong>
                {activeExistingOwn.tipo === TIPO_RESENA.DENUNCIA
                  ? "denuncia"
                  : "recomendación"}
              </strong>{" "}
              registrada para este trabajo. Al publicar aquí{" "}
              <strong>reemplazarás la anterior</strong> y quedará marcada como{" "}
              <strong>editada</strong>.
            </>
          ) : (
            <>
              Ya tienes una{" "}
              <strong>
                {isDenuncia ? "denuncia" : "recomendación"}
              </strong>{" "}
              para este trabajo. Al guardar se actualizará y quedará marcada
              como <strong>editada</strong>.
            </>
          )}
        </div>
      )}

      {blockedTypeChange && (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          Ya tienes una denuncia sobre este trabajo con una apelación abierta.
          Una denuncia con apelación abierta no se puede cambiar a recomendación.
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        {negocioId && (
          <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900">
            <span>
              Vinculando {isDenuncia ? "denuncia" : "recomendación"} al trabajo
              existente: <code>{negocioId}</code>
            </span>
            <button
              type="button"
              onClick={() => setNegocioId("")}
              className="font-semibold underline"
            >
              Crear nuevo en su lugar
            </button>
          </div>
        )}

        {!negocioId && (
          <div className="space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
              1. Identificación del trabajo (al menos un dato)
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nombre comercial (opcional)
                </label>
                <input
                  type="text"
                  value={nombreNegocio}
                  onChange={(e) => setNombreNegocio(e.target.value)}
                  placeholder="Ej. Restaurante El Sol"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Celular / WhatsApp Bolivia (8 dígitos: 6 o 7)
                </label>
                <input
                  type="tel"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  placeholder="Ej. 70012345 o +591 70012345"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Rubro
                </label>
                <select
                  value={rubro}
                  onChange={(e) => setRubro(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Seleccionar rubro...</option>
                  {RUBROS_SUGERIDOS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Zona / Barrio
                </label>
                <input
                  type="text"
                  value={zonaBarrio}
                  onChange={(e) => setZonaBarrio(e.target.value)}
                  placeholder="Ej. Zona Central, Mercado Campero"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Dirección referencial
              </label>
              <input
                type="text"
                value={direccion}
                onChange={(e) => setDireccion(e.target.value)}
                placeholder="Calle Bolívar entre Pagador y Potosí"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <MapPin className="h-4 w-4 text-blue-600" />
                Ubicar en el mapa (haz clic en el mapa para fijar o mover el pin)
              </label>
              <LeafletMap
                mode="picker"
                selectedPosition={position}
                onPickLocation={handlePickLocation}
                heightClass="h-64"
              />
              {position && (
                <p className="text-xs text-slate-500">
                  Coordenadas seleccionadas: {position[0]}, {position[1]}
                </p>
              )}
            </div>

            {coincidencias.length > 0 && (
              <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4">
                <p className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <AlertTriangle className="h-4 w-4" />
                  Encontramos trabajos con el mismo teléfono o a menos de 50m.
                  ¿Deseas vincular tu {isDenuncia ? "denuncia" : "recomendación"} a alguno existente?
                </p>
                <div className="space-y-1.5">
                  {coincidencias.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setNegocioId(c.id)}
                      className="flex w-full items-center justify-between rounded-lg border border-amber-200 bg-white px-3 py-2 text-left text-xs hover:bg-amber-100"
                    >
                      <span>
                        <strong>{c.nombre}</strong> —{" "}
                        {c.direccion || c.zona_barrio || c.ciudad}
                      </span>
                      <span className="font-semibold text-amber-800">
                        Vincular →
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="space-y-4 border-t border-slate-100 pt-4">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
            2. Detalle de la {isDenuncia ? "denuncia" : "recomendación"}
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Motivo principal {isDenuncia ? "*" : "(opcional)"}
              </label>
              <select
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                required={isDenuncia}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {!isDenuncia && <option value="">Sin motivo específico</option>}
                {motivosList.map((m) => (
                  <option key={m} value={m}>
                    {motivosLabels[m]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="resena-fecha-mes"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Mes y año aproximado (opcional)
              </label>
              <MonthYearPicker
                idPrefix="resena-fecha"
                year={fechaYear}
                month={fechaMonth}
                onChange={({ year, month }) => {
                  setFechaYear(year);
                  setFechaMonth(month);
                }}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Testimonio detallado (mínimo 30 caracteres) *
            </label>
            <textarea
              required
              minLength={30}
              rows={5}
              value={testimonio}
              onChange={(e) => setTestimonio(e.target.value)}
              placeholder={
                isDenuncia
                  ? "Describe lo que viviste, con mes y año, acuerdos incumplidos o situación ocurrida..."
                  : "Describe tu experiencia positiva, condiciones cumplidas, trato y ambiente..."
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-700">
            Evidencias{" "}
            {isDenuncia ? (
              <span className="text-red-600">(obligatorias en denuncias: al menos 1 imagen o audio) *</span>
            ) : (
              <span className="text-slate-500">(opcionales en recomendaciones)</span>
            )}
          </p>
          <MediaUploader
            images={images}
            onImagesChange={setImages}
            maxImages={5}
            audios={audios}
            onAudiosChange={setAudios}
            maxAudios={3}
            allowAudio
          />
        </div>

        <button
          type="submit"
          disabled={submitting || blockedTypeChange}
          className={`w-full rounded-xl py-3 text-sm font-bold text-white disabled:opacity-50 ${
            isDenuncia
              ? "bg-amber-600 hover:bg-amber-700"
              : "bg-emerald-600 hover:bg-emerald-700"
          }`}
        >
          {submitting
            ? "Publicando..."
            : isDenuncia
              ? "Publicar denuncia"
              : "Publicar recomendación"}
        </button>
      </form>
    </div>
  );
}
