// src/sms/parsers/axisCc.ts
import type { Parser } from '../types';
import { parseAmountString } from '../../utils/money';
import { parseIstDateTime } from '../../utils/date';

// Real Axis Bank CC debit format (multi-line):
//   Spent INR <amount>
//   Axis Bank Card no. XX<last4>
//   <DD-MM-YY> <HH:MM:SS> IST
//   <MERCHANT>
//   Avl Limit: INR <balance>
const REAL_DEBIT = /Spent\s+INR\s+([\d,]+(?:\.\d+)?)\s+Axis\s+Bank\s+Card\s+no\.?\s+XX(\d{4})\s+(\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4}\s+\d{1,2}:\d{2}:\d{2})\s+IST\s+(.+?)\s+Avl\s+Limit/i;

export const axisCc: Parser = (body, _receivedAt) => {
  const m = body.match(REAL_DEBIT);
  if (!m) return null;
  const amountPaise = parseAmountString(m[1]);
  if (amountPaise === null) return null;
  const occurredAt = parseIstDateTime(m[3]);
  if (!occurredAt) return null;
  return {
    occurredAt,
    amountPaise,
    direction: 'debit',
    accountMatch: { bank: 'AXIS', kind: 'credit_card', last4: m[2] },
    merchantRaw: m[4].trim(),
  };
};
