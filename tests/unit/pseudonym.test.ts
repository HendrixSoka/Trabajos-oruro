import { describe, expect, it } from "vitest";
import {
  BLOCKED_PSEUDONYM_SUBSTRINGS,
  generatePseudonymCandidate,
  generateUniquePseudonym,
  isPseudonymAllowed,
  isValidPseudonymFormat,
  PSEUDONYM_SYLLABLES,
} from "@/lib/pseudonym";

describe("Generación de seudónimo", () => {
  it("genera siempre formato de 2 o 3 sílabas permitidas + _ + número 100..999", () => {
    const syllableSet = new Set<string>(PSEUDONYM_SYLLABLES);

    for (let i = 0; i < 300; i++) {
      const candidate = generatePseudonymCandidate();
      expect(isValidPseudonymFormat(candidate)).toBe(true);

      const [word, numStr] = candidate.split("_");
      expect(word).toBeTruthy();
      const num = Number(numStr);
      expect(num).toBeGreaterThanOrEqual(100);
      expect(num).toBeLessThanOrEqual(999);
      expect(isPseudonymAllowed(candidate)).toBe(true);

      // Comprueba que la palabra se descompone en 2 o 3 sílabas válidas
      const canSegment = (rest: string, count: number): boolean => {
        if (rest.length === 0) return count === 2 || count === 3;
        if (count >= 3) return false;
        for (const s of syllableSet) {
          if (rest.startsWith(s) && canSegment(rest.slice(s.length), count + 1)) {
            return true;
          }
        }
        return false;
      };
      expect(canSegment(word!, 0)).toBe(true);
    }
  });

  it("descarta todas las subcadenas prohibidas (incluso formadas entre sílabas)", () => {
    for (const bad of BLOCKED_PSEUDONYM_SUBSTRINGS) {
      expect(isPseudonymAllowed(`${bad}_123`)).toBe(false);
      expect(isPseudonymAllowed(`ka${bad}mi_456`)).toBe(false);
      expect(isPseudonymAllowed(`pa${bad}_789`)).toBe(false);
    }
    expect(isPseudonymAllowed("izumi_345")).toBe(true);
    expect(isPseudonymAllowed("anu_987")).toBe(true);

    // Permite extender la lista fácilmente
    expect(isPseudonymAllowed("zuka_200", [...BLOCKED_PSEUDONYM_SUBSTRINGS, "zuka"])).toBe(false);
  });

  it("reintenta cuando la base de datos reporta un seudónimo existente o reservado", async () => {
    const seq = [2, 0, 0, 100, 2, 0, 1, 200]; // a + a + 100, luego a + i + 200
    let cursor = 0;
    const deterministicRandom = (min: number, max: number) => {
      const val = seq[cursor++];
      if (val === undefined) return min;
      return Math.min(Math.max(val, min), max - 1);
    };

    const taken = new Set(["aa_100"]);
    const unique = await generateUniquePseudonym(
      async (candidate) => taken.has(candidate),
      { randomIntFn: deterministicRandom }
    );

    expect(unique).toBe("ai_200");
  });
});
