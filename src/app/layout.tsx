import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { getCurrentUser, toPublicSessionInfo } from "@/lib/auth";

export const metadata: Metadata = {
  title: {
    default: "Trabajos Oruro — Transparencia y Seguridad Laboral en Bolivia",
    template: "%s | Trabajos Oruro",
  },
  description:
    "Consulta reseñas con seudónimo (recomendaciones y denuncias) de trabajos, verifica teléfonos en Bolivia (+591), explora el mapa SIG de Oruro y encuentra ofertas laborales transparentes en Bs.",
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
  ),
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser().catch(() => null);
  const session = toPublicSessionInfo(user);

  return (
    <html lang="es" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        <Navbar session={session} />
        <main className="flex-1">{children}</main>
        <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
          <div className="mx-auto max-w-6xl px-4">
            <p className="font-medium text-slate-700">
              Trabajos Oruro — Proyecto social informativo y colaborativo para Bolivia
            </p>
            <p className="mt-1">
              Las reseñas reflejan experiencias publicadas con seudónimo por la
              comunidad y las apelaciones permiten presentar descargos formales
              contra denuncias. Evalúa la información disponible y saca tus
              propias conclusiones.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
