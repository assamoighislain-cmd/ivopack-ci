-- Add packaging fields for raw materials (matiere_premiere)
-- packaging_label: name of the packaging unit (e.g., "sac", "bidon", "caisse")
-- units_per_packaging: number of base units per packaging (e.g., 25 kg/sac, 200 L/bidon)
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS packaging_label text,
  ADD COLUMN IF NOT EXISTS units_per_packaging integer;
