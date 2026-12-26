import { Suspense } from "react";
import { ResenaFormClient } from "@/components/resenas/ResenaFormClient";
import { TIPO_RESENA } from "@/lib/business-logic";

export default function DenunciarPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl px-4 py-8 text-sm text-slate-500">
          Cargando formulario de denuncia...
        </div>
      }
    >
      <ResenaFormClient tipo={TIPO_RESENA.DENUNCIA} />
    </Suspense>
  );
}
