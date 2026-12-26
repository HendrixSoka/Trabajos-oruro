/**
 * Normaliza números telefónicos de Bolivia (celulares de 8 dígitos que inician con 6 o 7).
 * Elimina espacios, guiones, paréntesis y prefijos +591 / 591 / 0.
 * Retorna los 8 dígitos limpios o null si no cumple el formato boliviano.
 */
export function normalizeBoliviaPhone(input: string): string | null {
  if (!input) return null;
  let digits = input.replace(/\D/g, "");

  if (digits.startsWith("591") && digits.length === 11) {
    digits = digits.slice(3);
  } else if (digits.startsWith("0") && digits.length === 9) {
    digits = digits.slice(1);
  }

  if (!/^[67]\d{7}$/.test(digits)) {
    return null;
  }

  return digits;
}

export function isValidBoliviaPhone(input: string): boolean {
  return normalizeBoliviaPhone(input) !== null;
}

/**
 * Extrae dígitos normalizados para búsqueda flexible (si es un teléfono completo válido
 * devuelve los 8 dígitos; si es parcial, devuelve solo dígitos limpios sin prefijo).
 */
export function cleanPhoneQuery(input: string): string {
  const normalized = normalizeBoliviaPhone(input);
  if (normalized) return normalized;
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("591") && digits.length > 3) {
    digits = digits.slice(3);
  }
  return digits;
}

export function formatBoliviaPhone(digits: string): string {
  const clean = normalizeBoliviaPhone(digits);
  if (!clean) return digits;
  return `+591 ${clean.slice(0, 4)}-${clean.slice(4)}`;
}
