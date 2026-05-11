import { openDriver } from './driver';
import { runMigrations } from './migrations';
import { findOrCreateAccount, listAccounts, ensureCashAccount } from './accounts';
import type { DbDriver } from './driver';

let db: DbDriver;
beforeEach(() => { db = openDriver(); runMigrations(db); });
afterEach(() => { db.close(); });

test('creates a new account', () => {
  const a = findOrCreateAccount(db, { bank: 'HDFC', kind: 'upi', last4: null, suggestedName: 'HDFC UPI' });
  expect(a.id).toBeGreaterThan(0);
  expect(a.name).toBe('HDFC UPI');
});

test('returns existing account for same (bank, kind, last4)', () => {
  const a = findOrCreateAccount(db, { bank: 'HDFC', kind: 'credit_card', last4: '1234', suggestedName: 'HDFC CC 1234' });
  const b = findOrCreateAccount(db, { bank: 'HDFC', kind: 'credit_card', last4: '1234', suggestedName: 'should-not-be-used' });
  expect(b.id).toBe(a.id);
  expect(b.name).toBe('HDFC CC 1234'); // first name wins
});

test('different last4 = different account', () => {
  const a = findOrCreateAccount(db, { bank: 'HDFC', kind: 'credit_card', last4: '1234', suggestedName: 'HDFC CC 1234' });
  const b = findOrCreateAccount(db, { bank: 'HDFC', kind: 'credit_card', last4: '5678', suggestedName: 'HDFC CC 5678' });
  expect(b.id).not.toBe(a.id);
});

test('listAccounts returns active accounts', () => {
  findOrCreateAccount(db, { bank: 'HDFC', kind: 'upi', last4: null, suggestedName: 'HDFC UPI' });
  findOrCreateAccount(db, { bank: 'AXIS', kind: 'credit_card', last4: '5678', suggestedName: 'Axis CC 5678' });
  const all = listAccounts(db);
  expect(all).toHaveLength(2);
});

test('ensureCashAccount creates "Cash" account, idempotent', () => {
  const a = ensureCashAccount(db);
  expect(a.name).toBe('Cash');
  expect(a.kind).toBe('cash');
  const b = ensureCashAccount(db);
  expect(b.id).toBe(a.id);
});
