/*
# Push notification subscriptions and settings

1. New Tables
- push_subscriptions: stores Web Push subscriptions per authenticated user.
  Each row represents one browser/device that opted in to receive push
  notifications. Columns: id, user_id, endpoint, p256dh_key, auth_key, created_at.
- push_settings: stores the VAPID private key used by the edge function to
  sign push messages. Single-row table (id = 1). Columns: id, vapid_private_key,
  vapid_subject, created_at.

2. Security
- push_subscriptions: RLS enabled. Each authenticated user can SELECT, INSERT,
  and DELETE their own rows (ownership via auth.uid() = user_id). No UPDATE
  policy — subscriptions are replaced, not edited.
- push_settings: RLS enabled with NO policies. Only the service role (edge
  function) can read it, because the service role bypasses RLS. The anon/authenticated
  roles get zero rows, which protects the private key.

3. Indexes / Constraints
- Unique constraint on (user_id, endpoint) so the frontend can upsert safely.
- Index on user_id for fast lookups by the edge function.

4. Important notes
- The VAPID public key is hardcoded in the frontend (it is public, no security
  concern). The VAPID private key is stored ONLY in push_settings, readable
  solely by the service role.
*/

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  p256dh_key text NOT NULL,
  auth_key text NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS push_subscriptions_user_endpoint_key
  ON push_subscriptions (user_id, endpoint);

CREATE INDEX IF NOT EXISTS push_subscriptions_user_id_idx
  ON push_subscriptions (user_id);

DROP POLICY IF EXISTS "select_own_push_subs" ON push_subscriptions;
CREATE POLICY "select_own_push_subs" ON push_subscriptions FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_push_subs" ON push_subscriptions;
CREATE POLICY "insert_own_push_subs" ON push_subscriptions FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_push_subs" ON push_subscriptions;
CREATE POLICY "delete_own_push_subs" ON push_subscriptions FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS push_settings (
  id int PRIMARY KEY DEFAULT 1,
  vapid_private_key text NOT NULL,
  vapid_subject text NOT NULL,
  created_at timestamptz DEFAULT now(),
  CONSTRAINT push_settings_single_row CHECK (id = 1)
);

ALTER TABLE push_settings ENABLE ROW LEVEL SECURITY;

INSERT INTO push_settings (id, vapid_private_key, vapid_subject)
VALUES (1, '7BTsxZVF0O6HeDTls79_bEcrN2TvAlxQqkZPiT4p0Jo', 'mailto:ivopack@crm.com')
ON CONFLICT (id) DO NOTHING;