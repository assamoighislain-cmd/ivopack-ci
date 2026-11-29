CREATE TABLE IF NOT EXISTS production_report_labor_lines (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id   UUID NOT NULL REFERENCES production_reports(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  labor_type  TEXT NOT NULL,
  hourly_rate NUMERIC(12,2) NOT NULL DEFAULT 0,
  nb_people   INTEGER NOT NULL DEFAULT 1,
  nb_hours    NUMERIC(8,2) NOT NULL DEFAULT 0,
  line_total  NUMERIC(14,2) GENERATED ALWAYS AS (hourly_rate * nb_people * nb_hours) STORED,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE production_report_labor_lines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_own_labor_lines" ON production_report_labor_lines FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "insert_own_labor_lines" ON production_report_labor_lines FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "update_own_labor_lines" ON production_report_labor_lines FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "delete_own_labor_lines" ON production_report_labor_lines FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_labor_lines_report_id ON production_report_labor_lines(report_id);
