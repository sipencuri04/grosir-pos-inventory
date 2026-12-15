-- ============================================
-- SETUP RETURNS (Tabel Riwayat Retur)
-- Jalankan di Supabase SQL Editor
-- ============================================

CREATE TABLE IF NOT EXISTS returns (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  sale_id UUID REFERENCES sales(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL, -- kuantitas dalam Pcs
  unit TEXT DEFAULT 'pcs', -- pcs | pack | dus
  qty_unit INTEGER NOT NULL, -- kuantitas dalam unit terpilih
  refund_amount INTEGER DEFAULT 0,
  debt_reduction INTEGER DEFAULT 0,
  nama_toko TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS
ALTER TABLE returns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Auth full access returns" ON returns;
CREATE POLICY "Auth full access returns"
ON returns FOR ALL
USING (auth.role() = 'authenticated')
WITH CHECK (auth.role() = 'authenticated');
