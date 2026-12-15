<script setup>
import { ref, onMounted, computed } from 'vue'
import Layout from '../components/Layout.vue'
import { supabase } from '../lib/supabaseClient'
import { format } from 'date-fns'
import { id as localeId } from 'date-fns/locale'
import { 
  TrendingUp, 
  TrendingDown, 
  Wallet, 
  BadgeDollarSign, 
  AlertCircle,
  ArrowUpRight,
  ArrowDownRight,
  Filter,
  Download,
  FileSpreadsheet,
  FileText,
  Package,
  X
} from 'lucide-vue-next'
import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

// ======= PDF PREVIEW STATE =======
const showPdfModal = ref(false)
const pdfBlobUrl = ref('')
const pdfFileName = ref('')
const sales = ref([])
const products = ref([])
const loading = ref(true)
const filterDateFrom = ref('')
const filterDateTo = ref('')
const filterProductId = ref('') // '' = semua produk

// Set default to current month
const now = new Date()
filterDateFrom.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
filterDateTo.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

const fetchData = async () => {
  loading.value = true

  const { data: pData } = await supabase.from('products').select('*')
  if (pData) products.value = pData

  const { data: sData } = await supabase.from('sales')
    .select('id, product_id, quantity, created_at, products(name), nama_toko, jenis_toko, pembayaran, harga_beli, harga_jual, uang_masuk, setoran_id')
    .order('created_at', { ascending: false })

  if (sData) sales.value = sData
  loading.value = false
}

onMounted(() => fetchData())

// Filtered sales by date range + product
const filteredSales = computed(() => {
  return sales.value.filter(s => {
    const d = new Date(s.created_at)
    const dateStr = d.toISOString().slice(0, 10)
    let matchFrom = true
    let matchTo = true
    let matchProduct = true
    if (filterDateFrom.value) matchFrom = dateStr >= filterDateFrom.value
    if (filterDateTo.value) matchTo = dateStr <= filterDateTo.value
    if (filterProductId.value) matchProduct = s.product_id === filterProductId.value
    return matchFrom && matchTo && matchProduct
  })
})

// Produk yang muncul di dropdown (hanya yang punya transaksi)
const availableProducts = computed(() => {
  const ids = new Set(sales.value.map(s => s.product_id))
  return products.value.filter(p => ids.has(p.id)).sort((a, b) => a.name.localeCompare(b.name))
})

const selectedProductName = computed(() => {
  if (!filterProductId.value) return ''
  return products.value.find(p => p.id === filterProductId.value)?.name || ''
})

// Quick date preset buttons
const applyPreset = (preset) => {
  const today = new Date()
  const yyyy = today.getFullYear()
  const mm = String(today.getMonth() + 1).padStart(2, '0')
  const dd = String(today.getDate()).padStart(2, '0')
  const todayStr = `${yyyy}-${mm}-${dd}`

  if (preset === 'today') {
    filterDateFrom.value = todayStr
    filterDateTo.value = todayStr
  } else if (preset === 'week') {
    const startOfWeek = new Date(today)
    startOfWeek.setDate(today.getDate() - today.getDay())
    filterDateFrom.value = startOfWeek.toISOString().slice(0, 10)
    filterDateTo.value = todayStr
  } else if (preset === 'month') {
    const lastDay = new Date(yyyy, today.getMonth() + 1, 0).getDate()
    filterDateFrom.value = `${yyyy}-${mm}-01`
    filterDateTo.value = `${yyyy}-${mm}-${String(lastDay).padStart(2, '0')}`
  } else if (preset === 'all') {
    filterDateFrom.value = ''
    filterDateTo.value = ''
  }
}

// ======= SUMMARY CARDS =======
const totalOmzet = computed(() => {
  return filteredSales.value.reduce((acc, s) => acc + (s.quantity * (s.harga_jual || 0)), 0)
})

const totalModal = computed(() => {
  return filteredSales.value.reduce((acc, s) => acc + (s.quantity * (s.harga_beli || 0)), 0)
})

const totalProfit = computed(() => totalOmzet.value - totalModal.value)

const totalUangMasuk = computed(() => {
  return filteredSales.value.reduce((acc, s) => acc + (s.uang_masuk || 0), 0)
})

const totalPiutang = computed(() => {
  return filteredSales.value
    .filter(s => s.pembayaran === 'tempo')
    .reduce((acc, s) => {
      const tagihan = s.quantity * (s.harga_jual || 0)
      const dibayar = s.uang_masuk || 0
      return acc + Math.max(0, tagihan - dibayar)
    }, 0)
})

const totalTransaksi = computed(() => filteredSales.value.length)

const totalUnitTerjual = computed(() => {
  return filteredSales.value.reduce((acc, s) => acc + (s.quantity || 0), 0)
})

const profitMargin = computed(() => {
  if (totalOmzet.value === 0) return 0
  return ((totalProfit.value / totalOmzet.value) * 100).toFixed(1)
})

// ======= PER-PRODUCT BREAKDOWN =======
const perProductReport = computed(() => {
  const map = {}
  filteredSales.value.forEach(s => {
    const name = s.products?.name || 'Produk Dihapus'
    if (!map[name]) {
      map[name] = { name, qty: 0, omzet: 0, modal: 0, uangMasuk: 0, piutang: 0, transaksi: 0 }
    }
    map[name].qty += s.quantity || 0
    map[name].omzet += s.quantity * (s.harga_jual || 0)
    map[name].modal += s.quantity * (s.harga_beli || 0)
    map[name].uangMasuk += s.uang_masuk || 0
    map[name].transaksi += 1

    if (s.pembayaran === 'tempo') {
      const tagihan = s.quantity * (s.harga_jual || 0)
      const dibayar = s.uang_masuk || 0
      map[name].piutang += Math.max(0, tagihan - dibayar)
    }
  })

  return Object.values(map)
    .map(p => ({ ...p, profit: p.omzet - p.modal }))
    .sort((a, b) => b.omzet - a.omzet)
})

// ======= PAYMENT METHOD BREAKDOWN =======
const paymentBreakdown = computed(() => {
  const cash = filteredSales.value.filter(s => s.pembayaran === 'cash')
  const tempo = filteredSales.value.filter(s => s.pembayaran === 'tempo')

  return {
    cash: {
      count: cash.length,
      total: cash.reduce((acc, s) => acc + (s.quantity * (s.harga_jual || 0)), 0)
    },
    tempo: {
      count: tempo.length,
      total: tempo.reduce((acc, s) => acc + (s.quantity * (s.harga_jual || 0)), 0)
    }
  }
})

// ======= TOP TOKO =======
const topToko = computed(() => {
  const map = {}
  filteredSales.value.forEach(s => {
    const name = s.nama_toko || 'Tidak Diketahui'
    if (!map[name]) map[name] = { name, total: 0, transaksi: 0 }
    map[name].total += s.quantity * (s.harga_jual || 0)
    map[name].transaksi += 1
  })
  return Object.values(map).sort((a, b) => b.total - a.total).slice(0, 5)
})

// Format currency
const formatRp = (val) => 'Rp ' + (val || 0).toLocaleString('id-ID')

// Filter label
const filterLabel = computed(() => {
  if (!filterDateFrom.value && !filterDateTo.value) return 'Semua Waktu'
  const fmt = (d) => {
    if (!d) return ''
    const [y, m, day] = d.split('-')
    return `${day}/${m}/${y}`
  }
  if (filterDateFrom.value && filterDateTo.value) {
    if (filterDateFrom.value === filterDateTo.value) return fmt(filterDateFrom.value)
    return `${fmt(filterDateFrom.value)} – ${fmt(filterDateTo.value)}`
  }
  if (filterDateFrom.value) return `Dari ${fmt(filterDateFrom.value)}`
  return `Sampai ${fmt(filterDateTo.value)}`
})

// ======= EXPORT EXCEL =======
const formatDateShort = (d) => {
  const date = new Date(d)
  return format(date, 'dd/MM/yyyy HH:mm', { locale: localeId })
}

const exportExcel = () => {
  const data = filteredSales.value.map(s => {
    const omzet = s.quantity * (s.harga_jual || 0)
    const modal = s.quantity * (s.harga_beli || 0)
    const piutang = s.pembayaran === 'tempo' ? Math.max(0, omzet - (s.uang_masuk || 0)) : 0
    return {
      'Tanggal': formatDateShort(s.created_at),
      'Nama Toko': s.nama_toko || '-',
      'Produk': s.products?.name || '-',
      'Qty': s.quantity,
      'Harga Jual': s.harga_jual || 0,
      'Harga Beli': s.harga_beli || 0,
      'Omzet': omzet,
      'Modal': modal,
      'Laba': omzet - modal,
      'Pembayaran': s.pembayaran === 'cash' ? 'Cash' : 'Tempo',
      'Uang Masuk': s.uang_masuk || 0,
      'Piutang': piutang
    }
  })
  data.push({
    'Tanggal': '',
    'Nama Toko': 'TOTAL',
    'Produk': '',
    'Qty': totalUnitTerjual.value,
    'Harga Jual': '',
    'Harga Beli': '',
    'Omzet': totalOmzet.value,
    'Modal': totalModal.value,
    'Laba': totalProfit.value,
    'Pembayaran': '',
    'Uang Masuk': totalUangMasuk.value,
    'Piutang': totalPiutang.value
  })
  const ws = XLSX.utils.json_to_sheet(data)
  // Set column widths
  ws['!cols'] = [
    { wch: 18 }, { wch: 22 }, { wch: 22 }, { wch: 6 }, { wch: 12 }, { wch: 12 },
    { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 10 }, { wch: 14 }, { wch: 14 }
  ]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan')
  XLSX.writeFile(wb, `Laporan_GNZ_${filterLabel.value.replace(/\s/g, '_')}.xlsx`)
}

// ======= PDF HELPER =======
const buildPdfDoc = () => {
  const doc = new jsPDF('landscape')
  const pageW = doc.internal.pageSize.getWidth()

  // ---- HEADER ----
  doc.setFillColor(0, 107, 63)
  doc.rect(0, 0, pageW, 22, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(14)
  doc.setFont('helvetica', 'bold')
  doc.text('LAPORAN KEUANGAN - GNZ GROSIRAN', 14, 13)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text(`Dicetak: ${format(new Date(), 'dd/MM/yyyy HH:mm', { locale: localeId })}`, pageW - 14, 13, { align: 'right' })

  // ---- PERIODE ----
  doc.setTextColor(60, 60, 60)
  doc.setFontSize(9)
  doc.text(`Periode: ${filterLabel.value}   |   ${totalTransaksi.value} transaksi   |   ${totalUnitTerjual.value} unit terjual`, 14, 30)

  // ---- BREAKDOWN CASH vs TEMPO ----
  const startBreakdown = 35
  doc.setTextColor(60, 60, 60)
  doc.setFontSize(8)
  doc.setFont('helvetica', 'bold')
  doc.text('Ringkasan Metode Pembayaran:', 14, startBreakdown)

  const cashCount = filteredSales.value.filter(s => s.pembayaran === 'cash').length
  const cashTotal = filteredSales.value.filter(s => s.pembayaran === 'cash').reduce((a, s) => a + s.quantity * (s.harga_jual || 0), 0)
  const tempoCount = filteredSales.value.filter(s => s.pembayaran === 'tempo').length
  const tempoTotal = filteredSales.value.filter(s => s.pembayaran === 'tempo').reduce((a, s) => a + s.quantity * (s.harga_jual || 0), 0)
  const lunas = filteredSales.value.filter(s => s.pembayaran === 'tempo' && Math.max(0, s.quantity * (s.harga_jual || 0) - (s.uang_masuk || 0)) <= 0).length
  const belumLunas = filteredSales.value.filter(s => s.pembayaran === 'tempo' && Math.max(0, s.quantity * (s.harga_jual || 0) - (s.uang_masuk || 0)) > 0).length

  autoTable(doc, {
    startY: startBreakdown + 3,
    head: [['Metode', 'Jml Transaksi', 'Total Nilai', 'Keterangan']],
    body: [
      ['Cash (Lunas)', `${cashCount} transaksi`, formatRp(cashTotal), 'Langsung diterima penuh'],
      ['Tempo (Kredit)', `${tempoCount} transaksi`, formatRp(tempoTotal), `${lunas} lunas, ${belumLunas} belum lunas`],
      ['Uang Sudah Diterima', '', formatRp(totalUangMasuk.value), 'Cash + DP/cicilan tempo'],
      ['Sisa Piutang', '', formatRp(totalPiutang.value), 'Belum dibayar sampai sekarang'],
    ],
    styles: { fontSize: 7.5 },
    headStyles: { fillColor: [30, 41, 59] },
    bodyStyles: { textColor: [50, 50, 50] },
    columnStyles: { 2: { fontStyle: 'bold' } },
    didParseCell: (data) => {
      if (data.row.index === 3 && data.section === 'body') {
        data.cell.styles.textColor = [220, 38, 38]
        data.cell.styles.fontStyle = 'bold'
      }
      if (data.row.index === 2 && data.section === 'body') {
        data.cell.styles.textColor = [5, 150, 105]
        data.cell.styles.fontStyle = 'bold'
      }
    },
    margin: { left: 14, right: 14 }
  })

  // ---- DETAIL TRANSAKSI ----
  const startDetail = doc.lastAutoTable.finalY + 8
  doc.setFontSize(8)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(60, 60, 60)
  doc.text('Detail Per Transaksi:', 14, startDetail)

  const rows = filteredSales.value.map(s => {
    const omzet = s.quantity * (s.harga_jual || 0)
    const modal = s.quantity * (s.harga_beli || 0)
    const piutang = s.pembayaran === 'tempo' ? Math.max(0, omzet - (s.uang_masuk || 0)) : 0
    const status = s.pembayaran === 'cash' ? 'Cash ✓' : piutang <= 0 ? 'Lunas ✓' : 'Belum Lunas'
    return [
      formatDateShort(s.created_at),
      s.nama_toko || '-',
      s.products?.name || '-',
      s.quantity,
      formatRp(omzet),
      formatRp(modal),
      formatRp(omzet - modal),
      status,
      formatRp(s.uang_masuk || 0),
      formatRp(piutang)
    ]
  })
  rows.push([
    '', 'TOTAL', '', totalUnitTerjual.value,
    formatRp(totalOmzet.value), formatRp(totalModal.value), formatRp(totalProfit.value),
    '', formatRp(totalUangMasuk.value), formatRp(totalPiutang.value)
  ])

  autoTable(doc, {
    startY: startDetail + 3,
    head: [['Tanggal', 'Toko', 'Produk', 'Qty', 'Omzet', 'Modal', 'Laba', 'Status', 'Uang Masuk', 'Piutang']],
    body: rows,
    styles: { fontSize: 6.5 },
    headStyles: { fillColor: [0, 107, 63] },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const statusVal = data.row.raw[7]
        if (data.column.index === 7) {
          if (typeof statusVal === 'string' && statusVal.includes('Belum')) {
            data.cell.styles.textColor = [220, 38, 38]
            data.cell.styles.fontStyle = 'bold'
          } else if (typeof statusVal === 'string' && statusVal.includes('✓')) {
            data.cell.styles.textColor = [5, 150, 105]
          }
        }
        if (data.row.index === rows.length - 1) {
          data.cell.styles.fontStyle = 'bold'
          data.cell.styles.fillColor = [243, 244, 246]
        }
      }
    },
    margin: { left: 14, right: 14 }
  })

  return doc
}

const previewPDF = () => {
  const doc = buildPdfDoc()
  const blob = doc.output('blob')
  if (pdfBlobUrl.value) URL.revokeObjectURL(pdfBlobUrl.value)
  pdfBlobUrl.value = URL.createObjectURL(blob)
  pdfFileName.value = `Laporan_GNZ_${filterLabel.value.replace(/\s/g, '_')}.pdf`
  showPdfModal.value = true
}

const downloadPDF = () => {
  const doc = buildPdfDoc()
  doc.save(pdfFileName.value || 'Laporan_GNZ.pdf')
}

const closePdfModal = () => {
  showPdfModal.value = false
  if (pdfBlobUrl.value) { URL.revokeObjectURL(pdfBlobUrl.value); pdfBlobUrl.value = '' }
}
</script>

<template>
  <Layout>
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-col md:flex-row md:justify-between md:items-end gap-4">
        <div>
          <h1 class="text-2xl font-bold text-gray-900">Laporan Keuangan</h1>
          <p class="text-gray-500 mt-1">Ringkasan pendapatan, modal, laba, dan piutang</p>
        </div>
        <div class="flex gap-2">
          <button @click="exportExcel" class="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition-all active:scale-95 shadow-sm">
            <FileSpreadsheet class="w-4 h-4" /> Excel
          </button>
          <button @click="previewPDF" class="flex items-center gap-1.5 px-4 py-2 bg-red-500 hover:bg-red-600 text-white text-sm font-semibold rounded-xl transition-all active:scale-95 shadow-sm">
            <FileText class="w-4 h-4" /> PDF
          </button>
        </div>
      </div>

      <!-- Filter Panel -->
      <div class="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-3">
        <!-- Preset buttons -->
        <div class="flex flex-wrap gap-2 items-center">
          <span class="text-xs font-semibold text-gray-400 uppercase tracking-wide mr-1">Periode</span>
          <button @click="applyPreset('today')"
            class="px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all"
            :class="filterDateFrom === filterDateTo && filterDateFrom === new Date().toISOString().slice(0,10) ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-gray-200 text-gray-600 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700'">
            Hari Ini
          </button>
          <button @click="applyPreset('week')"
            class="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 text-gray-600 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700 transition-all">
            Minggu Ini
          </button>
          <button @click="applyPreset('month')"
            class="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 text-gray-600 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700 transition-all">
            Bulan Ini
          </button>
          <button @click="applyPreset('all')"
            class="px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all"
            :class="!filterDateFrom && !filterDateTo ? 'bg-gray-800 border-gray-800 text-white' : 'border-gray-200 text-gray-600 hover:bg-gray-100'">
            Semua
          </button>
        </div>

        <!-- Divider -->
        <div class="h-px bg-gray-100"></div>

        <!-- Date + Product filters -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-semibold text-gray-500 mb-1.5">Dari Tanggal</label>
            <input type="date" v-model="filterDateFrom"
              class="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-500 mb-1.5">Sampai Tanggal</label>
            <input type="date" v-model="filterDateTo"
              class="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-500 mb-1.5">Filter Produk</label>
            <div class="relative">
              <Package class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <select v-model="filterProductId"
                class="w-full pl-9 pr-8 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 appearance-none transition-all"
                :class="filterProductId ? 'border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold' : ''">
                <option value="">Semua Produk</option>
                <option v-for="p in availableProducts" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
              <button v-if="filterProductId" @click="filterProductId = ''"
                class="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-emerald-500 hover:text-red-500 transition-colors">
                <X class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <!-- Active filter summary -->
        <div class="flex flex-wrap items-center gap-2 pt-0.5">
          <span class="text-xs text-gray-400">Menampilkan:</span>
          <span class="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100">
            📅 {{ filterLabel }}
          </span>
          <span v-if="filterProductId" class="flex items-center gap-1 text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-100">
            <Package class="w-3 h-3" /> {{ selectedProductName }}
            <button @click="filterProductId = ''" class="ml-0.5 text-blue-400 hover:text-red-500 transition-colors"><X class="w-3 h-3" /></button>
          </span>
          <span class="text-xs text-gray-400 ml-auto">{{ totalTransaksi }} transaksi · {{ totalUnitTerjual }} unit</span>
        </div>
      </div>

      <!-- Loading -->
      <div v-if="loading" class="text-center py-20 text-gray-400 animate-pulse text-lg">Memuat laporan keuangan...</div>

      <template v-else>
        <!-- ====== SUMMARY CARDS ====== -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <!-- Omzet -->
          <div class="bg-gradient-to-br from-blue-500 to-blue-600 rounded-2xl p-5 text-white shadow-lg shadow-blue-500/20 hover:shadow-xl transition-shadow">
            <div class="flex items-center justify-between">
              <p class="text-blue-100 text-sm font-medium">Total Omzet (Penjualan)</p>
              <div class="bg-white/20 p-2 rounded-xl">
                <BadgeDollarSign class="w-5 h-5" />
              </div>
            </div>
            <p class="text-2xl font-bold mt-3">{{ formatRp(totalOmzet) }}</p>
            <p class="text-blue-200 text-xs mt-1">{{ totalTransaksi }} transaksi</p>
          </div>

          <!-- Modal -->
          <div class="bg-gradient-to-br from-orange-500 to-orange-600 rounded-2xl p-5 text-white shadow-lg shadow-orange-500/20 hover:shadow-xl transition-shadow">
            <div class="flex items-center justify-between">
              <p class="text-orange-100 text-sm font-medium">Total Modal (HPP)</p>
              <div class="bg-white/20 p-2 rounded-xl">
                <TrendingDown class="w-5 h-5" />
              </div>
            </div>
            <p class="text-2xl font-bold mt-3">{{ formatRp(totalModal) }}</p>
            <p class="text-orange-200 text-xs mt-1">Harga beli × unit terjual</p>
          </div>

          <!-- Laba Kotor -->
          <div :class="totalProfit >= 0 
            ? 'bg-gradient-to-br from-emerald-500 to-emerald-600 shadow-emerald-500/20' 
            : 'bg-gradient-to-br from-red-500 to-red-600 shadow-red-500/20'" 
            class="rounded-2xl p-5 text-white shadow-lg hover:shadow-xl transition-shadow">
            <div class="flex items-center justify-between">
              <p class="text-white/80 text-sm font-medium">Laba Kotor</p>
              <div class="bg-white/20 p-2 rounded-xl">
                <component :is="totalProfit >= 0 ? ArrowUpRight : ArrowDownRight" class="w-5 h-5" />
              </div>
            </div>
            <p class="text-2xl font-bold mt-3">{{ formatRp(totalProfit) }}</p>
            <p class="text-white/70 text-xs mt-1">Margin {{ profitMargin }}%</p>
          </div>

          <!-- Uang Masuk -->
          <div class="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
            <div class="flex items-center justify-between">
              <p class="text-gray-500 text-sm font-medium">Total Uang Masuk</p>
              <div class="bg-emerald-50 p-2 rounded-xl">
                <Wallet class="w-5 h-5 text-emerald-600" />
              </div>
            </div>
            <p class="text-2xl font-bold text-emerald-600 mt-3">{{ formatRp(totalUangMasuk) }}</p>
            <p class="text-gray-400 text-xs mt-1">Cash + DP tempo terkumpul</p>
          </div>

          <!-- Piutang -->
          <div class="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
            <div class="flex items-center justify-between">
              <p class="text-gray-500 text-sm font-medium">Total Piutang (Belum Lunas)</p>
              <div class="bg-red-50 p-2 rounded-xl">
                <AlertCircle class="w-5 h-5 text-red-500" />
              </div>
            </div>
            <p class="text-2xl font-bold text-red-500 mt-3">{{ formatRp(totalPiutang) }}</p>
            <p class="text-gray-400 text-xs mt-1">Sisa tagihan transaksi tempo</p>
          </div>

          <!-- Metode Pembayaran -->
          <div class="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
            <p class="text-gray-500 text-sm font-medium mb-3">Metode Pembayaran</p>
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <div class="w-3 h-3 rounded-full bg-emerald-500"></div>
                  <span class="text-sm text-gray-700">Cash</span>
                </div>
                <div class="text-right">
                  <span class="text-sm font-bold text-gray-900">{{ formatRp(paymentBreakdown.cash.total) }}</span>
                  <span class="text-xs text-gray-400 ml-1">({{ paymentBreakdown.cash.count }}x)</span>
                </div>
              </div>
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <div class="w-3 h-3 rounded-full bg-amber-500"></div>
                  <span class="text-sm text-gray-700">Tempo</span>
                </div>
                <div class="text-right">
                  <span class="text-sm font-bold text-gray-900">{{ formatRp(paymentBreakdown.tempo.total) }}</span>
                  <span class="text-xs text-gray-400 ml-1">({{ paymentBreakdown.tempo.count }}x)</span>
                </div>
              </div>
              <!-- Mini bar -->
              <div class="w-full h-2 rounded-full bg-gray-100 mt-2 overflow-hidden flex">
                <div class="bg-emerald-500 h-full rounded-l-full transition-all" :style="{ width: totalOmzet > 0 ? (paymentBreakdown.cash.total / totalOmzet * 100) + '%' : '0%' }"></div>
                <div class="bg-amber-500 h-full rounded-r-full transition-all" :style="{ width: totalOmzet > 0 ? (paymentBreakdown.tempo.total / totalOmzet * 100) + '%' : '0%' }"></div>
              </div>
            </div>
          </div>
        </div>


        <!-- ====== PER-TRANSACTION: MOBILE CARDS ====== -->
        <div class="md:hidden">
          <h2 class="text-base font-bold text-gray-900 mb-3">📋 Detail Per Transaksi</h2>
          <div v-if="filteredSales.length === 0" class="bg-white rounded-2xl p-8 text-center text-gray-400 border border-gray-100">
            <p class="text-sm">Tidak ada data untuk periode ini.</p>
          </div>
          <div class="space-y-2">
            <div v-for="s in filteredSales" :key="s.id + 'r'"
              class="rounded-2xl border p-3 shadow-sm transition-all"
              :class="s.setoran_id ? 'bg-blue-50/70 border-blue-100/80 text-blue-900 shadow-blue-50/10' : 'bg-white border-gray-100 text-gray-900'">
              <div class="flex items-start justify-between gap-2 mb-1.5">
                <div>
                  <p class="font-bold text-gray-900 text-sm">{{ s.nama_toko || '-' }}</p>
                  <p class="text-[10px] text-gray-400">{{ s.products?.name || '-' }} · {{ s.quantity }} unit</p>
                </div>
                <span class="text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0"
                  :class="s.pembayaran === 'cash' ? 'bg-emerald-100 text-emerald-700' : Math.max(0,(s.quantity*(s.harga_jual||0))-(s.uang_masuk||0))<=0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'">
                  {{ s.pembayaran === 'cash' ? 'Cash' : Math.max(0,(s.quantity*(s.harga_jual||0))-(s.uang_masuk||0))<=0 ? 'Lunas' : 'Tempo' }}
                </span>
              </div>
              <div class="flex items-center justify-between">
                <p class="text-[10px] text-gray-400">{{ format(new Date(s.created_at), 'dd/MM/yy HH:mm', { locale: localeId }) }}</p>
                <div class="flex items-center gap-3">
                  <span class="text-[10px] text-emerald-600 font-bold">+{{ formatRp((s.quantity*(s.harga_jual||0))-(s.quantity*(s.harga_beli||0))) }}</span>
                  <span class="text-sm font-extrabold text-gray-900">{{ formatRp(s.quantity*(s.harga_jual||0)) }}</span>
                </div>
              </div>
            </div>
            <!-- Mobile total row -->
            <div v-if="filteredSales.length > 0" class="bg-gray-900 text-white rounded-2xl p-3 flex items-center justify-between">
              <span class="text-xs font-bold">TOTAL · {{ totalUnitTerjual }} unit</span>
              <div class="text-right">
                <p class="text-sm font-extrabold">{{ formatRp(totalOmzet) }}</p>
                <p class="text-[10px] text-emerald-400">Laba {{ formatRp(totalProfit) }}</p>
              </div>
            </div>
          </div>
        </div>

        <!-- ====== PER-TRANSACTION: DESKTOP TABLE ====== -->
        <div class="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div class="px-6 py-4 border-b border-gray-100 bg-gray-50/50">
            <h2 class="text-lg font-bold text-gray-900">📋 Detail Per Transaksi</h2>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-gray-50/50 border-b border-gray-100">
                  <th class="py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Tanggal</th>
                  <th class="py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Toko</th>
                  <th class="py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Produk</th>
                  <th class="py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider text-right">Qty</th>
                  <th class="py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider text-right">Omzet</th>
                  <th class="py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider text-right">Laba</th>
                  <th class="py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider text-center">Status</th>
                  <th class="py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider text-right">Piutang</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-50">
                <tr v-if="filteredSales.length === 0">
                  <td colspan="8" class="py-12 text-center text-gray-400">Tidak ada data transaksi untuk periode ini.</td>
                </tr>
                <tr v-for="s in filteredSales" :key="s.id" 
                  class="transition-colors"
                  :class="s.setoran_id ? 'bg-blue-50/70 hover:bg-blue-100/50' : 'hover:bg-emerald-50/30'">
                  <td class="py-3 px-4 text-xs text-gray-500 whitespace-nowrap">{{ format(new Date(s.created_at), 'dd/MM/yy HH:mm', { locale: localeId }) }}</td>
                  <td class="py-3 px-4 text-sm font-medium text-gray-900 max-w-[150px] truncate">{{ s.nama_toko || '-' }}</td>
                  <td class="py-3 px-4 text-sm text-gray-700 max-w-[150px] truncate">{{ s.products?.name || '-' }}</td>
                  <td class="py-3 px-4 text-sm text-gray-600 text-right">
                    <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">{{ s.quantity }}</span>
                  </td>
                  <td class="py-3 px-4 text-sm text-gray-900 font-medium text-right">{{ formatRp(s.quantity * (s.harga_jual || 0)) }}</td>
                  <td class="py-3 px-4 text-sm font-bold text-right" :class="(s.quantity * (s.harga_jual || 0)) - (s.quantity * (s.harga_beli || 0)) >= 0 ? 'text-emerald-600' : 'text-red-500'">
                    {{ formatRp((s.quantity * (s.harga_jual || 0)) - (s.quantity * (s.harga_beli || 0))) }}
                  </td>
                  <td class="py-3 px-4 text-center">
                    <span v-if="s.pembayaran === 'cash'" class="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-700">Cash</span>
                    <span v-else-if="Math.max(0, (s.quantity * (s.harga_jual || 0)) - (s.uang_masuk || 0)) <= 0" class="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-700">Lunas</span>
                    <span v-else class="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-red-100 text-red-600">Tempo</span>
                  </td>
                  <td class="py-3 px-4 text-sm text-right">
                    <span v-if="s.pembayaran === 'tempo' && Math.max(0, (s.quantity * (s.harga_jual || 0)) - (s.uang_masuk || 0)) > 0" class="text-red-500 font-medium">
                      {{ formatRp(Math.max(0, (s.quantity * (s.harga_jual || 0)) - (s.uang_masuk || 0))) }}
                    </span>
                    <span v-else class="text-gray-400">-</span>
                  </td>
                </tr>
              </tbody>
              <tfoot v-if="filteredSales.length > 0">
                <tr class="bg-gray-50 border-t-2 border-gray-200 font-bold">
                  <td class="py-3 px-4 text-sm text-gray-900" colspan="3">TOTAL</td>
                  <td class="py-3 px-4 text-sm text-gray-900 text-right">{{ totalUnitTerjual }}</td>
                  <td class="py-3 px-4 text-sm text-gray-900 text-right">{{ formatRp(totalOmzet) }}</td>
                  <td class="py-3 px-4 text-sm text-right" :class="totalProfit >= 0 ? 'text-emerald-600' : 'text-red-500'">{{ formatRp(totalProfit) }}</td>
                  <td class="py-3 px-4"></td>
                  <td class="py-3 px-4 text-sm text-red-500 text-right">{{ formatRp(totalPiutang) }}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <!-- ====== RINGKASAN AKHIR ====== -->
        <div class="bg-gradient-to-r from-gray-900 to-gray-800 rounded-2xl p-6 text-white shadow-xl">
          <h3 class="text-lg font-bold mb-4">💰 Ringkasan Arus Kas</h3>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div class="bg-white/10 backdrop-blur-sm rounded-xl p-4">
              <p class="text-gray-400 text-sm">Uang Sudah Diterima</p>
              <p class="text-xl font-bold text-emerald-400 mt-1">{{ formatRp(totalUangMasuk) }}</p>
            </div>
            <div class="bg-white/10 backdrop-blur-sm rounded-xl p-4">
              <p class="text-gray-400 text-sm">Masih Tertahan (Piutang)</p>
              <p class="text-xl font-bold text-red-400 mt-1">{{ formatRp(totalPiutang) }}</p>
            </div>
            <div class="bg-white/10 backdrop-blur-sm rounded-xl p-4">
              <p class="text-gray-400 text-sm">Laba Bersih Diterima</p>
              <p class="text-xl font-bold mt-1" :class="(totalUangMasuk - totalModal) >= 0 ? 'text-emerald-400' : 'text-red-400'">
                {{ formatRp(totalUangMasuk - totalModal) }}
              </p>
              <p class="text-gray-500 text-xs mt-1">Uang masuk − modal</p>
            </div>
          </div>
        </div>
      </template>
    </div>
    <!-- PDF PREVIEW MODAL -->
    <div v-if="showPdfModal" class="fixed inset-0 bg-gray-900/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div class="bg-white rounded-3xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col" style="max-height:92vh">
        <!-- Header -->
        <div class="px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-red-500 to-rose-600 flex items-center justify-between shrink-0">
          <div class="flex items-center gap-3 text-white">
            <FileText class="w-5 h-5" />
            <div>
              <h3 class="text-base font-bold">Preview Laporan PDF</h3>
              <p class="text-xs text-white/70">{{ filterLabel }} · {{ totalTransaksi }} transaksi</p>
            </div>
          </div>
          <button @click="closePdfModal" class="text-white/70 hover:text-white p-1.5 hover:bg-white/20 rounded-full transition-colors">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
        <!-- PDF Iframe -->
        <div class="flex-1 overflow-hidden bg-gray-100 p-4" style="min-height:400px">
          <iframe
            :src="pdfBlobUrl"
            class="w-full h-full rounded-xl border border-gray-200 bg-white shadow-inner"
            style="min-height:calc(92vh - 160px)"
          ></iframe>
        </div>
        <!-- Footer -->
        <div class="px-6 py-4 border-t border-gray-100 bg-gray-50 flex gap-3 shrink-0">
          <button @click="closePdfModal" class="flex-1 py-3 bg-gray-200 hover:bg-gray-300 text-gray-700 font-semibold rounded-xl transition-colors">Tutup</button>
          <button @click="downloadPDF" class="flex-1 py-3 bg-red-500 hover:bg-red-600 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 shadow-lg shadow-red-500/20">
            <Download class="w-4 h-4" /> Download PDF
          </button>
        </div>
      </div>
    </div>
  </Layout>
</template>
