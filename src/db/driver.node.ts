import Database from 'better-sqlite3';
import type { DbDriver, SqlParam } from './driver';

export function openDriver(_path?: string): DbDriver {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  return {
    exec: (sql) => { db.exec(sql); },
    run: (sql, params = []) => {
      const info = db.prepare(sql).run(...params);
      return { lastInsertRowId: Number(info.lastInsertRowid), changes: info.changes };
    },
    all: (sql, params = []) => db.prepare(sql).all(...params) as any,
    get: (sql, params = []) => db.prepare(sql).get(...params) as any,
    close: () => db.close(),
  };
}
