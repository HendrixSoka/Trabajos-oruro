import Link from "next/link";
import { Briefcase, MapPin, ShieldAlert, ThumbsUp } from "lucide-react";
import { HomeSearchClient } from "@/components/HomeSearchClient";
import { listOfertasActivas, searchNegocios } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [initialNegocios, recentOfertas] = await Promise.all([
    searchNegocios({ limit: 40 }).catch(() => []),
    listOfertasActivas({ limit: 4 }).catch(() => []),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8">
      <section className="rounded-3xl bg-slate-900 px-6 py-8 text-white shadow-sm sm:px-10">
        <div className="max-w-2xl space-y-3">
          <span className="inline-block rounded-full bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-300">
            Bolivia • Foco inicial: Oruro
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
            Verifica trabajos y teléfonos antes de postular
          </h1>
          <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
            Consulta recomendaciones y denuncias publicadas con seudónimo y
            evidencias reales, explora el mapa SIG de tu zona y revisa ofertas
            laborales con días, horario y sueldo transparente en Bs.{" "}
            <strong className="text-white">Saca tus propias conclusiones.</strong>
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/denunciar"
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-500"
            >
              <ShieldAlert className="h-4 w-4" />
              Denunciar un trabajo
            </Link>
            <Link
              href="/recomendar"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
            >
              <ThumbsUp className="h-4 w-4" />
              Recomendar un trabajo
            </Link>
            <Link
              href="/ofertas"
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
            >
              <Briefcase className="h-4 w-4" />
              Ver ofertas laborales
            </Link>
            <Link
              href="/mapa"
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
            >
              <MapPin className="h-4 w-4" />
              Mapa SIG
            </Link>
          </div>
        </div>
      </section>

      <HomeSearchClient initialNegocios={initialNegocios} />

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            Ofertas laborales recientes (vigencia 2 días)
          </h2>
          <Link
            href="/ofertas"
            className="text-sm font-semibold text-blue-600 hover:underline"
          >
            Ver todas →
          </Link>
        </div>

        {recentOfertas.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            Aún no hay ofertas publicadas.{" "}
            <Link
              href="/ofertas/nueva"
              className="font-semibold text-amber-700 underline"
            >
              Publicar una oferta laboral
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {recentOfertas.map((oferta) => (
              <Link
                key={oferta.id}
                href="/ofertas"
                className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-900">{oferta.puesto}</h3>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                    {oferta.sueldo_bs.toLocaleString("es-BO")} Bs
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                  {oferta.descripcion}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Horario: {oferta.hora_inicio} – {oferta.hora_fin} · Por{" "}
                  <span className="font-mono">{oferta.autor_seudonimo}</span>
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
