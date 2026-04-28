// src/sms/senders.ts
export type Bank = 'HDFC' | 'AXIS';

export function matchSender(rawSender: string): Bank | null {
  const s = rawSender.toUpperCase();
  if (s.includes('HDFC')) return 'HDFC';
  if (s.includes('AXIS')) return 'AXIS';
  return null;
}
