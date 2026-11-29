ALTER TABLE production_reports
  ADD COLUMN IF NOT EXISTS labor_cost       NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS electricity_cost NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS water_cost       NUMERIC(14,2);
