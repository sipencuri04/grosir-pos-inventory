-- 1. Tabel setoran utama
CREATE TABLE IF NOT EXISTS setoran (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
  jumlah BIGINT NOT NULL DEFAULT 0,
  keterangan TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Tambah kolom setoran_id di tabel sales (nullable)
ALTER TABLE sales ADD COLUMN IF NOT EXISTS setoran_id UUID REFERENCES setoran(id) ON DELETE SET NULL;

-- 3. Tabel relasi setoran ↔ sales (untuk menyimpan detail per transaksi)
CREATE TABLE IF NOT EXISTS setoran_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  setoran_id UUID NOT NULL REFERENCES setoran(id) ON DELETE CASCADE,
  sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  jumlah BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index untuk performa query
CREATE INDEX IF NOT EXISTS idx_setoran_items_setoran_id ON setoran_items(setoran_id);
CREATE INDEX IF NOT EXISTS idx_setoran_items_sale_id ON setoran_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_sales_setoran_id ON sales(setoran_id);

-- 4. RLS (Row-Level Security)
ALTER TABLE setoran ENABLE ROW LEVEL SECURITY;
ALTER TABLE setoran_items ENABLE ROW LEVEL SECURITY;

-- Kebijakan akses penuh untuk pengguna yang terautentikasi (authenticated)
DROP POLICY IF EXISTS "Authenticated users full access setoran" ON setoran;
CREATE POLICY "Authenticated users full access setoran"
ON setoran FOR ALL
USING (auth.role() = 'authenticated')
WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Authenticated users full access setoran_items" ON setoran_items;
CREATE POLICY "Authenticated users full access setoran_items"
ON setoran_items FOR ALL
USING (auth.role() = 'authenticated')
WITH CHECK (auth.role() = 'authenticated');

