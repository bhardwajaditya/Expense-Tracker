import { openDriver } from './driver';
import { runMigrations, getCurrentVersion } from './migrations';

describe('runMigrations', () => {
  test('initializes schema from empty', () => {
    const db = openDriver();
    runMigrations(db);
    expect(getCurrentVersion(db)).toBe(1);
    const tables = db.all<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`
    );
    const names = tables.map(t => t.name);
    expect(names).toEqual(expect.arrayContaining([
      'accounts', 'categories', 'transactions', 'merchant_rules',
      'sms_inbox_queue', 'unparsed_sms', 'settings', 'schema_version',
    ]));
    db.close();
  });

  test('is idempotent', () => {
    const db = openDriver();
    runMigrations(db);
    runMigrations(db);
    expect(getCurrentVersion(db)).toBe(1);
    db.close();
  });
});
