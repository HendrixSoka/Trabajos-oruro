import { Suspense } from "react";
import { redirect } from "next/navigation";
import { BienvenidaClient } from "@/components/auth/BienvenidaClient";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function BienvenidaPage() {
  const user = await getCurrentUser().catch(() => null);
  if (!user) {
    redirect("/");
  }
  if (user.seudonimo && user.seudonimo_confirmado_en) {
    redirect(`/u/${user.seudonimo}`);
  }

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-lg px-4 py-12 text-center text-sm text-slate-500">
          Preparando sugerencia de seudónimo...
        </div>
      }
    >
      <BienvenidaClient initialSuggestion={user.seudonimo_sugerido ?? ""} />
    </Suspense>
  );
}
