# Expense Tracker — Milestone 1: SMS Ingestion MVP

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sideloadable Android APK that reads HDFC/Axis SMS, parses + categorizes transactions into a local SQLite DB, and shows them in a list with tap-to-recategorize.

**Architecture:** Expo with custom dev build (no Expo Go). Pure-function parsers behind a sender-dispatch table; SQLite as source of truth; backfill-on-foreground for capture. Tests run in Node with a `better-sqlite3` substitute for the `expo-sqlite` driver.

**Tech Stack:** Expo SDK (latest stable), TypeScript, React Navigation, `expo-sqlite`, `react-native-get-sms-android`, Jest + `@testing-library/react-native`, `better-sqlite3` (test-only).

**Out of scope for M1:** Excel/CSV import, summary charts, backup/restore, live SMS receiver while app killed, manual transaction entry, settings screen, account/category management UI. These land in M2–M4.

**M1 acceptance:** Install APK on device, grant SMS permission, app backfills last 180 days, you see real transactions in a list, you can tap one and assign a category — and that category sticks for future transactions from that merchant.

---

## File map

```
expense-tracker/
  package.json, app.json, eas.json, tsconfig.json
  jest.config.js, babel.config.js
  App.tsx, index.ts

  app/
    navigation/RootNavigator.tsx
    screens/{Onboarding,Transactions,TransactionDetail}.tsx
    components/{TransactionRow,CategoryPicker}.tsx
    hooks/useForegroundRescan.ts

  src/
    db/{index,schema,migrations,accounts,categories,transactions,merchantRules}.ts
    sms/
      {types,senders,inbox,parse,backfill,resolveAccount}.ts
      parsers/{hdfcUpi,hdfcCc,axisCc}.ts
      parsers/__fixtures__/{hdfcUpi,hdfcCc,axisCc}.json
    categorize/{seedRules,apply,learn}.ts
    utils/{money,date}.ts
    permissions.ts
```

Tests are co-located: `foo.ts` ↔ `foo.test.ts`.

---

## Conventions used in this plan

- **Money** is always integer paise. Never use floats for money. ₹1,234.56 → 123456.
- **Dates** stored as ISO-8601 UTC strings. Display in IST. Dedupe uses IST-calendar-day.
- **Merchant key** (`merchant_norm`) = lowercased, trimmed, alphanum-only string of the raw merchant. `"ZOMATO"` → `"zomato"`, `"BLINKIT-BANGALORE"` → `"blinkitbangalore"`. Used for categorization rule lookups.
- **Test command** is always `npm test -- <path>` for one file, `npm test` for all.
- **Commit message style**: Conventional Commits (`feat:`, `fix:`, `test:`, `chore:`).

---

## Task 1: Bootstrap Expo project with TypeScript

**Files:**
- Create: `package.json`, `app.json`, `tsconfig.json`, `babel.config.js`, `App.tsx`, `index.ts`, `.gitignore`

- [ ] **Step 1: Scaffold the project**

Run from `/Users/adityabhardwaj/Expense-Tracker` (the existing empty git repo):

```bash
npx create-expo-app@latest . --template blank-typescript
```

When prompted about overwriting an empty directory, accept. This produces a baseline Expo + TS project.

- [ ] **Step 2: Verify scaffold**

```bash
ls -la
cat package.json | grep '"name"'
npx tsc --noEmit
```

Expected: `App.tsx`, `package.json`, `tsconfig.json` present. `tsc` exits 0.

- [ ] **Step 3: Set app name**

Edit `app.json`:

```json
{
  "expo": {
    "name": "Expense Tracker",
    "slug": "expense-tracker",
    "version": "0.1.0",
    "orientation": "portrait",
    "platforms": ["android"],
    "android": {
      "package": "com.aditya.expensetracker"
    }
  }
}
```

- [ ] **Step 4: Commit**

```bash
git add .
git commit -m "chore: bootstrap Expo TypeScript project"
```

---

## Task 2: Configure EAS preview profile for sideloadable APK

**Files:**
- Create: `eas.json`
- Modify: `package.json` (add scripts)

- [ ] **Step 1: Install EAS CLI**

```bash
npm install --save-dev eas-cli
```

- [ ] **Step 2: Create `eas.json`**

```json
{
  "cli": {
    "version": ">= 5.0.0"
  },
  "build": {
    "preview": {
      "android": {
        "buildType": "apk"
      },
      "distribution": "internal"
    }
  }
}
```

`buildType: "apk"` (not the default AAB) is what makes the output sideloadable.

- [ ] **Step 3: Add scripts to `package.json`**

Under `"scripts"`:

```json
"build:apk": "eas build --platform android --profile preview --local",
"prebuild": "expo prebuild --platform android --clean"
```

The `--local` flag builds on this machine (no EAS cloud account needed). Requires Android SDK + JDK installed locally; if not, drop `--local` and use EAS cloud (free tier sufficient for personal use).

- [ ] **Step 4: Commit**

```bash
git add eas.json package.json package-lock.json
git commit -m "chore: configure EAS preview APK profile"
```

---

## Task 3: Set up Jest with TypeScript and a SQLite test driver

**Files:**
- Create: `jest.config.js`, `src/db/driver.ts`, `src/db/driver.node.ts`
- Modify: `package.json`

- [ ] **Step 1: Install test deps + crypto polyfill**

```bash
npm install --save-dev jest jest-expo ts-jest @types/jest @testing-library/react-native better-sqlite3 @types/better-sqlite3
npm install js-sha256
```

`js-sha256` is a tiny pure-JS sha256 used by the dedupe hasher (Tasks 9 and 20). We use it instead of Node's `crypto.createHash` because the latter doesn't exist in React Native.

- [ ] **Step 2: Create `jest.config.js`**

```js
module.exports = {
  preset: 'jest-expo',
  transform: {
    '^.+\\.(ts|tsx)$': 'ts-jest',
  },
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
  moduleNameMapper: {
    // Substitute the device driver with the Node driver in tests
    '^@/db/driver$': '<rootDir>/src/db/driver.node.ts',
  },
  setupFiles: ['<rootDir>/jest.setup.js'],
};
```

- [ ] **Step 3: Create `jest.setup.js`**

```js
// Silence noisy logs during tests; allow process.env.DEBUG=1 to override.
if (!process.env.DEBUG) {
  global.console = { ...console, log: () => {}, info: () => {} };
}
```

- [ ] **Step 4: Add `tsconfig.json` path alias**

In `tsconfig.json`'s `compilerOptions`, add:

```json
"baseUrl": ".",
"paths": {
  "@/*": ["src/*"]
}
```

- [ ] **Step 5: Define the driver interface**

Create `src/db/driver.ts`:

```ts
export type SqlParam = string | number | null;

export interface DbDriver {
  exec(sql: string): void;
  run(sql: string, params?: SqlParam[]): { lastInsertRowId: number; changes: number };
  all<T = unknown>(sql: string, params?: SqlParam[]): T[];
  get<T = unknown>(sql: string, params?: SqlParam[]): T | undefined;
  close(): void;
}

// Default export is the *device* driver (expo-sqlite). Implemented in Task 6.
// In tests, jest moduleNameMapper substitutes driver.node.ts.
export { openDevice as openDriver } from './driver.expo';
```

(The device implementation `driver.expo.ts` is created in Task 6. For now, leave the import — it'll fail on device until Task 6 lands, but Jest never resolves it because of the mapper.)

- [ ] **Step 6: Implement the Node test driver**

Create `src/db/driver.node.ts`:

```ts
import Database from 'better-sqlite3';
import type { DbDriver, SqlParam } from './driver';

export function openDriver(_path?: string): DbDriver {
  const db = new Database(':memory:');
  return {
    exec: (sql) => { db.exec(sql); },
    run: (sql, params = []) => {
      const info = db.prepare(sql).run(...params);
      return { lastInsertRowId: Number(info.lastInsertRowid), changes: info.changes };
    },
    all: (sql, params = []) => db.prepare(sql).all(...params) as any,
    get: (sql, params = []) => db.prepare(sql).get(...params) as any,
    close: () => db.close(),
  };
}
```

- [ ] **Step 7: Add test scripts**

Edit `package.json` `"scripts"`:

```json
"test": "jest",
"test:watch": "jest --watch",
"typecheck": "tsc --noEmit"
```

- [ ] **Step 8: Smoke-test Jest**

Create `src/utils/sanity.test.ts`:

```ts
test('sanity', () => { expect(1 + 1).toBe(2); });
```

Run: `npm test`. Expected: 1 passed.

Then delete the file: `rm src/utils/sanity.test.ts`.

- [ ] **Step 9: Commit**

```bash
git add .
git commit -m "chore: set up Jest with Node SQLite driver substitute"
```

---

## Task 4: Money utility

**Files:**
- Create: `src/utils/money.ts`, `src/utils/money.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/utils/money.test.ts`:

```ts
import { parseAmountString, paiseToDisplay, rupeesToPaise } from './money';

describe('parseAmountString', () => {
  test.each([
    ['Rs.450.00', 45000],
    ['Rs. 1,250.00', 125000],
    ['INR 99', 9900],
    ['₹1,23,456.78', 12345678],
    ['0.50', 50],
    ['1000', 100000],
  ])('parses %s → %i paise', (input, expected) => {
    expect(parseAmountString(input)).toBe(expected);
  });

  test('returns null on garbage', () => {
    expect(parseAmountString('not a number')).toBeNull();
    expect(parseAmountString('')).toBeNull();
  });
});

describe('rupeesToPaise', () => {
  test('handles whole rupees', () => { expect(rupeesToPaise(100)).toBe(10000); });
  test('handles fractional rupees', () => { expect(rupeesToPaise(1.5)).toBe(150); });
  test('rounds to nearest paise', () => { expect(rupeesToPaise(1.005)).toBe(101); });
});

describe('paiseToDisplay', () => {
  test('formats whole', () => { expect(paiseToDisplay(10000)).toBe('₹100.00'); });
  test('formats with grouping', () => { expect(paiseToDisplay(12345678)).toBe('₹1,23,456.78'); });
  test('handles zero', () => { expect(paiseToDisplay(0)).toBe('₹0.00'); });
});
```

- [ ] **Step 2: Run, verify it fails**

```bash
npm test -- src/utils/money.test.ts
```

Expected: FAIL — "Cannot find module './money'".

- [ ] **Step 3: Implement**

Create `src/utils/money.ts`:

```ts
export function parseAmountString(raw: string): number | null {
  if (!raw) return null;
  // Strip currency symbols, "Rs", "INR", spaces. Keep digits, dot, comma.
  const cleaned = raw.replace(/(₹|Rs\.?|INR|\s)/gi, '').replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const rupees = parseFloat(cleaned);
  if (isNaN(rupees)) return null;
  return rupeesToPaise(rupees);
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function paiseToDisplay(paise: number): string {
  const rupees = (paise / 100).toFixed(2);
  const [whole, frac] = rupees.split('.');
  // Indian grouping: last 3 digits then groups of 2
  const lastThree = whole.slice(-3);
  const rest = whole.slice(0, -3);
  const grouped = rest ? rest.replace(/(\d)(?=(\d{2})+$)/g, '$1,') + ',' + lastThree : lastThree;
  return `₹${grouped}.${frac}`;
}
```

- [ ] **Step 4: Run, verify pass**

```bash
npm test -- src/utils/money.test.ts
```

Expected: all green.

- [ ] **Step 5: Commit**

```bash
git add src/utils/money.ts src/utils/money.test.ts
git commit -m "feat(utils): paise-integer money parsing and INR display"
```

---

## Task 5: Date utility

**Files:**
- Create: `src/utils/date.ts`, `src/utils/date.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/utils/date.test.ts`:

```ts
import { parseSmsDate, istCalendarDay, nowIso } from './date';

describe('parseSmsDate', () => {
  test('parses DD-MM-YY', () => {
    expect(parseSmsDate('26-04-26')).toBe('2026-04-26T00:00:00.000Z');
  });
  test('parses DD/MM/YY', () => {
    expect(parseSmsDate('26/04/26')).toBe('2026-04-26T00:00:00.000Z');
  });
  test('parses DD-MM-YYYY', () => {
    expect(parseSmsDate('26-04-2026')).toBe('2026-04-26T00:00:00.000Z');
  });
  test('parses DD-MMM-YY', () => {
    expect(parseSmsDate('26-Apr-26')).toBe('2026-04-26T00:00:00.000Z');
  });
  test('returns null on unparseable', () => {
    expect(parseSmsDate('not a date')).toBeNull();
  });
});

describe('istCalendarDay', () => {
  test('returns YYYY-MM-DD in IST', () => {
    // 2026-04-26T20:00:00Z = 2026-04-27T01:30 IST → '2026-04-27'
    expect(istCalendarDay('2026-04-26T20:00:00.000Z')).toBe('2026-04-27');
  });
  test('handles UTC midnight', () => {
    // 2026-04-26T00:00:00Z = 2026-04-26T05:30 IST → '2026-04-26'
    expect(istCalendarDay('2026-04-26T00:00:00.000Z')).toBe('2026-04-26');
  });
});
```

- [ ] **Step 2: Run, verify fail**

```bash
npm test -- src/utils/date.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement**

Create `src/utils/date.ts`:

```ts
const MONTH_NAMES: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

export function parseSmsDate(raw: string): string | null {
  // Try DD-MM-YY, DD/MM/YY, DD-MM-YYYY (numeric month)
  const numericMatch = raw.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{2}|\d{4})$/);
  if (numericMatch) {
    const day = parseInt(numericMatch[1], 10);
    const month = parseInt(numericMatch[2], 10) - 1;
    let year = parseInt(numericMatch[3], 10);
    if (year < 100) year += 2000;
    return new Date(Date.UTC(year, month, day)).toISOString();
  }
  // Try DD-MMM-YY (textual month)
  const textMatch = raw.match(/^(\d{1,2})[-\/]([A-Za-z]{3})[-\/](\d{2}|\d{4})$/);
  if (textMatch) {
    const day = parseInt(textMatch[1], 10);
    const month = MONTH_NAMES[textMatch[2].toLowerCase()];
    if (month === undefined) return null;
    let year = parseInt(textMatch[3], 10);
    if (year < 100) year += 2000;
    return new Date(Date.UTC(year, month, day)).toISOString();
  }
  return null;
}

export function istCalendarDay(isoUtc: string): string {
  // IST = UTC+5:30
  const d = new Date(isoUtc);
  const istMs = d.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  const yyyy = ist.getUTCFullYear();
  const mm = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}
```

- [ ] **Step 4: Run, verify pass**

```bash
npm test -- src/utils/date.test.ts
```

Expected: green.

- [ ] **Step 5: Commit**

```bash
git add src/utils/date.ts src/utils/date.test.ts
git commit -m "feat(utils): SMS date parser and IST-calendar-day helper"
```

---

## Task 6: SQLite schema and migrations

**Files:**
- Create: `src/db/schema.ts`, `src/db/migrations.ts`, `src/db/driver.expo.ts`, `src/db/index.ts`, `src/db/migrations.test.ts`

- [ ] **Step 1: Define schema strings**

Create `src/db/schema.ts`:

```ts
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
```

- [ ] **Step 2: Migration runner with failing test**

Create `src/db/migrations.test.ts`:

```ts
import { openDriver } from './driver';
import { runMigrations, getCurrentVersion } from './migrations';

describe('runMigrations', () => {
  test('initializes schema from empty', () => {
    const db = openDriver();
    runMigrations(db);
    expect(getCurrentVersion(db)).toBe(1);
    const tables = db.all<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`
    );
    const names = tables.map(t => t.name);
    expect(names).toEqual(expect.arrayContaining([
      'accounts', 'categories', 'transactions', 'merchant_rules',
      'sms_inbox_queue', 'unparsed_sms', 'settings', 'schema_version',
    ]));
    db.close();
  });

  test('is idempotent', () => {
    const db = openDriver();
    runMigrations(db);
    runMigrations(db);
    expect(getCurrentVersion(db)).toBe(1);
    db.close();
  });
});
```

- [ ] **Step 3: Run, verify fail**

```bash
npm test -- src/db/migrations.test.ts
```

Expected: FAIL.

- [ ] **Step 4: Implement runner**

Create `src/db/migrations.ts`:

```ts
import type { DbDriver } from './driver';
import { MIGRATIONS } from './schema';

export function getCurrentVersion(db: DbDriver): number {
  // The schema_version table itself is part of the v1 migration. If it
  // doesn't exist yet, we're at version 0.
  const tableExists = db.get<{ n: number }>(
    `SELECT count(*) as n FROM sqlite_master WHERE type='table' AND name='schema_version'`
  );
  if (!tableExists || tableExists.n === 0) return 0;
  const row = db.get<{ version: number }>(
    `SELECT version FROM schema_version ORDER BY version DESC LIMIT 1`
  );
  return row?.version ?? 0;
}

export function runMigrations(db: DbDriver): void {
  const current = getCurrentVersion(db);
  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    for (const stmt of m.statements) {
      db.exec(stmt);
    }
    db.run(`INSERT INTO schema_version (version) VALUES (?)`, [m.version]);
  }
}
```

- [ ] **Step 5: Implement device driver stub**

Create `src/db/driver.expo.ts` (used at runtime on device, not tests):

```ts
import * as SQLite from 'expo-sqlite';
import type { DbDriver, SqlParam } from './driver';

export function openDevice(path: string = 'expense-tracker.db'): DbDriver {
  const db = SQLite.openDatabaseSync(path);
  return {
    exec: (sql) => { db.execSync(sql); },
    run: (sql, params = []) => {
      const r = db.runSync(sql, ...(params as any[]));
      return { lastInsertRowId: r.lastInsertRowId, changes: r.changes };
    },
    all: <T = unknown>(sql: string, params: SqlParam[] = []) =>
      db.getAllSync<T>(sql, ...(params as any[])),
    get: <T = unknown>(sql: string, params: SqlParam[] = []) =>
      db.getFirstSync<T>(sql, ...(params as any[])) ?? undefined,
    close: () => { db.closeSync(); },
  };
}
```

Install runtime dep:

```bash
npx expo install expo-sqlite
```

- [ ] **Step 6: Singleton accessor**

Create `src/db/index.ts`:

```ts
import { openDriver } from './driver';
import type { DbDriver } from './driver';
import { runMigrations } from './migrations';

let _db: DbDriver | null = null;

export function getDb(): DbDriver {
  if (!_db) {
    _db = openDriver();
    runMigrations(_db);
  }
  return _db;
}

// Test-only: drop the singleton so each test can start fresh.
export function _resetDbForTests(): void {
  if (_db) _db.close();
  _db = null;
}
```

- [ ] **Step 7: Run, verify pass**

```bash
npm test -- src/db/migrations.test.ts
```

Expected: green.

- [ ] **Step 8: Commit**

```bash
git add src/db package.json package-lock.json
git commit -m "feat(db): SQLite schema with migrations and Node/device driver split"
```

---

## Task 7: Account queries

**Files:**
- Create: `src/db/accounts.ts`, `src/db/accounts.test.ts`

- [ ] **Step 1: Failing tests**

Create `src/db/accounts.test.ts`:

```ts
import { openDriver } from './driver';
import { runMigrations } from './migrations';
import { findOrCreateAccount, listAccounts } from './accounts';
import type { DbDriver } from './driver';

let db: DbDriver;
beforeEach(() => { db = openDriver(); runMigrations(db); });
afterEach(() => { db.close(); });

test('creates a new account', () => {
  const a = findOrCreateAccount(db, { bank: 'HDFC', kind: 'upi', last4: null, suggestedName: 'HDFC UPI' });
  expect(a.id).toBeGreaterThan(0);
  expect(a.name).toBe('HDFC UPI');
});

test('returns existing account for same (bank, kind, last4)', () => {
  const a = findOrCreateAccount(db, { bank: 'HDFC', kind: 'credit_card', last4: '1234', suggestedName: 'HDFC CC 1234' });
  const b = findOrCreateAccount(db, { bank: 'HDFC', kind: 'credit_card', last4: '1234', suggestedName: 'should-not-be-used' });
  expect(b.id).toBe(a.id);
  expect(b.name).toBe('HDFC CC 1234'); // first name wins
});

test('different last4 = different account', () => {
  const a = findOrCreateAccount(db, { bank: 'HDFC', kind: 'credit_card', last4: '1234', suggestedName: 'HDFC CC 1234' });
  const b = findOrCreateAccount(db, { bank: 'HDFC', kind: 'credit_card', last4: '5678', suggestedName: 'HDFC CC 5678' });
  expect(b.id).not.toBe(a.id);
});

test('listAccounts returns active accounts', () => {
  findOrCreateAccount(db, { bank: 'HDFC', kind: 'upi', last4: null, suggestedName: 'HDFC UPI' });
  findOrCreateAccount(db, { bank: 'AXIS', kind: 'credit_card', last4: '5678', suggestedName: 'Axis CC 5678' });
  const all = listAccounts(db);
  expect(all).toHaveLength(2);
});
```

- [ ] **Step 2: Verify fail**

```bash
npm test -- src/db/accounts.test.ts
```

- [ ] **Step 3: Implement**

Create `src/db/accounts.ts`:

```ts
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
```

- [ ] **Step 4: Verify pass**

```bash
npm test -- src/db/accounts.test.ts
```

- [ ] **Step 5: Commit**

```bash
git add src/db/accounts.ts src/db/accounts.test.ts
git commit -m "feat(db): account find-or-create and listing"
```

---

## Task 8: Category queries with built-in seed

**Files:**
- Create: `src/db/categories.ts`, `src/db/categories.test.ts`

- [ ] **Step 1: Failing tests**

Create `src/db/categories.test.ts`:

```ts
import { openDriver } from './driver';
import { runMigrations } from './migrations';
import { seedBuiltinCategories, listCategories, getCategoryByName, getMiscCategoryId } from './categories';
import type { DbDriver } from './driver';

let db: DbDriver;
beforeEach(() => { db = openDriver(); runMigrations(db); });
afterEach(() => { db.close(); });

test('seeds the 12 built-in categories', () => {
  seedBuiltinCategories(db);
  const cats = listCategories(db);
  const names = cats.map(c => c.name);
  expect(names).toEqual(expect.arrayContaining([
    'Food', 'Groceries', 'Transport', 'Shopping',
    'Bills & Utilities', 'Entertainment', 'Health', 'Travel',
    'Rent', 'Salary', 'Transfers', 'Misc',
  ]));
  expect(cats.every(c => c.is_builtin)).toBe(true);
});

test('seeding is idempotent', () => {
  seedBuiltinCategories(db);
  seedBuiltinCategories(db);
  expect(listCategories(db)).toHaveLength(12);
});

test('getMiscCategoryId returns the Misc id', () => {
  seedBuiltinCategories(db);
  const id = getMiscCategoryId(db);
  const misc = getCategoryByName(db, 'Misc');
  expect(id).toBe(misc!.id);
});
```

- [ ] **Step 2: Verify fail**

```bash
npm test -- src/db/categories.test.ts
```

- [ ] **Step 3: Implement**

Create `src/db/categories.ts`:

```ts
import type { DbDriver } from './driver';

export interface Category {
  id: number;
  name: string;
  icon: string | null;
  color: string | null;
  is_builtin: boolean;
}

export const BUILTIN_CATEGORIES = [
  'Food', 'Groceries', 'Transport', 'Shopping',
  'Bills & Utilities', 'Entertainment', 'Health', 'Travel',
  'Rent', 'Salary', 'Transfers', 'Misc',
] as const;

function rowToCategory(r: any): Category {
  return { id: r.id, name: r.name, icon: r.icon, color: r.color, is_builtin: !!r.is_builtin };
}

export function seedBuiltinCategories(db: DbDriver): void {
  for (const name of BUILTIN_CATEGORIES) {
    db.run(
      `INSERT OR IGNORE INTO categories (name, is_builtin) VALUES (?, 1)`,
      [name]
    );
  }
}

export function listCategories(db: DbDriver): Category[] {
  const rows = db.all<any>(`SELECT * FROM categories ORDER BY name`);
  return rows.map(rowToCategory);
}

export function getCategoryByName(db: DbDriver, name: string): Category | null {
  const row = db.get<any>(`SELECT * FROM categories WHERE name = ?`, [name]);
  return row ? rowToCategory(row) : null;
}

export function getMiscCategoryId(db: DbDriver): number {
  const c = getCategoryByName(db, 'Misc');
  if (!c) throw new Error('Misc category not seeded — call seedBuiltinCategories first');
  return c.id;
}
```

- [ ] **Step 4: Verify pass**

```bash
npm test -- src/db/categories.test.ts
```

- [ ] **Step 5: Commit**

```bash
git add src/db/categories.ts src/db/categories.test.ts
git commit -m "feat(db): seed built-in categories and lookup helpers"
```

---

## Task 9: Transaction queries with dedupe

**Files:**
- Create: `src/db/transactions.ts`, `src/db/transactions.test.ts`

- [ ] **Step 1: Failing tests**

Create `src/db/transactions.test.ts`:

```ts
import { openDriver } from './driver';
import { runMigrations } from './migrations';
import { findOrCreateAccount } from './accounts';
import { seedBuiltinCategories, getMiscCategoryId } from './categories';
import {
  makeDedupeKey, insertTransaction, listTransactions,
  updateTransactionCategory, getTransaction,
} from './transactions';
import type { DbDriver } from './driver';

let db: DbDriver;
let accountId: number;
beforeEach(() => {
  db = openDriver();
  runMigrations(db);
  seedBuiltinCategories(db);
  accountId = findOrCreateAccount(db, {
    bank: 'HDFC', kind: 'upi', last4: null, suggestedName: 'HDFC UPI'
  }).id;
});
afterEach(() => { db.close(); });

test('makeDedupeKey is deterministic', () => {
  const a = makeDedupeKey({ accountId: 1, occurredAt: '2026-04-26T20:00:00.000Z', amountPaise: 45000, direction: 'debit' });
  const b = makeDedupeKey({ accountId: 1, occurredAt: '2026-04-26T20:00:00.000Z', amountPaise: 45000, direction: 'debit' });
  expect(a).toBe(b);
});

test('different IST day = different key', () => {
  // 19:00 UTC = 00:30 IST next day vs 18:00 UTC = 23:30 IST same day
  const a = makeDedupeKey({ accountId: 1, occurredAt: '2026-04-26T18:00:00.000Z', amountPaise: 45000, direction: 'debit' });
  const b = makeDedupeKey({ accountId: 1, occurredAt: '2026-04-26T20:00:00.000Z', amountPaise: 45000, direction: 'debit' });
  expect(a).not.toBe(b);
});

test('insertTransaction inserts new', () => {
  const r = insertTransaction(db, {
    occurredAt: '2026-04-26T10:00:00.000Z',
    amountPaise: 45000, direction: 'debit', accountId,
    categoryId: null, merchantRaw: 'ZOMATO', merchantNorm: 'zomato',
    source: 'sms', sourceRef: 'sms-1',
  });
  expect(r.status).toBe('inserted');
  expect(r.id).toBeGreaterThan(0);
});

test('insertTransaction returns duplicate on exact match', () => {
  const txn = {
    occurredAt: '2026-04-26T10:00:00.000Z',
    amountPaise: 45000, direction: 'debit' as const, accountId,
    categoryId: null, merchantRaw: 'ZOMATO', merchantNorm: 'zomato',
    source: 'sms' as const, sourceRef: 'sms-1',
  };
  const a = insertTransaction(db, txn);
  const b = insertTransaction(db, txn);
  expect(b.status).toBe('duplicate');
  expect(b.id).toBe(a.id);
});

test('insertTransaction with fuzzy=true matches ±1 day same amount/account', () => {
  insertTransaction(db, {
    occurredAt: '2026-04-26T10:00:00.000Z',
    amountPaise: 45000, direction: 'debit', accountId,
    categoryId: null, merchantRaw: 'ZOMATO', merchantNorm: 'zomato',
    source: 'sms', sourceRef: 'sms-1',
  });
  const r = insertTransaction(db, {
    occurredAt: '2026-04-27T10:00:00.000Z',
    amountPaise: 45000, direction: 'debit', accountId,
    categoryId: null, merchantRaw: 'ZOMATO', merchantNorm: 'zomato',
    source: 'import:hdfc', sourceRef: 'imp-1',
  }, { fuzzyDedupe: true });
  expect(r.status).toBe('duplicate');
});

test('listTransactions returns newest first', () => {
  insertTransaction(db, { occurredAt: '2026-04-25T10:00:00.000Z', amountPaise: 100, direction: 'debit', accountId, categoryId: null, merchantRaw: 'A', merchantNorm: 'a', source: 'sms', sourceRef: 'a' });
  insertTransaction(db, { occurredAt: '2026-04-26T10:00:00.000Z', amountPaise: 200, direction: 'debit', accountId, categoryId: null, merchantRaw: 'B', merchantNorm: 'b', source: 'sms', sourceRef: 'b' });
  const list = listTransactions(db, {});
  expect(list[0].merchant_raw).toBe('B');
  expect(list[1].merchant_raw).toBe('A');
});

test('updateTransactionCategory persists', () => {
  const ins = insertTransaction(db, {
    occurredAt: '2026-04-26T10:00:00.000Z',
    amountPaise: 45000, direction: 'debit', accountId,
    categoryId: null, merchantRaw: 'ZOMATO', merchantNorm: 'zomato',
    source: 'sms', sourceRef: 'sms-1',
  });
  const miscId = getMiscCategoryId(db);
  updateTransactionCategory(db, ins.id, miscId);
  const t = getTransaction(db, ins.id);
  expect(t!.category_id).toBe(miscId);
});
```

- [ ] **Step 2: Verify fail**

```bash
npm test -- src/db/transactions.test.ts
```

- [ ] **Step 3: Implement**

Create `src/db/transactions.ts`:

```ts
import { sha256 } from 'js-sha256';
import type { DbDriver } from './driver';
import { istCalendarDay, nowIso } from '../utils/date';

export type Direction = 'debit' | 'credit';
export type Source = 'sms' | 'import:paytm' | 'import:hdfc' | 'import:axis' | 'import:csv' | 'manual';

export interface Transaction {
  id: number;
  occurred_at: string;
  amount_paise: number;
  direction: Direction;
  account_id: number;
  category_id: number | null;
  merchant_raw: string | null;
  merchant_norm: string | null;
  description: string | null;
  source: Source;
  source_ref: string | null;
  dedupe_key: string;
  created_at: string;
  updated_at: string;
}

export interface InsertInput {
  occurredAt: string;
  amountPaise: number;
  direction: Direction;
  accountId: number;
  categoryId: number | null;
  merchantRaw: string | null;
  merchantNorm: string | null;
  source: Source;
  sourceRef: string | null;
  description?: string | null;
}

export interface InsertResult {
  status: 'inserted' | 'duplicate';
  id: number;
}

export function makeDedupeKey(input: {
  accountId: number;
  occurredAt: string;
  amountPaise: number;
  direction: Direction;
}): string {
  const day = istCalendarDay(input.occurredAt);
  const raw = `${input.accountId}|${day}|${input.amountPaise}|${input.direction}`;
  return sha256(raw);
}

export function insertTransaction(
  db: DbDriver,
  input: InsertInput,
  opts: { fuzzyDedupe?: boolean } = {}
): InsertResult {
  const key = makeDedupeKey({
    accountId: input.accountId,
    occurredAt: input.occurredAt,
    amountPaise: input.amountPaise,
    direction: input.direction,
  });

  // Exact match (same IST day)
  const exact = db.get<{ id: number }>(
    `SELECT id FROM transactions WHERE dedupe_key = ?`, [key]
  );
  if (exact) return { status: 'duplicate', id: exact.id };

  // Fuzzy: ±1 IST day
  if (opts.fuzzyDedupe) {
    const day = istCalendarDay(input.occurredAt);
    const fuzzy = db.get<{ id: number }>(
      `SELECT id FROM transactions
       WHERE account_id = ? AND amount_paise = ? AND direction = ?
         AND date(substr(occurred_at, 1, 10), '+5 hours', '+30 minutes')
             BETWEEN date(?, '-1 day') AND date(?, '+1 day')
       LIMIT 1`,
      [input.accountId, input.amountPaise, input.direction, day, day]
    );
    if (fuzzy) return { status: 'duplicate', id: fuzzy.id };
  }

  const now = nowIso();
  const r = db.run(
    `INSERT INTO transactions
      (occurred_at, amount_paise, direction, account_id, category_id,
       merchant_raw, merchant_norm, description, source, source_ref,
       dedupe_key, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.occurredAt, input.amountPaise, input.direction, input.accountId, input.categoryId,
      input.merchantRaw, input.merchantNorm, input.description ?? null, input.source, input.sourceRef,
      key, now, now,
    ]
  );
  return { status: 'inserted', id: r.lastInsertRowId };
}

export interface ListFilter {
  fromIso?: string;
  toIso?: string;
  accountId?: number;
  categoryId?: number | null;  // null = uncategorized
  uncategorizedOnly?: boolean;
  limit?: number;
}

export function listTransactions(db: DbDriver, f: ListFilter): Transaction[] {
  const where: string[] = [];
  const params: any[] = [];
  if (f.fromIso) { where.push('occurred_at >= ?'); params.push(f.fromIso); }
  if (f.toIso) { where.push('occurred_at <= ?'); params.push(f.toIso); }
  if (f.accountId) { where.push('account_id = ?'); params.push(f.accountId); }
  if (f.uncategorizedOnly) { where.push('category_id IS NULL'); }
  else if (f.categoryId !== undefined) {
    if (f.categoryId === null) where.push('category_id IS NULL');
    else { where.push('category_id = ?'); params.push(f.categoryId); }
  }
  const sql = `SELECT * FROM transactions
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY occurred_at DESC, id DESC
    ${f.limit ? 'LIMIT ' + Math.floor(f.limit) : ''}`;
  return db.all<Transaction>(sql, params);
}

export function getTransaction(db: DbDriver, id: number): Transaction | null {
  const row = db.get<Transaction>(`SELECT * FROM transactions WHERE id = ?`, [id]);
  return row ?? null;
}

export function updateTransactionCategory(db: DbDriver, id: number, categoryId: number | null): void {
  db.run(
    `UPDATE transactions SET category_id = ?, updated_at = ? WHERE id = ?`,
    [categoryId, nowIso(), id]
  );
}

export function bulkAssignCategoryByMerchant(db: DbDriver, merchantNorm: string, categoryId: number): number {
  const r = db.run(
    `UPDATE transactions SET category_id = ?, updated_at = ?
     WHERE merchant_norm = ? AND (category_id IS NULL OR category_id != ?)`,
    [categoryId, nowIso(), merchantNorm, categoryId]
  );
  return r.changes;
}
```

- [ ] **Step 4: Verify pass**

```bash
npm test -- src/db/transactions.test.ts
```

- [ ] **Step 5: Commit**

```bash
git add src/db/transactions.ts src/db/transactions.test.ts
git commit -m "feat(db): transaction insert with exact and fuzzy dedupe"
```

---

## Task 10: Merchant rule queries

**Files:**
- Create: `src/db/merchantRules.ts`, `src/db/merchantRules.test.ts`

- [ ] **Step 1: Failing tests**

```ts
// src/db/merchantRules.test.ts
import { openDriver } from './driver';
import { runMigrations } from './migrations';
import { seedBuiltinCategories, getCategoryByName } from './categories';
import { upsertLearnedRule, getRuleForMerchant, listLearnedRules } from './merchantRules';
import type { DbDriver } from './driver';

let db: DbDriver;
beforeEach(() => {
  db = openDriver();
  runMigrations(db);
  seedBuiltinCategories(db);
});
afterEach(() => { db.close(); });

test('upsertLearnedRule creates new', () => {
  const food = getCategoryByName(db, 'Food')!;
  upsertLearnedRule(db, 'zomato', food.id);
  const r = getRuleForMerchant(db, 'zomato');
  expect(r?.category_id).toBe(food.id);
  expect(r?.source).toBe('learned');
});

test('upsertLearnedRule updates existing', () => {
  const food = getCategoryByName(db, 'Food')!;
  const groc = getCategoryByName(db, 'Groceries')!;
  upsertLearnedRule(db, 'bigbasket', food.id);
  upsertLearnedRule(db, 'bigbasket', groc.id);
  const r = getRuleForMerchant(db, 'bigbasket');
  expect(r?.category_id).toBe(groc.id);
});

test('listLearnedRules returns only learned', () => {
  const food = getCategoryByName(db, 'Food')!;
  upsertLearnedRule(db, 'zomato', food.id);
  expect(listLearnedRules(db)).toHaveLength(1);
});
```

- [ ] **Step 2: Verify fail, then implement**

```ts
// src/db/merchantRules.ts
import type { DbDriver } from './driver';
import { nowIso } from '../utils/date';

export type RuleSource = 'seed' | 'learned' | 'manual';

export interface MerchantRule {
  id: number;
  pattern: string;
  category_id: number;
  source: RuleSource;
  created_at: string;
}

export function upsertLearnedRule(db: DbDriver, merchantNorm: string, categoryId: number): void {
  db.run(
    `INSERT INTO merchant_rules (pattern, category_id, source, created_at)
     VALUES (?, ?, 'learned', ?)
     ON CONFLICT(pattern) DO UPDATE SET category_id = excluded.category_id, source = 'learned'`,
    [merchantNorm, categoryId, nowIso()]
  );
}

export function getRuleForMerchant(db: DbDriver, merchantNorm: string): MerchantRule | null {
  const r = db.get<MerchantRule>(`SELECT * FROM merchant_rules WHERE pattern = ?`, [merchantNorm]);
  return r ?? null;
}

export function listLearnedRules(db: DbDriver): MerchantRule[] {
  return db.all<MerchantRule>(`SELECT * FROM merchant_rules WHERE source = 'learned' ORDER BY pattern`);
}
```

- [ ] **Step 3: Run, verify pass**

```bash
npm test -- src/db/merchantRules.test.ts
```

- [ ] **Step 4: Commit**

```bash
git add src/db/merchantRules.ts src/db/merchantRules.test.ts
git commit -m "feat(db): learned merchant-rule upsert and lookup"
```

---

## Task 11: Categorization seed rules

**Files:**
- Create: `src/categorize/seedRules.ts`, `src/categorize/seedRules.test.ts`, `src/categorize/normalize.ts`, `src/categorize/normalize.test.ts`

- [ ] **Step 1: Normalize helper test**

```ts
// src/categorize/normalize.test.ts
import { normalizeMerchant } from './normalize';

test.each([
  ['ZOMATO', 'zomato'],
  ['BLINKIT-BANGALORE', 'blinkitbangalore'],
  ['Swiggy Instamart', 'swiggyinstamart'],
  ['  zomato  ', 'zomato'],
  ['UPI/AMAZON/REF123', 'upiamazonref123'],
])('normalizeMerchant(%s) → %s', (input, expected) => {
  expect(normalizeMerchant(input)).toBe(expected);
});
```

- [ ] **Step 2: Implement**

```ts
// src/categorize/normalize.ts
export function normalizeMerchant(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}
```

- [ ] **Step 3: Run, verify pass**

```bash
npm test -- src/categorize/normalize.test.ts
```

- [ ] **Step 4: Seed-rules test**

```ts
// src/categorize/seedRules.test.ts
import { matchSeedRule } from './seedRules';

test.each([
  ['zomato', 'Food'],
  ['swiggyinstamart', 'Groceries'],  // instamart wins over swiggy
  ['uberindia', 'Transport'],
  ['amazonpay', 'Shopping'],
  ['airteldth', 'Bills & Utilities'],
  ['netflix', 'Entertainment'],
  ['pharmeasy', 'Health'],
  ['makemytrip', 'Travel'],
  ['unknownmerchant', null],
])('matchSeedRule(%s) → %s', (merchantNorm, expected) => {
  expect(matchSeedRule(merchantNorm)).toBe(expected);
});
```

- [ ] **Step 5: Implement**

```ts
// src/categorize/seedRules.ts
type Rule = { pattern: RegExp; category: string };

// Order matters: more specific patterns first.
const RULES: Rule[] = [
  // Groceries (check instamart before swiggy)
  { pattern: /(bigbasket|blinkit|zepto|instamart|dmart|reliancefresh|natures.?basket)/, category: 'Groceries' },
  // Food
  { pattern: /(zomato|swiggy|dominos|mcdonalds|kfc|starbucks|barbeque|bbq|biryani|pizzahut|burgerking|haldiram)/, category: 'Food' },
  // Transport
  { pattern: /(uber|ola|rapido|irctc|redbus|petrol|hpcl|iocl|bpcl)/, category: 'Transport' },
  // Shopping
  { pattern: /(amazon|flipkart|myntra|meesho|ajio|nykaa|tatacliq|croma|reliancedigital)/, category: 'Shopping' },
  // Bills & Utilities
  { pattern: /(airtel|jiofiber|jiopay|^vi$|bsnl|tatapower|bescom|adani|act\b|hathway|electric|recharge)/, category: 'Bills & Utilities' },
  // Entertainment
  { pattern: /(bookmyshow|netflix|spotify|hotstar|primevideo|youtube|paytmInsider|sonyliv)/, category: 'Entertainment' },
  // Health
  { pattern: /(apollo|pharmeasy|1mg|netmeds|practo|cult|hospital|clinic|diagnostics)/, category: 'Health' },
  // Travel
  { pattern: /(makemytrip|goibibo|cleartrip|airindia|indigo|vistara|spicejet|oyo|airbnb)/, category: 'Travel' },
];

export function matchSeedRule(merchantNorm: string): string | null {
  for (const r of RULES) {
    if (r.pattern.test(merchantNorm)) return r.category;
  }
  return null;
}
```

- [ ] **Step 6: Run, verify pass**

```bash
npm test -- src/categorize/seedRules.test.ts
```

- [ ] **Step 7: Commit**

```bash
git add src/categorize
git commit -m "feat(categorize): merchant normalization and seed rules"
```

---

## Task 12: Categorization apply (lookup chain)

**Files:**
- Create: `src/categorize/apply.ts`, `src/categorize/apply.test.ts`

- [ ] **Step 1: Failing tests**

```ts
// src/categorize/apply.test.ts
import { openDriver } from '../db/driver';
import { runMigrations } from '../db/migrations';
import { seedBuiltinCategories, getCategoryByName } from '../db/categories';
import { upsertLearnedRule } from '../db/merchantRules';
import { resolveCategory } from './apply';
import type { DbDriver } from '../db/driver';

let db: DbDriver;
beforeEach(() => {
  db = openDriver();
  runMigrations(db);
  seedBuiltinCategories(db);
});
afterEach(() => { db.close(); });

test('learned rule wins over seed', () => {
  const groc = getCategoryByName(db, 'Groceries')!;
  // 'zomato' would seed-match Food, but the user has tagged it Groceries
  upsertLearnedRule(db, 'zomato', groc.id);
  expect(resolveCategory(db, 'zomato')).toBe(groc.id);
});

test('seed rule used when no learned', () => {
  const food = getCategoryByName(db, 'Food')!;
  expect(resolveCategory(db, 'zomato')).toBe(food.id);
});

test('returns null for unmatched (caller treats as Misc)', () => {
  expect(resolveCategory(db, 'somerandomvendorxyz')).toBeNull();
});
```

- [ ] **Step 2: Implement**

```ts
// src/categorize/apply.ts
import type { DbDriver } from '../db/driver';
import { getRuleForMerchant } from '../db/merchantRules';
import { getCategoryByName } from '../db/categories';
import { matchSeedRule } from './seedRules';

/**
 * Returns the category_id for a given normalized merchant, or null if the
 * caller should leave the txn uncategorized (Misc).
 *
 * Order: learned/manual rule (DB) → seed rule (built-in) → null.
 */
export function resolveCategory(db: DbDriver, merchantNorm: string | null): number | null {
  if (!merchantNorm) return null;

  const dbRule = getRuleForMerchant(db, merchantNorm);
  if (dbRule) return dbRule.category_id;

  const seedName = matchSeedRule(merchantNorm);
  if (seedName) {
    const cat = getCategoryByName(db, seedName);
    return cat ? cat.id : null;
  }

  return null;
}
```

- [ ] **Step 3: Verify pass**

```bash
npm test -- src/categorize/apply.test.ts
```

- [ ] **Step 4: Commit**

```bash
git add src/categorize/apply.ts src/categorize/apply.test.ts
git commit -m "feat(categorize): resolveCategory chain (learned → seed → null)"
```

---

## Task 13: Categorization learn (write rule + bulk apply)

**Files:**
- Create: `src/categorize/learn.ts`, `src/categorize/learn.test.ts`

- [ ] **Step 1: Failing tests**

```ts
// src/categorize/learn.test.ts
import { openDriver } from '../db/driver';
import { runMigrations } from '../db/migrations';
import { seedBuiltinCategories, getCategoryByName, getMiscCategoryId } from '../db/categories';
import { findOrCreateAccount } from '../db/accounts';
import { insertTransaction, getTransaction } from '../db/transactions';
import { learnAndApply } from './learn';
import type { DbDriver } from '../db/driver';

let db: DbDriver;
let accountId: number;
beforeEach(() => {
  db = openDriver();
  runMigrations(db);
  seedBuiltinCategories(db);
  accountId = findOrCreateAccount(db, { bank: 'HDFC', kind: 'upi', last4: null, suggestedName: 'HDFC UPI' }).id;
});
afterEach(() => { db.close(); });

test('learnAndApply writes rule and bulk-recategorizes when bulkPast=true', () => {
  const food = getCategoryByName(db, 'Food')!;
  // Two past txns to the same merchant, currently uncategorized
  const t1 = insertTransaction(db, {
    occurredAt: '2026-04-25T10:00:00.000Z', amountPaise: 100, direction: 'debit',
    accountId, categoryId: null, merchantRaw: 'NEWVEND', merchantNorm: 'newvend',
    source: 'sms', sourceRef: '1',
  }).id;
  const t2 = insertTransaction(db, {
    occurredAt: '2026-04-26T10:00:00.000Z', amountPaise: 200, direction: 'debit',
    accountId, categoryId: null, merchantRaw: 'NEWVEND', merchantNorm: 'newvend',
    source: 'sms', sourceRef: '2',
  }).id;

  const updated = learnAndApply(db, { merchantNorm: 'newvend', categoryId: food.id, bulkPast: true });
  expect(updated).toBe(2);
  expect(getTransaction(db, t1)?.category_id).toBe(food.id);
  expect(getTransaction(db, t2)?.category_id).toBe(food.id);
});

test('learnAndApply with bulkPast=false leaves past untouched', () => {
  const food = getCategoryByName(db, 'Food')!;
  const t1 = insertTransaction(db, {
    occurredAt: '2026-04-25T10:00:00.000Z', amountPaise: 100, direction: 'debit',
    accountId, categoryId: null, merchantRaw: 'NEWVEND', merchantNorm: 'newvend',
    source: 'sms', sourceRef: '1',
  }).id;
  const updated = learnAndApply(db, { merchantNorm: 'newvend', categoryId: food.id, bulkPast: false });
  expect(updated).toBe(0);
  expect(getTransaction(db, t1)?.category_id).toBeNull();
});
```

- [ ] **Step 2: Implement**

```ts
// src/categorize/learn.ts
import type { DbDriver } from '../db/driver';
import { upsertLearnedRule } from '../db/merchantRules';
import { bulkAssignCategoryByMerchant } from '../db/transactions';

export interface LearnInput {
  merchantNorm: string;
  categoryId: number;
  bulkPast: boolean;
}

/**
 * Records a learned rule for `merchantNorm` → `categoryId`. Optionally
 * recategorizes all past transactions with the same merchant_norm.
 * Returns the number of past transactions updated.
 */
export function learnAndApply(db: DbDriver, input: LearnInput): number {
  upsertLearnedRule(db, input.merchantNorm, input.categoryId);
  if (input.bulkPast) {
    return bulkAssignCategoryByMerchant(db, input.merchantNorm, input.categoryId);
  }
  return 0;
}
```

- [ ] **Step 3: Verify pass**

```bash
npm test -- src/categorize/learn.test.ts
```

- [ ] **Step 4: Commit**

```bash
git add src/categorize/learn.ts src/categorize/learn.test.ts
git commit -m "feat(categorize): learn + optional bulk-apply to past transactions"
```

---

## Task 14: SMS sender allowlist

**Files:**
- Create: `src/sms/senders.ts`, `src/sms/senders.test.ts`

- [ ] **Step 1: Failing tests**

```ts
// src/sms/senders.test.ts
import { matchSender } from './senders';

test.each([
  ['HDFCBK', 'HDFC'],
  ['VK-HDFCBK', 'HDFC'],
  ['JD-HDFCBK', 'HDFC'],
  ['AD-HDFCBK-S', 'HDFC'],
  ['AxisBk', 'AXIS'],
  ['VK-AXISBK', 'AXIS'],
  ['Random123', null],
  ['SBIINB', null],
])('matchSender(%s) → %s', (input, expected) => {
  expect(matchSender(input)).toBe(expected);
});
```

- [ ] **Step 2: Implement**

```ts
// src/sms/senders.ts
export type Bank = 'HDFC' | 'AXIS';

export function matchSender(rawSender: string): Bank | null {
  const s = rawSender.toUpperCase();
  if (s.includes('HDFC')) return 'HDFC';
  if (s.includes('AXIS')) return 'AXIS';
  return null;
}
```

- [ ] **Step 3: Verify pass and commit**

```bash
npm test -- src/sms/senders.test.ts
git add src/sms/senders.ts src/sms/senders.test.ts
git commit -m "feat(sms): bank sender allowlist"
```

---

## Task 15: Parser interface and dispatch

**Files:**
- Create: `src/sms/types.ts`, `src/sms/parse.ts`, `src/sms/parse.test.ts`

- [ ] **Step 1: Define types**

```ts
// src/sms/types.ts
export interface SmsRow {
  sender: string;
  body: string;
  receivedAt: string;  // ISO UTC
}

export type Bank = 'HDFC' | 'AXIS';
export type AccountKindFromSms = 'upi' | 'credit_card';

export interface AccountMatch {
  bank: Bank;
  kind: AccountKindFromSms;
  last4: string | null;
}

export interface ParsedTxn {
  occurredAt: string;
  amountPaise: number;
  direction: 'debit' | 'credit';
  accountMatch: AccountMatch;
  merchantRaw: string;
}

export type Parser = (body: string, receivedAt: string) => ParsedTxn | null;
```

- [ ] **Step 2: Failing test for dispatch**

```ts
// src/sms/parse.test.ts
import { parseSms, registerParser, _resetParsers } from './parse';
import type { Parser } from './types';

afterEach(() => _resetParsers());

test('returns null when sender does not match any bank', () => {
  expect(parseSms({ sender: 'PROMO', body: 'win!', receivedAt: '2026-04-26T10:00:00.000Z' })).toBeNull();
});

test('routes HDFC sender through registered HDFC parsers in order', () => {
  const upi: Parser = (body) => body.startsWith('Sent') ? {
    occurredAt: '2026-04-26T00:00:00.000Z', amountPaise: 45000, direction: 'debit',
    accountMatch: { bank: 'HDFC', kind: 'upi', last4: null }, merchantRaw: 'X',
  } : null;
  const cc: Parser = (body) => body.startsWith('Spent') ? {
    occurredAt: '2026-04-26T00:00:00.000Z', amountPaise: 1000, direction: 'debit',
    accountMatch: { bank: 'HDFC', kind: 'credit_card', last4: '1234' }, merchantRaw: 'Y',
  } : null;

  registerParser('HDFC', upi);
  registerParser('HDFC', cc);

  expect(parseSms({ sender: 'HDFCBK', body: 'Sent Rs.450 ...', receivedAt: '2026-04-26T10:00:00.000Z' })?.accountMatch.kind).toBe('upi');
  expect(parseSms({ sender: 'HDFCBK', body: 'Spent Rs.10 ...', receivedAt: '2026-04-26T10:00:00.000Z' })?.accountMatch.kind).toBe('credit_card');
  expect(parseSms({ sender: 'HDFCBK', body: 'unrelated', receivedAt: '2026-04-26T10:00:00.000Z' })).toBeNull();
});
```

- [ ] **Step 3: Implement**

```ts
// src/sms/parse.ts
import type { SmsRow, ParsedTxn, Parser, Bank } from './types';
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
```

- [ ] **Step 4: Verify pass and commit**

```bash
npm test -- src/sms/parse.test.ts
git add src/sms/types.ts src/sms/parse.ts src/sms/parse.test.ts
git commit -m "feat(sms): pluggable parser dispatch by bank"
```

---

## Task 16: HDFC UPI parser

**Files:**
- Create: `src/sms/parsers/hdfcUpi.ts`, `src/sms/parsers/hdfcUpi.test.ts`, `src/sms/parsers/__fixtures__/hdfcUpi.json`

> **Note:** These are *synthetic* fixtures based on the spec's illustrative formats. They will be replaced with real anonymized SMS bodies once you provide them (Task 30). Adjust regexes as needed when real samples land.

- [ ] **Step 1: Synthetic fixtures**

Create `src/sms/parsers/__fixtures__/hdfcUpi.json`:

```json
[
  {
    "name": "debit_basic",
    "body": "Sent Rs.450.00 From HDFC Bank A/C *1234 To ZOMATO On 26-04-26 Ref 412345678901 Not You? Call 18002586161/SMS BLOCK UPI to 7308080808",
    "expected": {
      "amountPaise": 45000,
      "direction": "debit",
      "merchantRaw": "ZOMATO",
      "accountMatch": { "bank": "HDFC", "kind": "upi", "last4": "1234" },
      "occurredAt": "2026-04-26T00:00:00.000Z"
    }
  },
  {
    "name": "debit_amount_with_comma",
    "body": "Sent Rs.1,250.00 From HDFC Bank A/C *1234 To AMAZON PAY INDIA On 26-04-26 Ref 999",
    "expected": {
      "amountPaise": 125000,
      "direction": "debit",
      "merchantRaw": "AMAZON PAY INDIA",
      "accountMatch": { "bank": "HDFC", "kind": "upi", "last4": "1234" },
      "occurredAt": "2026-04-26T00:00:00.000Z"
    }
  },
  {
    "name": "credit_basic",
    "body": "Received Rs.5,000.00 in HDFC Bank A/C *1234 from JOHN DOE on 26-04-26",
    "expected": {
      "amountPaise": 500000,
      "direction": "credit",
      "merchantRaw": "JOHN DOE",
      "accountMatch": { "bank": "HDFC", "kind": "upi", "last4": "1234" },
      "occurredAt": "2026-04-26T00:00:00.000Z"
    }
  },
  {
    "name": "non_matching",
    "body": "Your HDFC balance is Rs.12345.67 as on 26-04-26",
    "expected": null
  }
]
```

- [ ] **Step 2: Failing test**

```ts
// src/sms/parsers/hdfcUpi.test.ts
import fixtures from './__fixtures__/hdfcUpi.json';
import { hdfcUpi } from './hdfcUpi';

describe('hdfcUpi parser', () => {
  for (const f of fixtures) {
    test(f.name, () => {
      const got = hdfcUpi(f.body, '2026-04-26T10:00:00.000Z');
      expect(got).toEqual(f.expected);
    });
  }
});
```

- [ ] **Step 3: Verify fail**

```bash
npm test -- src/sms/parsers/hdfcUpi.test.ts
```

- [ ] **Step 4: Implement**

```ts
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
```

- [ ] **Step 5: Verify pass**

```bash
npm test -- src/sms/parsers/hdfcUpi.test.ts
```

- [ ] **Step 6: Commit**

```bash
git add src/sms/parsers/hdfcUpi.ts src/sms/parsers/hdfcUpi.test.ts src/sms/parsers/__fixtures__/hdfcUpi.json
git commit -m "feat(sms): HDFC UPI parser with synthetic fixtures"
```

---

## Task 17: HDFC credit-card parser

**Files:**
- Create: `src/sms/parsers/hdfcCc.ts`, `src/sms/parsers/hdfcCc.test.ts`, `src/sms/parsers/__fixtures__/hdfcCc.json`

- [ ] **Step 1: Synthetic fixtures**

```json
// src/sms/parsers/__fixtures__/hdfcCc.json
[
  {
    "name": "debit_amazon",
    "body": "Spent Rs.1,250.00 On HDFC Bank Card 1234 At AMAZON On 26-04-26. Avl Bal Rs.50,000.00",
    "expected": {
      "amountPaise": 125000,
      "direction": "debit",
      "merchantRaw": "AMAZON",
      "accountMatch": { "bank": "HDFC", "kind": "credit_card", "last4": "1234" },
      "occurredAt": "2026-04-26T00:00:00.000Z"
    }
  },
  {
    "name": "non_matching",
    "body": "Your HDFC card statement is generated.",
    "expected": null
  }
]
```

- [ ] **Step 2: Test**

```ts
// src/sms/parsers/hdfcCc.test.ts
import fixtures from './__fixtures__/hdfcCc.json';
import { hdfcCc } from './hdfcCc';

describe('hdfcCc parser', () => {
  for (const f of fixtures) {
    test(f.name, () => {
      const got = hdfcCc(f.body, '2026-04-26T10:00:00.000Z');
      expect(got).toEqual(f.expected);
    });
  }
});
```

- [ ] **Step 3: Implement**

```ts
// src/sms/parsers/hdfcCc.ts
import type { Parser } from '../types';
import { parseAmountString } from '../../utils/money';
import { parseSmsDate } from '../../utils/date';

const DEBIT = /Spent\s+(Rs\.?[\d,]+(?:\.\d+)?)\s+On\s+HDFC\s+Bank\s+Card\s+(\d{4})\s+At\s+(.+?)\s+On\s+(\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})/i;

export const hdfcCc: Parser = (body, _receivedAt) => {
  const m = body.match(DEBIT);
  if (!m) return null;
  const amountPaise = parseAmountString(m[1]);
  if (amountPaise === null) return null;
  const occurredAt = parseSmsDate(m[4]);
  if (!occurredAt) return null;
  return {
    occurredAt,
    amountPaise,
    direction: 'debit',
    accountMatch: { bank: 'HDFC', kind: 'credit_card', last4: m[2] },
    merchantRaw: m[3].trim(),
  };
};
```

- [ ] **Step 4: Verify pass and commit**

```bash
npm test -- src/sms/parsers/hdfcCc.test.ts
git add src/sms/parsers/hdfcCc.ts src/sms/parsers/hdfcCc.test.ts src/sms/parsers/__fixtures__/hdfcCc.json
git commit -m "feat(sms): HDFC credit-card debit parser"
```

---

## Task 18: Axis credit-card parser

**Files:**
- Create: `src/sms/parsers/axisCc.ts`, `src/sms/parsers/axisCc.test.ts`, `src/sms/parsers/__fixtures__/axisCc.json`

- [ ] **Step 1: Synthetic fixtures**

```json
// src/sms/parsers/__fixtures__/axisCc.json
[
  {
    "name": "debit_swiggy",
    "body": "Thank you for using Axis Bank Credit Card no. XX5678 for Rs. 750.00 at SWIGGY on 26-04-26",
    "expected": {
      "amountPaise": 75000,
      "direction": "debit",
      "merchantRaw": "SWIGGY",
      "accountMatch": { "bank": "AXIS", "kind": "credit_card", "last4": "5678" },
      "occurredAt": "2026-04-26T00:00:00.000Z"
    }
  },
  {
    "name": "non_matching",
    "body": "Axis Bank: Your card statement is ready.",
    "expected": null
  }
]
```

- [ ] **Step 2: Test, fail, implement**

```ts
// src/sms/parsers/axisCc.test.ts
import fixtures from './__fixtures__/axisCc.json';
import { axisCc } from './axisCc';

describe('axisCc parser', () => {
  for (const f of fixtures) {
    test(f.name, () => {
      expect(axisCc(f.body, '2026-04-26T10:00:00.000Z')).toEqual(f.expected);
    });
  }
});
```

```ts
// src/sms/parsers/axisCc.ts
import type { Parser } from '../types';
import { parseAmountString } from '../../utils/money';
import { parseSmsDate } from '../../utils/date';

const DEBIT = /Axis\s+Bank\s+Credit\s+Card\s+no\.?\s+XX(\d{4})\s+for\s+(Rs\.?\s*[\d,]+(?:\.\d+)?)\s+at\s+(.+?)\s+on\s+(\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})/i;

export const axisCc: Parser = (body, _receivedAt) => {
  const m = body.match(DEBIT);
  if (!m) return null;
  const amountPaise = parseAmountString(m[2]);
  if (amountPaise === null) return null;
  const occurredAt = parseSmsDate(m[4]);
  if (!occurredAt) return null;
  return {
    occurredAt,
    amountPaise,
    direction: 'debit',
    accountMatch: { bank: 'AXIS', kind: 'credit_card', last4: m[1] },
    merchantRaw: m[3].trim(),
  };
};
```

- [ ] **Step 3: Verify pass and commit**

```bash
npm test -- src/sms/parsers/axisCc.test.ts
git add src/sms/parsers/axisCc.ts src/sms/parsers/axisCc.test.ts src/sms/parsers/__fixtures__/axisCc.json
git commit -m "feat(sms): Axis credit-card parser"
```

---

## Task 19: Account resolver and parser registration

**Files:**
- Create: `src/sms/resolveAccount.ts`, `src/sms/resolveAccount.test.ts`, `src/sms/registerParsers.ts`

- [ ] **Step 1: Test**

```ts
// src/sms/resolveAccount.test.ts
import { openDriver } from '../db/driver';
import { runMigrations } from '../db/migrations';
import { resolveSmsAccount } from './resolveAccount';
import type { DbDriver } from '../db/driver';

let db: DbDriver;
beforeEach(() => { db = openDriver(); runMigrations(db); });
afterEach(() => { db.close(); });

test('creates HDFC UPI account on first sight', () => {
  const a = resolveSmsAccount(db, { bank: 'HDFC', kind: 'upi', last4: '1234' });
  expect(a.name).toBe('HDFC UPI 1234');
});

test('reuses existing for same last4', () => {
  const a = resolveSmsAccount(db, { bank: 'HDFC', kind: 'credit_card', last4: '1234' });
  const b = resolveSmsAccount(db, { bank: 'HDFC', kind: 'credit_card', last4: '1234' });
  expect(b.id).toBe(a.id);
});

test('different name format for credit card', () => {
  const a = resolveSmsAccount(db, { bank: 'AXIS', kind: 'credit_card', last4: '5678' });
  expect(a.name).toBe('Axis CC 5678');
});
```

- [ ] **Step 2: Implement**

```ts
// src/sms/resolveAccount.ts
import type { DbDriver } from '../db/driver';
import type { AccountMatch } from './types';
import { findOrCreateAccount, type Account } from '../db/accounts';

export function resolveSmsAccount(db: DbDriver, match: AccountMatch): Account {
  const suggestedName = makeAccountName(match);
  return findOrCreateAccount(db, {
    bank: match.bank,
    kind: match.kind,
    last4: match.last4,
    suggestedName,
  });
}

function makeAccountName(m: AccountMatch): string {
  const bankShort = m.bank === 'HDFC' ? 'HDFC' : 'Axis';
  if (m.kind === 'upi') {
    return m.last4 ? `${bankShort} UPI ${m.last4}` : `${bankShort} UPI`;
  }
  // credit_card
  return `${bankShort} CC ${m.last4 ?? ''}`.trim();
}
```

- [ ] **Step 3: Register parsers**

```ts
// src/sms/registerParsers.ts
import { registerParser } from './parse';
import { hdfcUpi } from './parsers/hdfcUpi';
import { hdfcCc } from './parsers/hdfcCc';
import { axisCc } from './parsers/axisCc';

let registered = false;

export function registerAllParsers(): void {
  if (registered) return;
  registerParser('HDFC', hdfcUpi);
  registerParser('HDFC', hdfcCc);
  registerParser('AXIS', axisCc);
  registered = true;
}
```

- [ ] **Step 4: Verify pass and commit**

```bash
npm test -- src/sms/resolveAccount.test.ts
git add src/sms
git commit -m "feat(sms): account resolver and parser registry"
```

---

## Task 20: Backfill orchestration

**Files:**
- Create: `src/sms/backfill.ts`, `src/sms/backfill.test.ts`

- [ ] **Step 1: Failing test**

```ts
// src/sms/backfill.test.ts
import { openDriver } from '../db/driver';
import { runMigrations } from '../db/migrations';
import { seedBuiltinCategories } from '../db/categories';
import { _resetParsers } from './parse';
import { registerAllParsers } from './registerParsers';
import { backfill } from './backfill';
import { listTransactions } from '../db/transactions';
import type { DbDriver } from '../db/driver';

let db: DbDriver;
beforeEach(() => {
  db = openDriver();
  runMigrations(db);
  seedBuiltinCategories(db);
  _resetParsers();
  registerAllParsers();
});
afterEach(() => { db.close(); });

test('parses + categorizes + inserts SMS feed', () => {
  const sms = [
    { sender: 'HDFCBK', body: 'Sent Rs.450.00 From HDFC Bank A/C *1234 To ZOMATO On 26-04-26 Ref 1', receivedAt: '2026-04-26T10:00:00.000Z' },
    { sender: 'HDFCBK', body: 'Spent Rs.1,250.00 On HDFC Bank Card 1234 At AMAZON On 26-04-26', receivedAt: '2026-04-26T11:00:00.000Z' },
    { sender: 'AxisBk', body: 'Thank you for using Axis Bank Credit Card no. XX5678 for Rs. 750.00 at SWIGGY on 26-04-26', receivedAt: '2026-04-26T12:00:00.000Z' },
    { sender: 'PROMO', body: 'unrelated promo', receivedAt: '2026-04-26T13:00:00.000Z' },
    { sender: 'HDFCBK', body: 'Your HDFC balance is Rs.12345.67 as on 26-04-26', receivedAt: '2026-04-26T14:00:00.000Z' },
  ];

  const result = backfill(db, sms);
  expect(result.parsed).toBe(3);
  expect(result.unparsed).toBe(1);   // HDFC balance message
  expect(result.ignored).toBe(1);    // PROMO
  expect(result.duplicates).toBe(0);

  const txns = listTransactions(db, {});
  expect(txns).toHaveLength(3);
  // ZOMATO and SWIGGY should be auto-categorized to Food via seed
  const zomato = txns.find(t => t.merchant_raw === 'ZOMATO');
  expect(zomato?.category_id).not.toBeNull();
});

test('is idempotent — re-running same SMS produces no duplicates', () => {
  const sms = [
    { sender: 'HDFCBK', body: 'Sent Rs.450.00 From HDFC Bank A/C *1234 To ZOMATO On 26-04-26 Ref 1', receivedAt: '2026-04-26T10:00:00.000Z' },
  ];
  backfill(db, sms);
  const second = backfill(db, sms);
  expect(second.duplicates).toBe(1);
  expect(second.parsed).toBe(0);  // parsed counts only successful inserts
  expect(listTransactions(db, {})).toHaveLength(1);
});
```

- [ ] **Step 2: Implement**

```ts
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
    const txn = parseSms(row);
    if (!txn) {
      unparsed++;
      logUnparsed(db, row);
      continue;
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
```

- [ ] **Step 3: Verify pass and commit**

```bash
npm test -- src/sms/backfill.test.ts
git add src/sms/backfill.ts src/sms/backfill.test.ts
git commit -m "feat(sms): backfill pipeline (parse → categorize → dedupe → insert)"
```

---

## Task 21: Native SMS reader wrapper

**Files:**
- Create: `src/sms/inbox.ts`
- Modify: `package.json`, `app.json`

> **Note:** This wraps a native module that cannot run in Node tests. We test the pure parts (parsers, backfill) thoroughly above; this task is a thin runtime adapter that we'll smoke-test on the actual device.

- [ ] **Step 1: Install SMS lib**

```bash
npx expo install react-native-get-sms-android
```

If `expo install` rejects it (not in the Expo registry), use `npm install react-native-get-sms-android`. The dev build will pick it up via autolinking.

- [ ] **Step 2: Add to app.json plugins**

In `app.json` under `expo`, add:

```json
"plugins": [
  ["expo-build-properties", { "android": { "compileSdkVersion": 34, "targetSdkVersion": 34, "minSdkVersion": 24 } }]
],
"android": {
  "package": "com.aditya.expensetracker",
  "permissions": ["READ_SMS", "RECEIVE_SMS"]
}
```

> **Spec deviation note:** The spec said "we do not declare INTERNET". The `permissions` array above is an *allowlist* — Android-build will only emit these permissions plus what core RN libraries strictly require. If you audit `android/app/src/main/AndroidManifest.xml` after `expo prebuild` and find `INTERNET` still listed (typically added by `expo-updates`), you can strip it by editing the generated manifest with a `tools:node="remove"` override, or by uninstalling `expo-updates` (we don't use OTA updates for a sideloaded personal app — safe to remove). This is an audit task, not a blocker for M1 acceptance.

Install the build-properties plugin:

```bash
npx expo install expo-build-properties
```

- [ ] **Step 3: Wrapper**

Create `src/sms/inbox.ts`:

```ts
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
```

- [ ] **Step 4: Commit**

```bash
git add src/sms/inbox.ts app.json package.json package-lock.json
git commit -m "feat(sms): native SMS inbox wrapper (Android-only)"
```

---

## Task 22: Permissions hook

**Files:**
- Create: `src/permissions.ts`

- [ ] **Step 1: Implement**

```ts
// src/permissions.ts
import { PermissionsAndroid, Platform } from 'react-native';

export type SmsPermissionStatus = 'granted' | 'denied' | 'never_ask_again';

export async function requestSmsPermission(): Promise<SmsPermissionStatus> {
  if (Platform.OS !== 'android') return 'denied';
  const result = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.READ_SMS,
    PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
  ]);
  const read = result[PermissionsAndroid.PERMISSIONS.READ_SMS];
  if (read === 'granted') return 'granted';
  if (read === 'never_ask_again') return 'never_ask_again';
  return 'denied';
}

export async function checkSmsPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  return PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_SMS);
}
```

- [ ] **Step 2: Commit**

```bash
git add src/permissions.ts
git commit -m "feat: SMS permission request + check helpers"
```

---

## Task 23: App shell and navigation

**Files:**
- Create: `app/navigation/RootNavigator.tsx`
- Modify: `App.tsx`

- [ ] **Step 1: Install navigation deps**

```bash
npx expo install @react-navigation/native @react-navigation/native-stack react-native-screens react-native-safe-area-context
```

- [ ] **Step 2: Create root navigator**

Create `app/navigation/RootNavigator.tsx`:

```tsx
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NavigationContainer } from '@react-navigation/native';
import OnboardingScreen from '../screens/Onboarding';
import TransactionsScreen from '../screens/Transactions';
import TransactionDetailScreen from '../screens/TransactionDetail';

export type RootStackParamList = {
  Onboarding: undefined;
  Transactions: undefined;
  TransactionDetail: { id: number };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export interface RootNavigatorProps {
  initialRoute: 'Onboarding' | 'Transactions';
}

export default function RootNavigator({ initialRoute }: RootNavigatorProps) {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName={initialRoute}>
        <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Transactions" component={TransactionsScreen} options={{ title: 'Transactions' }} />
        <Stack.Screen name="TransactionDetail" component={TransactionDetailScreen} options={{ title: 'Transaction' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
```

- [ ] **Step 3: Wire `App.tsx`**

Replace `App.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { ActivityIndicator, View, StyleSheet } from 'react-native';
import RootNavigator from './app/navigation/RootNavigator';
import { getDb } from './src/db';
import { seedBuiltinCategories } from './src/db/categories';
import { registerAllParsers } from './src/sms/registerParsers';
import { checkSmsPermission } from './src/permissions';

export default function App() {
  const [ready, setReady] = useState(false);
  const [initialRoute, setInitialRoute] = useState<'Onboarding' | 'Transactions'>('Onboarding');

  useEffect(() => {
    (async () => {
      // One-time setup
      const db = getDb();
      seedBuiltinCategories(db);
      registerAllParsers();

      const granted = await checkSmsPermission();
      setInitialRoute(granted ? 'Transactions' : 'Onboarding');
      setReady(true);
    })();
  }, []);

  if (!ready) {
    return <View style={styles.center}><ActivityIndicator size="large" /></View>;
  }
  return <RootNavigator initialRoute={initialRoute} />;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
```

- [ ] **Step 4: Commit (compiles but screens still placeholders — OK)**

```bash
git add app/ App.tsx package.json package-lock.json
git commit -m "feat(app): root navigation and one-time bootstrap"
```

---

## Task 24: Onboarding screen (permission + first backfill)

**Files:**
- Create: `app/screens/Onboarding.tsx`

- [ ] **Step 1: Implement**

```tsx
// app/screens/Onboarding.tsx
import { useState } from 'react';
import { View, Text, Button, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { requestSmsPermission } from '../../src/permissions';
import { readInbox } from '../../src/sms/inbox';
import { backfill } from '../../src/sms/backfill';
import { getDb } from '../../src/db';

type Props = NativeStackScreenProps<RootStackParamList, 'Onboarding'>;

const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000;

export default function OnboardingScreen({ navigation }: Props) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function onContinue() {
    setBusy(true);
    setStatus('Requesting permission…');
    const perm = await requestSmsPermission();
    if (perm !== 'granted') {
      setBusy(false);
      Alert.alert(
        'Permission required',
        'This app needs SMS read access to track your bank transactions. ' +
        'No data leaves your phone.',
      );
      return;
    }
    setStatus('Reading SMS inbox…');
    const since = Date.now() - SIX_MONTHS_MS;
    const sms = await readInbox({ minDateMs: since });
    setStatus(`Parsing ${sms.length} messages…`);
    const result = backfill(getDb(), sms);
    setBusy(false);
    Alert.alert(
      'Backfill complete',
      `Imported: ${result.parsed}\nDuplicates: ${result.duplicates}\nUnparsed: ${result.unparsed}\nIgnored (non-bank): ${result.ignored}`,
      [{ text: 'OK', onPress: () => navigation.replace('Transactions') }]
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Expense Tracker</Text>
      <Text style={styles.body}>
        This app reads bank SMS from HDFC and Axis to track your spending.
        All data stays on this phone — nothing is uploaded.
      </Text>
      {busy ? (
        <>
          <ActivityIndicator />
          <Text style={styles.body}>{status}</Text>
        </>
      ) : (
        <Button title="Grant access and import" onPress={onContinue} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: 'center' },
  title: { fontSize: 28, fontWeight: '700', marginBottom: 16 },
  body: { fontSize: 16, marginBottom: 24, lineHeight: 22 },
});
```

- [ ] **Step 2: Commit**

```bash
git add app/screens/Onboarding.tsx
git commit -m "feat(app): onboarding screen with first-run backfill"
```

---

## Task 25: Transactions list screen

**Files:**
- Create: `app/screens/Transactions.tsx`, `app/components/TransactionRow.tsx`, `app/hooks/useTransactions.ts`

- [ ] **Step 1: Hook to load txns reactively**

```tsx
// app/hooks/useTransactions.ts
import { useCallback, useEffect, useState } from 'react';
import { listTransactions } from '../../src/db/transactions';
import { getDb } from '../../src/db';
import type { Transaction } from '../../src/db/transactions';

export function useTransactions() {
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const reload = useCallback(() => {
    setTxns(listTransactions(getDb(), { limit: 500 }));
  }, []);

  useEffect(() => { reload(); }, [reload]);

  return { txns, refreshing, setRefreshing, reload };
}
```

- [ ] **Step 2: Row component**

```tsx
// app/components/TransactionRow.tsx
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { paiseToDisplay } from '../../src/utils/money';
import { listCategories } from '../../src/db/categories';
import { getDb } from '../../src/db';
import type { Transaction } from '../../src/db/transactions';

export interface TransactionRowProps {
  txn: Transaction;
  onPress: () => void;
}

export default function TransactionRow({ txn, onPress }: TransactionRowProps) {
  const cats = listCategories(getDb());
  const cat = cats.find(c => c.id === txn.category_id);
  const isDebit = txn.direction === 'debit';
  return (
    <Pressable onPress={onPress} style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.merchant} numberOfLines={1}>{txn.merchant_raw ?? '(unknown)'}</Text>
        <Text style={styles.sub}>{cat?.name ?? 'Misc'}</Text>
      </View>
      <Text style={[styles.amount, { color: isDebit ? '#c0392b' : '#27ae60' }]}>
        {isDebit ? '-' : '+'}{paiseToDisplay(txn.amount_paise)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', padding: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#ccc', alignItems: 'center' },
  merchant: { fontSize: 16, fontWeight: '500' },
  sub: { fontSize: 13, color: '#666', marginTop: 2 },
  amount: { fontSize: 16, fontWeight: '600' },
});
```

- [ ] **Step 3: Screen**

```tsx
// app/screens/Transactions.tsx
import { FlatList, RefreshControl, View, Text, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useTransactions } from '../hooks/useTransactions';
import TransactionRow from '../components/TransactionRow';
import { useForegroundRescan } from '../hooks/useForegroundRescan';
import { istCalendarDay } from '../../src/utils/date';
import { readInbox } from '../../src/sms/inbox';
import { backfill } from '../../src/sms/backfill';
import { getDb } from '../../src/db';

type Props = NativeStackScreenProps<RootStackParamList, 'Transactions'>;

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export default function TransactionsScreen({ navigation }: Props) {
  const { txns, refreshing, setRefreshing, reload } = useTransactions();
  useForegroundRescan(reload);

  const grouped = groupByDay(txns);

  async function onPullRefresh() {
    setRefreshing(true);
    try {
      const sms = await readInbox({ minDateMs: Date.now() - SEVEN_DAYS_MS });
      backfill(getDb(), sms);
      reload();
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <FlatList
      data={grouped}
      keyExtractor={(g) => g.day}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onPullRefresh} />}
      renderItem={({ item }) => (
        <View>
          <Text style={styles.dayHeader}>{item.day}</Text>
          {item.txns.map(t => (
            <TransactionRow key={t.id} txn={t} onPress={() => navigation.navigate('TransactionDetail', { id: t.id })} />
          ))}
        </View>
      )}
      ListEmptyComponent={<View style={styles.empty}><Text>No transactions yet.</Text></View>}
    />
  );
}

function groupByDay(txns: ReturnType<typeof useTransactions>['txns']) {
  const map = new Map<string, typeof txns>();
  for (const t of txns) {
    const day = istCalendarDay(t.occurred_at);
    if (!map.has(day)) map.set(day, []);
    map.get(day)!.push(t);
  }
  return Array.from(map.entries()).map(([day, txns]) => ({ day, txns }));
}

const styles = StyleSheet.create({
  dayHeader: { padding: 10, backgroundColor: '#f4f4f4', fontWeight: '600' },
  empty: { padding: 40, alignItems: 'center' },
});
```

- [ ] **Step 4: Commit**

```bash
git add app/
git commit -m "feat(app): transactions list screen grouped by IST day"
```

---

## Task 26: Foreground rescan hook

**Files:**
- Create: `app/hooks/useForegroundRescan.ts`

- [ ] **Step 1: Implement**

```ts
// app/hooks/useForegroundRescan.ts
import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { readInbox } from '../../src/sms/inbox';
import { backfill } from '../../src/sms/backfill';
import { getDb } from '../../src/db';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * On every transition to active state, scan the last 7 days of SMS and
 * run backfill. Dedupe ensures this is idempotent. Calls onDone when finished
 * so the caller can refresh the UI.
 */
export function useForegroundRescan(onDone: () => void) {
  const inFlight = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function rescan() {
      if (inFlight.current) return;
      inFlight.current = true;
      try {
        const since = Date.now() - SEVEN_DAYS_MS;
        const sms = await readInbox({ minDateMs: since });
        backfill(getDb(), sms);
        if (!cancelled) onDone();
      } finally {
        inFlight.current = false;
      }
    }

    rescan();  // initial

    const sub = AppState.addEventListener('change', (s: AppStateStatus) => {
      if (s === 'active') rescan();
    });
    return () => { cancelled = true; sub.remove(); };
  }, [onDone]);
}
```

- [ ] **Step 2: Commit**

```bash
git add app/hooks/useForegroundRescan.ts
git commit -m "feat(app): rescan SMS on every app foreground"
```

---

## Task 27: Transaction detail and category picker

**Files:**
- Create: `app/screens/TransactionDetail.tsx`, `app/components/CategoryPicker.tsx`

- [ ] **Step 1: Category picker**

```tsx
// app/components/CategoryPicker.tsx
import { Modal, View, Text, Pressable, FlatList, StyleSheet, Switch } from 'react-native';
import { useState, useEffect } from 'react';
import { listCategories, type Category } from '../../src/db/categories';
import { getDb } from '../../src/db';

export interface CategoryPickerProps {
  visible: boolean;
  onCancel: () => void;
  onPick: (categoryId: number, bulkPast: boolean) => void;
  initialBulk?: boolean;
}

export default function CategoryPicker({ visible, onCancel, onPick, initialBulk = true }: CategoryPickerProps) {
  const [cats, setCats] = useState<Category[]>([]);
  const [bulk, setBulk] = useState(initialBulk);

  useEffect(() => {
    if (visible) setCats(listCategories(getDb()));
  }, [visible]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <View style={styles.container}>
        <Text style={styles.title}>Pick a category</Text>
        <View style={styles.bulkRow}>
          <Text>Apply to all past transactions from this merchant</Text>
          <Switch value={bulk} onValueChange={setBulk} />
        </View>
        <FlatList
          data={cats}
          keyExtractor={c => String(c.id)}
          renderItem={({ item }) => (
            <Pressable onPress={() => onPick(item.id, bulk)} style={styles.row}>
              <Text style={styles.rowText}>{item.name}</Text>
            </Pressable>
          )}
        />
        <Pressable onPress={onCancel} style={styles.cancel}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  title: { fontSize: 22, fontWeight: '700', marginBottom: 12 },
  bulkRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { padding: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#eee' },
  rowText: { fontSize: 16 },
  cancel: { padding: 16, alignItems: 'center' },
  cancelText: { color: '#888', fontSize: 16 },
});
```

- [ ] **Step 2: Detail screen**

```tsx
// app/screens/TransactionDetail.tsx
import { useState, useEffect } from 'react';
import { View, Text, Button, StyleSheet, Alert, ScrollView } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { getTransaction, updateTransactionCategory, type Transaction } from '../../src/db/transactions';
import { listCategories } from '../../src/db/categories';
import { learnAndApply } from '../../src/categorize/learn';
import { getDb } from '../../src/db';
import { paiseToDisplay } from '../../src/utils/money';
import CategoryPicker from '../components/CategoryPicker';

type Props = NativeStackScreenProps<RootStackParamList, 'TransactionDetail'>;

export default function TransactionDetailScreen({ route, navigation }: Props) {
  const { id } = route.params;
  const [txn, setTxn] = useState<Transaction | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    setTxn(getTransaction(getDb(), id));
  }, [id]);

  if (!txn) return <View style={styles.container}><Text>Loading…</Text></View>;

  const cat = listCategories(getDb()).find(c => c.id === txn.category_id);

  function onPickCategory(categoryId: number, bulkPast: boolean) {
    const db = getDb();
    updateTransactionCategory(db, id, categoryId);
    let applied = 0;
    if (txn!.merchant_norm) {
      applied = learnAndApply(db, { merchantNorm: txn!.merchant_norm, categoryId, bulkPast });
    }
    setPickerOpen(false);
    setTxn(getTransaction(db, id));
    if (bulkPast && applied > 1) {
      Alert.alert('Applied', `Recategorized ${applied} past transactions from this merchant.`);
    }
  }

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.amount}>{txn.direction === 'debit' ? '-' : '+'}{paiseToDisplay(txn.amount_paise)}</Text>
      <Text style={styles.merchant}>{txn.merchant_raw}</Text>
      <Field label="Category" value={cat?.name ?? 'Misc (uncategorized)'} />
      <Button title="Change category" onPress={() => setPickerOpen(true)} />
      <Field label="When" value={new Date(txn.occurred_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} />
      <Field label="Direction" value={txn.direction} />
      <Field label="Source" value={txn.source} />
      <Text style={styles.label}>Description</Text>
      <Text style={styles.desc}>{txn.description ?? '—'}</Text>
      <CategoryPicker visible={pickerOpen} onCancel={() => setPickerOpen(false)} onPick={onPickCategory} />
    </ScrollView>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ marginVertical: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  amount: { fontSize: 32, fontWeight: '700' },
  merchant: { fontSize: 20, marginBottom: 16 },
  label: { fontSize: 12, color: '#888', textTransform: 'uppercase', marginTop: 12 },
  value: { fontSize: 16 },
  desc: { fontSize: 16, color: '#444' },
});
```

- [ ] **Step 3: Commit**

```bash
git add app/
git commit -m "feat(app): transaction detail with learning category picker"
```

---

## Task 28: Wire up everything and typecheck

**Files:**
- Modify: any rough edges from prior tasks

- [ ] **Step 1: Run full test suite**

```bash
npm test
```

Expected: all tests pass.

- [ ] **Step 2: Typecheck**

```bash
npm run typecheck
```

Expected: 0 errors.

- [ ] **Step 3: Fix any issues inline**

Common issues:
- Forgotten import in `App.tsx` or screens
- `any` casts that TS now flags
- Unused variable warnings (delete them)

- [ ] **Step 4: Commit any fixups**

```bash
git add -A
git commit -m "chore: fix typecheck and test issues from M1 wiring"
```

---

## Task 29: Build the APK

**Files:**
- Create: `docs/build-and-install.md`

- [ ] **Step 1: Prebuild**

```bash
npm run prebuild
```

This generates the `android/` folder. Commit it:

```bash
git add android/ ios/  # ios appears even though we don't use it
git commit -m "chore: expo prebuild output"
```

- [ ] **Step 2: Build APK**

If you have Android SDK + JDK installed locally:

```bash
npm run build:apk
```

If not, use EAS cloud (free tier):

```bash
npx eas-cli login
npx eas-cli build --platform android --profile preview
```

Result: a downloadable `.apk` URL.

- [ ] **Step 3: Document install procedure**

Create `docs/build-and-install.md`:

```markdown
# Build and install

## Local build (requires Android SDK + JDK 17)

    npm run prebuild        # one-time, after dependency changes
    npm run build:apk       # produces a .apk in build/

## Cloud build (no local SDK needed)

    npx eas-cli login
    npx eas-cli build --platform android --profile preview
    # follow the link in output, download the .apk

## Install on phone

1. Enable USB debugging on the phone (Settings → Developer options).
2. Plug phone in via USB, accept the trust prompt.
3. From this directory:

       adb install path/to/expense-tracker.apk

   Or, transfer the .apk to the phone and tap it to install (must allow
   "Install unknown apps" for your file manager).

4. On first launch, grant the SMS permission. The app will read the
   last 180 days of SMS and populate the transactions list.

## Updating

After code changes, rebuild and reinstall:

    adb install -r path/to/expense-tracker.apk

`-r` reinstalls without losing app data (your local DB stays put).
```

- [ ] **Step 4: Commit**

```bash
git add docs/build-and-install.md
git commit -m "docs: build and install instructions"
```

---

## Task 30: Real-fixture calibration (blocks on user input)

> **This task is blocked until you provide real anonymized SMS samples.** Aim for ~30 messages covering: HDFC UPI debit, HDFC UPI credit, HDFC UPI refund, HDFC CC debit, HDFC CC EMI, HDFC CC reversal, Axis CC debit. Place them in `src/sms/parsers/__fixtures__/real/` as JSON arrays in the same shape as the synthetic fixtures.

**Files:**
- Modify: `src/sms/parsers/{hdfcUpi,hdfcCc,axisCc}.ts`
- Create: `src/sms/parsers/__fixtures__/real/{hdfcUpi,hdfcCc,axisCc}.json`

- [ ] **Step 1: Add real fixtures**

Drop the user-provided JSON files into `src/sms/parsers/__fixtures__/real/`. Each entry has `name`, `body`, `expected` keys (same schema as synthetic).

- [ ] **Step 2: Extend parser tests to load both**

In each parser test (`hdfcUpi.test.ts`, `hdfcCc.test.ts`, `axisCc.test.ts`), import the real fixtures and concat:

```ts
import synthetic from './__fixtures__/hdfcUpi.json';
import real from './__fixtures__/real/hdfcUpi.json';
const fixtures = [...synthetic, ...real];
```

- [ ] **Step 3: Run tests; for each failure, adjust the parser regex**

```bash
npm test -- src/sms/parsers
```

Expand each parser's regex set to handle the real format. Often you'll need:
- An optional comma in amounts (already handled).
- Different "Spent" / "Sent" / "Charged" verbs.
- Time-of-day appended to date.
- Extra suffix (Avl Bal, Ref number, "Not You? Call ...").

When a fixture genuinely shouldn't match (e.g., a balance-check SMS), set `expected: null` and the existing failure path covers it.

- [ ] **Step 4: Re-run full suite, typecheck, rebuild**

```bash
npm test && npm run typecheck && npm run build:apk
```

- [ ] **Step 5: Manual QA on device**

1. Reinstall the new APK.
2. Compare last 30 days' app totals to a downloaded HDFC statement for the same range.
3. Acceptance: every real txn appears; no more than 1 false positive per 100 SMS.
4. For any drift, capture the SMS body, add it to fixtures with the correct expected output, adjust regex, repeat.

- [ ] **Step 6: Commit**

```bash
git add src/sms/parsers
git commit -m "feat(sms): calibrate parsers against real anonymized fixtures"
```

---

## What's *not* in M1 (deferred milestones)

- **M2** — Excel/CSV imports (Paytm, HDFC statement, Axis CC statement, generic CSV with column mapper).
- **M3** — Summary screen with month totals, category breakdown, account breakdown.
- **M4** — Backup/restore JSON, Settings screen, account/category management UI, manual transaction entry, live SMS receiver while app is killed (custom native module).

After M1 lands and you've used it for a week, I'll write each subsequent plan against the real shape of the data and any pain points you discover.
