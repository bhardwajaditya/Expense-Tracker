// src/sms/resolveAccount.test.ts
import { openDriver } from '../db/driver';
import { runMigrations } from '../db/migrations';
import { resolveSmsAccount } from './resolveAccount';
import type { DbDriver } from '../db/driver';

let db: DbDriver;
beforeEach(() => { db = openDriver(); runMigrations(db); });
afterEach(() => { db.close(); });

test('creates HDFC UPI account on first sight', () => {
  const a = resolveSmsAccount(db, { bank: 'HDFC', kind: 'upi', last4: '1234' });
  expect(a.name).toBe('HDFC UPI 1234');
});

test('reuses existing for same last4', () => {
  const a = resolveSmsAccount(db, { bank: 'HDFC', kind: 'credit_card', last4: '1234' });
  const b = resolveSmsAccount(db, { bank: 'HDFC', kind: 'credit_card', last4: '1234' });
  expect(b.id).toBe(a.id);
});

test('different name format for credit card', () => {
  const a = resolveSmsAccount(db, { bank: 'AXIS', kind: 'credit_card', last4: '5678' });
  expect(a.name).toBe('Axis CC 5678');
});
