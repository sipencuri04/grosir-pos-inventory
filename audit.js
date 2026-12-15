import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://gasktzweldkxgwjrydju.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdhc2t0endlbGRreGd3anJ5ZGp1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY5MTA0MjQsImV4cCI6MjA5MjQ4NjQyNH0.yo1ibSa7EHsAEYi0rd_rYGUmIpq0FGH6yQmlZGApSvQ';
const supabase = createClient(supabaseUrl, supabaseKey);

async function runAudit() {
  const fs = await import('fs');

  const productId = '17b5f80e-5fff-432d-bdc2-8c9473587044';
  
  const { data: product } = await supabase.from('products').select('*').eq('id', productId).single();
  const { data: sales } = await supabase.from('sales').select('*').eq('product_id', productId).order('created_at', { ascending: true });
  const { data: orders } = await supabase.from('orders').select('*');
  const { data: restocks } = await supabase.from('restocks').select('*').eq('product_id', productId);
  const { data: returns } = await supabase.from('retur').select('*').eq('product_id', productId);
  
  let orderSalesQty = 0;
  if (orders) {
    orders.forEach(o => {
      if (o.status !== 'cancelled') {
        const items = typeof o.items === 'string' ? JSON.parse(o.items) : o.items;
        if (items) {
          items.forEach(item => {
            if (item.id === productId) {
              orderSalesQty += item.quantity;
            }
          });
        }
      }
    });
  }
  
  let totalRestock = 0;
  if (restocks) restocks.forEach(r => totalRestock += r.quantity);
  
  let totalReturns = 0;
  if (returns) returns.forEach(r => totalReturns += r.quantity);
  
  let totalQtyAll = 0;
  let totalQtyReducingStock = 0;
  const suspiciousSales = [];
  
  if (sales) {
    sales.forEach(sale => {
      totalQtyAll += sale.quantity;
      totalQtyReducingStock += sale.quantity;
      if (sale.quantity === 100) {
        suspiciousSales.push(sale);
      }
    });
  }

  const totalStartingStock = product.initial_stock + totalRestock;
  const currentSystemStock = totalStartingStock - totalQtyReducingStock - orderSalesQty + totalReturns;

  let report = `=== HASIL AUDIT STOK ===\n\n`;
  report += `Produk: ${product.name}\n`;
  report += `SKU: ${product.id}\n`;
  report += `Harga Modal: ${product.harga_beli}\n`;
  report += `Stok Awal Asli: ${product.initial_stock}\n`;
  report += `Total Restock: ${totalRestock}\n`;
  report += `Stok Awal Terhitung: ${totalStartingStock}\n\n`;
  report += `Total Qty Tercatat di Laporan (Tabel Sales): ${totalQtyAll}\n`;
  report += `Total Qty Tercatat di Laporan (Tabel Orders): ${orderSalesQty}\n`;
  report += `Total Qty Benar-benar Mengurangi Stok: ${totalQtyReducingStock + orderSalesQty}\n`;
  report += `Total Retur: ${totalReturns}\n`;
  report += `Stok Sistem Saat Ini: ${currentSystemStock}\n`;
  report += `Stok Fisik: 280\n`;
  report += `Selisih (Sistem - Fisik): ${currentSystemStock - 280}\n\n`;
  
  report += `=== TRANSAKSI PENYEBAB SELISIH ===\n\n`;

  suspiciousSales.forEach(s => {
    report += `- Invoice/Order ID: ${s.invoice_number || s.id}\n`;
    report += `  Tanggal: ${s.created_at}\n`;
    report += `  Toko/Pelanggan: ${s.nama_toko}\n`;
    report += `  Qty: ${s.quantity}\n`;
    report += `  Status: Completed\n`;
    report += `  Apakah stok berkurang: YA\n`;
    report += `  Alasan transaksi mencurigakan: Qty exactly 100\n\n`;
  });
  
  const grouped = {};
  if (sales) {
    sales.forEach(s => {
      if(s.quantity === 100) {
        const key = `${s.nama_toko}_${s.quantity}_${s.created_at.split('T')[0]}`;
        if(!grouped[key]) grouped[key] = [];
        grouped[key].push(s);
      }
    });
  }
  
  report += `=== KESIMPULAN ===\n\n`;
  
  let foundDups = false;
  Object.keys(grouped).forEach(k => {
    if(grouped[k].length > 1) {
      foundDups = true;
      report += `Ditemukan duplikasi (atau multiple transaksi serupa pada tanggal yang sama) untuk:\n`;
      grouped[k].forEach(dup => {
         report += `  - ID: ${dup.id}, Waktu: ${dup.created_at}, Toko: ${dup.nama_toko}\n`;
      });
      report += `\n`;
    }
  });

  if (!foundDups) {
      // Find similar sales across different dates for the same customer
      const sameCust100 = {};
      suspiciousSales.forEach(s => {
          const k = `${s.nama_toko}_${s.quantity}`;
          if(!sameCust100[k]) sameCust100[k] = [];
          sameCust100[k].push(s);
      });
      Object.keys(sameCust100).forEach(k => {
          if(sameCust100[k].length > 1) {
              report += `Ditemukan transaksi serupa di hari yang berbeda:\n`;
              sameCust100[k].forEach(dup => {
                 report += `  - ID: ${dup.id}, Waktu: ${dup.created_at}, Toko: ${dup.nama_toko}\n`;
              });
              report += `Ini bisa menjadi indikasi double input (misal input di Juli, lalu di Agustus diinput lagi tanpa invoice baru).\n`;
          }
      });
  }
  
  fs.writeFileSync('audit_report.txt', report);
  console.log("Audit complete. Wrote to audit_report.txt");
}

runAudit();
