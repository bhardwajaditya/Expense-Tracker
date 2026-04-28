import type { DbDriver } from './driver';
import { MIGRATIONS } from './schema';

export function getCurrentVersion(db: DbDriver): number {
  // The schema_version table itself is part of the v1 migration. If it
  // doesn't exist yet, we're at version 0.
  const tableExists = db.get<{ n: number }>(
    `SELECT count(*) as n FROM sqlite_master WHERE type='table' AND name='schema_version'`
  );
  if (!tableExists || tableExists.n === 0) return 0;
  const row = db.get<{ version: number }>(
    `SELECT version FROM schema_version ORDER BY version DESC LIMIT 1`
  );
  return row?.version ?? 0;
}

export function runMigrations(db: DbDriver): void {
  const current = getCurrentVersion(db);
  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    for (const stmt of m.statements) {
      db.exec(stmt);
    }
    db.run(`INSERT INTO schema_version (version) VALUES (?)`, [m.version]);
  }
}
