/*
# Add Cash Operations and Accounting module

1. New Tables
- `cash_registers` — Caisse/registers (opening balance, status open/closed)
- `cash_transactions` — Individual cash operations (income/expense/transfer)
- `accounting_entries` — Double-entry bookkeeping journal linked to cash transactions
- `accounting_accounts` — Chart of accounts (plan comptable)

2. Security
- Enable RLS on all tables with owner-scoped CRUD policies.
- user_id columns default to auth.uid().

3. Notes
- Cash transactions link to orders, delivery slips, and production reports for traceability.
- Each cash transaction generates accounting entries (debit/credit) automatically.
- Default chart of accounts is seeded from the frontend on first module open.
*/

-- ─── Cash Registers ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cash_registers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Caisse principale',
  opening_balance numeric(14,2) NOT NULL DEFAULT 0,
  closing_balance numeric(14,2),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE cash_registers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_cash_registers" ON cash_registers;
CREATE POLICY "select_own_cash_registers" ON cash_registers FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_cash_registers" ON cash_registers;
CREATE POLICY "insert_own_cash_registers" ON cash_registers FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_cash_registers" ON cash_registers;
CREATE POLICY "update_own_cash_registers" ON cash_registers FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_cash_registers" ON cash_registers;
CREATE POLICY "delete_own_cash_registers" ON cash_registers FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- ─── Cash Transactions ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cash_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  register_id uuid REFERENCES cash_registers(id) ON DELETE SET NULL,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('income','expense','transfer_in','transfer_out')),
  category text NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  payment_method text NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash','mobile_money','bank_transfer','cheque','other')),
  description text,
  reference text,
  linked_order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  linked_delivery_slip_id uuid REFERENCES delivery_slips(id) ON DELETE SET NULL,
  linked_production_report_id uuid REFERENCES production_reports(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE cash_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_cash_transactions" ON cash_transactions;
CREATE POLICY "select_own_cash_transactions" ON cash_transactions FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_cash_transactions" ON cash_transactions;
CREATE POLICY "insert_own_cash_transactions" ON cash_transactions FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_cash_transactions" ON cash_transactions;
CREATE POLICY "update_own_cash_transactions" ON cash_transactions FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_cash_transactions" ON cash_transactions;
CREATE POLICY "delete_own_cash_transactions" ON cash_transactions FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- ─── Accounting Accounts (Chart of Accounts) ─────────────────────────────────
CREATE TABLE IF NOT EXISTS accounting_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('asset','liability','equity','revenue','expense')),
  parent_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, code)
);

ALTER TABLE accounting_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_accounting_accounts" ON accounting_accounts;
CREATE POLICY "select_own_accounting_accounts" ON accounting_accounts FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_accounting_accounts" ON accounting_accounts;
CREATE POLICY "insert_own_accounting_accounts" ON accounting_accounts FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_accounting_accounts" ON accounting_accounts;
CREATE POLICY "update_own_accounting_accounts" ON accounting_accounts FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_accounting_accounts" ON accounting_accounts;
CREATE POLICY "delete_own_accounting_accounts" ON accounting_accounts FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- ─── Accounting Entries (Journal) ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS accounting_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id uuid NOT NULL REFERENCES cash_transactions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  account_code text NOT NULL,
  account_name text NOT NULL,
  debit numeric(14,2) NOT NULL DEFAULT 0,
  credit numeric(14,2) NOT NULL DEFAULT 0,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE accounting_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_accounting_entries" ON accounting_entries;
CREATE POLICY "select_own_accounting_entries" ON accounting_entries FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_accounting_entries" ON accounting_entries;
CREATE POLICY "insert_own_accounting_entries" ON accounting_entries FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_accounting_entries" ON accounting_entries;
CREATE POLICY "update_own_accounting_entries" ON accounting_entries FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_accounting_entries" ON accounting_entries;
CREATE POLICY "delete_own_accounting_entries" ON accounting_entries FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- ─── Indexes ──────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_cash_transactions_register_id ON cash_transactions(register_id);
CREATE INDEX IF NOT EXISTS idx_cash_transactions_user_id ON cash_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_cash_transactions_type ON cash_transactions(type);
CREATE INDEX IF NOT EXISTS idx_cash_transactions_created_at ON cash_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_accounting_entries_transaction_id ON accounting_entries(transaction_id);
CREATE INDEX IF NOT EXISTS idx_accounting_entries_user_id ON accounting_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_accounting_entries_account_code ON accounting_entries(account_code);
CREATE INDEX IF NOT EXISTS idx_accounting_accounts_user_code ON accounting_accounts(user_id, code);