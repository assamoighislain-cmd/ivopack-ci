-- Photo client
ALTER TABLE clients ADD COLUMN IF NOT EXISTS photo_url TEXT DEFAULT NULL;

-- Lien préforme sur les produits finis
ALTER TABLE products ADD COLUMN IF NOT EXISTS preform_product_id UUID DEFAULT NULL REFERENCES products(id);

-- Packs commandés sur les lignes de produits d'un OF
ALTER TABLE production_order_products ADD COLUMN IF NOT EXISTS packs_ordered INTEGER DEFAULT NULL;

-- Bucket de stockage photos clients
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('client-photos', 'client-photos', true, 5242880, ARRAY['image/jpeg','image/jpg','image/png','image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Politiques d'accès au bucket
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'client_photos_public_read' AND tablename = 'objects') THEN
    EXECUTE 'CREATE POLICY client_photos_public_read ON storage.objects FOR SELECT TO public USING (bucket_id = ''client-photos'')';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'client_photos_auth_insert' AND tablename = 'objects') THEN
    EXECUTE 'CREATE POLICY client_photos_auth_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = ''client-photos'')';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'client_photos_auth_update' AND tablename = 'objects') THEN
    EXECUTE 'CREATE POLICY client_photos_auth_update ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = ''client-photos'')';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'client_photos_auth_delete' AND tablename = 'objects') THEN
    EXECUTE 'CREATE POLICY client_photos_auth_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = ''client-photos'')';
  END IF;
END $$;
