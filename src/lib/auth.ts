import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { computeGoogleIdentityHash, extractGoogleSub } from "./identity-hash";
import { generateUniquePseudonym } from "./pseudonym";
import { createSupabaseServerClient } from "./supabase/server";

export interface AppUser {
  id: string;
  identity_hash: string | null;
  seudonimo: string | null;
  seudonimo_sugerido: string | null;
  seudonimo_confirmado_en: Date | null;
  rol: "usuario" | "admin";
  esta_bloqueado: boolean;
  eliminado_en: Date | null;
  creado_en: Date;
}

/**
 * Datos mínimos seguros para pasar a componentes cliente (Navbar, layout, etc.).
 * Nunca incluye id de autenticación, correo, nombre ni foto de Google.
 */
export interface PublicSessionInfo {
  seudonimo: string | null;
  seudonimo_sugerido: string | null;
  confirmado: boolean;
  rol: "usuario" | "admin";
}

export function toPublicSessionInfo(user: AppUser | null): PublicSessionInfo | null {
  if (!user || user.eliminado_en) return null;
  return {
    seudonimo: user.seudonimo,
    seudonimo_sugerido: user.seudonimo_confirmado_en
      ? null
      : user.seudonimo_sugerido,
    confirmado: Boolean(user.seudonimo && user.seudonimo_confirmado_en),
    rol: user.rol,
  };
}

const USER_SELECT_FIELDS = {
  id: users.id,
  identity_hash: users.identity_hash,
  seudonimo: users.seudonimo,
  seudonimo_sugerido: users.seudonimo_sugerido,
  seudonimo_confirmado_en: users.seudonimo_confirmado_en,
  rol: users.rol,
  esta_bloqueado: users.esta_bloqueado,
  eliminado_en: users.eliminado_en,
  creado_en: users.creado_en,
};

export async function syncUserFromAuth(authUser: {
  id: string;
  email?: string | null;
  googleSub?: string | null;
}): Promise<AppUser | null> {
  if (!authUser.id || !authUser.email) return null;

  const identityHash = authUser.googleSub
    ? computeGoogleIdentityHash(authUser.googleSub)
    : null;

  const existing = await db
    .select(USER_SELECT_FIELDS)
    .from(users)
    .where(eq(users.id, authUser.id))
    .limit(1);

  if (existing[0]) {
    if (existing[0].eliminado_en) {
      return null;
    }
    const needsPseudonym = !existing[0].seudonimo && !existing[0].seudonimo_sugerido;
    const needsIdentityHash = !existing[0].identity_hash && Boolean(identityHash);

    if (needsPseudonym || needsIdentityHash) {
      const suggested = needsPseudonym ? await generateUniquePseudonym() : undefined;
      const [updated] = await db
        .update(users)
        .set({
          ...(suggested ? { seudonimo_sugerido: suggested } : {}),
          ...(needsIdentityHash ? { identity_hash: identityHash } : {}),
        })
        .where(eq(users.id, authUser.id))
        .returning(USER_SELECT_FIELDS);
      return updated ?? existing[0];
    }
    return existing[0];
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const suggested = await generateUniquePseudonym();
    try {
      const inserted = await db
        .insert(users)
        .values({
          id: authUser.id,
          email: authUser.email,
          identity_hash: identityHash,
          seudonimo_sugerido: suggested,
          rol: "usuario",
          esta_bloqueado: false,
        })
        .onConflictDoNothing({ target: users.id })
        .returning(USER_SELECT_FIELDS);

      if (inserted[0]) return inserted[0];

      const [refetched] = await db
        .select(USER_SELECT_FIELDS)
        .from(users)
        .where(eq(users.id, authUser.id))
        .limit(1);
      return refetched && !refetched.eliminado_en ? refetched : null;
    } catch (err) {
      const pgCode =
        (err as { code?: string; cause?: { code?: string } })?.code ??
        (err as { cause?: { code?: string } })?.cause?.code;
      if (pgCode === "23505" && attempt < 4) continue;
      throw err;
    }
  }

  return null;
}

export async function getCurrentUser(): Promise<AppUser | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return null;
  }

  const googleSub = extractGoogleSub(user);
  return syncUserFromAuth({
    id: user.id,
    email: user.email,
    googleSub,
  });
}

export async function requireAuthenticatedUser(): Promise<
  { user: AppUser; error?: never } | { user?: never; error: Response }
> {
  const user = await getCurrentUser();
  if (!user || user.eliminado_en) {
    return {
      error: Response.json(
        { error: "Debes iniciar sesión con Google para realizar esta acción." },
        { status: 401 }
      ),
    };
  }
  if (user.esta_bloqueado) {
    return {
      error: Response.json(
        { error: "Tu cuenta se encuentra bloqueada por moderación." },
        { status: 403 }
      ),
    };
  }
  return { user };
}

export async function requireConfirmedUser(): Promise<
  { user: AppUser; error?: never } | { user?: never; error: Response }
> {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth;
  if (!auth.user.seudonimo || !auth.user.seudonimo_confirmado_en) {
    return {
      error: Response.json(
        {
          error:
            "Debes confirmar tu seudónimo antes de realizar esta acción.",
          code: "PSEUDONYM_REQUIRED",
        },
        { status: 403 }
      ),
    };
  }
  return { user: auth.user };
}

export async function requireAdminUser(): Promise<
  { user: AppUser; error?: never } | { user?: never; error: Response }
> {
  const auth = await requireAuthenticatedUser();
  if (auth.error) return auth;
  if (auth.user.rol !== "admin") {
    return {
      error: Response.json(
        { error: "Acceso restringido a administradores." },
        { status: 403 }
      ),
    };
  }
  return { user: auth.user };
}
