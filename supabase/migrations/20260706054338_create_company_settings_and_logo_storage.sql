-- Singleton table for company-wide settings
CREATE TABLE IF NOT EXISTS company_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  logo_url text,
  updated_at timestamptz DEFAULT now()
);

-- Ensure one row always exists
INSERT INTO company_settings DEFAULT VALUES ON CONFLICT DO NOTHING;

ALTER TABLE company_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_company_settings" ON company_settings
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "update_company_settings" ON company_settings
  FOR UPDATE TO authenticated
  USING (auth_user_role() = 'admin')
  WITH CHECK (auth_user_role() = 'admin');

-- Storage bucket for company assets (logo, etc.)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'company-assets',
  'company-assets',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']
) ON CONFLICT (id) DO NOTHING;

-- Storage policies
CREATE POLICY "public_read_company_assets" ON storage.objects
  FOR SELECT USING (bucket_id = 'company-assets');

CREATE POLICY "admin_insert_company_assets" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'company-assets' AND auth_user_role() = 'admin');

CREATE POLICY "admin_update_company_assets" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'company-assets' AND auth_user_role() = 'admin');

CREATE POLICY "admin_delete_company_assets" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'company-assets' AND auth_user_role() = 'admin');
