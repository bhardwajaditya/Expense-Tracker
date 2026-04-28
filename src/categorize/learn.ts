// src/categorize/learn.ts
import type { DbDriver } from '../db/driver';
import { upsertLearnedRule } from '../db/merchantRules';
import { bulkAssignCategoryByMerchant } from '../db/transactions';

export interface LearnInput {
  merchantNorm: string;
  categoryId: number;
  bulkPast: boolean;
}

/**
 * Records a learned rule for `merchantNorm` → `categoryId`. Optionally
 * recategorizes all past transactions with the same merchant_norm.
 * Returns the number of past transactions updated.
 */
export function learnAndApply(db: DbDriver, input: LearnInput): number {
  upsertLearnedRule(db, input.merchantNorm, input.categoryId);
  if (input.bulkPast) {
    return bulkAssignCategoryByMerchant(db, input.merchantNorm, input.categoryId);
  }
  return 0;
}
