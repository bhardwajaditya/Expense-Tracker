import { openDriver } from './driver';
import type { DbDriver } from './driver';
import { runMigrations } from './migrations';

let _db: DbDriver | null = null;

export function getDb(): DbDriver {
  if (!_db) {
    _db = openDriver();
    runMigrations(_db);
  }
  return _db;
}

// Test-only: drop the singleton so each test can start fresh.
export function _resetDbForTests(): void {
  if (_db) _db.close();
  _db = null;
}
