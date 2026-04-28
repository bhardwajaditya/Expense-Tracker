import { Platform } from 'react-native';
import type { SmsRow } from './types';

// react-native-get-sms-android exposes a callback API; promisify it.
// Lib has no TS types, so we cast.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const SmsAndroid = Platform.OS === 'android' ? require('react-native-get-sms-android') : null;

export interface InboxQuery {
  /** Lower bound for received-at, ms since epoch. */
  minDateMs: number;
  /** Optional sender substring filter (e.g., 'HDFC'). */
  bodyContains?: string;
}

export function readInbox(q: InboxQuery): Promise<SmsRow[]> {
  if (!SmsAndroid) {
    return Promise.resolve([]);  // iOS or running outside RN
  }
  const filter = {
    box: 'inbox',
    minDate: q.minDateMs,
    ...(q.bodyContains ? { bodyRegex: q.bodyContains } : {}),
  };
  return new Promise((resolve, reject) => {
    SmsAndroid.list(
      JSON.stringify(filter),
      (err: string) => reject(new Error(err)),
      (_count: number, smsListJson: string) => {
        const list = JSON.parse(smsListJson) as Array<{
          address: string; body: string; date: number; date_sent?: number;
        }>;
        resolve(list.map(item => ({
          sender: item.address,
          body: item.body,
          receivedAt: new Date(item.date).toISOString(),
        })));
      }
    );
  });
}
