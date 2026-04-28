// src/sms/parsers/hdfcUpi.ts
import type { Parser } from '../types';
import { parseAmountString } from '../../utils/money';
import { parseSmsDate } from '../../utils/date';

const DEBIT = /Sent\s+(Rs\.?[\d,]+(?:\.\d+)?)\s+From\s+HDFC\s+Bank\s+A\/C\s+\*?(\d{4})\s+To\s+(.+?)\s+On\s+(\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})/i;
const CREDIT = /Received\s+(Rs\.?[\d,]+(?:\.\d+)?)\s+in\s+HDFC\s+Bank\s+A\/C\s+\*?(\d{4})\s+from\s+(.+?)\s+on\s+(\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})/i;

export const hdfcUpi: Parser = (body, _receivedAt) => {
  let direction: 'debit' | 'credit';
  let m = body.match(DEBIT);
  if (m) {
    direction = 'debit';
  } else {
    m = body.match(CREDIT);
    if (!m) return null;
    direction = 'credit';
  }
  const amountPaise = parseAmountString(m[1]);
  if (amountPaise === null) return null;
  const occurredAt = parseSmsDate(m[4]);
  if (!occurredAt) return null;
  return {
    occurredAt,
    amountPaise,
    direction,
    accountMatch: { bank: 'HDFC', kind: 'upi', last4: m[2] },
    merchantRaw: m[3].trim(),
  };
};
