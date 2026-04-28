export const SCHEMA_V1 = [
  `CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY)`,

  `CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    bank TEXT,
    last4 TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    UNIQUE(bank, kind, last4)
  )`,

  `CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    icon TEXT,
    color TEXT,
    is_builtin INTEGER NOT NULL DEFAULT 0
  )`,

  `CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY,
    occurred_at TEXT NOT NULL,
    amount_paise INTEGER NOT NULL,
    direction TEXT NOT NULL,
    account_id INTEGER NOT NULL REFERENCES accounts(id),
    category_id INTEGER REFERENCES categories(id),
    merchant_raw TEXT,
    merchant_norm TEXT,
    description TEXT,
    source TEXT NOT NULL,
    source_ref TEXT,
    dedupe_key TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,

  `CREATE INDEX IF NOT EXISTS idx_txn_dedupe ON transactions(dedupe_key)`,
  `CREATE INDEX IF NOT EXISTS idx_txn_occurred ON transactions(occurred_at)`,
  `CREATE INDEX IF NOT EXISTS idx_txn_category ON transactions(category_id)`,
  `CREATE INDEX IF NOT EXISTS idx_txn_merchant ON transactions(merchant_norm)`,

  `CREATE TABLE IF NOT EXISTS merchant_rules (
    id INTEGER PRIMARY KEY,
    pattern TEXT NOT NULL UNIQUE,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    source TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS sms_inbox_queue (
    id INTEGER PRIMARY KEY,
    sender TEXT NOT NULL,
    body TEXT NOT NULL,
    received_at TEXT NOT NULL,
    processed INTEGER NOT NULL DEFAULT 0
  )`,

  `CREATE TABLE IF NOT EXISTS unparsed_sms (
    id INTEGER PRIMARY KEY,
    sender TEXT NOT NULL,
    body TEXT NOT NULL,
    received_at TEXT NOT NULL,
    seen_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
];

export const MIGRATIONS: { version: number; statements: string[] }[] = [
  { version: 1, statements: SCHEMA_V1 },
];
