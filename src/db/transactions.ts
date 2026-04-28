import { sha256 } from 'js-sha256';
import type { DbDriver } from './driver';
import { istCalendarDay, nowIso } from '../utils/date';

export type Direction = 'debit' | 'credit';
export type Source = 'sms' | 'import:paytm' | 'import:hdfc' | 'import:axis' | 'import:csv' | 'manual';

export interface Transaction {
  id: number;
  occurred_at: string;
  amount_paise: number;
  direction: Direction;
  account_id: number;
  category_id: number | null;
  merchant_raw: string | null;
  merchant_norm: string | null;
  description: string | null;
  source: Source;
  source_ref: string | null;
  dedupe_key: string;
  created_at: string;
  updated_at: string;
}

export interface InsertInput {
  occurredAt: string;
  amountPaise: number;
  direction: Direction;
  accountId: number;
  categoryId: number | null;
  merchantRaw: string | null;
  merchantNorm: string | null;
  source: Source;
  sourceRef: string | null;
  description?: string | null;
}

export interface InsertResult {
  status: 'inserted' | 'duplicate';
  id: number;
}

export function makeDedupeKey(input: {
  accountId: number;
  occurredAt: string;
  amountPaise: number;
  direction: Direction;
}): string {
  const day = istCalendarDay(input.occurredAt);
  const raw = `${input.accountId}|${day}|${input.amountPaise}|${input.direction}`;
  return sha256(raw);
}

export function insertTransaction(
  db: DbDriver,
  input: InsertInput,
  opts: { fuzzyDedupe?: boolean } = {}
): InsertResult {
  const key = makeDedupeKey({
    accountId: input.accountId,
    occurredAt: input.occurredAt,
    amountPaise: input.amountPaise,
    direction: input.direction,
  });

  // Exact match (same IST day)
  const exact = db.get<{ id: number }>(
    `SELECT id FROM transactions WHERE dedupe_key = ?`, [key]
  );
  if (exact) return { status: 'duplicate', id: exact.id };

  // Fuzzy: ±1 IST day
  if (opts.fuzzyDedupe) {
    const day = istCalendarDay(input.occurredAt);
    const fuzzy = db.get<{ id: number }>(
      `SELECT id FROM transactions
       WHERE account_id = ? AND amount_paise = ? AND direction = ?
         AND date(substr(occurred_at, 1, 10), '+5 hours', '+30 minutes')
             BETWEEN date(?, '-1 day') AND date(?, '+1 day')
       LIMIT 1`,
      [input.accountId, input.amountPaise, input.direction, day, day]
    );
    if (fuzzy) return { status: 'duplicate', id: fuzzy.id };
  }

  const now = nowIso();
  const r = db.run(
    `INSERT INTO transactions
      (occurred_at, amount_paise, direction, account_id, category_id,
       merchant_raw, merchant_norm, description, source, source_ref,
       dedupe_key, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.occurredAt, input.amountPaise, input.direction, input.accountId, input.categoryId,
      input.merchantRaw, input.merchantNorm, input.description ?? null, input.source, input.sourceRef,
      key, now, now,
    ]
  );
  return { status: 'inserted', id: r.lastInsertRowId };
}

export interface ListFilter {
  fromIso?: string;
  toIso?: string;
  accountId?: number;
  categoryId?: number | null;  // null = uncategorized
  uncategorizedOnly?: boolean;
  limit?: number;
}

export function listTransactions(db: DbDriver, f: ListFilter): Transaction[] {
  const where: string[] = [];
  const params: any[] = [];
  if (f.fromIso) { where.push('occurred_at >= ?'); params.push(f.fromIso); }
  if (f.toIso) { where.push('occurred_at <= ?'); params.push(f.toIso); }
  if (f.accountId) { where.push('account_id = ?'); params.push(f.accountId); }
  if (f.uncategorizedOnly) { where.push('category_id IS NULL'); }
  else if (f.categoryId !== undefined) {
    if (f.categoryId === null) where.push('category_id IS NULL');
    else { where.push('category_id = ?'); params.push(f.categoryId); }
  }
  const sql = `SELECT * FROM transactions
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY occurred_at DESC, id DESC
    ${f.limit ? 'LIMIT ' + Math.floor(f.limit) : ''}`;
  return db.all<Transaction>(sql, params);
}

export function getTransaction(db: DbDriver, id: number): Transaction | null {
  const row = db.get<Transaction>(`SELECT * FROM transactions WHERE id = ?`, [id]);
  return row ?? null;
}

export function updateTransactionCategory(db: DbDriver, id: number, categoryId: number | null): void {
  db.run(
    `UPDATE transactions SET category_id = ?, updated_at = ? WHERE id = ?`,
    [categoryId, nowIso(), id]
  );
}

export function bulkAssignCategoryByMerchant(db: DbDriver, merchantNorm: string, categoryId: number): number {
  const r = db.run(
    `UPDATE transactions SET category_id = ?, updated_at = ?
     WHERE merchant_norm = ? AND (category_id IS NULL OR category_id != ?)`,
    [categoryId, nowIso(), merchantNorm, categoryId]
  );
  return r.changes;
}
