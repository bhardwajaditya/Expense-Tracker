// src/sms/resolveAccount.ts
import type { DbDriver } from '../db/driver';
import type { AccountMatch } from './types';
import { findOrCreateAccount, type Account } from '../db/accounts';

export function resolveSmsAccount(db: DbDriver, match: AccountMatch): Account {
  const suggestedName = makeAccountName(match);
  return findOrCreateAccount(db, {
    bank: match.bank,
    kind: match.kind,
    last4: match.last4,
    suggestedName,
  });
}

function makeAccountName(m: AccountMatch): string {
  const bankShort = m.bank === 'HDFC' ? 'HDFC' : 'Axis';
  if (m.kind === 'upi') {
    return m.last4 ? `${bankShort} UPI ${m.last4}` : `${bankShort} UPI`;
  }
  // credit_card
  return `${bankShort} CC ${m.last4 ?? ''}`.trim();
}
