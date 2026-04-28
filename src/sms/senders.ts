// src/sms/senders.ts
import type { Bank } from './types';
export type { Bank };

export function matchSender(rawSender: string): Bank | null {
  const s = rawSender.toUpperCase();
  if (s.includes('HDFC')) return 'HDFC';
  if (s.includes('AXIS')) return 'AXIS';
  return null;
}
