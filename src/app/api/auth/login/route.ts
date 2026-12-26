import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getRequestOrigin,
  getSupabaseConfig,
  sanitizeNextPath,
  type BufferedCookie,
} from "@/lib/supabase/config";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const next = sanitizeNextPath(searchParams.get("next"));
  const origin = getRequestOrigin(request);

  const config = getSupabaseConfig();
  if (!config) {
    return NextResponse.redirect(
      `${origin}/?authError=${encodeURIComponent(
        "Supabase Auth no está configurado en el servidor."
      )}`
    );
  }

  const cookieStore = await cookies();
  const pendingCookies: BufferedCookie[] = [];
  let pendingHeaders: Record<string, string> = {};

  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet, headers) {
        pendingCookies.push(...cookiesToSet);
        pendingHeaders = { ...pendingHeaders, ...headers };
      },
    },
  });

  const redirectTo = `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  });

  if (error || !data?.url) {
    console.error("Error iniciando OAuth con Google:", error);
    return NextResponse.redirect(
      `${origin}/?authError=${encodeURIComponent(
        error?.message ?? "No se pudo iniciar la autenticación con Google."
      )}`
    );
  }

  const response = NextResponse.redirect(data.url);
  for (const { name, value, options } of pendingCookies) {
    response.cookies.set(name, value, options);
  }
  for (const [key, value] of Object.entries(pendingHeaders)) {
    response.headers.set(key, value);
  }

  return response;
}
