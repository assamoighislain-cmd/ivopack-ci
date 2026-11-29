-- Livreurs (delivery drivers)
CREATE TABLE IF NOT EXISTS livreurs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  phone       TEXT NOT NULL DEFAULT '',
  whatsapp    TEXT NOT NULL DEFAULT '',
  vehicle     TEXT NOT NULL DEFAULT '',
  zone        TEXT NOT NULL DEFAULT '',
  active      BOOLEAN NOT NULL DEFAULT true,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE livreurs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_own_livreurs" ON livreurs FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "insert_own_livreurs" ON livreurs FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "update_own_livreurs" ON livreurs FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "delete_own_livreurs" ON livreurs FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- Link orders to livreurs
ALTER TABLE orders ADD COLUMN IF NOT EXISTS livreur_id UUID REFERENCES livreurs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_orders_livreur_id ON orders(livreur_id);
