// src/categorize/apply.ts
import type { DbDriver } from '../db/driver';
import { getRuleForMerchant } from '../db/merchantRules';
import { getCategoryByName } from '../db/categories';
import { matchSeedRule } from './seedRules';

/**
 * Returns the category_id for a given normalized merchant, or null if the
 * caller should leave the txn uncategorized (Misc).
 *
 * Order: learned/manual rule (DB) → seed rule (built-in) → null.
 */
export function resolveCategory(db: DbDriver, merchantNorm: string | null): number | null {
  if (!merchantNorm) return null;

  const dbRule = getRuleForMerchant(db, merchantNorm);
  if (dbRule) return dbRule.category_id;

  const seedName = matchSeedRule(merchantNorm);
  if (seedName) {
    const cat = getCategoryByName(db, seedName);
    return cat ? cat.id : null;
  }

  return null;
}
