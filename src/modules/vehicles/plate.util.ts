/** Uppercase alphanumerics only: "mh-12 ab 1234" -> "MH12AB1234". */
export function normalizePlate(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

const INDIAN_PLATE = /^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{1,4})$/;

/** "MH12AB1234" -> "MH 12 AB 1234"; unknown formats fall back to the normalized value. */
export function formatDisplayPlate(normalized: string): string {
  const match = INDIAN_PLATE.exec(normalized);
  return match ? match.slice(1).join(' ') : normalized;
}
