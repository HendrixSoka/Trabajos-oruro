import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getSupabaseConfig,
  type BufferedCookie,
} from "@/lib/supabase/config";

export async function POST() {
  const config = getSupabaseConfig();
  if (!config) {
    return Response.json({ ok: true });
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

  await supabase.auth.signOut();

  const response = NextResponse.json({ ok: true });
  for (const { name, value, options } of pendingCookies) {
    response.cookies.set(name, value, options);
  }
  for (const [key, value] of Object.entries(pendingHeaders)) {
    response.headers.set(key, value);
  }

  return response;
}
