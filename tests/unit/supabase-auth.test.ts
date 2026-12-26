import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getRequestOrigin,
  getSupabaseConfig,
  sanitizeNextPath,
} from "@/lib/supabase/config";
import { toPublicSessionInfo } from "@/lib/auth";
import { computeGoogleIdentityHash, extractGoogleSub } from "@/lib/identity-hash";

const mockCookiesGetAll = vi.fn().mockReturnValue([]);
const mockSignInWithOAuth = vi.fn();
const mockExchangeCodeForSession = vi.fn();
const mockSignOut = vi.fn();
const mockSyncUserFromAuth = vi.fn();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: mockCookiesGetAll,
    set: vi.fn(),
  }),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(
    (
      _url: string,
      _key: string,
      opts: {
        cookies: {
          setAll: (
            cookies: Array<{ name: string; value: string; options: Record<string, unknown> }>,
            headers: Record<string, string>
          ) => void;
        };
      }
    ) => ({
      auth: {
        signInWithOAuth: async (args: unknown) => {
          opts.cookies.setAll(
            [{ name: "sb-pkce-verifier", value: "abc", options: { path: "/" } }],
            { "Cache-Control": "no-store" }
          );
          return mockSignInWithOAuth(args);
        },
        exchangeCodeForSession: async (code: string) => {
          opts.cookies.setAll(
            [{ name: "sb-access-token", value: "jwt", options: { path: "/" } }],
            { "Cache-Control": "no-store" }
          );
          return mockExchangeCodeForSession(code);
        },
        signOut: mockSignOut,
      },
    })
  ),
}));

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    syncUserFromAuth: (...args: unknown[]) => mockSyncUserFromAuth(...args),
  };
});

import { GET as loginGet } from "@/app/api/auth/login/route";
import { GET as callbackGet } from "@/app/auth/callback/route";

describe("Autenticación Google OAuth y privacidad de sesión", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.clearAllMocks();
  });

  it("toPublicSessionInfo nunca expone id, email, identity_hash ni datos de Google", () => {
    const info = toPublicSessionInfo({
      id: "secret-uuid",
      identity_hash: "secret-hash",
      seudonimo: "izumi_345",
      seudonimo_sugerido: null,
      seudonimo_confirmado_en: new Date(),
      rol: "usuario",
      esta_bloqueado: false,
      eliminado_en: null,
      creado_en: new Date(),
    });

    expect(info).toEqual({
      seudonimo: "izumi_345",
      seudonimo_sugerido: null,
      confirmado: true,
      rol: "usuario",
    });
    expect("id" in (info ?? {})).toBe(false);
    expect("email" in (info ?? {})).toBe(false);
    expect("identity_hash" in (info ?? {})).toBe(false);

    // HMAC-SHA256 sobre Google sub usa IDENTITY_HASH_SECRET
    const h1 = computeGoogleIdentityHash("10987654321", "secret-a");
    const h2 = computeGoogleIdentityHash("10987654321", "secret-b");
    expect(h1).toHaveLength(64);
    expect(h1).not.toBe(h2);
    expect(
      extractGoogleSub({
        identities: [{ provider: "google", id: "google-sub-123" }],
      })
    ).toBe("google-sub-123");
  });

  it("lee configuración de Supabase y sanitiza rutas next", () => {
    process.env["NEXT_PUBLIC_SUPABASE_URL"] = "https://example.supabase.co";
    process.env["NEXT_PUBLIC_SUPABASE_ANON_KEY"] = "sb_publishable_test";

    expect(getSupabaseConfig()).toEqual({
      url: "https://example.supabase.co",
      anonKey: "sb_publishable_test",
    });
    expect(sanitizeNextPath("/denunciar")).toBe("/denunciar");
    expect(sanitizeNextPath("https://evil.com")).toBe("/");
    expect(sanitizeNextPath("//evil.com")).toBe("/");

    const req = new Request("http://0.0.0.0:3000/api/auth/login", {
      headers: { host: "localhost:3000" },
    });
    expect(getRequestOrigin(req)).toBe("http://localhost:3000");
  });

  it("GET /api/auth/login inicia OAuth con Google y adjunta cookie PKCE", async () => {
    process.env["NEXT_PUBLIC_SUPABASE_URL"] = "https://example.supabase.co";
    process.env["NEXT_PUBLIC_SUPABASE_ANON_KEY"] = "sb_publishable_test";

    mockSignInWithOAuth.mockResolvedValue({
      data: {
        url: "https://example.supabase.co/auth/v1/authorize?provider=google",
      },
      error: null,
    });

    const req = new Request("http://localhost:3000/api/auth/login?next=/denunciar", {
      headers: { host: "localhost:3000" },
    });
    const res = await loginGet(req);

    expect(res.status).toBe(307);
    expect(res.cookies.get("sb-pkce-verifier")?.value).toBe("abc");
  });

  it("GET /auth/callback redirige a /bienvenida en el primer ingreso sin seudónimo confirmado", async () => {
    process.env["NEXT_PUBLIC_SUPABASE_URL"] = "https://example.supabase.co";
    process.env["NEXT_PUBLIC_SUPABASE_ANON_KEY"] = "sb_publishable_test";

    mockExchangeCodeForSession.mockResolvedValue({
      data: { user: { id: "uuid-1", email: "user@gmail.com" } },
      error: null,
    });
    mockSyncUserFromAuth.mockResolvedValue({
      id: "uuid-1",
      seudonimo: null,
      seudonimo_sugerido: "anu_987",
      seudonimo_confirmado_en: null,
      rol: "usuario",
      esta_bloqueado: false,
      eliminado_en: null,
      creado_en: new Date(),
    });

    const okReq = new Request(
      "http://localhost:3000/auth/callback?code=oauth-code&next=/ofertas/nueva",
      { headers: { host: "localhost:3000" } }
    );
    const okRes = await callbackGet(okReq);
    expect(okRes.status).toBe(307);
    expect(okRes.headers.get("location")).toBe(
      "http://localhost:3000/bienvenida?next=%2Fofertas%2Fnueva"
    );
  });

  it("GET /auth/callback permite ir al destino si el seudónimo ya está confirmado", async () => {
    process.env["NEXT_PUBLIC_SUPABASE_URL"] = "https://example.supabase.co";
    process.env["NEXT_PUBLIC_SUPABASE_ANON_KEY"] = "sb_publishable_test";

    mockExchangeCodeForSession.mockResolvedValue({
      data: { user: { id: "uuid-1", email: "user@gmail.com" } },
      error: null,
    });
    mockSyncUserFromAuth.mockResolvedValue({
      id: "uuid-1",
      seudonimo: "anu_987",
      seudonimo_sugerido: null,
      seudonimo_confirmado_en: new Date(),
      rol: "usuario",
      esta_bloqueado: false,
      eliminado_en: null,
      creado_en: new Date(),
    });

    const okReq = new Request(
      "http://localhost:3000/auth/callback?code=oauth-code&next=/recomendar",
      { headers: { host: "localhost:3000" } }
    );
    const okRes = await callbackGet(okReq);
    expect(okRes.status).toBe(307);
    expect(okRes.headers.get("location")).toBe("http://localhost:3000/recomendar");
  });
});
