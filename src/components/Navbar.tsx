"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Briefcase,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Search,
  ShieldAlert,
  ShieldCheck,
  ThumbsUp,
  User,
  X,
} from "lucide-react";
import type { PublicSessionInfo } from "@/lib/auth";

interface NavbarProps {
  session: PublicSessionInfo | null;
}

function AuthErrorBanner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const authError = searchParams.get("authError");

  if (!authError) return null;

  return (
    <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-medium">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          Error de autenticación con Google: {authError}
        </span>
        <button
          type="button"
          onClick={() => router.replace(pathname || "/")}
          className="rounded px-2 py-0.5 font-semibold hover:bg-red-100"
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}

export function Navbar({ session }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  const handleGoogleLogin = () => {
    setAuthLoading(true);
    const next = encodeURIComponent(pathname || "/");
    window.location.assign(`/api/auth/login?next=${next}`);
  };

  const handleLogout = async () => {
    setAuthLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/");
      router.refresh();
    } finally {
      setAuthLoading(false);
    }
  };

  const navLinks = [
    { href: "/", label: "Buscador", icon: Search },
    { href: "/mapa", label: "Mapa SIG", icon: MapPin },
    { href: "/ofertas", label: "Ofertas", icon: Briefcase },
    { href: "/denunciar", label: "Denunciar", icon: ShieldAlert },
    { href: "/recomendar", label: "Recomendar", icon: ThumbsUp },
    { href: "/pautas", label: "Pautas", icon: BookOpen },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3">
        <Link
          href="/"
          className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-600 text-white">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <span>Trabajos Oruro</span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
          {session?.rol === "admin" && (
            <Link
              href="/admin"
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                pathname.startsWith("/admin")
                  ? "bg-amber-600 text-white"
                  : "text-amber-700 hover:bg-amber-50"
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              Admin
            </Link>
          )}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          {session ? (
            <div className="flex items-center gap-2">
              <Link
                href={session.confirmado ? "/cuenta" : "/bienvenida"}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-semibold text-slate-800 hover:bg-slate-200"
              >
                <User className="h-3.5 w-3.5" />
                {session.confirmado
                  ? session.seudonimo
                  : "Confirmar seudónimo"}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                disabled={authLoading}
                className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-4 w-4" />
                Salir
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={authLoading}
              className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              <LogIn className="h-4 w-4" />
              Entrar con Google
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Abrir menú"
          className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {menuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-1.5">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    active
                      ? "bg-slate-900 text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
            {session?.rol === "admin" && (
              <Link
                href="/admin"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-amber-700 hover:bg-amber-50"
              >
                <ShieldCheck className="h-4 w-4" />
                Panel Admin
              </Link>
            )}
            <div className="mt-2 space-y-2 border-t border-slate-100 pt-2">
              {session ? (
                <>
                  <Link
                    href={session.confirmado ? "/cuenta" : "/bienvenida"}
                    onClick={() => setMenuOpen(false)}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-100 px-3 py-2 font-mono text-xs font-semibold text-slate-800"
                  >
                    <User className="h-4 w-4" />
                    {session.confirmado
                      ? session.seudonimo
                      : "Confirmar seudónimo"}
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={authLoading}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700"
                  >
                    <LogOut className="h-4 w-4" />
                    Cerrar sesión
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={authLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2.5 text-sm font-medium text-white"
                >
                  <LogIn className="h-4 w-4" />
                  Entrar con Google
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      <Suspense fallback={null}>
        <AuthErrorBanner />
      </Suspense>
    </header>
  );
}
