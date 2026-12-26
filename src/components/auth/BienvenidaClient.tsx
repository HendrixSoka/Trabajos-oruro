"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, RefreshCw, UserCheck } from "lucide-react";

export function BienvenidaClient({
  initialSuggestion,
}: {
  initialSuggestion: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") || "/";

  const [suggestion, setSuggestion] = useState(initialSuggestion);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestAnother = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/seudonimo/sugerir", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo generar otra sugerencia.");
        return;
      }
      setSuggestion(data.seudonimo_sugerido);
    } catch {
      setError("Error de conexión al pedir otra sugerencia.");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/seudonimo/confirmar", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo confirmar tu seudónimo.");
        return;
      }
      const safeNext =
        next.startsWith("/") && !next.startsWith("//") ? next : "/";
      router.push(safeNext);
      router.refresh();
    } catch {
      setError("Error de conexión al confirmar tu seudónimo.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg space-y-6 px-4 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="space-y-2 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <UserCheck className="h-6 w-6" />
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Confirma tu seudónimo
          </h1>
          <p className="text-sm text-slate-600">
            Este nombre será público y permanente en tus reseñas, ofertas y
            apelaciones. Nunca mostraremos tu nombre, correo ni foto de Google.
          </p>
        </div>

        <div className="rounded-xl border-2 border-slate-200 bg-slate-50 p-5 text-center">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Seudónimo sugerido
          </p>
          <p className="mt-1 font-mono text-3xl font-extrabold tracking-tight text-slate-900">
            {suggestion}
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={handleRequestAnother}
            disabled={loading}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className="h-4 w-4" />
            Pedir otra sugerencia
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading || !suggestion}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            Confirmar seudónimo
          </button>
        </div>

        <p className="text-center text-xs text-slate-500">
          Una vez confirmado, no podrás cambiarlo. Si eliminas tu cuenta más
          adelante, nadie podrá reutilizar este seudónimo.
        </p>
      </div>
    </div>
  );
}
