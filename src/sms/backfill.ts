// src/sms/backfill.ts
import { sha256 } from 'js-sha256';
import type { DbDriver } from '../db/driver';
import type { SmsRow } from './types';
import { parseSms } from './parse';
import { matchSender } from './senders';
import { resolveSmsAccount } from './resolveAccount';
import { resolveCategory } from '../categorize/apply';
import { normalizeMerchant } from '../categorize/normalize';
import { insertTransaction } from '../db/transactions';
import { nowIso } from '../utils/date';

export interface BackfillResult {
  parsed: number;
  duplicates: number;
  unparsed: number;
  ignored: number;
}

export function backfill(db: DbDriver, sms: SmsRow[]): BackfillResult {
  let parsed = 0, duplicates = 0, unparsed = 0, ignored = 0;

  for (const row of sms) {
    if (!matchSender(row.sender)) {
      ignored++;
      continue;
    }
    let txn = parseSms(row);
    if (!txn) {
      unparsed++;
      logUnparsed(db, row);
      continue;
    }
    if (txn.occurredAt > row.receivedAt) {
      txn = { ...txn, occurredAt: row.receivedAt };
    }
    const account = resolveSmsAccount(db, txn.accountMatch);
    const merchantNorm = normalizeMerchant(txn.merchantRaw);
    const categoryId = resolveCategory(db, merchantNorm);
    const sourceRef = sha256Short(row.sender + '|' + row.body + '|' + row.receivedAt);

    const result = insertTransaction(db, {
      occurredAt: txn.occurredAt,
      amountPaise: txn.amountPaise,
      direction: txn.direction,
      accountId: account.id,
      categoryId,
      merchantRaw: txn.merchantRaw,
      merchantNorm,
      source: 'sms',
      sourceRef,
    });
    if (result.status === 'inserted') parsed++;
    else duplicates++;
  }

  return { parsed, duplicates, unparsed, ignored };
}

function logUnparsed(db: DbDriver, row: SmsRow): void {
  db.run(
    `INSERT INTO unparsed_sms (sender, body, received_at, seen_at) VALUES (?, ?, ?, ?)`,
    [row.sender, row.body, row.receivedAt, nowIso()]
  );
}

function sha256Short(s: string): string {
  return sha256(s).slice(0, 16);
}
