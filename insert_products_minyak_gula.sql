-- ============================================
-- INSERT PRODUK: Minyak Goreng & Gula
-- Jalankan di Supabase SQL Editor
-- ============================================
-- Kolom: name, initial_stock, harga_beli, harga_jual, image_url, show_in_catalog, category
-- Catatan:
--   - initial_stock  = 1 (stok awal default)
--   - harga_beli     = harga dari list (harga mulai supplier)
--   - harga_jual     = harga_beli + margin ~10%
--   - image_url      = NULL (upload gambar manual via aplikasi)
--   - show_in_catalog= true (tampil di katalog publik)
--   - category       = 'Minyak' atau 'Umum'
-- ============================================

INSERT INTO products (name, initial_stock, harga_beli, harga_jual, image_url, show_in_catalog, category)
VALUES

-- ========================
-- 🛢️ MINYAK GORENG
-- ========================

-- SunCo Sawit - Refill
('SunCo Sawit Cooking Oil Refill 1L',        1, 11900, 13000,  NULL, true, 'Minyak'),
('SunCo Sawit Cooking Oil Refill 2L',        1, 22000, 24000,  NULL, true, 'Minyak'),

-- SunCo Sawit - Bottle
('SunCo Sawit Cooking Oil Bottle 1L',        1, 30900, 33000,  NULL, true, 'Minyak'),
('SunCo Sawit Cooking Oil Bottle 2L',        1, 58000, 62000,  NULL, true, 'Minyak'),

-- SunCo Sawit - Jerry Can
('SunCo Sawit Cooking Oil Jerry Can 5L',     1, 159900, 170000, NULL, true, 'Minyak'),

-- Tropical - Bottle
('Tropical Cooking Oil Bottle 1L',           1, 28900, 31000,  NULL, true, 'Minyak'),
('Tropical Cooking Oil Bottle 2L',           1, 54000, 57000,  NULL, true, 'Minyak'),

-- Tropical - 2x Filter
('Tropical Cooking Oil 2x Filter 2L',        1, 53900, 57000,  NULL, true, 'Minyak'),

-- Jujur - Pouch
('Jujur Cooking Oil Pouch 500ml',            1, 9900,  11000,  NULL, true, 'Minyak'),
('Jujur Cooking Oil Pouch 1L',               1, 18500, 20000,  NULL, true, 'Minyak'),

-- Sania - Premium
('Sania Cooking Oil Premium 1L',             1, 23900, 26000,  NULL, true, 'Minyak'),
('Sania Cooking Oil Premium 2L',             1, 44000, 47000,  NULL, true, 'Minyak'),

-- Filma
('Filma Cooking Oil 1L',                     1, 26900, 29000,  NULL, true, 'Minyak'),
('Filma Cooking Oil 2L',                     1, 50000, 54000,  NULL, true, 'Minyak'),

-- Kunci Mas
('Kunci Mas Cooking Oil 1L',                 1, 26900, 29000,  NULL, true, 'Minyak'),
('Kunci Mas Cooking Oil 2L',                 1, 50000, 54000,  NULL, true, 'Minyak'),

-- BIMOLI Special - Jerry Can
('BIMOLI Cooking Oil Special Jerry Can 18L', 1, 579900, 600000, NULL, true, 'Minyak'),

-- BIMOLI Classic
('BIMOLI Cooking Oil Classic 5L',            1, 539900, 560000, NULL, true, 'Minyak'),

-- ========================
-- 🍬 GULA
-- ========================

-- Gulaku Gula Pasir Kuning
('Gulaku Gula Pasir Kuning 250g',            1, 4900,  5500,  NULL, true, 'Umum'),
('Gulaku Gula Pasir Kuning 500g',            1, 8900,  10000, NULL, true, 'Umum'),
('Gulaku Gula Pasir Kuning 1kg',             1, 17500, 19000, NULL, true, 'Umum'),

-- Gulaku Gula Pasir Premium Putih
('Gulaku Gula Pasir Premium Putih 250g',     1, 4900,  5500,  NULL, true, 'Umum'),
('Gulaku Gula Pasir Premium Putih 500g',     1, 8900,  10000, NULL, true, 'Umum'),
('Gulaku Gula Pasir Premium Putih 1kg',      1, 17500, 19000, NULL, true, 'Umum'),
('Gulaku Gula Pasir Premium Putih 2kg',      1, 33000, 36000, NULL, true, 'Umum');

-- ============================================
-- Verifikasi hasil insert
-- ============================================
SELECT id, name, initial_stock, harga_beli, harga_jual, category, show_in_catalog, created_at
FROM products
WHERE category = 'Minyak'
   OR name ILIKE '%gulaku%'
ORDER BY category, name;
