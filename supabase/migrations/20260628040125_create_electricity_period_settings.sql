CREATE TABLE IF NOT EXISTS electricity_period_settings (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  prix_kwh   NUMERIC(10,4) NOT NULL DEFAULT 0,
  color      TEXT NOT NULL DEFAULT '#eab308',
  position   INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE electricity_period_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_own_elec_periods" ON electricity_period_settings FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "insert_own_elec_periods" ON electricity_period_settings FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "update_own_elec_periods" ON electricity_period_settings FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "delete_own_elec_periods" ON electricity_period_settings FOR DELETE
  TO authenticated USING (auth.uid() = user_id);
