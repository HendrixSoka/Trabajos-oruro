import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { syncUserFromAuth } from "@/lib/auth";
import { extractGoogleSub } from "@/lib/identity-hash";
import {
  getRequestOrigin,
  getSupabaseConfig,
  sanitizeNextPath,
  type BufferedCookie,
} from "@/lib/supabase/config";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const oauthError =
    searchParams.get("error_description") ?? searchParams.get("error");
  const next = sanitizeNextPath(searchParams.get("next"));
  const origin = getRequestOrigin(request);

  if (oauthError) {
    console.error("Error retornado por Google/Supabase OAuth:", oauthError);
    return NextResponse.redirect(
      `${origin}/?authError=${encodeURIComponent(oauthError)}`
    );
  }

  const config = getSupabaseConfig();
  if (!config) {
    return NextResponse.redirect(
      `${origin}/?authError=${encodeURIComponent(
        "Supabase Auth no está configurado."
      )}`
    );
  }

  if (!code) {
    return NextResponse.redirect(
      `${origin}/?authError=${encodeURIComponent(
        "No se recibió el código de autorización de Google."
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

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    console.error("Error intercambiando código OAuth por sesión:", error);
    return NextResponse.redirect(
      `${origin}/?authError=${encodeURIComponent(
        error?.message ?? "No se pudo completar el inicio de sesión."
      )}`
    );
  }

  let destination = next;

  if (data.user.email) {
    try {
      const appUser = await syncUserFromAuth({
        id: data.user.id,
        email: data.user.email,
        googleSub: extractGoogleSub(data.user),
      });

      if (!appUser) {
        await supabase.auth.signOut();
        return NextResponse.redirect(
          `${origin}/?authError=${encodeURIComponent(
            "Esta cuenta fue eliminada y no puede volver a iniciar sesión."
          )}`
        );
      }

      if (!appUser.seudonimo || !appUser.seudonimo_confirmado_en) {
        destination = `/bienvenida?next=${encodeURIComponent(next)}`;
      }
    } catch (dbErr) {
      console.error("No se pudo sincronizar el usuario en Postgres:", dbErr);
    }
  }

  const response = NextResponse.redirect(`${origin}${destination}`);
  for (const { name, value, options } of pendingCookies) {
    response.cookies.set(name, value, options);
  }
  for (const [key, value] of Object.entries(pendingHeaders)) {
    response.headers.set(key, value);
  }

  return response;
}
