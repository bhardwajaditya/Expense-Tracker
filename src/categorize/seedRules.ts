// src/categorize/seedRules.ts
type Rule = { pattern: RegExp; category: string };

// Order matters: more specific patterns first.
const RULES: Rule[] = [
  // Groceries (check instamart before swiggy)
  { pattern: /(bigbasket|blinkit|zepto|instamart|dmart|reliancefresh|natures.?basket)/, category: 'Groceries' },
  // Food
  { pattern: /(zomato|swiggy|dominos|mcdonalds|kfc|starbucks|barbeque|bbq|biryani|pizzahut|burgerking|haldiram)/, category: 'Food' },
  // Transport
  { pattern: /(uber|ola|rapido|irctc|redbus|petrol|hpcl|iocl|bpcl)/, category: 'Transport' },
  // Shopping
  { pattern: /(amazon|flipkart|myntra|meesho|ajio|nykaa|tatacliq|croma|reliancedigital)/, category: 'Shopping' },
  // Bills & Utilities
  { pattern: /(airtel|jiofiber|jiopay|^vi$|bsnl|tatapower|bescom|adani|act\b|hathway|electric|recharge)/, category: 'Bills & Utilities' },
  // Entertainment
  { pattern: /(bookmyshow|netflix|spotify|hotstar|primevideo|youtube|paytmInsider|sonyliv)/, category: 'Entertainment' },
  // Health
  { pattern: /(apollo|pharmeasy|1mg|netmeds|practo|cult|hospital|clinic|diagnostics)/, category: 'Health' },
  // Travel
  { pattern: /(makemytrip|goibibo|cleartrip|airindia|indigo|vistara|spicejet|oyo|airbnb)/, category: 'Travel' },
];

export function matchSeedRule(merchantNorm: string): string | null {
  for (const r of RULES) {
    if (r.pattern.test(merchantNorm)) return r.category;
  }
  return null;
}
