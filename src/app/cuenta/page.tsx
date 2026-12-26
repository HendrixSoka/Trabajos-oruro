import { redirect } from "next/navigation";
import { CuentaClient } from "@/components/auth/CuentaClient";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function CuentaPage() {
  const user = await getCurrentUser().catch(() => null);
  if (!user) {
    redirect("/");
  }

  return <CuentaClient seudonimo={user.seudonimo} />;
}
