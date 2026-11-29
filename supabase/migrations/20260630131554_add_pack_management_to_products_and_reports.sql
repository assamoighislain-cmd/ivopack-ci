-- Nombre de bouteilles par pack sur les produits finis
ALTER TABLE products ADD COLUMN IF NOT EXISTS bottles_per_pack INTEGER DEFAULT NULL;

-- Packs obtenus et bouteilles restantes sur les lignes de rapport de production
ALTER TABLE production_report_products ADD COLUMN IF NOT EXISTS packs_produced INTEGER DEFAULT NULL;
ALTER TABLE production_report_products ADD COLUMN IF NOT EXISTS remaining_bottles INTEGER DEFAULT NULL;
