"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Trash2, User } from "lucide-react";

export function CuentaClient({ seudonimo }: { seudonimo: string | null }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [confirmStep, setConfirmStep] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDeleteAccount = async () => {
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch("/api/cuenta", { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "No se pudo eliminar tu cuenta.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Error de conexión al eliminar la cuenta.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-6 px-4 py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700">
            <User className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">Mi cuenta</h1>
            <p className="font-mono text-sm text-slate-600">
              {seudonimo ?? "Sin confirmar"}
            </p>
          </div>
        </div>

        {seudonimo ? (
          <Link
            href={`/u/${seudonimo}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Ver mi perfil público
          </Link>
        ) : (
          <Link
            href="/bienvenida"
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
          >
            Confirmar mi seudónimo
          </Link>
        )}
      </div>

      <div className="rounded-2xl border border-red-200 bg-white p-6 shadow-sm space-y-3">
        <h2 className="text-base font-bold text-red-700">Eliminar cuenta</h2>
        <p className="text-sm text-slate-600">
          Al eliminar tu cuenta, tus reseñas permanecerán visibles bajo el nombre{" "}
          <strong>usuario eliminado</strong> y tu seudónimo no podrá volver a
          utilizarse. Además, se conserva un código cifrado (sin correo ni
          datos personales) para evitar reseñas duplicadas sobre los mismos
          trabajos si vuelves a registrarte.
        </p>

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        {!confirmStep ? (
          <button
            type="button"
            onClick={() => setConfirmStep(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-100"
          >
            <Trash2 className="h-4 w-4" />
            Eliminar mi cuenta
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleDeleteAccount}
              disabled={deleting}
              className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {deleting ? "Eliminando..." : "Confirmar eliminación definitiva"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmStep(false)}
              disabled={deleting}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancelar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
