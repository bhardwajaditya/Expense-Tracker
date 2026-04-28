// src/sms/parse.ts
import type { SmsRow, ParsedTxn, Parser } from './types';
import type { Bank } from './senders';
import { matchSender } from './senders';

const REGISTRY: Record<Bank, Parser[]> = { HDFC: [], AXIS: [] };

export function registerParser(bank: Bank, parser: Parser): void {
  REGISTRY[bank].push(parser);
}

export function _resetParsers(): void {
  REGISTRY.HDFC = [];
  REGISTRY.AXIS = [];
}

export function parseSms(sms: SmsRow): ParsedTxn | null {
  const bank = matchSender(sms.sender);
  if (!bank) return null;
  for (const p of REGISTRY[bank]) {
    const out = p(sms.body, sms.receivedAt);
    if (out) return out;
  }
  return null;
}
