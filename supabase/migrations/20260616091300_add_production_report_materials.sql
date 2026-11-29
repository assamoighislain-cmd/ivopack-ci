CREATE TABLE IF NOT EXISTS production_report_materials (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id    UUID NOT NULL REFERENCES production_reports(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id   UUID REFERENCES products(id) ON DELETE SET NULL,
  material_name TEXT NOT NULL,
  unit         TEXT NOT NULL DEFAULT 'u.',
  quantity_used NUMERIC(12,2) NOT NULL DEFAULT 0,
  unit_cost    NUMERIC(12,2) NOT NULL DEFAULT 0,
  line_total   NUMERIC(14,2) GENERATED ALWAYS AS (quantity_used * unit_cost) STORED,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE production_report_materials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_own_report_materials" ON production_report_materials FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "insert_own_report_materials" ON production_report_materials FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "update_own_report_materials" ON production_report_materials FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "delete_own_report_materials" ON production_report_materials FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_report_materials_report_id ON production_report_materials(report_id);
