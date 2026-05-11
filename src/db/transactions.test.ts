import { openDriver } from './driver';
import { runMigrations } from './migrations';
import { findOrCreateAccount } from './accounts';
import { seedBuiltinCategories, getMiscCategoryId, getCategoryByName } from './categories';
import {
  makeDedupeKey, insertTransaction, listTransactions,
  updateTransactionCategory, getTransaction, deleteTransaction,
  sumDebitsByCategory, sumDebitsByAccount, monthlyDebitTotals,
} from './transactions';
import type { DbDriver } from './driver';

let db: DbDriver;
let accountId: number;
beforeEach(() => {
  db = openDriver();
  runMigrations(db);
  seedBuiltinCategories(db);
  accountId = findOrCreateAccount(db, {
    bank: 'HDFC', kind: 'upi', last4: null, suggestedName: 'HDFC UPI'
  }).id;
});
afterEach(() => { db.close(); });

test('makeDedupeKey is deterministic', () => {
  const a = makeDedupeKey({ accountId: 1, occurredAt: '2026-04-26T20:00:00.000Z', amountPaise: 45000, direction: 'debit' });
  const b = makeDedupeKey({ accountId: 1, occurredAt: '2026-04-26T20:00:00.000Z', amountPaise: 45000, direction: 'debit' });
  expect(a).toBe(b);
});

test('different IST day = different key', () => {
  // 19:00 UTC = 00:30 IST next day vs 18:00 UTC = 23:30 IST same day
  const a = makeDedupeKey({ accountId: 1, occurredAt: '2026-04-26T18:00:00.000Z', amountPaise: 45000, direction: 'debit' });
  const b = makeDedupeKey({ accountId: 1, occurredAt: '2026-04-26T20:00:00.000Z', amountPaise: 45000, direction: 'debit' });
  expect(a).not.toBe(b);
});

test('insertTransaction inserts new', () => {
  const r = insertTransaction(db, {
    occurredAt: '2026-04-26T10:00:00.000Z',
    amountPaise: 45000, direction: 'debit', accountId,
    categoryId: null, merchantRaw: 'ZOMATO', merchantNorm: 'zomato',
    source: 'sms', sourceRef: 'sms-1',
  });
  expect(r.status).toBe('inserted');
  expect(r.id).toBeGreaterThan(0);
});

test('insertTransaction returns duplicate on exact match', () => {
  const txn = {
    occurredAt: '2026-04-26T10:00:00.000Z',
    amountPaise: 45000, direction: 'debit' as const, accountId,
    categoryId: null, merchantRaw: 'ZOMATO', merchantNorm: 'zomato',
    source: 'sms' as const, sourceRef: 'sms-1',
  };
  const a = insertTransaction(db, txn);
  const b = insertTransaction(db, txn);
  expect(b.status).toBe('duplicate');
  expect(b.id).toBe(a.id);
});

test('insertTransaction with fuzzy=true matches ±1 day same amount/account', () => {
  insertTransaction(db, {
    occurredAt: '2026-04-26T10:00:00.000Z',
    amountPaise: 45000, direction: 'debit', accountId,
    categoryId: null, merchantRaw: 'ZOMATO', merchantNorm: 'zomato',
    source: 'sms', sourceRef: 'sms-1',
  });
  const r = insertTransaction(db, {
    occurredAt: '2026-04-27T10:00:00.000Z',
    amountPaise: 45000, direction: 'debit', accountId,
    categoryId: null, merchantRaw: 'ZOMATO', merchantNorm: 'zomato',
    source: 'import:hdfc', sourceRef: 'imp-1',
  }, { fuzzyDedupe: true });
  expect(r.status).toBe('duplicate');
});

test('listTransactions returns newest first', () => {
  insertTransaction(db, { occurredAt: '2026-04-25T10:00:00.000Z', amountPaise: 100, direction: 'debit', accountId, categoryId: null, merchantRaw: 'A', merchantNorm: 'a', source: 'sms', sourceRef: 'a' });
  insertTransaction(db, { occurredAt: '2026-04-26T10:00:00.000Z', amountPaise: 200, direction: 'debit', accountId, categoryId: null, merchantRaw: 'B', merchantNorm: 'b', source: 'sms', sourceRef: 'b' });
  const list = listTransactions(db, {});
  expect(list[0].merchant_raw).toBe('B');
  expect(list[1].merchant_raw).toBe('A');
});

test('updateTransactionCategory persists', () => {
  const ins = insertTransaction(db, {
    occurredAt: '2026-04-26T10:00:00.000Z',
    amountPaise: 45000, direction: 'debit', accountId,
    categoryId: null, merchantRaw: 'ZOMATO', merchantNorm: 'zomato',
    source: 'sms', sourceRef: 'sms-1',
  });
  const miscId = getMiscCategoryId(db);
  updateTransactionCategory(db, ins.id, miscId);
  const t = getTransaction(db, ins.id);
  expect(t!.category_id).toBe(miscId);
});

test('insertTransaction with skipDedupe always inserts, even for identical input', () => {
  const input = {
    occurredAt: '2026-05-11T10:00:00.000Z', amountPaise: 100, direction: 'debit' as const,
    accountId, categoryId: null, merchantRaw: 'manual', merchantNorm: 'manual',
    source: 'manual' as const, sourceRef: 'manual-1',
  };
  const a = insertTransaction(db, input, { skipDedupe: true });
  const b = insertTransaction(db, { ...input, sourceRef: 'manual-2' }, { skipDedupe: true });
  expect(a.status).toBe('inserted');
  expect(b.status).toBe('inserted');
  expect(a.id).not.toBe(b.id);
});

test('deleteTransaction removes the row', () => {
  const ins = insertTransaction(db, {
    occurredAt: '2026-04-26T10:00:00.000Z', amountPaise: 100, direction: 'debit',
    accountId, categoryId: null, merchantRaw: 'X', merchantNorm: 'x',
    source: 'sms', sourceRef: '1',
  });
  expect(getTransaction(db, ins.id)).not.toBeNull();
  deleteTransaction(db, ins.id);
  expect(getTransaction(db, ins.id)).toBeNull();
});

test('fuzzy dedupe matches across IST day boundary correctly', () => {
  // Stored at 2026-04-26T18:30:00Z = IST 2026-04-27 00:00 (IST day = 2026-04-27).
  // With buggy SQL (substr date): stored "date" = UTC 2026-04-26.
  // Incoming on IST 2026-04-28. ±1 IST window = [2026-04-27, 2026-04-29].
  // Buggy: stored UTC date 2026-04-26 NOT in [2026-04-27, 2026-04-29] → misses → WRONG.
  // Fixed: stored IST date 2026-04-27 IS in [2026-04-27, 2026-04-29] → matches → CORRECT.
  insertTransaction(db, {
    occurredAt: '2026-04-26T18:30:00.000Z',
    amountPaise: 12345, direction: 'debit', accountId,
    categoryId: null, merchantRaw: 'X', merchantNorm: 'x',
    source: 'sms', sourceRef: 'a',
  });
  const r = insertTransaction(db, {
    occurredAt: '2026-04-28T06:30:00.000Z',  // IST 12:00 of 2026-04-28
    amountPaise: 12345, direction: 'debit', accountId,
    categoryId: null, merchantRaw: 'X', merchantNorm: 'x',
    source: 'import:hdfc', sourceRef: 'b',
  }, { fuzzyDedupe: true });
  expect(r.status).toBe('duplicate');
});

// ─── sumDebitsByCategory ─────────────────────────────────────────────────────

test('sumDebitsByCategory: empty DB returns []', () => {
  const result = sumDebitsByCategory(db, '2026-01-01T00:00:00.000Z', '2026-12-31T00:00:00.000Z');
  expect(result).toEqual([]);
});

test('sumDebitsByCategory: credits not counted', () => {
  insertTransaction(db, { occurredAt: '2026-04-10T10:00:00.000Z', amountPaise: 50000, direction: 'credit', accountId, categoryId: null, merchantRaw: 'SALARY', merchantNorm: 'salary', source: 'sms', sourceRef: 'c1' });
  const result = sumDebitsByCategory(db, '2026-04-01T00:00:00.000Z', '2026-05-01T00:00:00.000Z');
  expect(result).toEqual([]);
});

test('sumDebitsByCategory: uncategorized rolled to Misc', () => {
  insertTransaction(db, { occurredAt: '2026-04-10T10:00:00.000Z', amountPaise: 30000, direction: 'debit', accountId, categoryId: null, merchantRaw: 'UNKNOWN', merchantNorm: 'unknown', source: 'sms', sourceRef: 'd1' });
  const result = sumDebitsByCategory(db, '2026-04-01T00:00:00.000Z', '2026-05-01T00:00:00.000Z');
  expect(result).toHaveLength(1);
  expect(result[0].categoryId).toBeNull();
  expect(result[0].categoryName).toBe('Misc');
  expect(result[0].totalPaise).toBe(30000);
});

test('sumDebitsByCategory: sorted DESC by total, date filter works', () => {
  const food = getCategoryByName(db, 'Food')!;
  const transport = getCategoryByName(db, 'Transport')!;
  insertTransaction(db, { occurredAt: '2026-04-05T10:00:00.000Z', amountPaise: 10000, direction: 'debit', accountId, categoryId: food.id, merchantRaw: 'SWIGGY', merchantNorm: 'swiggy', source: 'sms', sourceRef: 'f1' });
  insertTransaction(db, { occurredAt: '2026-04-06T10:00:00.000Z', amountPaise: 5000, direction: 'debit', accountId, categoryId: food.id, merchantRaw: 'ZOMATO', merchantNorm: 'zomato', source: 'sms', sourceRef: 'f2' });
  insertTransaction(db, { occurredAt: '2026-04-07T10:00:00.000Z', amountPaise: 20000, direction: 'debit', accountId, categoryId: transport.id, merchantRaw: 'UBER', merchantNorm: 'uber', source: 'sms', sourceRef: 't1' });
  // Out-of-range: should not be counted
  insertTransaction(db, { occurredAt: '2026-03-01T10:00:00.000Z', amountPaise: 99999, direction: 'debit', accountId, categoryId: food.id, merchantRaw: 'OLD', merchantNorm: 'old', source: 'sms', sourceRef: 'old1' });
  const result = sumDebitsByCategory(db, '2026-04-01T00:00:00.000Z', '2026-05-01T00:00:00.000Z');
  expect(result[0].categoryName).toBe('Transport');
  expect(result[0].totalPaise).toBe(20000);
  expect(result[1].categoryName).toBe('Food');
  expect(result[1].totalPaise).toBe(15000);
  expect(result[1].count).toBe(2);
});

// ─── sumDebitsByAccount ───────────────────────────────────────────────────────

test('sumDebitsByAccount: empty DB returns []', () => {
  const result = sumDebitsByAccount(db, '2026-01-01T00:00:00.000Z', '2026-12-31T00:00:00.000Z');
  expect(result).toEqual([]);
});

test('sumDebitsByAccount: credits not counted, sorted DESC', () => {
  const acc2 = findOrCreateAccount(db, { bank: 'AXIS', kind: 'credit_card', last4: '1234', suggestedName: 'AXIS CC' }).id;
  insertTransaction(db, { occurredAt: '2026-04-05T10:00:00.000Z', amountPaise: 5000, direction: 'debit', accountId, categoryId: null, merchantRaw: 'A', merchantNorm: 'a', source: 'sms', sourceRef: 'a1' });
  insertTransaction(db, { occurredAt: '2026-04-06T10:00:00.000Z', amountPaise: 15000, direction: 'debit', accountId: acc2, categoryId: null, merchantRaw: 'B', merchantNorm: 'b', source: 'sms', sourceRef: 'b1' });
  insertTransaction(db, { occurredAt: '2026-04-07T10:00:00.000Z', amountPaise: 99999, direction: 'credit', accountId, categoryId: null, merchantRaw: 'SAL', merchantNorm: 'sal', source: 'sms', sourceRef: 'sal1' });
  const result = sumDebitsByAccount(db, '2026-04-01T00:00:00.000Z', '2026-05-01T00:00:00.000Z');
  expect(result).toHaveLength(2);
  expect(result[0].accountName).toBe('AXIS CC');
  expect(result[0].totalPaise).toBe(15000);
  expect(result[1].accountName).toBe('HDFC UPI');
  expect(result[1].totalPaise).toBe(5000);
});

// ─── monthlyDebitTotals ───────────────────────────────────────────────────────

test('monthlyDebitTotals: returns N rows even with empty DB', () => {
  const result = monthlyDebitTotals(db, 6, '2026-04-23T00:00:00.000Z');
  expect(result).toHaveLength(6);
  expect(result.every(r => r.totalPaise === 0 && r.count === 0)).toBe(true);
  // oldest first
  expect(result[0].monthIso).toBe('2025-11');
  expect(result[5].monthIso).toBe('2026-04');
});

test('monthlyDebitTotals: correct IST-month bucketing, credits excluded', () => {
  // 2026-03-31T20:00:00Z = IST 2026-04-01 01:30 → April
  insertTransaction(db, { occurredAt: '2026-03-31T20:00:00.000Z', amountPaise: 12000, direction: 'debit', accountId, categoryId: null, merchantRaw: 'A', merchantNorm: 'a', source: 'sms', sourceRef: 'a1' });
  // 2026-04-10T10:00:00Z → April
  insertTransaction(db, { occurredAt: '2026-04-10T10:00:00.000Z', amountPaise: 8000, direction: 'debit', accountId, categoryId: null, merchantRaw: 'B', merchantNorm: 'b', source: 'sms', sourceRef: 'b1' });
  // credit — should be excluded
  insertTransaction(db, { occurredAt: '2026-04-15T10:00:00.000Z', amountPaise: 50000, direction: 'credit', accountId, categoryId: null, merchantRaw: 'SAL', merchantNorm: 'sal', source: 'sms', sourceRef: 'sal1' });
  // 2026-03-10T10:00:00Z → March
  insertTransaction(db, { occurredAt: '2026-03-10T10:00:00.000Z', amountPaise: 3000, direction: 'debit', accountId, categoryId: null, merchantRaw: 'C', merchantNorm: 'c', source: 'sms', sourceRef: 'c1' });

  const result = monthlyDebitTotals(db, 6, '2026-04-23T00:00:00.000Z');
  const aprRow = result.find(r => r.monthIso === '2026-04')!;
  const marRow = result.find(r => r.monthIso === '2026-03')!;
  expect(aprRow.totalPaise).toBe(20000);
  expect(aprRow.count).toBe(2);
  expect(marRow.totalPaise).toBe(3000);
  expect(marRow.count).toBe(1);
});
