CREATE TABLE stop_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'autre',
  color TEXT NOT NULL DEFAULT '#64748b',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE stop_types ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_stop_types" ON stop_types FOR SELECT TO authenticated USING (true);
CREATE POLICY "insert_stop_types" ON stop_types FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "update_stop_types" ON stop_types FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "delete_stop_types" ON stop_types FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TABLE production_stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES production_reports(id) ON DELETE CASCADE,
  stop_type_id UUID REFERENCES stop_types(id) ON DELETE SET NULL,
  stop_type_name TEXT NOT NULL,
  stop_category TEXT NOT NULL DEFAULT 'autre',
  stop_color TEXT NOT NULL DEFAULT '#64748b',
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE production_stops ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_production_stops" ON production_stops FOR SELECT TO authenticated USING (true);
CREATE POLICY "insert_production_stops" ON production_stops FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "update_production_stops" ON production_stops FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "delete_production_stops" ON production_stops FOR DELETE TO authenticated USING (true);
