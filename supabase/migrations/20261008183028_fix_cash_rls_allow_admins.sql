/*
# Fix cash RLS policies to allow admins/assistante_direction to validate spending intentions

## Problem
When an admin or assistante_direction validates a spending intention submitted by another user,
the code inserts a cash_transaction and accounting_entries with `user_id` set to the submitter's ID.
The RLS policies on cash_transactions, accounting_entries, and cash_registers require `auth.uid() = user_id`,
so the INSERT silently fails — the "Valider" button appears to do nothing.

## Changes
1. cash_registers SELECT: allow admins/assistante_direction to read all registers (needed to find the submitter's open register)
2. cash_transactions INSERT: allow admins/assistante_direction to insert on behalf of any user
3. accounting_entries INSERT: allow admins/assistante_direction to insert on behalf of any user
4. cash_transactions SELECT: allow admins/assistante_direction to read all transactions
5. accounting_entries SELECT: allow admins/assistante_direction to read all entries

## Security
- Only admin and assistante_direction roles get the expanded access (checked via user_profiles table)
- All other users remain scoped to their own data
*/

-- cash_registers: allow admins to read all registers
DROP POLICY IF EXISTS "select_own_cash_registers" ON cash_registers;
CREATE POLICY "select_own_cash_registers"
ON cash_registers FOR SELECT
TO authenticated
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM user_profiles up
    WHERE up.id = auth.uid() AND up.role IN ('admin', 'assistante_direction')
  )
);

-- cash_transactions: allow admins to read all transactions
DROP POLICY IF EXISTS "select_own_cash_transactions" ON cash_transactions;
CREATE POLICY "select_own_cash_transactions"
ON cash_transactions FOR SELECT
TO authenticated
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM user_profiles up
    WHERE up.id = auth.uid() AND up.role IN ('admin', 'assistante_direction')
  )
);

-- cash_transactions: allow admins to insert transactions for any user
DROP POLICY IF EXISTS "insert_own_cash_transactions" ON cash_transactions;
CREATE POLICY "insert_own_cash_transactions"
ON cash_transactions FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM user_profiles up
    WHERE up.id = auth.uid() AND up.role IN ('admin', 'assistante_direction')
  )
);

-- accounting_entries: allow admins to read all entries
DROP POLICY IF EXISTS "select_own_accounting_entries" ON accounting_entries;
CREATE POLICY "select_own_accounting_entries"
ON accounting_entries FOR SELECT
TO authenticated
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM user_profiles up
    WHERE up.id = auth.uid() AND up.role IN ('admin', 'assistante_direction')
  )
);

-- accounting_entries: allow admins to insert entries for any user
DROP POLICY IF EXISTS "insert_own_accounting_entries" ON accounting_entries;
CREATE POLICY "insert_own_accounting_entries"
ON accounting_entries FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM user_profiles up
    WHERE up.id = auth.uid() AND up.role IN ('admin', 'assistante_direction')
  )
);