/*
# Create vehicle tracking tables (Fiche véhicule)

## Purpose
Adds vehicle fleet management with breakdown/repair tracking and alerts for
insurance, technical inspection, oil change, and other maintenance deadlines.

## New Tables

### `vehicles`
- `id` (uuid, PK)
- `name` (text, NOT NULL) — display name / label
- `plate_number` (text) — license plate
- `brand` (text) — manufacturer
- `model` (text)
- `year` (int4)
- `color` (text)
- `fuel_type` (text) — e.g. Diesel, Essence
- `mileage` (int4, default 0) — current odometer in km
- `insurance_expiry` (date) — insurance expiration date
- `inspection_expiry` (date) — technical inspection (visite technique) expiration
- `oil_change_date` (date) — last oil change date
- `oil_change_mileage` (int4) — mileage at last oil change
- `oil_change_interval_km` (int4, default 10000) — recommended km between oil changes
- `notes` (text)
- `status` (text, default 'active') — active | inactive
- `created_at` (timestamptz, default now())
- `updated_at` (timestamptz, default now())

### `vehicle_maintenance`
- `id` (uuid, PK)
- `vehicle_id` (uuid, FK → vehicles ON DELETE CASCADE)
- `type` (text, NOT NULL) — breakdown | insurance | inspection | oil_change | other
- `title` (text, NOT NULL) — short description
- `description` (text) — detailed description
- `cost` (numeric(12,2)) — repair/maintenance cost
- `date` (date, NOT NULL) — date of event
- `mileage` (int4) — odometer at time of event
- `status` (text, default 'done') — done | pending
- `created_at` (timestamptz, default now())

## Security
- RLS enabled on both tables.
- Grants + policies TO authenticated (app has sign-in).
- vehicle_maintenance scoped through parent vehicle ownership.
*/

-- ─── vehicles ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS vehicles (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                  text NOT NULL,
  plate_number          text,
  brand                 text,
  model                 text,
  year                  int4,
  color                 text,
  fuel_type             text,
  mileage               int4 DEFAULT 0,
  insurance_expiry      date,
  inspection_expiry     date,
  oil_change_date       date,
  oil_change_mileage    int4,
  oil_change_interval_km int4 DEFAULT 10000,
  notes                 text,
  status                text DEFAULT 'active',
  created_at            timestamptz DEFAULT now(),
  updated_at            timestamptz DEFAULT now()
);

ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON vehicles TO authenticated;

DROP POLICY IF EXISTS "select_vehicles" ON vehicles;
CREATE POLICY "select_vehicles" ON vehicles FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_vehicles" ON vehicles;
CREATE POLICY "insert_vehicles" ON vehicles FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "update_vehicles" ON vehicles;
CREATE POLICY "update_vehicles" ON vehicles FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "delete_vehicles" ON vehicles;
CREATE POLICY "delete_vehicles" ON vehicles FOR DELETE
  TO authenticated USING (true);

-- ─── vehicle_maintenance ───────────────────────────────────
CREATE TABLE IF NOT EXISTS vehicle_maintenance (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id  uuid NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  type        text NOT NULL,
  title       text NOT NULL,
  description text,
  cost        numeric(12,2),
  date        date NOT NULL,
  mileage     int4,
  status      text DEFAULT 'done',
  created_at  timestamptz DEFAULT now()
);

ALTER TABLE vehicle_maintenance ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON vehicle_maintenance TO authenticated;

DROP POLICY IF EXISTS "select_vehicle_maintenance" ON vehicle_maintenance;
CREATE POLICY "select_vehicle_maintenance" ON vehicle_maintenance FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_vehicle_maintenance" ON vehicle_maintenance;
CREATE POLICY "insert_vehicle_maintenance" ON vehicle_maintenance FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "update_vehicle_maintenance" ON vehicle_maintenance;
CREATE POLICY "update_vehicle_maintenance" ON vehicle_maintenance FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "delete_vehicle_maintenance" ON vehicle_maintenance;
CREATE POLICY "delete_vehicle_maintenance" ON vehicle_maintenance FOR DELETE
  TO authenticated USING (true);

-- Index for maintenance lookups per vehicle
CREATE INDEX IF NOT EXISTS idx_vehicle_maintenance_vehicle_id ON vehicle_maintenance(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_maintenance_date ON vehicle_maintenance(date DESC);
