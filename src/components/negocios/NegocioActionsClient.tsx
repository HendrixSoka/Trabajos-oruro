"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Flag,
  GitMerge,
  Pencil,
  Scale,
  ThumbsDown,
  Trash2,
} from "lucide-react";
import { TIPO_RESENA } from "@/lib/business-logic";

export function ResenaActions({
  resenaId,
  negocioId,
  tipo,
  initialConfirmaciones,
  initialInvalidaciones,
  initialMarcas,
  hasApelacion,
  tieneApelacionAbierta,
  esMio,
}: {
  resenaId: string;
  negocioId: string;
  tipo: number;
  initialConfirmaciones: number;
  initialInvalidaciones: number;
  initialMarcas: number;
  hasApelacion: boolean;
  tieneApelacionAbierta: boolean;
  esMio: boolean;
}) {
  const router = useRouter();
  const isDenuncia = tipo === TIPO_RESENA.DENUNCIA;

  const [confirmaciones, setConfirmaciones] = useState(initialConfirmaciones);
  const [invalidaciones, setInvalidaciones] = useState(initialInvalidaciones);
  const [marcas, setMarcas] = useState(initialMarcas);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const vote = async (votoTipo: "confirmacion" | "invalidacion") => {
    setLoading(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/resenas/${resenaId}/votar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo: votoTipo }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data.error ?? "Inicia sesión para votar.");
      } else {
        setConfirmaciones(data.votos_confirmacion);
        setInvalidaciones(data.votos_invalidacion);
      }
    } catch {
      setMsg("Error de conexión al registrar voto.");
    } finally {
      setLoading(false);
    }
  };

  const marcar = async () => {
    setLoading(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/resenas/${resenaId}/marcar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data.error ?? "Inicia sesión para marcar esta reseña.");
      } else {
        setMarcas(data.total_marcas);
        setMsg("Reseña enviada a la cola de moderación sin ocultarse.");
      }
    } catch {
      setMsg("Error de conexión al marcar la reseña.");
    } finally {
      setLoading(false);
    }
  };

  const eliminar = async () => {
    if (!confirm("¿Seguro que deseas eliminar tu reseña y sus archivos?")) {
      return;
    }
    setLoading(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/resenas/${resenaId}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg(data.error ?? "No se pudo eliminar la reseña.");
      } else {
        router.refresh();
      }
    } catch {
      setMsg("Error de conexión al eliminar la reseña.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => vote("confirmacion")}
          disabled={loading || esMio}
          title={esMio ? "No puedes votar en tu propia reseña" : "Confirmar"}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          Confirmar ({confirmaciones})
        </button>

        <button
          type="button"
          onClick={() => vote("invalidacion")}
          disabled={loading || esMio}
          title={esMio ? "No puedes votar en tu propia reseña" : "Invalidar"}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
        >
          <ThumbsDown className="h-3.5 w-3.5" />
          Invalidar ({invalidaciones})
        </button>

        <button
          type="button"
          onClick={marcar}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-amber-50 hover:text-amber-800 disabled:opacity-50"
        >
          <Flag className="h-3.5 w-3.5" />
          Marcar ({marcas})
        </button>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {esMio && (
            <>
              <Link
                href={`${isDenuncia ? "/denunciar" : "/recomendar"}?negocioId=${negocioId}`}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar
              </Link>
              <button
                type="button"
                onClick={eliminar}
                disabled={loading || tieneApelacionAbierta}
                title={
                  tieneApelacionAbierta
                    ? "No puedes borrar una reseña con apelación abierta"
                    : "Eliminar reseña"
                }
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar
              </button>
            </>
          )}

          {isDenuncia && !hasApelacion && (
            <Link
              href={`/apelaciones/nueva?resenaId=${resenaId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
            >
              <Scale className="h-3.5 w-3.5" />
              Apelar esta denuncia
            </Link>
          )}
        </div>
      </div>

      {msg && <p className="text-xs text-slate-600">{msg}</p>}
    </div>
  );
}

export function SuggestDuplicateBox({
  negocioOrigenId,
  negocioOrigenNombre,
}: {
  negocioOrigenId: string;
  negocioOrigenNombre: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<
    Array<{ id: string; nombre: string; direccion: string | null }>
  >([]);
  const [selectedDestino, setSelectedDestino] = useState("");
  const [motivo, setMotivo] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const searchCandidates = async () => {
    if (!query.trim()) return;
    const res = await fetch(
      `/api/negocios/buscar?q=${encodeURIComponent(query.trim())}&limit=10`
    );
    const data = await res.json();
    const list = (data.negocios ?? []).filter(
      (n: { id: string }) => n.id !== negocioOrigenId
    );
    setCandidates(list);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDestino) return;
    setLoading(true);
    setStatus(null);
    try {
      const res = await fetch("/api/sugerencias-duplicados", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          negocio_origen_id: negocioOrigenId,
          negocio_destino_id: selectedDestino,
          motivo,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error ?? "No se pudo enviar la sugerencia.");
      } else {
        setStatus(
          "Sugerencia enviada a revisión. Un administrador decidirá si fusionar los trabajos."
        );
        setMotivo("");
        setSelectedDestino("");
      }
    } catch {
      setStatus("Error de conexión.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-left text-sm font-semibold text-slate-800"
      >
        <span className="flex items-center gap-2">
          <GitMerge className="h-4 w-4 text-slate-600" />
          ¿Este trabajo es duplicado de otro (cambió de nombre o número)?
        </span>
        <span className="text-xs text-blue-600">
          {open ? "Ocultar" : "Sugerir fusión"}
        </span>
      </button>

      {open && (
        <form onSubmit={submit} className="mt-4 space-y-3 border-t pt-3">
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
            Se sugerirá fusionar <strong>{negocioOrigenNombre}</strong> hacia el
            trabajo principal que selecciones.
          </p>

          <div className="flex gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar trabajo destino por nombre o teléfono..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={searchCandidates}
              className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-white"
            >
              Buscar
            </button>
          </div>

          {candidates.length > 0 && (
            <select
              value={selectedDestino}
              onChange={(e) => setSelectedDestino(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Selecciona el trabajo destino...</option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre} {c.direccion ? `— ${c.direccion}` : ""}
                </option>
              ))}
            </select>
          )}

          <textarea
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            required
            minLength={10}
            rows={2}
            placeholder="Explica por qué son el mismo trabajo (ej. mismo local en la calle Bolívar, distinto teléfono)..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <button
            type="submit"
            disabled={loading || !selectedDestino}
            className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            {loading ? "Enviando..." : "Enviar sugerencia de duplicado"}
          </button>

          {status && <p className="text-xs text-slate-700">{status}</p>}
        </form>
      )}
    </div>
  );
}
