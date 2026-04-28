// src/categorize/apply.test.ts
import { openDriver } from '../db/driver';
import { runMigrations } from '../db/migrations';
import { seedBuiltinCategories, getCategoryByName } from '../db/categories';
import { upsertLearnedRule } from '../db/merchantRules';
import { resolveCategory } from './apply';
import type { DbDriver } from '../db/driver';

let db: DbDriver;
beforeEach(() => {
  db = openDriver();
  runMigrations(db);
  seedBuiltinCategories(db);
});
afterEach(() => { db.close(); });

test('learned rule wins over seed', () => {
  const groc = getCategoryByName(db, 'Groceries')!;
  // 'zomato' would seed-match Food, but the user has tagged it Groceries
  upsertLearnedRule(db, 'zomato', groc.id);
  expect(resolveCategory(db, 'zomato')).toBe(groc.id);
});

test('seed rule used when no learned', () => {
  const food = getCategoryByName(db, 'Food')!;
  expect(resolveCategory(db, 'zomato')).toBe(food.id);
});

test('returns null for unmatched (caller treats as Misc)', () => {
  expect(resolveCategory(db, 'somerandomvendorxyz')).toBeNull();
});
