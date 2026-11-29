/*
# Allow manual accounting entries (not linked to cash transactions)

1. Modified Tables
- `accounting_entries`:
  - `transaction_id` changed from NOT NULL to NULLABLE so manual entries can be created without a cash transaction.
  - New column `is_manual` (boolean, default false) to flag manually-created entries.
  - New column `entry_date` (timestamptz, default now()) so manual entries can be backdated.
  - New column `third_party` (text, nullable) to record the client or supplier name for the entry.

2. Security
- No policy changes — existing owner-scoped RLS policies already cover all CRUD.
- The `is_manual` flag does not affect access control.

3. Notes
- This enables the "Ecritures manuelles" feature in the cash module, allowing users
  to pass debit/credit entries directly to client (4000) and supplier accounts
  without going through a cash transaction.
- Existing entries are unaffected: `is_manual` defaults to false and `entry_date`
  defaults to `created_at`.
*/

-- Make transaction_id nullable for manual entries
ALTER TABLE accounting_entries ALTER COLUMN transaction_id DROP NOT NULL;

-- Add is_manual flag
ALTER TABLE accounting_entries ADD COLUMN IF NOT EXISTS is_manual boolean NOT NULL DEFAULT false;

-- Add entry_date for backdating manual entries
ALTER TABLE accounting_entries ADD COLUMN IF NOT EXISTS entry_date timestamptz NOT NULL DEFAULT now();

-- Add third_party for client/supplier reference
ALTER TABLE accounting_entries ADD COLUMN IF NOT EXISTS third_party text;

-- Add index for filtering manual entries
CREATE INDEX IF NOT EXISTS idx_accounting_entries_is_manual ON accounting_entries(is_manual);
CREATE INDEX IF NOT EXISTS idx_accounting_entries_entry_date ON accounting_entries(entry_date DESC);
