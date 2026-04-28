import { openDriver } from './driver';
import { runMigrations } from './migrations';
import { seedBuiltinCategories, getCategoryByName } from './categories';
import { upsertLearnedRule, getRuleForMerchant, listLearnedRules } from './merchantRules';
import type { DbDriver } from './driver';

let db: DbDriver;
beforeEach(() => {
  db = openDriver();
  runMigrations(db);
  seedBuiltinCategories(db);
});
afterEach(() => { db.close(); });

test('upsertLearnedRule creates new', () => {
  const food = getCategoryByName(db, 'Food')!;
  upsertLearnedRule(db, 'zomato', food.id);
  const r = getRuleForMerchant(db, 'zomato');
  expect(r?.category_id).toBe(food.id);
  expect(r?.source).toBe('learned');
});

test('upsertLearnedRule updates existing', () => {
  const food = getCategoryByName(db, 'Food')!;
  const groc = getCategoryByName(db, 'Groceries')!;
  upsertLearnedRule(db, 'bigbasket', food.id);
  upsertLearnedRule(db, 'bigbasket', groc.id);
  const r = getRuleForMerchant(db, 'bigbasket');
  expect(r?.category_id).toBe(groc.id);
});

test('listLearnedRules returns only learned', () => {
  const food = getCategoryByName(db, 'Food')!;
  upsertLearnedRule(db, 'zomato', food.id);
  expect(listLearnedRules(db)).toHaveLength(1);
});
