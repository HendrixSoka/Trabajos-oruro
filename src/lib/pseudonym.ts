import crypto from "node:crypto";
import { eq, or } from "drizzle-orm";
import { db } from "@/db";
import { seudonimosReservados, users } from "@/db/schema";

import { DELETED_USER_LABEL } from "./business-logic";

export { DELETED_USER_LABEL };

export const PSEUDONYM_SYLLABLES = [
  "a", "i", "u", "e", "o",
  "ka", "ki", "ku", "ke", "ko",
  "sa", "su", "se", "so",
  "ta", "chi", "te", "to",
  "na", "ni", "nu", "ne", "no",
  "ha", "hi", "fu", "he", "ho",
  "ma", "mi", "mu", "me", "mo",
  "ya", "yu", "yo",
  "ra", "ri", "ru", "re", "ro",
  "wa",
  "ga", "gi", "gu", "ge", "go",
  "za", "ji", "zu", "ze", "zo",
  "da", "de", "do",
  "ba", "bi", "bu", "be", "bo",
  "pa", "pi", "pu", "pe", "po",
] as const;

/**
 * Lista extensible de subcadenas descartadas al generar seudónimos.
 * Para añadir nuevos términos, agrégalos en minúsculas a este arreglo.
 */
export const BLOCKED_PSEUDONYM_SUBSTRINGS: readonly string[] = [
  "ano",
  "puta",
  "puto",
  "pene",
  "poto",
  "pito",
  "teta",
  "kaka",
  "kaga",
  "pichi",
  "chichi",
  "bobo",
];

export function isPseudonymAllowed(
  pseudonym: string,
  blockedList: readonly string[] = BLOCKED_PSEUDONYM_SUBSTRINGS
): boolean {
  const lettersPart = pseudonym.split("_")[0]?.toLowerCase() ?? "";
  if (!lettersPart) return false;
  return !blockedList.some((bad) =>
    lettersPart.includes(bad.toLowerCase().trim())
  );
}

export function generatePseudonymCandidate(
  randomIntFn: (min: number, maxExclusive: number) => number = crypto.randomInt,
  blockedList: readonly string[] = BLOCKED_PSEUDONYM_SUBSTRINGS
): string {
  for (let attempt = 0; attempt < 200; attempt++) {
    const syllableCount = randomIntFn(2, 4); // 2 o 3 sílabas
    let word = "";
    for (let i = 0; i < syllableCount; i++) {
      const idx = randomIntFn(0, PSEUDONYM_SYLLABLES.length);
      word += PSEUDONYM_SYLLABLES[idx];
    }
    const number = randomIntFn(100, 1000); // 100..999 inclusive
    const candidate = `${word}_${number}`;
    if (isPseudonymAllowed(candidate, blockedList)) {
      return candidate;
    }
  }
  throw new Error("No se pudo generar un seudónimo válido.");
}

export function isValidPseudonymFormat(pseudonym: string): boolean {
  return /^[a-z]+_[1-9]\d{2}$/.test(pseudonym);
}

/**
 * Genera un seudónimo único verificando que no exista en `users`
 * (confirmados ni sugeridos) ni en `seudonimos_reservados`.
 */
export async function generateUniquePseudonym(
  isTakenFn?: (candidate: string) => Promise<boolean>,
  options?: {
    maxAttempts?: number;
    randomIntFn?: (min: number, maxExclusive: number) => number;
    blockedList?: readonly string[];
  }
): Promise<string> {
  const maxAttempts = options?.maxAttempts ?? 100;
  const checkTaken =
    isTakenFn ??
    (async (candidate: string) => {
      const [reserved] = await db
        .select({ seudonimo: seudonimosReservados.seudonimo })
        .from(seudonimosReservados)
        .where(eq(seudonimosReservados.seudonimo, candidate))
        .limit(1);
      if (reserved) return true;

      const [used] = await db
        .select({ id: users.id })
        .from(users)
        .where(
          or(
            eq(users.seudonimo, candidate),
            eq(users.seudonimo_sugerido, candidate)
          )
        )
        .limit(1);
      return Boolean(used);
    });

  for (let i = 0; i < maxAttempts; i++) {
    const candidate = generatePseudonymCandidate(
      options?.randomIntFn,
      options?.blockedList
    );
    const taken = await checkTaken(candidate);
    if (!taken) return candidate;
  }

  throw new Error("No se pudo encontrar un seudónimo único disponible.");
}
