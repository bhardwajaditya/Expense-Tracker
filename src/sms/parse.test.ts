// src/sms/parse.test.ts
import { parseSms, registerParser, _resetParsers } from './parse';
import type { Parser } from './types';

afterEach(() => _resetParsers());

test('returns null when sender does not match any bank', () => {
  expect(parseSms({ sender: 'PROMO', body: 'win!', receivedAt: '2026-04-26T10:00:00.000Z' })).toBeNull();
});

test('routes HDFC sender through registered HDFC parsers in order', () => {
  const upi: Parser = (body) => body.startsWith('Sent') ? {
    occurredAt: '2026-04-26T00:00:00.000Z', amountPaise: 45000, direction: 'debit',
    accountMatch: { bank: 'HDFC', kind: 'upi', last4: null }, merchantRaw: 'X',
  } : null;
  const cc: Parser = (body) => body.startsWith('Spent') ? {
    occurredAt: '2026-04-26T00:00:00.000Z', amountPaise: 1000, direction: 'debit',
    accountMatch: { bank: 'HDFC', kind: 'credit_card', last4: '1234' }, merchantRaw: 'Y',
  } : null;

  registerParser('HDFC', upi);
  registerParser('HDFC', cc);

  expect(parseSms({ sender: 'HDFCBK', body: 'Sent Rs.450 ...', receivedAt: '2026-04-26T10:00:00.000Z' })?.accountMatch.kind).toBe('upi');
  expect(parseSms({ sender: 'HDFCBK', body: 'Spent Rs.10 ...', receivedAt: '2026-04-26T10:00:00.000Z' })?.accountMatch.kind).toBe('credit_card');
  expect(parseSms({ sender: 'HDFCBK', body: 'unrelated', receivedAt: '2026-04-26T10:00:00.000Z' })).toBeNull();
});
