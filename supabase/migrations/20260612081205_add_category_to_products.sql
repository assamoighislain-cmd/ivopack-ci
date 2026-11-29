ALTER TABLE products
  ADD COLUMN category TEXT NOT NULL DEFAULT 'produit_fini'
  CHECK (category IN ('produit_fini', 'matiere_premiere', 'emballage', 'autre'));
