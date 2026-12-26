import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ShieldAlert, ThumbsUp } from "lucide-react";

export const metadata: Metadata = {
  title: "Pautas de publicación",
  description:
    "Recomendaciones para proteger tu privacidad y escribir reseñas útiles y respetuosas en Trabajos Oruro.",
};

const PAUTAS = [
  "Si la denuncia puede identificarte, considera esperar 3 meses después de terminar tu relación con el trabajo.",
  "Si es una estafa o pone en riesgo a otros, no esperes.",
  "Tus reseñas son visibles en tu perfil: evita cargos, fechas exactas o detalles que solo tú conocerías.",
  "Cuenta lo que viviste, con mes y año, y aporta pruebas. No publiques rumores.",
  "Sin insultos ni datos personales de terceros.",
  "No reseñes tu propio trabajo ni publiques a cambio de pagos o favores.",
];

export default function PautasPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900">
          <BookOpen className="h-6 w-6 text-blue-600" />
          Pautas de publicación
        </h1>
        <p className="text-sm text-slate-600">
          Estas son recomendaciones pensadas para cuidar tu seguridad y mantener
          información útil para toda la comunidad. No bloquean la publicación.
        </p>
      </div>

      <ul className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {PAUTAS.map((texto, idx) => (
          <li
            key={texto}
            className="flex items-start gap-3 text-sm leading-relaxed text-slate-800"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-700">
              {idx + 1}
            </span>
            <span>{texto}</span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/denunciar"
          className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700"
        >
          <ShieldAlert className="h-4 w-4" />
          Ir a Denunciar
        </Link>
        <Link
          href="/recomendar"
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <ThumbsUp className="h-4 w-4" />
          Ir a Recomendar
        </Link>
      </div>
    </div>
  );
}
