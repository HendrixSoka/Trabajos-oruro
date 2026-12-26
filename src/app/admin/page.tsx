import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getCurrentUser().catch(() => null);

  if (!user || user.rol !== "admin" || user.esta_bloqueado) {
    redirect("/");
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900">
          <ShieldCheck className="h-6 w-6 text-amber-600" />
          Panel de Administración y Moderación
        </h1>
        <p className="text-sm text-slate-600">
          Gestión completa de reseñas, cola de moderación (marcas),
          apelaciones (emisión de Resultado), fusión de duplicados, ofertas y
          usuarios por seudónimo.
        </p>
      </div>

      <AdminDashboardClient />
    </div>
  );
}
