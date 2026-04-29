// src/sms/parsers/hdfcCc.ts
import type { Parser } from '../types';
import { parseAmountString } from '../../utils/money';
import { parseSmsDate } from '../../utils/date';

const DEBIT = /Spent\s+(Rs\.?[\d,]+(?:\.\d+)?)\s+On\s+HDFC\s+Bank\s+Card\s+(\d{4})\s+At\s+(.+?)\s+On\s+(\d{4}-\d{2}-\d{2}|\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})/i;

export const hdfcCc: Parser = (body, _receivedAt) => {
  const m = body.match(DEBIT);
  if (!m) return null;
  const amountPaise = parseAmountString(m[1]);
  if (amountPaise === null) return null;
  const occurredAt = parseSmsDate(m[4]);
  if (!occurredAt) return null;
  return {
    occurredAt,
    amountPaise,
    direction: 'debit',
    accountMatch: { bank: 'HDFC', kind: 'credit_card', last4: m[2] },
    merchantRaw: m[3].trim(),
  };
};
