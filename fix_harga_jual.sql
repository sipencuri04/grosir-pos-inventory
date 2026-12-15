-- ============================================
-- FIX: Update harga jual salah dari 1100 ke 1125
-- Jalankan di Supabase SQL Editor
-- ============================================

-- 1. Cek dulu berapa transaksi yang akan terupdate (preview)
SELECT id, nama_toko, quantity, harga_jual, created_at 
FROM sales 
WHERE harga_jual = 1100;

-- 2. Jika sudah yakin, jalankan query UPDATE ini:
UPDATE sales 
SET harga_jual = 1125 
WHERE harga_jual = 1100;

-- 3. (Opsional) Update juga harga jual di tabel produk jika masih salah
-- UPDATE products 
-- SET harga_jual = 1125 
-- WHERE harga_jual = 1100;
