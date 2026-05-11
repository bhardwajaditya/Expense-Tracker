import type { DbDriver } from './driver';

export type AccountKind = 'upi' | 'credit_card' | 'cash' | 'other';
export type Bank = 'HDFC' | 'AXIS' | null;

export interface Account {
  id: number;
  name: string;
  kind: AccountKind;
  bank: Bank;
  last4: string | null;
  active: boolean;
}

export interface FindOrCreateInput {
  bank: Bank;
  kind: AccountKind;
  last4: string | null;
  suggestedName: string;
}

function rowToAccount(r: any): Account {
  return { id: r.id, name: r.name, kind: r.kind, bank: r.bank, last4: r.last4, active: !!r.active };
}

export function findOrCreateAccount(db: DbDriver, input: FindOrCreateInput): Account {
  const existing = db.get<any>(
    `SELECT * FROM accounts WHERE bank IS ? AND kind = ? AND last4 IS ?`,
    [input.bank, input.kind, input.last4]
  );
  if (existing) return rowToAccount(existing);
  const r = db.run(
    `INSERT INTO accounts (name, kind, bank, last4, active) VALUES (?, ?, ?, ?, 1)`,
    [input.suggestedName, input.kind, input.bank, input.last4]
  );
  const created = db.get<any>(`SELECT * FROM accounts WHERE id = ?`, [r.lastInsertRowId]);
  return rowToAccount(created);
}

export function listAccounts(db: DbDriver, opts: { activeOnly?: boolean } = { activeOnly: true }): Account[] {
  const rows = db.all<any>(
    opts.activeOnly
      ? `SELECT * FROM accounts WHERE active = 1 ORDER BY name`
      : `SELECT * FROM accounts ORDER BY name`
  );
  return rows.map(rowToAccount);
}

export function getAccount(db: DbDriver, id: number): Account | null {
  const row = db.get<any>(`SELECT * FROM accounts WHERE id = ?`, [id]);
  return row ? rowToAccount(row) : null;
}

export function ensureCashAccount(db: DbDriver): Account {
  return findOrCreateAccount(db, {
    bank: null,
    kind: 'cash',
    last4: null,
    suggestedName: 'Cash',
  });
}
