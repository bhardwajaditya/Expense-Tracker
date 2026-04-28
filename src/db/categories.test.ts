import { openDriver } from './driver';
import { runMigrations } from './migrations';
import { seedBuiltinCategories, listCategories, getCategoryByName, getMiscCategoryId } from './categories';
import type { DbDriver } from './driver';

let db: DbDriver;
beforeEach(() => { db = openDriver(); runMigrations(db); });
afterEach(() => { db.close(); });

test('seeds the 12 built-in categories', () => {
  seedBuiltinCategories(db);
  const cats = listCategories(db);
  const names = cats.map(c => c.name);
  expect(names).toEqual(expect.arrayContaining([
    'Food', 'Groceries', 'Transport', 'Shopping',
    'Bills & Utilities', 'Entertainment', 'Health', 'Travel',
    'Rent', 'Salary', 'Transfers', 'Misc',
  ]));
  expect(cats.every(c => c.is_builtin)).toBe(true);
});

test('seeding is idempotent', () => {
  seedBuiltinCategories(db);
  seedBuiltinCategories(db);
  expect(listCategories(db)).toHaveLength(12);
});

test('getMiscCategoryId returns the Misc id', () => {
  seedBuiltinCategories(db);
  const id = getMiscCategoryId(db);
  const misc = getCategoryByName(db, 'Misc');
  expect(id).toBe(misc!.id);
});
