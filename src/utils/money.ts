export function parseAmountString(raw: string): number | null {
  if (!raw) return null;
  // Strip currency symbols, "Rs", "INR", spaces. Keep digits, dot, comma.
  const cleaned = raw.replace(/(₹|Rs\.?|INR|\s)/gi, '').replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const rupees = parseFloat(cleaned);
  if (isNaN(rupees)) return null;
  return rupeesToPaise(rupees);
}

export function rupeesToPaise(rupees: number): number {
  return Math.round((rupees + Number.EPSILON) * 100);
}

export function paiseToDisplay(paise: number): string {
  const rupees = (paise / 100).toFixed(2);
  const [whole, frac] = rupees.split('.');
  // Indian grouping: last 3 digits then groups of 2
  const lastThree = whole.slice(-3);
  const rest = whole.slice(0, -3);
  const grouped = rest ? rest.replace(/(\d)(?=(\d{2})+$)/g, '$1,') + ',' + lastThree : lastThree;
  return `₹${grouped}.${frac}`;
}
