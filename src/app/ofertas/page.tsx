import Link from "next/link";
import { PlusCircle } from "lucide-react";
import { OfertasWallClient } from "@/components/ofertas/OfertasWallClient";
import { getCurrentUser } from "@/lib/auth";
import { listOfertasActivas } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function OfertasPage() {
  const user = await getCurrentUser().catch(() => null);
  const ofertas = await listOfertasActivas({
    currentUserId: user?.id ?? null,
  }).catch(() => []);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Muro de Ofertas Laborales
          </h1>
          <p className="text-sm text-slate-600">
            Ofertas con días, horario y sueldo transparente en Bs. Vigencia
            automática de 2 días con cruce de denuncias. Las ofertas no cuentan
            como reseñas.
          </p>
        </div>

        <Link
          href="/ofertas/nueva"
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <PlusCircle className="h-4 w-4" />
          Publicar oferta
        </Link>
      </div>

      <OfertasWallClient initialOfertas={ofertas} />
    </div>
  );
}
