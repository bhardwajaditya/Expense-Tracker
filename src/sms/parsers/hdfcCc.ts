// src/sms/parsers/hdfcCc.ts
import type { Parser } from '../types';
import { parseAmountString } from '../../utils/money';
import { parseSmsDate, parseIstDateTime, combineBodyDateWithReceivedAtTime } from '../../utils/date';

const DEBIT_WITH_TIME = /Spent\s+(Rs\.?[\d,]+(?:\.\d+)?)\s+On\s+HDFC\s+Bank\s+Card\s+(\d{4})\s+At\s+(.+?)\s+On\s+(\d{4}-\d{2}-\d{2}:\d{2}:\d{2}:\d{2})/i;
const DEBIT_DATE_ONLY = /Spent\s+(Rs\.?[\d,]+(?:\.\d+)?)\s+On\s+HDFC\s+Bank\s+Card\s+(\d{4})\s+At\s+(.+?)\s+On\s+(\d{4}-\d{2}-\d{2}|\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})/i;

export const hdfcCc: Parser = (body, receivedAt) => {
  // Try datetime form first
  let m = body.match(DEBIT_WITH_TIME);
  if (m) {
    const occurredAt = parseIstDateTime(m[4]);
    if (!occurredAt) return null;
    return makeResult(m, occurredAt);
  }
  // Fall back to date-only; use receivedAt for time
  m = body.match(DEBIT_DATE_ONLY);
  if (m) {
    const dateOnly = parseSmsDate(m[4]);
    if (!dateOnly) return null;
    const occurredAt = combineBodyDateWithReceivedAtTime(dateOnly, receivedAt);
    return makeResult(m, occurredAt);
  }
  return null;
};

function makeResult(m: RegExpMatchArray, occurredAt: string) {
  const amountPaise = parseAmountString(m[1]);
  if (amountPaise === null) return null;
  return {
    occurredAt,
    amountPaise,
    direction: 'debit' as const,
    accountMatch: { bank: 'HDFC' as const, kind: 'credit_card' as const, last4: m[2] },
    merchantRaw: m[3].trim(),
  };
}
