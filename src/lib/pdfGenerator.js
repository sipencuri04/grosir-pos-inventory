import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { format } from 'date-fns'
import { id as localeId } from 'date-fns/locale'
import html2canvas from 'html2canvas'

const formatRp = (val) => 'Rp ' + (val || 0).toLocaleString('id-ID')

/**
 * Generate nota tagihan PDF untuk satu pelanggan
 * @param {Object} customer - Data pelanggan
 * @returns {jsPDF} - PDF document
 */
export function generateNotaPDF(customer) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const margin = 15
  let y = 15

  // ====== HEADER ======
  doc.setFillColor(16, 185, 129) // emerald-500
  doc.rect(0, 0, pageW, 40, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFontSize(22)
  doc.setFont('helvetica', 'bold')
  doc.text('MY GROSIR', margin, 18)

  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.text('Nota Tagihan / Invoice', margin, 26)

  doc.setFontSize(9)
  const today = format(new Date(), 'dd MMMM yyyy', { locale: localeId })
  doc.text(`Tanggal: ${today}`, pageW - margin, 18, { align: 'right' })
  doc.text(`No. INV-${Date.now().toString().slice(-6)}`, pageW - margin, 26, { align: 'right' })

  y = 50

  // ====== INFO PELANGGAN ======
  doc.setTextColor(100, 100, 100)
  doc.setFontSize(9)
  doc.text('TAGIHAN UNTUK:', margin, y)
  y += 6

  doc.setTextColor(30, 30, 30)
  doc.setFontSize(14)
  doc.setFont('helvetica', 'bold')
  doc.text(customer.nama, margin, y)
  y += 6

  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(100, 100, 100)
  if (customer.jenis) {
    doc.text(`Jenis: ${customer.jenis}`, margin, y)
    y += 5
  }
  if (customer.nomor_wa) {
    doc.text(`WhatsApp: ${customer.nomor_wa}`, margin, y)
    y += 5
  }

  y += 5

  // ====== SUMMARY BOX ======
  doc.setFillColor(248, 250, 252) // gray-50
  doc.setDrawColor(226, 232, 240) // gray-200
  doc.roundedRect(margin, y, pageW - margin * 2, 28, 3, 3, 'FD')

  doc.setTextColor(100, 100, 100)
  doc.setFontSize(8)
  doc.text('TOTAL PEMBELIAN', margin + 8, y + 8)
  doc.text('TOTAL DIBAYAR', margin + 60, y + 8)
  doc.text('SISA PIUTANG', margin + 115, y + 8)

  doc.setTextColor(30, 30, 30)
  doc.setFontSize(12)
  doc.setFont('helvetica', 'bold')
  doc.text(formatRp(customer.totalOmzet), margin + 8, y + 18)

  doc.setTextColor(16, 185, 129) // emerald
  doc.text(formatRp(customer.totalDibayar), margin + 60, y + 18)

  doc.setTextColor(239, 68, 68) // red
  doc.text(formatRp(customer.totalPiutang), margin + 115, y + 18)

  y += 38

  // ====== TABLE: RINCIAN TRANSAKSI ======
  doc.setTextColor(30, 30, 30)
  doc.setFontSize(11)
  doc.setFont('helvetica', 'bold')
  doc.text('RINCIAN TRANSAKSI BELUM LUNAS', margin, y)
  y += 4

  // Filter only unpaid tempo transactions
  const unpaidTransactions = customer.transactions.filter(s => {
    if (s.pembayaran !== 'tempo') return false
    const tagihan = s.quantity * (s.harga_jual || 0)
    const sisa = Math.max(0, tagihan - (s.uang_masuk || 0))
    return sisa > 0
  })

  const tableData = unpaidTransactions.map(s => {
    const tagihan = s.quantity * (s.harga_jual || 0)
    const dibayar = s.uang_masuk || 0
    const sisa = Math.max(0, tagihan - dibayar)
    return [
      format(new Date(s.created_at), 'dd/MM/yyyy', { locale: localeId }),
      s.products?.name || 'Produk',
      `${s.quantity}`,
      formatRp(s.harga_jual || 0),
      formatRp(tagihan),
      formatRp(dibayar),
      formatRp(sisa)
    ]
  })

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Tanggal', 'Produk', 'Qty', 'Harga', 'Total', 'Dibayar', 'Sisa']],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: [16, 185, 129],
      textColor: 255,
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'center'
    },
    bodyStyles: {
      fontSize: 8,
      textColor: [50, 50, 50],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 22 },
      1: { cellWidth: 'auto' },
      2: { halign: 'center', cellWidth: 14 },
      3: { halign: 'right', cellWidth: 24 },
      4: { halign: 'right', cellWidth: 26 },
      5: { halign: 'right', cellWidth: 26 },
      6: { halign: 'right', cellWidth: 26, fontStyle: 'bold', textColor: [239, 68, 68] }
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    foot: [[
      '', '', '', '', '', 'TOTAL PIUTANG',
      formatRp(customer.totalPiutang)
    ]],
    footStyles: {
      fillColor: [254, 242, 242],
      textColor: [239, 68, 68],
      fontSize: 9,
      fontStyle: 'bold',
      halign: 'right'
    }
  })

  y = doc.lastAutoTable.finalY + 12

  // ====== SEMUA TRANSAKSI HISTORY ======
  if (y + 30 < doc.internal.pageSize.getHeight() - 40) {
    doc.setTextColor(30, 30, 30)
    doc.setFontSize(11)
    doc.setFont('helvetica', 'bold')
    doc.text('RIWAYAT SELURUH TRANSAKSI', margin, y)
    y += 4

    const allTableData = customer.transactions.map(s => {
      const tagihan = s.quantity * (s.harga_jual || 0)
      return [
        format(new Date(s.created_at), 'dd/MM/yyyy', { locale: localeId }),
        s.products?.name || 'Produk',
        `${s.quantity}`,
        formatRp(tagihan),
        s.pembayaran?.toUpperCase() || '-',
        formatRp(s.uang_masuk || 0)
      ]
    })

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Tanggal', 'Produk', 'Qty', 'Total', 'Bayar', 'Uang Masuk']],
      body: allTableData,
      theme: 'grid',
      headStyles: {
        fillColor: [71, 85, 105],
        textColor: 255,
        fontSize: 8,
        fontStyle: 'bold',
        halign: 'center'
      },
      bodyStyles: {
        fontSize: 7.5,
        textColor: [80, 80, 80],
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 22 },
        2: { halign: 'center', cellWidth: 14 },
        3: { halign: 'right' },
        4: { halign: 'center', cellWidth: 18 },
        5: { halign: 'right' }
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      }
    })
  }

  // ====== FOOTER ======
  const pageH = doc.internal.pageSize.getHeight()
  doc.setFillColor(248, 250, 252)
  doc.rect(0, pageH - 20, pageW, 20, 'F')
  doc.setDrawColor(226, 232, 240)
  doc.line(0, pageH - 20, pageW, pageH - 20)

  doc.setTextColor(150, 150, 150)
  doc.setFontSize(7)
  doc.setFont('helvetica', 'normal')
  doc.text('Nota ini di-generate otomatis oleh sistem My Grosir', pageW / 2, pageH - 12, { align: 'center' })
  doc.text(`Dicetak: ${format(new Date(), 'dd MMMM yyyy, HH:mm', { locale: localeId })}`, pageW / 2, pageH - 7, { align: 'center' })

  return doc
}

/**
 * Generate nota PDF untuk single transaksi
 */
export function generateSingleNotaPDF(customer, sale) {
  const doc = new jsPDF({ unit: 'mm', format: [80, 200] }) // Thermal receipt size
  const pageW = doc.internal.pageSize.getWidth()
  const margin = 5
  let y = 8

  // Header
  doc.setFontSize(14)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(30, 30, 30)
  doc.text('MY GROSIR', pageW / 2, y, { align: 'center' })
  y += 5

  doc.setFontSize(7)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(120, 120, 120)
  doc.text('Nota Tagihan', pageW / 2, y, { align: 'center' })
  y += 4

  // Dashed line
  doc.setDrawColor(180, 180, 180)
  doc.setLineDashPattern([1, 1], 0)
  doc.line(margin, y, pageW - margin, y)
  y += 5

  // Customer info
  doc.setTextColor(30, 30, 30)
  doc.setFontSize(8)
  doc.setFont('helvetica', 'bold')
  doc.text(customer.nama, margin, y)
  y += 4
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.setTextColor(100, 100, 100)
  doc.text(`WA: ${customer.nomor_wa || '-'}`, margin, y)
  y += 3

  const today = format(new Date(), 'dd/MM/yyyy HH:mm', { locale: localeId })
  doc.text(`Tgl: ${today}`, margin, y)
  y += 5

  // Dashed line
  doc.line(margin, y, pageW - margin, y)
  y += 5

  // Item detail
  const tagihan = sale.quantity * (sale.harga_jual || 0)
  const sisa = Math.max(0, tagihan - (sale.uang_masuk || 0))

  doc.setTextColor(30, 30, 30)
  doc.setFontSize(8)
  doc.setFont('helvetica', 'bold')
  doc.text(sale.products?.name || 'Produk', margin, y)
  y += 4

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)

  const lines = [
    [`${sale.quantity} x ${formatRp(sale.harga_jual || 0)}`, formatRp(tagihan)],
    ['Dibayar', formatRp(sale.uang_masuk || 0)],
  ]

  lines.forEach(([label, val]) => {
    doc.text(label, margin, y)
    doc.text(val, pageW - margin, y, { align: 'right' })
    y += 4
  })

  // Dashed line
  doc.line(margin, y, pageW - margin, y)
  y += 4

  // Sisa tagihan
  doc.setFontSize(9)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(239, 68, 68)
  doc.text('SISA TAGIHAN', margin, y)
  doc.text(formatRp(sisa), pageW - margin, y, { align: 'right' })
  y += 6

  // Pembayaran
  doc.setFontSize(7)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(100, 100, 100)
  doc.text(`Status: ${sale.pembayaran?.toUpperCase() || '-'}`, margin, y)
  y += 5

  // Dashed line
  doc.line(margin, y, pageW - margin, y)
  y += 4

  // Footer
  doc.setTextColor(150, 150, 150)
  doc.setFontSize(6)
  doc.text('Terima kasih atas kepercayaan Anda', pageW / 2, y, { align: 'center' })
  y += 3
  doc.text('My Grosir', pageW / 2, y, { align: 'center' })

  return doc
}

/**
 * Build nota HTML string for a customer (all unpaid)
 */
function buildNotaHTML(customer) {
  const today = format(new Date(), 'dd MMMM yyyy', { locale: localeId })
  const unpaid = customer.transactions.filter(s => {
    if (s.pembayaran !== 'tempo') return false
    return Math.max(0, (s.quantity * (s.harga_jual || 0)) - (s.uang_masuk || 0)) > 0
  })
  let rows = unpaid.map(s => {
    const tag = s.quantity * (s.harga_jual || 0)
    const sisa = Math.max(0, tag - (s.uang_masuk || 0))
    return `<tr><td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:11px">${format(new Date(s.created_at), 'dd/MM/yy')}</td><td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:11px">${s.products?.name || 'Produk'}</td><td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:11px;text-align:center">${s.quantity}</td><td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:11px;text-align:right">${formatRp(tag)}</td><td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:11px;text-align:right">${formatRp(s.uang_masuk||0)}</td><td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:11px;text-align:right;color:#dc2626;font-weight:600">${formatRp(sisa)}</td></tr>`
  }).join('')
  return `<div style="width:420px;background:#fff;font-family:Arial,sans-serif;padding:0;margin:0">
    <div style="background:linear-gradient(135deg,#10b981,#059669);padding:16px 20px;color:#fff">
      <div style="font-size:20px;font-weight:800">MY GROSIR</div>
      <div style="font-size:11px;opacity:.85;margin-top:2px">Nota Tagihan</div>
      <div style="font-size:10px;opacity:.7;margin-top:4px">${today} · INV-${Date.now().toString().slice(-6)}</div>
    </div>
    <div style="padding:14px 20px">
      <div style="font-size:10px;color:#9ca3af;text-transform:uppercase;letter-spacing:1px">Tagihan Untuk</div>
      <div style="font-size:16px;font-weight:700;color:#111;margin-top:2px">${customer.nama}</div>
      <div style="font-size:11px;color:#6b7280;margin-top:2px">${customer.jenis || ''} ${customer.nomor_wa ? '· WA: ' + customer.nomor_wa : ''}</div>
    </div>
    <div style="margin:0 20px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 16px;display:flex;justify-content:space-between">
      <div><div style="font-size:9px;color:#9ca3af">TOTAL PEMBELIAN</div><div style="font-size:14px;font-weight:700;color:#111;margin-top:2px">${formatRp(customer.totalOmzet)}</div></div>
      <div><div style="font-size:9px;color:#9ca3af">DIBAYAR</div><div style="font-size:14px;font-weight:700;color:#10b981;margin-top:2px">${formatRp(customer.totalDibayar)}</div></div>
      <div><div style="font-size:9px;color:#9ca3af">SISA PIUTANG</div><div style="font-size:14px;font-weight:700;color:#dc2626;margin-top:2px">${formatRp(customer.totalPiutang)}</div></div>
    </div>
    <div style="padding:14px 20px 6px">
      <div style="font-size:10px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px">Rincian Belum Lunas</div>
      <table style="width:100%;border-collapse:collapse">
        <thead><tr style="background:#f1f5f9"><th style="padding:6px 8px;font-size:10px;text-align:left;color:#64748b">Tgl</th><th style="padding:6px 8px;font-size:10px;text-align:left;color:#64748b">Produk</th><th style="padding:6px 8px;font-size:10px;text-align:center;color:#64748b">Qty</th><th style="padding:6px 8px;font-size:10px;text-align:right;color:#64748b">Total</th><th style="padding:6px 8px;font-size:10px;text-align:right;color:#64748b">Bayar</th><th style="padding:6px 8px;font-size:10px;text-align:right;color:#64748b">Sisa</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr style="background:#fef2f2"><td colspan="5" style="padding:8px;font-size:11px;font-weight:700;text-align:right;color:#dc2626">TOTAL PIUTANG</td><td style="padding:8px;font-size:13px;font-weight:800;text-align:right;color:#dc2626">${formatRp(customer.totalPiutang)}</td></tr></tfoot>
      </table>
    </div>
    <div style="padding:10px 20px 14px;text-align:center;color:#9ca3af;font-size:9px;border-top:1px solid #f1f5f9;margin-top:8px">Nota di-generate otomatis oleh My Grosir · ${today}</div>
  </div>`
}

/**
 * Build single transaction nota HTML
 */
function buildSingleNotaHTML(customer, sale) {
  const today = format(new Date(), 'dd MMM yyyy, HH:mm', { locale: localeId })
  const tagihan = sale.quantity * (sale.harga_jual || 0)
  const sisa = Math.max(0, tagihan - (sale.uang_masuk || 0))
  return `<div style="width:320px;background:#fff;font-family:Arial,sans-serif">
    <div style="background:linear-gradient(135deg,#10b981,#059669);padding:14px 16px;color:#fff;text-align:center">
      <div style="font-size:18px;font-weight:800">MY GROSIR</div>
      <div style="font-size:10px;opacity:.8">Nota Tagihan</div>
    </div>
    <div style="padding:12px 16px;border-bottom:1px dashed #d1d5db">
      <div style="font-size:13px;font-weight:700;color:#111">${customer.nama}</div>
      <div style="font-size:10px;color:#6b7280;margin-top:2px">WA: ${customer.nomor_wa || '-'} · ${today}</div>
    </div>
    <div style="padding:12px 16px;border-bottom:1px dashed #d1d5db">
      <div style="font-size:12px;font-weight:700;color:#111;margin-bottom:8px">${sale.products?.name || 'Produk'}</div>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:#374151;margin-bottom:4px"><span>${sale.quantity} × ${formatRp(sale.harga_jual || 0)}</span><span>${formatRp(tagihan)}</span></div>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:#374151;margin-bottom:4px"><span>Dibayar</span><span style="color:#10b981">${formatRp(sale.uang_masuk || 0)}</span></div>
    </div>
    <div style="padding:12px 16px;display:flex;justify-content:space-between;align-items:center;background:#fef2f2">
      <span style="font-size:12px;font-weight:700;color:#dc2626">SISA TAGIHAN</span>
      <span style="font-size:16px;font-weight:800;color:#dc2626">${formatRp(sisa)}</span>
    </div>
    <div style="padding:8px 16px;text-align:center;font-size:9px;color:#9ca3af">Terima kasih · My Grosir</div>
  </div>`
}

/**
 * Render HTML nota to image using an isolated iframe
 * (prevents Tailwind v4 oklch color parsing errors in html2canvas)
 */
async function renderNotaToImage(html) {
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe')
    iframe.style.cssText = 'position:fixed;left:-9999px;top:0;width:600px;height:900px;border:none;opacity:0;pointer-events:none;'
    document.body.appendChild(iframe)

    iframe.onload = async () => {
      try {
        const doc = iframe.contentDocument
        doc.open()
        doc.write(`<!DOCTYPE html><html><head><style>*{margin:0;padding:0;box-sizing:border-box;}</style></head><body style="background:#fff;margin:0;padding:0;">${html}</body></html>`)
        doc.close()

        // Wait for rendering
        await new Promise(r => setTimeout(r, 100))

        const el = doc.body.firstElementChild
        const canvas = await html2canvas(el, {
          scale: 2,
          backgroundColor: '#ffffff',
          useCORS: true,
          windowWidth: 600,
          windowHeight: 900
        })
        document.body.removeChild(iframe)
        resolve(canvas)
      } catch (err) {
        document.body.removeChild(iframe)
        reject(err)
      }
    }

    // Trigger load for about:blank
    iframe.src = 'about:blank'
  })
}

/**
 * Download canvas as JPEG image
 */
function downloadCanvasAsJPG(canvas, filename) {
  const link = document.createElement('a')
  link.download = filename
  link.href = canvas.toDataURL('image/jpeg', 0.92)
  link.click()
}

/**
 * Download nota as JPG image (all unpaid transactions)
 */
export async function downloadNotaAsImage(customer) {
  const html = buildNotaHTML(customer)
  const canvas = await renderNotaToImage(html)
  const imgFilename = `Nota_${(customer.nama || 'toko').replace(/\s+/g, '_')}.jpg`
  downloadCanvasAsJPG(canvas, imgFilename)
}

/**
 * Download single transaction nota as JPG image
 */
export async function downloadSingleNotaAsImage(customer, sale) {
  const html = buildSingleNotaHTML(customer, sale)
  const canvas = await renderNotaToImage(html)
  const imgFilename = `Nota_${(customer.nama || 'toko').replace(/\s+/g, '_')}_${sale.products?.name || 'item'}.jpg`
  downloadCanvasAsJPG(canvas, imgFilename)
}

/**
 * Download nota as image and share via WhatsApp
 */
export async function downloadAndShareWA(doc, filename, customer) {
  const html = buildNotaHTML(customer)
  const canvas = await renderNotaToImage(html)
  const imgFilename = `Nota_${(customer.nama || 'toko').replace(/\s+/g, '_')}.jpg`
  downloadCanvasAsJPG(canvas, imgFilename)

  if (customer?.nomor_wa) {
    let clean = customer.nomor_wa.replace(/[^0-9]/g, '')
    if (clean.startsWith('0')) clean = '62' + clean.substring(1)
    if (!clean.startsWith('62')) clean = '62' + clean

    const message = `*📋 NOTA TAGIHAN — My Grosir*\n\nYth. *${customer.nama}*\n\n*Total Piutang: ${formatRp(customer.totalPiutang)}*\n\n📎 Nota tagihan sudah kami kirim sebagai gambar.\nMohon segera melakukan pembayaran. Terima kasih 🙏\n\n_My Grosir_`

    setTimeout(() => {
      window.open(`https://wa.me/${clean}?text=${encodeURIComponent(message)}`, '_blank')
    }, 1000)
  }
}

/**
 * Download single nota as image and share via WhatsApp
 */
export async function downloadSingleAndShareWA(customer, sale) {
  const html = buildSingleNotaHTML(customer, sale)
  const canvas = await renderNotaToImage(html)
  const imgFilename = `Nota_${(customer.nama || 'toko').replace(/\s+/g, '_')}_${sale.products?.name || 'item'}.jpg`
  downloadCanvasAsJPG(canvas, imgFilename)

  if (customer?.nomor_wa) {
    let clean = customer.nomor_wa.replace(/[^0-9]/g, '')
    if (clean.startsWith('0')) clean = '62' + clean.substring(1)
    if (!clean.startsWith('62')) clean = '62' + clean

    const sisa = Math.max(0, (sale.quantity * (sale.harga_jual || 0)) - (sale.uang_masuk || 0))
    const message = `*📋 NOTA TAGIHAN — My Grosir*\n\nYth. *${customer.nama}*\nProduk: ${sale.products?.name || 'Produk'}\n*Sisa Tagihan: ${formatRp(sisa)}*\n\n📎 Nota sudah dikirim sebagai gambar.\nMohon segera dibayar. Terima kasih 🙏\n\n_My Grosir_`

    setTimeout(() => {
      window.open(`https://wa.me/${clean}?text=${encodeURIComponent(message)}`, '_blank')
    }, 1000)
  }
}
