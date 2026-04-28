import * as SQLite from 'expo-sqlite';
import type { DbDriver, SqlParam } from './driver';

export function openDevice(path: string = 'expense-tracker.db'): DbDriver {
  const db = SQLite.openDatabaseSync(path);
  db.execSync('PRAGMA foreign_keys = ON');
  return {
    exec: (sql) => { db.execSync(sql); },
    run: (sql, params = []) => {
      const r = db.runSync(sql, ...(params as any[]));
      return { lastInsertRowId: r.lastInsertRowId, changes: r.changes };
    },
    all: <T = unknown>(sql: string, params: SqlParam[] = []) =>
      db.getAllSync<T>(sql, ...(params as any[])),
    get: <T = unknown>(sql: string, params: SqlParam[] = []) =>
      db.getFirstSync<T>(sql, ...(params as any[])) ?? undefined,
    close: () => { db.closeSync(); },
  };
}
