-- ============================================
-- SETUP UPLOAD GAMBAR PRODUK - MY GROSIR
-- Jalankan di Supabase SQL Editor
-- ============================================

-- 1. Tambah kolom image_url di tabel products
ALTER TABLE products 
ADD COLUMN IF NOT EXISTS image_url TEXT;

-- 2. Tambah kolom show_in_catalog (untuk aktif/nonaktifkan produk di katalog publik)
ALTER TABLE products 
ADD COLUMN IF NOT EXISTS show_in_catalog BOOLEAN DEFAULT true;

-- 3. Buat Storage Bucket untuk gambar produk
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-images',
  'product-images',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

-- 4. Drop semua policy lama lalu buat ulang
DO $$
BEGIN
  -- Drop existing policies (ignore if not exist)
  DROP POLICY IF EXISTS "Public read access for product images" ON storage.objects;
  DROP POLICY IF EXISTS "Authenticated users can upload product images" ON storage.objects;
  DROP POLICY IF EXISTS "Authenticated users can update product images" ON storage.objects;
  DROP POLICY IF EXISTS "Authenticated users can delete product images" ON storage.objects;
END $$;

-- 5. Buat policy baru
-- SELECT: siapa saja bisa lihat gambar (katalog publik)
CREATE POLICY "Public read access for product images"
ON storage.objects FOR SELECT
USING (bucket_id = 'product-images');

-- INSERT: user login bisa upload
CREATE POLICY "Authenticated users can upload product images"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'product-images'
  AND auth.role() = 'authenticated'
);

-- UPDATE: user login bisa update
CREATE POLICY "Authenticated users can update product images"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'product-images'
  AND auth.role() = 'authenticated'
);

-- DELETE: user login bisa hapus
CREATE POLICY "Authenticated users can delete product images"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'product-images'
  AND auth.role() = 'authenticated'
);
