import type { DbDriver } from './driver';

export interface Category {
  id: number;
  name: string;
  icon: string | null;
  color: string | null;
  is_builtin: boolean;
}

export const BUILTIN_CATEGORIES = [
  'Food', 'Groceries', 'Transport', 'Shopping',
  'Bills & Utilities', 'Entertainment', 'Health', 'Travel',
  'Rent', 'Salary', 'Transfers', 'Misc',
] as const;

function rowToCategory(r: any): Category {
  return { id: r.id, name: r.name, icon: r.icon, color: r.color, is_builtin: !!r.is_builtin };
}

export function seedBuiltinCategories(db: DbDriver): void {
  for (const name of BUILTIN_CATEGORIES) {
    db.run(
      `INSERT OR IGNORE INTO categories (name, is_builtin) VALUES (?, 1)`,
      [name]
    );
  }
}

export function listCategories(db: DbDriver): Category[] {
  const rows = db.all<any>(`SELECT * FROM categories ORDER BY name`);
  return rows.map(rowToCategory);
}

export function getCategoryByName(db: DbDriver, name: string): Category | null {
  const row = db.get<any>(`SELECT * FROM categories WHERE name = ?`, [name]);
  return row ? rowToCategory(row) : null;
}

export function getMiscCategoryId(db: DbDriver): number {
  const c = getCategoryByName(db, 'Misc');
  if (!c) throw new Error('Misc category not seeded — call seedBuiltinCategories first');
  return c.id;
}
