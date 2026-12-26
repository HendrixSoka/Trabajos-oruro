"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Scale } from "lucide-react";
import { MediaUploader } from "@/components/multimedia/MediaUploader";

function ApelacionFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const resenaId = searchParams.get("resenaId") ?? "";

  const [testimonio, setTestimonio] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [audios, setAudios] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resenaId) {
      setError("Falta el ID de la denuncia a apelar.");
      return;
    }
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/apelaciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resena_id: resenaId,
          testimonio,
          urls_fotos_chat: images,
          urls_audios: audios,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo enviar la apelación.");
        return;
      }
      setSuccess(true);
      setTimeout(() => router.back(), 1500);
    } catch {
      setError("Error de conexión al enviar la apelación.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900">
          <Scale className="h-6 w-6 text-blue-600" />
          Presentar Apelación Formal
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Flujo oficial: <strong>Denuncia → Apelación → Resultado</strong>. Tu
          apelación mostrará tu seudónimo público y será revisada por un
          administrador sin abrir hilos ni contrarrespuestas.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          Apelación registrada correctamente. Un moderador emitirá el resultado.
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            ID de la denuncia apelada
          </label>
          <input
            type="text"
            readOnly
            value={resenaId}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-600"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Testimonio / descargo obligatorio (mín. 20 caracteres) *
          </label>
          <textarea
            required
            minLength={20}
            rows={5}
            value={testimonio}
            onChange={(e) => setTestimonio(e.target.value)}
            placeholder="Expón los hechos o aclaraciones sobre la denuncia..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <MediaUploader
          images={images}
          onImagesChange={setImages}
          maxImages={5}
          audios={audios}
          onAudiosChange={setAudios}
          maxAudios={3}
          allowAudio
        />

        <button
          type="submit"
          disabled={submitting || !resenaId}
          className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {submitting ? "Enviando apelación..." : "Enviar apelación formal"}
        </button>
      </form>
    </div>
  );
}

export default function NuevaApelacionPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-8 text-sm text-slate-500">
          Cargando formulario de apelación...
        </div>
      }
    >
      <ApelacionFormInner />
    </Suspense>
  );
}
