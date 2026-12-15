-- ============================================
-- SETUP ORDERS (Pesanan dari Katalog)
-- Jalankan di Supabase SQL Editor
-- ============================================

-- 1. Buat tabel orders
CREATE TABLE IF NOT EXISTS orders (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  items JSONB NOT NULL DEFAULT '[]',
  total_amount INTEGER DEFAULT 0,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'cancelled')),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  completed_at TIMESTAMPTZ
);

-- 2. RLS
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

-- Authenticated full access
DROP POLICY IF EXISTS "Auth full access orders" ON orders;
CREATE POLICY "Auth full access orders"
ON orders FOR ALL
USING (auth.role() = 'authenticated')
WITH CHECK (auth.role() = 'authenticated');

-- Public can INSERT (untuk pelanggan submit pesanan)
DROP POLICY IF EXISTS "Public insert orders" ON orders;
CREATE POLICY "Public insert orders"
ON orders FOR INSERT
WITH CHECK (true);

-- Public can read their own (optional)
DROP POLICY IF EXISTS "Public read orders" ON orders;
CREATE POLICY "Public read orders"
ON orders FOR SELECT
USING (true);
