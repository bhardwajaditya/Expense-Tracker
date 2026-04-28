// src/sms/types.ts
export interface SmsRow {
  sender: string;
  body: string;
  receivedAt: string;  // ISO UTC
}

export type Bank = 'HDFC' | 'AXIS';
export type AccountKindFromSms = 'upi' | 'credit_card';

export interface AccountMatch {
  bank: Bank;
  kind: AccountKindFromSms;
  last4: string | null;
}

export interface ParsedTxn {
  occurredAt: string;
  amountPaise: number;
  direction: 'debit' | 'credit';
  accountMatch: AccountMatch;
  merchantRaw: string;
}

export type Parser = (body: string, receivedAt: string) => ParsedTxn | null;
