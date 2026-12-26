import { describe, expect, it } from "vitest";
import {
  cleanPhoneQuery,
  formatBoliviaPhone,
  isValidBoliviaPhone,
  normalizeBoliviaPhone,
} from "@/lib/phone";

describe("Normalización de teléfonos de Bolivia", () => {
  it("normaliza celulares bolivianos válidos con o sin prefijo +591 y separadores", () => {
    expect(normalizeBoliviaPhone("+591 700-12345")).toBe("70012345");
    expect(normalizeBoliviaPhone("591 612 34 567")).toBe("61234567");
    expect(normalizeBoliviaPhone("070012345")).toBe("70012345");
    expect(normalizeBoliviaPhone("69988776")).toBe("69988776");
  });

  it("rechaza números que no tengan 8 dígitos o no inicien con 6 o 7", () => {
    expect(normalizeBoliviaPhone("50012345")).toBeNull();
    expect(normalizeBoliviaPhone("80012345")).toBeNull();
    expect(normalizeBoliviaPhone("7001234")).toBeNull();
    expect(normalizeBoliviaPhone("700123456")).toBeNull();
    expect(normalizeBoliviaPhone("abc")).toBeNull();
  });

  it("valida y formatea correctamente", () => {
    expect(isValidBoliviaPhone("71234567")).toBe(true);
    expect(isValidBoliviaPhone("41234567")).toBe(false);
    expect(formatBoliviaPhone("70012345")).toBe("+591 7001-2345");
    expect(cleanPhoneQuery("+591 700-12")).toBe("70012");
  });
});
