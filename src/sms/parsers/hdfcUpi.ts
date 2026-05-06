// src/sms/parsers/hdfcUpi.ts
import type { Parser } from '../types';
import { parseAmountString } from '../../utils/money';
import { parseSmsDate, combineBodyDateWithReceivedAtTime } from '../../utils/date';

const DEBIT = /Sent\s+(Rs\.?[\d,]+(?:\.\d+)?)\s+From\s+HDFC\s+Bank\s+A\/C\s+\*?(\d{4})\s+To\s+(.+?)\s+On\s+(\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})/i;
const CREDIT = /Received\s+(Rs\.?[\d,]+(?:\.\d+)?)\s+in\s+HDFC\s+Bank\s+A\/C\s+\*?(\d{4})\s+from\s+(.+?)\s+on\s+(\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})/i;
const CREDIT_ALERT = /Rs\.?([\d,]+(?:\.\d+)?)\s+credited\s+to\s+HDFC\s+Bank\s+A\/c\s+XX(\d{4})\s+on\s+(\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})\s+from\s+VPA\s+(\S+)/i;

export const hdfcUpi: Parser = (body, receivedAt) => {
  // Try DEBIT
  let m = body.match(DEBIT);
  if (m) {
    const amountPaise = parseAmountString(m[1]);
    if (amountPaise === null) return null;
    const dateOnly = parseSmsDate(m[4]);
    if (!dateOnly) return null;
    const occurredAt = combineBodyDateWithReceivedAtTime(dateOnly, receivedAt);
    return {
      occurredAt,
      amountPaise,
      direction: 'debit',
      accountMatch: { bank: 'HDFC', kind: 'upi', last4: m[2] },
      merchantRaw: m[3].trim(),
    };
  }

  // Try legacy CREDIT ("Received ... in HDFC Bank A/C")
  m = body.match(CREDIT);
  if (m) {
    const amountPaise = parseAmountString(m[1]);
    if (amountPaise === null) return null;
    const dateOnly = parseSmsDate(m[4]);
    if (!dateOnly) return null;
    const occurredAt = combineBodyDateWithReceivedAtTime(dateOnly, receivedAt);
    return {
      occurredAt,
      amountPaise,
      direction: 'credit',
      accountMatch: { bank: 'HDFC', kind: 'upi', last4: m[2] },
      merchantRaw: m[3].trim(),
    };
  }

  // Try real CREDIT_ALERT format ("Credit Alert! Rs.X credited to HDFC Bank A/c XXnnnn on DATE from VPA ...")
  m = body.match(CREDIT_ALERT);
  if (m) {
    const amountPaise = parseAmountString(m[1]);
    if (amountPaise === null) return null;
    const dateOnly = parseSmsDate(m[3]);
    if (!dateOnly) return null;
    const occurredAt = combineBodyDateWithReceivedAtTime(dateOnly, receivedAt);
    return {
      occurredAt,
      amountPaise,
      direction: 'credit',
      accountMatch: { bank: 'HDFC', kind: 'upi', last4: m[2] },
      merchantRaw: m[4].trim(),
    };
  }

  return null;
};
