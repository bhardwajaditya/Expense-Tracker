// src/sms/backfill.test.ts
import { openDriver } from '../db/driver';
import { runMigrations } from '../db/migrations';
import { seedBuiltinCategories } from '../db/categories';
import { _resetParsers } from './parse';
import { registerAllParsers, _resetRegistered } from './registerParsers';
import { backfill } from './backfill';
import { listTransactions } from '../db/transactions';
import type { DbDriver } from '../db/driver';

let db: DbDriver;
beforeEach(() => {
  db = openDriver();
  runMigrations(db);
  seedBuiltinCategories(db);
  _resetParsers();
  _resetRegistered();
  registerAllParsers();
});
afterEach(() => { db.close(); });

test('parses + categorizes + inserts SMS feed', () => {
  const sms = [
    { sender: 'HDFCBK', body: 'Sent Rs.450.00 From HDFC Bank A/C *1234 To ZOMATO On 26-04-26 Ref 1', receivedAt: '2026-04-26T10:00:00.000Z' },
    { sender: 'HDFCBK', body: 'Spent Rs.1,250.00 On HDFC Bank Card 1234 At AMAZON On 26-04-26', receivedAt: '2026-04-26T11:00:00.000Z' },
    { sender: 'AxisBk', body: 'Spent INR 750\nAxis Bank Card no. XX5678\n26-04-26 12:00:00 IST\nSWIGGY\nAvl Limit: INR 50000.00\nNot you? SMS BLOCK 5678 to 919951860002', receivedAt: '2026-04-26T12:00:00.000Z' },
    { sender: 'PROMO', body: 'unrelated promo', receivedAt: '2026-04-26T13:00:00.000Z' },
    { sender: 'HDFCBK', body: 'Your HDFC balance is Rs.12345.67 as on 26-04-26', receivedAt: '2026-04-26T14:00:00.000Z' },
  ];

  const result = backfill(db, sms);
  expect(result.parsed).toBe(3);
  expect(result.unparsed).toBe(1);   // HDFC balance message
  expect(result.ignored).toBe(1);    // PROMO
  expect(result.duplicates).toBe(0);

  const txns = listTransactions(db, {});
  expect(txns).toHaveLength(3);
  // ZOMATO and SWIGGY should be auto-categorized to Food via seed
  const zomato = txns.find(t => t.merchant_raw === 'ZOMATO');
  expect(zomato?.category_id).not.toBeNull();
});

test('clamps future-dated SMS body to receivedAt', () => {
  // SMS body claims 29/12/26 (Dec 29) but arrived on 11/05/26 (May 11)
  const sms = [{
    sender: 'HDFCBK',
    body: 'Sent Rs.40.00\nFrom HDFC Bank A/C *1267\nTo AKASH\nOn 29/12/26\nRef 536368049933\nNot You?',
    receivedAt: '2026-05-11T08:00:00.000Z',
  }];
  const result = backfill(db, sms);
  expect(result.parsed).toBe(1);
  const [txn] = listTransactions(db, {});
  // occurredAt should be clamped to receivedAt (or close — combineBodyDateWithReceivedAtTime
  // would compose 2026-12-29 with receivedAt's time, but clamp catches it first)
  expect(new Date(txn.occurred_at).getTime()).toBeLessThanOrEqual(
    new Date('2026-05-11T08:00:00.000Z').getTime()
  );
});

test('is idempotent — re-running same SMS produces no duplicates', () => {
  const sms = [
    { sender: 'HDFCBK', body: 'Sent Rs.450.00 From HDFC Bank A/C *1234 To ZOMATO On 26-04-26 Ref 1', receivedAt: '2026-04-26T10:00:00.000Z' },
  ];
  backfill(db, sms);
  const second = backfill(db, sms);
  expect(second.duplicates).toBe(1);
  expect(second.parsed).toBe(0);  // parsed counts only successful inserts
  expect(listTransactions(db, {})).toHaveLength(1);
});
