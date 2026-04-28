// src/sms/parsers/axisCc.ts
import type { Parser } from '../types';
import { parseAmountString } from '../../utils/money';
import { parseSmsDate } from '../../utils/date';

const DEBIT = /Axis\s+Bank\s+Credit\s+Card\s+no\.?\s+XX(\d{4})\s+for\s+(Rs\.?\s*[\d,]+(?:\.\d+)?)\s+at\s+(.+?)\s+on\s+(\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})/i;

export const axisCc: Parser = (body, _receivedAt) => {
  const m = body.match(DEBIT);
  if (!m) return null;
  const amountPaise = parseAmountString(m[2]);
  if (amountPaise === null) return null;
  const occurredAt = parseSmsDate(m[4]);
  if (!occurredAt) return null;
  return {
    occurredAt,
    amountPaise,
    direction: 'debit',
    accountMatch: { bank: 'AXIS', kind: 'credit_card', last4: m[1] },
    merchantRaw: m[3].trim(),
  };
};
