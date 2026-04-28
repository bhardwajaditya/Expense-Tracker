import { openDriver } from './driver';
import { runMigrations } from './migrations';
import { findOrCreateAccount } from './accounts';
import { seedBuiltinCategories, getMiscCategoryId } from './categories';
import {
  makeDedupeKey, insertTransaction, listTransactions,
  updateTransactionCategory, getTransaction,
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
