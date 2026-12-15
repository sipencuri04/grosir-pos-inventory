-- Tambah kolom konversi grosir dan harga khusus pack/dus di tabel products
ALTER TABLE products ADD COLUMN IF NOT EXISTS items_per_dus INTEGER DEFAULT 10;
ALTER TABLE products ADD COLUMN IF NOT EXISTS items_per_pack INTEGER DEFAULT 12;
ALTER TABLE products ADD COLUMN IF NOT EXISTS harga_jual_pack INTEGER;
ALTER TABLE products ADD COLUMN IF NOT EXISTS harga_jual_dus INTEGER;
