/*
# Revert manual accounting entries changes

This reverses the migration `allow_manual_accounting_entries`:
- Drops columns `is_manual`, `entry_date`, `third_party` from `accounting_entries`
- Restores `transaction_id` to NOT NULL
- Drops the indexes created for those columns

These columns were added moments ago and contain no user data.
*/

DROP INDEX IF EXISTS idx_accounting_entries_is_manual;
DROP INDEX IF EXISTS idx_accounting_entries_entry_date;

ALTER TABLE accounting_entries DROP COLUMN IF EXISTS is_manual;
ALTER TABLE accounting_entries DROP COLUMN IF EXISTS entry_date;
ALTER TABLE accounting_entries DROP COLUMN IF EXISTS third_party;

-- Restore transaction_id to NOT NULL (all existing rows have a transaction_id)
ALTER TABLE accounting_entries ALTER COLUMN transaction_id SET NOT NULL;
