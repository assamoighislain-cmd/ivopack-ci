CREATE TABLE IF NOT EXISTS production_report_water_lines (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id     UUID NOT NULL REFERENCES production_reports(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  index_depart  NUMERIC(12,3) NOT NULL DEFAULT 0,
  index_fin     NUMERIC(12,3) NOT NULL DEFAULT 0,
  volume_consomme NUMERIC(12,3) GENERATED ALWAYS AS (GREATEST(0, index_fin - index_depart)) STORED,
  prix_m3       NUMERIC(10,2) NOT NULL DEFAULT 0,
  line_total    NUMERIC(14,2) GENERATED ALWAYS AS (GREATEST(0, index_fin - index_depart) * prix_m3) STORED,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE production_report_water_lines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_own_water_lines" ON production_report_water_lines FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "insert_own_water_lines" ON production_report_water_lines FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "update_own_water_lines" ON production_report_water_lines FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "delete_own_water_lines" ON production_report_water_lines FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_water_lines_report_id ON production_report_water_lines(report_id);
