# Expense Tracker — Design Spec

**Date:** 2026-04-27
**Status:** Approved (pending written-spec review)
**Owner:** Aditya Bhardwaj (personal-use app)

## 1. Goal

A personal Android app that tracks Indian UPI and credit-card spending by reading bank/UPI SMS, with manual entry, Excel import, and category management. Single-user, single-device-at-a-time, offline-first, sideloaded (no Play Store).

## 2. Scope

### In scope (v1)
- Read SMS from HDFC Bank (UPI + credit card) and Axis Bank (credit card).
- Parse with deterministic regex per sender format. Tag each transaction with source account.
- Auto-categorize via hybrid: built-in seed merchant rules + learned merchant→category mapping. Default `Misc`.
- Manual transaction entry (cash, anything missed).
- Excel/CSV import: dedicated importers for **Paytm history export**, **HDFC bank statement**, **Axis credit card statement (XLSX)**, plus a generic CSV importer with column mapping.
- Deduplication on import: match by `(date ± 1 day, amount, account)`.
- Local SQLite storage (`expo-sqlite`).
- Backup to file (JSON) via Android share sheet; restore from file.
- First-run backfill: read last 6 months of SMS inbox (configurable).
- Screens: Transactions list, Add transaction, Categorize queue, Summary, Settings.

### Out of scope (v1)
- PDF statement parsing (user exports XLSX from netbanking instead).
- Cloud sync / multi-device.
- iOS (iOS does not allow SMS read access).
- LLM-based parsing fallback.
- Play Store distribution.
- Multi-user / authentication.
- Investment/asset tracking — expenses only.
- Budgets, alerts, recurring-transaction prediction (potential v2).

## 3. Architecture

### 3.1 Platform
- **Expo with custom dev build** (prebuild flow). Built locally with `eas build --platform android --profile preview` or `expo run:android`. APK sideloaded to phone via USB.
- **TypeScript** throughout.
- **React Navigation** (bottom tabs + stack).
- **State**: Zustand or React Context — pick one in plan phase based on simplicity. Keep state thin; SQLite is source of truth.

### 3.2 Native modules
- **`expo-sqlite`** — local DB.
- **`expo-file-system`** + **`expo-sharing`** + **`expo-document-picker`** — backup/restore and importing files.
- **`react-native-get-sms-android`** (or equivalent) — SMS inbox read access. Requires custom dev build (no Expo Go).
- **`xlsx`** (SheetJS) — parse XLSX in JS.
- **Background SMS receiver** — see §3.4.

### 3.3 Permissions (AndroidManifest)
- `READ_SMS` — required.
- `RECEIVE_SMS` — required for live capture of new SMS.
- File imports use `expo-document-picker` (Storage Access Framework) — **no storage permission required** on Android 10+.
- No internet permission required for core functionality. We do not declare `INTERNET` in the manifest — this guarantees SMS data never leaves the device.

### 3.4 SMS capture flow

The **primary** capture path is backfill-on-foreground. Live capture is a best-effort enhancement.

1. **Backfill (primary, always works)** — on first launch, on every foreground, and via Settings → "Re-scan SMS inbox", query the SMS inbox for the configured window (default 180 days for first-run, 7 days for routine foreground rescan), filter to known senders (`*HDFC*`, `*AXIS*` and similar — see §5), parse, dedupe against existing DB, insert. This guarantees no SMS is missed regardless of OS-level kill behavior.

2. **Live capture (best-effort)** — a foreground JS subscriber via the SMS-listener library captures new SMS while the app is open and writes them to `sms_inbox_queue` for parsing. **While the app is killed, live capture may not fire** — Android battery managers (especially on Xiaomi/OnePlus) restrict broadcast receivers, and Expo dev-build constraints make a reliable headless receiver non-trivial. This is acceptable because the next foreground triggers a backfill that picks up everything missed.

A custom native broadcast receiver that writes directly to SQLite while the app is killed is **out of scope for v1**. If foreground-only live capture proves annoying in practice, it can be added in v2. Backfill is the load-bearing path.

### 3.5 Module boundaries

```
app/
  screens/         # one folder per screen (Transactions, AddTxn, Categorize, Summary, Settings)
  components/      # presentational, reusable
  navigation/      # React Navigation setup
  store/           # Zustand stores (or context)

src/
  db/              # SQLite schema, migrations, query helpers (one file per entity)
  sms/
    senders.ts     # known sender allowlist
    parsers/       # one file per format: hdfc-upi.ts, hdfc-cc.ts, axis-cc.ts
    parse.ts       # dispatch: sender → parser
    backfill.ts    # inbox scan + insert
    receiver.ts    # broadcast receiver bridge
  import/
    paytm.ts
    hdfc-statement.ts
    axis-cc-statement.ts
    generic-csv.ts
    dedupe.ts
  categorize/
    seed-rules.ts  # built-in merchant→category dictionary
    learn.ts       # learned-rule lookup + write
    apply.ts       # categorize(txn) → category
  backup/
    export.ts
    import.ts
  utils/
    money.ts       # paise integer math
    date.ts
```

Each unit has one purpose, communicates through a typed interface, and is testable in isolation. Parsers in particular are pure functions: `(rawSms, sender, receivedAt) → ParsedTxn | null`.

## 4. Data model

All amounts stored as **integer paise** (no floats). All timestamps stored as **ISO-8601 UTC strings**; display in IST.

### 4.1 Tables

```sql
-- Source accounts: one row per (bank, instrument)
CREATE TABLE accounts (
  id           INTEGER PRIMARY KEY,
  name         TEXT NOT NULL,            -- "HDFC UPI", "HDFC Credit Card 1234", "Axis Credit Card 5678", "Cash"
  kind         TEXT NOT NULL,            -- 'upi' | 'credit_card' | 'cash' | 'other'
  bank         TEXT,                     -- 'HDFC' | 'AXIS' | NULL
  last4        TEXT,                     -- last 4 digits if credit card
  active       INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE categories (
  id           INTEGER PRIMARY KEY,
  name         TEXT NOT NULL UNIQUE,
  icon         TEXT,
  color        TEXT,
  is_builtin   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE transactions (
  id            INTEGER PRIMARY KEY,
  occurred_at   TEXT NOT NULL,           -- ISO-8601 UTC
  amount_paise  INTEGER NOT NULL,        -- always positive
  direction     TEXT NOT NULL,           -- 'debit' | 'credit'
  account_id    INTEGER NOT NULL REFERENCES accounts(id),
  category_id   INTEGER REFERENCES categories(id),  -- NULL = uncategorized (Misc)
  merchant_raw  TEXT,                    -- raw merchant string from SMS/import
  merchant_norm TEXT,                    -- lowercased, trimmed for matching
  description   TEXT,                    -- user-editable note
  source        TEXT NOT NULL,           -- 'sms' | 'import:paytm' | 'import:hdfc' | 'import:axis' | 'import:csv' | 'manual'
  source_ref    TEXT,                    -- SMS body hash or import row hash, for traceability
  dedupe_key    TEXT NOT NULL,           -- see §4.2
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE INDEX idx_txn_dedupe ON transactions(dedupe_key);
CREATE INDEX idx_txn_occurred ON transactions(occurred_at);
CREATE INDEX idx_txn_category ON transactions(category_id);

CREATE TABLE merchant_rules (
  id            INTEGER PRIMARY KEY,
  pattern       TEXT NOT NULL UNIQUE,    -- normalized merchant key (e.g., 'zomato', 'swiggy')
  category_id   INTEGER NOT NULL REFERENCES categories(id),
  source        TEXT NOT NULL,           -- 'seed' | 'learned' | 'manual'
  created_at    TEXT NOT NULL
);

-- Live SMS capture queue (drained on app foreground)
CREATE TABLE sms_inbox_queue (
  id            INTEGER PRIMARY KEY,
  sender        TEXT NOT NULL,
  body          TEXT NOT NULL,
  received_at   TEXT NOT NULL,
  processed     INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```

### 4.2 Dedupe key

`dedupe_key = sha256(account_id + "|" + date(occurred_at, IST) + "|" + amount_paise + "|" + direction)`

- Date bucketed to IST calendar day (no time-of-day) so SMS-derived (precise time) and import-derived (often midnight or date-only) txns collapse.
- The `(date ± 1 day, amount, account)` rule applies as a secondary check at import time: if exact dedupe miss, search for matches within ±1 day before deciding to insert.
- Manual entries skip dedupe (always insert).

### 4.3 Built-in categories (seed)

`Food, Groceries, Transport, Shopping, Bills & Utilities, Entertainment, Health, Travel, Rent, Salary, Transfers, Misc`

User can add/rename/delete (deleting reassigns members to `Misc`). Built-in categories cannot be deleted but can be renamed.

### 4.4 Seed merchant rules

A starter dictionary in `categorize/seed-rules.ts` (illustrative, not exhaustive — full list finalized in plan):

| Pattern (normalized) | Category |
|---|---|
| `zomato`, `swiggy`, `dominos`, `mcdonalds`, `kfc`, `starbucks`, `chai\b`, `cafe` | Food |
| `bigbasket`, `blinkit`, `zepto`, `instamart`, `dmart`, `more\b` | Groceries |
| `uber`, `ola`, `rapido`, `irctc`, `redbus` | Transport |
| `amazon`, `flipkart`, `myntra`, `meesho`, `ajio` | Shopping |
| `airtel`, `jio`, `vi\b`, `bsnl`, `tatapower`, `bescom`, `act\b` | Bills & Utilities |
| `bookmyshow`, `netflix`, `spotify`, `hotstar`, `prime` | Entertainment |
| `apollo`, `pharmeasy`, `1mg`, `practo` | Health |
| `makemytrip`, `goibibo`, `cleartrip`, `airindia`, `indigo` | Travel |

Patterns matched as case-insensitive substrings against `merchant_norm`.

## 5. SMS parsing

### 5.1 Sender allowlist
Indian banks send from sender IDs that vary by telecom and time. Match using prefix/contains rules:

- HDFC: senders containing `HDFC` (e.g., `HDFCBK`, `VK-HDFCBK`, `JD-HDFCBK`, `AD-HDFCBK`).
- Axis: senders containing `AXIS` (e.g., `AxisBk`, `VK-AxisBk`, `AD-AXISBK`).

Unknown senders → ignored. The list lives in `src/sms/senders.ts` and is user-extensible from Settings.

### 5.2 Parsers

Each parser is a pure function. Below are representative formats — the plan phase finalizes the full regex set against a sample-SMS fixture file collected from the user's phone.

**HDFC UPI debit (illustrative format):**
> `Sent Rs.450.00 From HDFC Bank A/C *1234 To ZOMATO On 26-04-26 Ref 412345678901 ...`

Captures: amount, account-last4 (→ HDFC UPI account), merchant (`ZOMATO`), occurred_at (date only).

**HDFC UPI credit (illustrative):**
> `Received Rs.5000.00 in HDFC Bank A/C *1234 from JOHN DOE on 26-04-26 ...`

**HDFC credit-card debit (illustrative):**
> `Spent Rs.1,250.00 On HDFC Bank Card 1234 At AMAZON On 26-04-26. ...`

**Axis credit-card debit (illustrative):**
> `Thank you for using Axis Bank Credit Card no. XX5678 for Rs. 750.00 at SWIGGY on 26-04-26 ...`

Each parser returns `ParsedTxn | null`:

```ts
type ParsedTxn = {
  occurred_at: string;       // ISO UTC
  amount_paise: number;
  direction: 'debit' | 'credit';
  account_match: { bank: 'HDFC' | 'AXIS'; kind: 'upi' | 'credit_card'; last4?: string };
  merchant_raw: string;
};
```

Returning `null` means "did not match" — the SMS is logged to a `unparsed_sms` table (or a debug log table) so the user can extend regexes later. (Decision in plan: dedicated table vs. log file. Lean toward table for in-app viewer.)

### 5.3 Account mapping
Parser returns an `account_match` shape; a `resolveAccount(account_match)` helper finds-or-creates the matching `accounts` row. Last-4 disambiguates multiple cards on the same bank.

## 6. Categorization

Lookup order in `categorize/apply.ts`:

1. `learned` rule for `merchant_norm` (exact match).
2. `manual` rule (user-set in Settings).
3. `seed` rule (substring match).
4. Else → `Misc` (NULL `category_id`).

When the user manually changes a transaction's category, write/upsert a `learned` rule for that `merchant_norm` and offer to "apply to all past transactions from this merchant" (single-tap bulk recategorize).

## 7. Excel/CSV import

### 7.1 Import flow
1. User taps Settings → Import → picks source type (Paytm / HDFC Statement / Axis CC / Generic CSV).
2. Document picker → user picks file.
3. Importer parses with `xlsx` (or CSV reader for `.csv`) → array of `ParsedTxn`.
4. Each row dedupe-keyed; existing matches skipped, new rows inserted with `source = 'import:<type>'`.
5. Summary screen: "X imported, Y duplicates skipped, Z errors."

### 7.2 Per-source notes
- **Paytm**: detect `Paytm Wallet` vs UPI vs bank — for v1, treat all as one synthetic "Paytm" account unless the row clearly says "UPI from HDFC ...". Plan phase finalizes column mapping against a real Paytm export.
- **HDFC statement**: use Narration to derive merchant; UPI rows have a recognizable `UPI-` prefix. Withdrawal/Deposit columns drive direction.
- **Axis CC statement**: typical layout has Date / Description / Amount / Type. Map accordingly.
- **Generic CSV**: user-driven column mapping UI (which column is Date / Description / Amount / Direction). Mapping is saved per file-shape (hash of header row) for reuse.

### 7.3 Statement vs SMS overlap
A user might import a HDFC statement covering a period already captured via SMS. Dedupe handles this: same `(account, IST-date, amount, direction)` collapses. The user sees one row, not two. The earlier-inserted row wins; later imports update only the `description` field if it was empty.

## 8. Backup & restore

### 8.1 Format
Single JSON file:

```json
{
  "schema_version": 1,
  "exported_at": "2026-04-27T10:00:00Z",
  "accounts": [...],
  "categories": [...],
  "merchant_rules": [...],
  "transactions": [...],
  "settings": {...}
}
```

### 8.2 Flow
- **Export**: Settings → "Backup now" → write JSON to app cache → open Android share sheet (`expo-sharing`). User saves to Drive / sends to themselves.
- **Restore**: Settings → "Restore from backup" → document picker → confirm "this will replace current data" → wipe tables → bulk insert.
- **Migrations**: `schema_version` checked on restore; older versions run forward migrations.

## 9. Screens

### 9.1 Transactions (Home tab)
- Header: month picker, account filter, category filter, search.
- List: chronological, grouped by day. Each row: icon, merchant, amount (red=debit, green=credit), category chip.
- Tap row → detail view (full SMS body, edit category/description).
- Swipe row → quick recategorize.
- FAB → Add manual transaction.

### 9.2 Add transaction
- Form: amount, direction, account (defaults to Cash), category, merchant, occurred_at, description.
- Manual entries marked `source = 'manual'`, no dedupe.

### 9.3 Categorize queue
- Filter to `category_id IS NULL` (Misc).
- One transaction at a time, full-screen card. Buttons: top 6 categories + "More". After tap, `learned` rule written, next card.
- "Bulk apply to all past from this merchant" toggle.

### 9.4 Summary
- Current month total spent (debits only by default; toggle for credits).
- Stacked bar: by category. Donut: by account.
- Comparison: this month vs last month total.
- Drill-down: tap category → filtered Transactions view.

### 9.5 Settings
- Categories (add/rename/delete).
- Merchant rules (view/edit/delete learned rules).
- Accounts (rename, mark inactive).
- Import (4 buttons + generic CSV).
- Backup / Restore.
- "Re-scan SMS inbox" + configurable backfill window.
- Manage SMS senders (allowlist).
- About / version.

## 10. Error handling

- **SMS parser miss**: row added to `unparsed_sms` table with sender + body + received_at. Visible from a Settings → "Unparsed SMS" debug screen so the user can see what was skipped.
- **Import row error**: row skipped, error count surfaced in import summary, full error log viewable.
- **DB write error**: surfaced via in-app toast; never silently swallowed.
- **Receiver crash**: receiver writes raw SMS to queue *before* any parsing — parsing happens later in foreground, so a parser bug cannot lose data.
- **Schema migration failure on restore**: refuse to restore, show clear error, leave existing data intact.

## 11. Testing

- **Unit tests** for: each parser (table-driven against a fixture file of real SMS bodies, with PII redacted), dedupe key construction, categorization lookup, importer column mapping.
- **Integration test** for: full SMS → parse → categorize → insert flow against an in-memory SQLite.
- **Snapshot test** for: backup JSON shape (schema_version 1 stays stable).
- **Manual QA**: device install + side-by-side comparison of last 30 days' SMS vs HDFC statement export. Acceptance: no missing real txns, ≤ 1 false positive per 100 SMS.
- No E2E framework needed at v1.

## 12. Risks & open questions

- **OEM-specific SMS receiver behavior** (Xiaomi, OnePlus aggressive battery management): live capture may miss SMS while app is killed (see §3.4). Mitigation: backfill on every foreground covers the gap; live capture is best-effort only.
- **Bank message format drift**: HDFC and Axis change SMS wording occasionally. Mitigation: `unparsed_sms` viewer + user-extensible regex list (deferred from v1; v1 ships with hardcoded regexes and the user updates the source on drift).
- **Paytm export format unknown** until a real file is provided. Plan phase requires sample files for each of: Paytm export, HDFC statement, Axis CC statement.
- **Sample SMS fixture**: parser regex finalization needs ~30 real (anonymized) SMS bodies covering debits, credits, refunds, EMI, and reversal cases for each of HDFC UPI, HDFC CC, Axis CC. Treated as a plan-phase prerequisite.

## 13. Build & install

- Expo SDK (latest stable at plan time).
- `eas.json` with a `preview` profile producing an APK (not AAB) for sideload.
- `app.json` declares the SMS permissions and the broadcast receiver via `expo-build-properties` and a config plugin if needed.
- Install: `adb install path/to/app.apk` over USB. The user grants SMS permission on first launch.

## 14. Decisions deferred to plan phase

- Zustand vs React Context for state.
- Final regex set (needs SMS fixtures from user).
- Final Paytm/HDFC/Axis import column maps (needs sample files from user).
- Whether `unparsed_sms` is a DB table or a file log (current lean: table).
- Chart library for Summary screen (`victory-native` vs `react-native-svg-charts` vs hand-rolled).
- Custom-rule (regex) UI for sender format drift — likely v2.
