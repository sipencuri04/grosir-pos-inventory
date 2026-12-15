-- ============================================
-- UPGRADE: Kategori Produk & Multi-Produk Transaksi
-- Jalankan di Supabase SQL Editor
-- ============================================

-- 1. Tambah kolom category di tabel products
ALTER TABLE products 
ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Umum';

-- 2. Tambah kolom invoice_number di tabel sales (untuk grouping multi-produk)
ALTER TABLE sales 
ADD COLUMN IF NOT EXISTS invoice_number TEXT;
