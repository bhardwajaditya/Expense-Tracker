import type { DbDriver } from './driver';
import { nowIso } from '../utils/date';

export type RuleSource = 'seed' | 'learned' | 'manual';

export interface MerchantRule {
  id: number;
  pattern: string;
  category_id: number;
  source: RuleSource;
  created_at: string;
}

export function upsertLearnedRule(db: DbDriver, merchantNorm: string, categoryId: number): void {
  db.run(
    `INSERT INTO merchant_rules (pattern, category_id, source, created_at)
     VALUES (?, ?, 'learned', ?)
     ON CONFLICT(pattern) DO UPDATE SET category_id = excluded.category_id, source = 'learned'`,
    [merchantNorm, categoryId, nowIso()]
  );
}

export function getRuleForMerchant(db: DbDriver, merchantNorm: string): MerchantRule | null {
  const r = db.get<MerchantRule>(`SELECT * FROM merchant_rules WHERE pattern = ?`, [merchantNorm]);
  return r ?? null;
}

export function listLearnedRules(db: DbDriver): MerchantRule[] {
  return db.all<MerchantRule>(`SELECT * FROM merchant_rules WHERE source = 'learned' ORDER BY pattern`);
}

export function deleteRule(db: DbDriver, id: number): void {
  db.run('DELETE FROM merchant_rules WHERE id = ?', [id]);
}
