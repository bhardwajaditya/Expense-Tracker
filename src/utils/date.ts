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

/**
 * Parses an IST datetime in any of these formats:
 *   "YYYY-MM-DD:HH:MM:SS"   (HDFC CC)
 *   "DD-MM-YY HH:MM:SS"     (Axis CC, with optional " IST" suffix tolerated)
 *   "DD/MM/YY HH:MM:SS"
 *   "DD-MMM-YY HH:MM:SS"
 *
 * Returns ISO UTC string, or null if unparseable.
 *
 * The time-of-day is treated as IST; result is converted to UTC.
 */
export function parseIstDateTime(raw: string): string | null {
  // Strip optional trailing " IST" suffix
  const s = raw.replace(/\s+IST\s*$/i, '').trim();

  // YYYY-MM-DD:HH:MM:SS
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2}):(\d{2}):(\d{2}):(\d{2})$/);
  if (m) {
    return istComponentsToUtc({
      year: +m[1], month: +m[2] - 1, day: +m[3],
      hour: +m[4], minute: +m[5], second: +m[6],
    });
  }
  // DD-MM-YY[YY] HH:MM:SS  or  DD/MM/YY[YY] HH:MM:SS
  m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{2}|\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})$/);
  if (m) {
    let year = +m[3];
    if (year < 100) year += 2000;
    return istComponentsToUtc({
      year, month: +m[2] - 1, day: +m[1],
      hour: +m[4], minute: +m[5], second: +m[6],
    });
  }
  // DD-MMM-YY[YY] HH:MM:SS
  m = s.match(/^(\d{1,2})[-\/]([A-Za-z]{3})[-\/](\d{2}|\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})$/);
  if (m) {
    const month = MONTH_NAMES[m[2].toLowerCase()];
    if (month === undefined) return null;
    let year = +m[3];
    if (year < 100) year += 2000;
    return istComponentsToUtc({
      year, month, day: +m[1],
      hour: +m[4], minute: +m[5], second: +m[6],
    });
  }
  return null;
}

function istComponentsToUtc(c: { year: number; month: number; day: number; hour: number; minute: number; second: number }): string {
  // Build the timestamp as if components were UTC, then subtract IST offset (+5:30) to get true UTC.
  const asUtc = Date.UTC(c.year, c.month, c.day, c.hour, c.minute, c.second);
  const trueUtc = asUtc - 5.5 * 60 * 60 * 1000;
  return new Date(trueUtc).toISOString();
}

/**
 * Combines the IST calendar day from bodyDateIso (a midnight-UTC ISO string produced by
 * parseSmsDate) with the IST time-of-day from receivedAtIso. Returns a UTC ISO string.
 *
 * Use this when the SMS body contains a date but no time — receivedAt's time is used as
 * a proxy for the actual transaction time.
 */
export function combineBodyDateWithReceivedAtTime(bodyDateIso: string, receivedAtIso: string): string {
  // Extract IST time-of-day from receivedAt
  const recvIstMs = new Date(receivedAtIso).getTime() + 5.5 * 60 * 60 * 1000;
  const recvIst = new Date(recvIstMs);
  const istHour = recvIst.getUTCHours();
  const istMin = recvIst.getUTCMinutes();
  const istSec = recvIst.getUTCSeconds();
  // Extract IST calendar day from body date
  const dateIstMs = new Date(bodyDateIso).getTime() + 5.5 * 60 * 60 * 1000;
  const dateIst = new Date(dateIstMs);
  const y = dateIst.getUTCFullYear();
  const mo = dateIst.getUTCMonth();
  const d = dateIst.getUTCDate();
  // Compose IST datetime and convert to UTC
  const composedAsUtc = Date.UTC(y, mo, d, istHour, istMin, istSec);
  const trueUtc = composedAsUtc - 5.5 * 60 * 60 * 1000;
  return new Date(trueUtc).toISOString();
}
