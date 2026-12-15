-- Tabel store_settings untuk menyimpan konfigurasi toko (WA number, template pesan, dll)
CREATE TABLE IF NOT EXISTS store_settings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  store_name TEXT DEFAULT 'My Grosir',
  whatsapp_number TEXT DEFAULT '',
  wa_message_template TEXT DEFAULT 'Halo, saya ingin memesan:\n\n{products}\n\nTotal: {total}\n\nTerima kasih! 🙏',
  store_logo_url TEXT DEFAULT '',
  store_address TEXT DEFAULT '',
  catalog_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS - allow public read (for catalog), but only authenticated can write
ALTER TABLE store_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public read for store_settings" ON store_settings FOR SELECT USING (true);
CREATE POLICY "Allow authenticated write for store_settings" ON store_settings FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

-- RLS for products - allow public read for catalog
CREATE POLICY "Allow public read for products" ON products FOR SELECT USING (true);

-- Insert default settings
INSERT INTO store_settings (store_name, whatsapp_number, wa_message_template)
VALUES ('My Grosir', '', 'Halo kak, saya mau pesan:\n\n{products}\n\nTotal: {total}\n\nMohon dikonfirmasi ya. Terima kasih! 🙏');
