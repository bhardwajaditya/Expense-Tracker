// src/categorize/normalize.ts
export function normalizeMerchant(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}
