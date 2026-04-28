// src/categorize/learn.test.ts
import { openDriver } from '../db/driver';
import { runMigrations } from '../db/migrations';
import { seedBuiltinCategories, getCategoryByName, getMiscCategoryId } from '../db/categories';
import { findOrCreateAccount } from '../db/accounts';
import { insertTransaction, getTransaction } from '../db/transactions';
import { learnAndApply } from './learn';
import type { DbDriver } from '../db/driver';

let db: DbDriver;
let accountId: number;
beforeEach(() => {
  db = openDriver();
  runMigrations(db);
  seedBuiltinCategories(db);
  accountId = findOrCreateAccount(db, { bank: 'HDFC', kind: 'upi', last4: null, suggestedName: 'HDFC UPI' }).id;
});
afterEach(() => { db.close(); });

test('learnAndApply writes rule and bulk-recategorizes when bulkPast=true', () => {
  const food = getCategoryByName(db, 'Food')!;
  // Two past txns to the same merchant, currently uncategorized
  const t1 = insertTransaction(db, {
    occurredAt: '2026-04-25T10:00:00.000Z', amountPaise: 100, direction: 'debit',
    accountId, categoryId: null, merchantRaw: 'NEWVEND', merchantNorm: 'newvend',
    source: 'sms', sourceRef: '1',
  }).id;
  const t2 = insertTransaction(db, {
    occurredAt: '2026-04-26T10:00:00.000Z', amountPaise: 200, direction: 'debit',
    accountId, categoryId: null, merchantRaw: 'NEWVEND', merchantNorm: 'newvend',
    source: 'sms', sourceRef: '2',
  }).id;

  const updated = learnAndApply(db, { merchantNorm: 'newvend', categoryId: food.id, bulkPast: true });
  expect(updated).toBe(2);
  expect(getTransaction(db, t1)?.category_id).toBe(food.id);
  expect(getTransaction(db, t2)?.category_id).toBe(food.id);
});

test('learnAndApply with bulkPast=false leaves past untouched', () => {
  const food = getCategoryByName(db, 'Food')!;
  const t1 = insertTransaction(db, {
    occurredAt: '2026-04-25T10:00:00.000Z', amountPaise: 100, direction: 'debit',
    accountId, categoryId: null, merchantRaw: 'NEWVEND', merchantNorm: 'newvend',
    source: 'sms', sourceRef: '1',
  }).id;
  const updated = learnAndApply(db, { merchantNorm: 'newvend', categoryId: food.id, bulkPast: false });
  expect(updated).toBe(0);
  expect(getTransaction(db, t1)?.category_id).toBeNull();
});
