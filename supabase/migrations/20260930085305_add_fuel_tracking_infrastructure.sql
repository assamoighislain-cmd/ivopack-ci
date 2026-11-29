/*
# Add fuel tracking infrastructure

1. Modified Tables
- `company_settings`: add `factory_latitude` (double precision), `factory_longitude` (double precision),
  `fuel_price_per_liter` (integer, FCFA per liter) — the factory GPS is the departure point for all deliveries.
- `livreurs`: add `fuel_consumption_km` (real, liters per 100km) — per-vehicle fuel consumption rate.
  Stored as liters/100km so the value is typically 6-15 for a motorcycle or small van.

2. Security
- No new tables.
- UPDATE policy on `company_settings` already restricts to admin via `auth_user_role() = 'admin'` — the new columns inherit this.
- `livreurs` already has admin-only write policies; the new column inherits those.
- SELECT policies on both tables already allow all authenticated users to read.

3. Notes
- `factory_latitude` / `factory_longitude` default to NULL — admin sets them from the fuel tracking settings panel.
  If NULL, the UI will prompt the admin to configure the factory location.
- `fuel_price_per_liter` defaults to 1000 (FCFA) — adjustable per market price.
- `fuel_consumption_km` defaults to NULL — admin sets it per livreur based on vehicle type.
*/

ALTER TABLE company_settings
  ADD COLUMN IF NOT EXISTS factory_latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS factory_longitude DOUBLE PRECISION;

ALTER TABLE company_settings
  ADD COLUMN IF NOT EXISTS fuel_price_per_liter INTEGER DEFAULT 1000;

ALTER TABLE livreurs
  ADD COLUMN IF NOT EXISTS fuel_consumption_km REAL;
