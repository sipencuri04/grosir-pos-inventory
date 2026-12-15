-- ============================================
-- SETUP RESTOK BARANG - MY GROSIR
-- Jalankan di Supabase SQL Editor
-- ============================================

-- 1. Buat tabel restocks untuk riwayat restok
CREATE TABLE IF NOT EXISTS restocks (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id UUID REFERENCES products(id) ON DELETE CASCADE NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  harga_beli INTEGER DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. RLS untuk restocks
ALTER TABLE restocks ENABLE ROW LEVEL SECURITY;

-- Policy: authenticated users bisa CRUD
DROP POLICY IF EXISTS "Authenticated users full access restocks" ON restocks;
CREATE POLICY "Authenticated users full access restocks"
ON restocks FOR ALL
USING (auth.role() = 'authenticated')
WITH CHECK (auth.role() = 'authenticated');

-- Policy: public bisa baca (untuk perhitungan stok di katalog)
DROP POLICY IF EXISTS "Public read access restocks" ON restocks;
CREATE POLICY "Public read access restocks"
ON restocks FOR SELECT
USING (true);
