const MONTH_NAMES: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

export function parseSmsDate(raw: string): string | null {
  // Try YYYY-MM-DD (4-digit year first)
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10) - 1;
    const day = parseInt(isoMatch[3], 10);
    return new Date(Date.UTC(year, month, day)).toISOString();
  }
  // Try DD-MM-YY, DD/MM/YY, DD-MM-YYYY (numeric month)
  const numericMatch = raw.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{2}|\d{4})$/);
  if (numericMatch) {
    const day = parseInt(numericMatch[1], 10);
    const month = parseInt(numericMatch[2], 10) - 1;
    let year = parseInt(numericMatch[3], 10);
    if (year < 100) year += 2000;
    return new Date(Date.UTC(year, month, day)).toISOString();
  }
  // Try DD-MMM-YY (textual month)
  const textMatch = raw.match(/^(\d{1,2})[-\/]([A-Za-z]{3})[-\/](\d{2}|\d{4})$/);
  if (textMatch) {
    const day = parseInt(textMatch[1], 10);
    const month = MONTH_NAMES[textMatch[2].toLowerCase()];
    if (month === undefined) return null;
    let year = parseInt(textMatch[3], 10);
    if (year < 100) year += 2000;
    return new Date(Date.UTC(year, month, day)).toISOString();
  }
  return null;
}

export function istCalendarDay(isoUtc: string): string {
  // IST = UTC+5:30
  const d = new Date(isoUtc);
  const istMs = d.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  const yyyy = ist.getUTCFullYear();
  const mm = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}
