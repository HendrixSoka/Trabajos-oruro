import type { CookieOptions } from "@supabase/ssr";

export function getSupabaseConfig(): { url: string; anonKey: string } | null {
  const url =
    process.env["NEXT_PUBLIC_SUPABASE_URL"]?.trim() ||
    process.env["SUPABASE_URL"]?.trim();
  const anonKey =
    process.env["NEXT_PUBLIC_SUPABASE_ANON_KEY"]?.trim() ||
    process.env["SUPABASE_ANON_KEY"]?.trim();

  if (!url || !anonKey) {
    return null;
  }

  return { url, anonKey };
}

export function sanitizeNextPath(nextRaw: string | null): string {
  if (!nextRaw) return "/";
  if (!nextRaw.startsWith("/") || nextRaw.startsWith("//")) {
    return "/";
  }
  return nextRaw;
}

export function getRequestOrigin(request: Request): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  if (forwardedHost && !forwardedHost.startsWith("0.0.0.0")) {
    return `${forwardedProto}://${forwardedHost}`;
  }

  const host = request.headers.get("host")?.trim();
  if (host && !host.startsWith("0.0.0.0")) {
    const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1");
    return `${isLocal ? "http" : "https"}://${host}`;
  }

  const siteUrl = process.env["NEXT_PUBLIC_SITE_URL"]?.trim();
  if (siteUrl) {
    return siteUrl.replace(/\/$/, "");
  }

  const parsed = new URL(request.url);
  if (parsed.hostname === "0.0.0.0") {
    return `http://localhost:${parsed.port || "3000"}`;
  }
  return parsed.origin;
}

export type BufferedCookie = {
  name: string;
  value: string;
  options: CookieOptions;
};
