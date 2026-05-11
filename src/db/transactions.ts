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
  opts: { fuzzyDedupe?: boolean; skipDedupe?: boolean } = {}
): InsertResult {
  // When skipDedupe is set, bypass all dedupe checks and use a unique key
  if (opts.skipDedupe) {
    const uniqueKey = sha256(`skip|${input.source}|${input.sourceRef ?? ''}|${Date.now()}|${Math.random()}`);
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
        uniqueKey, now, now,
      ]
    );
    return { status: 'inserted', id: r.lastInsertRowId };
  }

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
         AND date(datetime(occurred_at, '+5 hours', '+30 minutes'))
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

export function deleteTransaction(db: DbDriver, id: number): void {
  db.run(`DELETE FROM transactions WHERE id = ?`, [id]);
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

// ─── Reports helpers ─────────────────────────────────────────────────────────

export interface CategorySum {
  categoryId: number | null;
  categoryName: string;     // 'Misc' for null categoryId
  totalPaise: number;
  count: number;
}

export interface AccountSum {
  accountId: number;
  accountName: string;
  totalPaise: number;
  count: number;
}

export interface MonthlyTotal {
  monthIso: string;          // 'YYYY-MM' in IST
  totalPaise: number;
  count: number;
}

/**
 * Sum debits by category in [fromIso, toIso). Includes a synthetic
 * row with categoryId=null for uncategorized (Misc) transactions.
 * Returns rows sorted by totalPaise DESC.
 */
export function sumDebitsByCategory(db: DbDriver, fromIso: string, toIso: string): CategorySum[] {
  const rows = db.all<{ category_id: number | null; name: string; total: number; cnt: number }>(
    `SELECT t.category_id, COALESCE(c.name, 'Misc') as name, SUM(t.amount_paise) as total, COUNT(*) as cnt
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.direction = 'debit' AND t.occurred_at >= ? AND t.occurred_at < ?
     GROUP BY t.category_id
     ORDER BY total DESC`,
    [fromIso, toIso]
  );
  return rows.map(r => ({
    categoryId: r.category_id,
    categoryName: r.name,
    totalPaise: r.total,
    count: r.cnt,
  }));
}

/**
 * Sum debits by account in [fromIso, toIso). Sorted by totalPaise DESC.
 */
export function sumDebitsByAccount(db: DbDriver, fromIso: string, toIso: string): AccountSum[] {
  const rows = db.all<{ account_id: number; name: string; total: number; cnt: number }>(
    `SELECT t.account_id, a.name, SUM(t.amount_paise) as total, COUNT(*) as cnt
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE t.direction = 'debit' AND t.occurred_at >= ? AND t.occurred_at < ?
     GROUP BY t.account_id
     ORDER BY total DESC`,
    [fromIso, toIso]
  );
  return rows.map(r => ({
    accountId: r.account_id,
    accountName: r.name,
    totalPaise: r.total,
    count: r.cnt,
  }));
}

/**
 * Returns last `monthsBack` IST-month totals (debits only), oldest to newest.
 * Each row has monthIso='YYYY-MM' and totalPaise/count for that IST calendar month.
 */
export function monthlyDebitTotals(db: DbDriver, monthsBack: number, asOfIso?: string): MonthlyTotal[] {
  // Compute the reference date in IST
  const refMs = asOfIso ? new Date(asOfIso).getTime() : Date.now();
  const refIst = new Date(refMs + 5.5 * 60 * 60 * 1000);
  const refYear = refIst.getUTCFullYear();
  const refMonth = refIst.getUTCMonth(); // 0-based

  // Build the list of months we want (oldest to newest)
  const months: string[] = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    let year = refYear;
    let month = refMonth - i;
    while (month < 0) { month += 12; year -= 1; }
    const mm = String(month + 1).padStart(2, '0');
    months.push(`${year}-${mm}`);
  }

  // Query all matching months from DB
  const rows = db.all<{ month_iso: string; total: number; cnt: number }>(
    `SELECT substr(date(datetime(occurred_at, '+5 hours', '+30 minutes')), 1, 7) as month_iso,
            SUM(amount_paise) as total, COUNT(*) as cnt
     FROM transactions
     WHERE direction = 'debit'
     GROUP BY month_iso`,
    []
  );
  const dbMap = new Map<string, { total: number; cnt: number }>();
  for (const r of rows) dbMap.set(r.month_iso, { total: r.total, cnt: r.cnt });

  return months.map(m => {
    const d = dbMap.get(m);
    return { monthIso: m, totalPaise: d ? d.total : 0, count: d ? d.cnt : 0 };
  });
}
