<script setup>
import { ref, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Layout from '../components/Layout.vue'
import { supabase } from '../lib/supabaseClient'
import { 
  ChevronLeft, Loader2, Calendar, ClipboardList, TrendingUp, Banknote,
  FileSpreadsheet, FileText 
} from 'lucide-vue-next'
import { format } from 'date-fns'
import { id as localeId } from 'date-fns/locale'
import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

const route = useRoute()
const router = useRouter()
const setoranId = route.params.id

const setoran = ref(null)
const loading = ref(true)

const fetchData = async () => {
  loading.value = true
  const { data, error } = await supabase
    .from('setoran')
    .select('*, setoran_items(id, sale_id, jumlah, sales(nama_toko, quantity, harga_jual, harga_beli, products(name), created_at))')
    .eq('id', setoranId)
    .single()

  if (error) {
    alert('Gagal memuat rincian setoran: ' + error.message)
    router.push('/setoran')
  } else {
    setoran.value = data
  }
  loading.value = false
}

onMounted(() => fetchData())

// ======= HELPERS =======
const formatRp = (val) => 'Rp ' + (val || 0).toLocaleString('id-ID')
const formatTanggal = (d) => {
  try { return format(new Date(d + 'T00:00:00'), 'EEEE, dd MMMM yyyy', { locale: localeId }) }
  catch { return d }
}

const summary = computed(() => {
  if (!setoran.value || !setoran.value.setoran_items) {
    return { totalOmzet: 0, totalModal: 0, totalLaba: 0, margin: 0 }
  }

  let totalOmzet = 0
  let totalModal = 0
  let totalLaba = 0

  setoran.value.setoran_items.forEach(item => {
    const sale = item.sales
    if (sale) {
      const qty = sale.quantity || 0
      const omzet = (sale.harga_jual || 0) * qty
      const modal = (sale.harga_beli || 0) * qty
      totalOmzet += omzet
      totalModal += modal
      totalLaba += (omzet - modal)
    }
  })

  const margin = totalOmzet > 0 ? ((totalLaba / totalOmzet) * 100).toFixed(1) : 0

  return {
    totalOmzet,
    totalModal,
    totalLaba,
    margin
  }
})

// ======= EXPORTS =======
const exportExcel = () => {
  if (!setoran.value || !setoran.value.setoran_items) return
  
  const data = setoran.value.setoran_items.map(item => {
    const sale = item.sales
    const qty = sale?.quantity || 0
    const omzet = (sale?.harga_jual || 0) * qty
    const modal = (sale?.harga_beli || 0) * qty
    const laba = omzet - modal
    return {
      'Toko Pelanggan': sale?.nama_toko || '-',
      'Nama Produk': sale?.products?.name || 'Produk Dihapus',
      'Qty': qty,
      'Harga Jual': sale?.harga_jual || 0,
      'Harga Beli': sale?.harga_beli || 0,
      'Omzet': omzet,
      'Modal': modal,
      'Laba': laba,
      'Jumlah Disetorkan': item.jumlah || 0,
      'Tanggal Transaksi': sale?.created_at ? format(new Date(sale.created_at), 'dd/MM/yyyy HH:mm', { locale: localeId }) : '-'
    }
  })
  
  // Add total row
  data.push({
    'Toko Pelanggan': 'TOTAL',
    'Nama Produk': '',
    'Qty': setoran.value.setoran_items.reduce((acc, item) => acc + (item.sales?.quantity || 0), 0),
    'Harga Jual': '',
    'Harga Beli': '',
    'Omzet': summary.value.totalOmzet,
    'Modal': summary.value.totalModal,
    'Laba': summary.value.totalLaba,
    'Jumlah Disetorkan': setoran.value.jumlah,
    'Tanggal Transaksi': ''
  })
  
  const ws = XLSX.utils.json_to_sheet(data)
  ws['!cols'] = [
    { wch: 20 }, { wch: 22 }, { wch: 8 }, { wch: 12 }, { wch: 12 },
    { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 18 }
  ]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Rincian Setoran')
  XLSX.writeFile(wb, `Rincian_Setoran_${setoran.value.tanggal}.xlsx`)
}

const downloadPDF = () => {
  if (!setoran.value || !setoran.value.setoran_items) return
  
  const doc = new jsPDF('landscape')
  const pageW = doc.internal.pageSize.getWidth()

  // ---- HEADER ----
  doc.setFillColor(0, 107, 63)
  doc.rect(0, 0, pageW, 22, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(14)
  doc.setFont('helvetica', 'bold')
  doc.text('LAPORAN RINCIAN SETORAN KE BOS', 14, 13)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text(`Dicetak: ${format(new Date(), 'dd/MM/yyyy HH:mm', { locale: localeId })}`, pageW - 14, 13, { align: 'right' })

  // ---- METADATA ----
  doc.setTextColor(60, 60, 60)
  doc.setFontSize(9)
  doc.text(`Tanggal Setoran: ${formatTanggal(setoran.value.tanggal)}   |   Keterangan: ${setoran.value.keterangan || '-'}`, 14, 30)

  // ---- TABLE ----
  const rows = setoran.value.setoran_items.map(item => {
    const sale = item.sales
    const qty = sale?.quantity || 0
    const omzet = (sale?.harga_jual || 0) * qty
    const modal = (sale?.harga_beli || 0) * qty
    const laba = omzet - modal
    const margin = omzet > 0 ? ((laba / omzet) * 100).toFixed(1) + '%' : '0%'
    return [
      sale?.nama_toko || '-',
      sale?.products?.name || 'Produk Dihapus',
      `${qty} unit`,
      formatRp(omzet),
      formatRp(modal),
      `${formatRp(laba)} (${margin})`,
      formatRp(item.jumlah)
    ]
  })
  
  // Total row
  rows.push([
    'TOTAL',
    '',
    `${setoran.value.setoran_items.reduce((acc, item) => acc + (item.sales?.quantity || 0), 0)} unit`,
    formatRp(summary.value.totalOmzet),
    formatRp(summary.value.totalModal),
    `${formatRp(summary.value.totalLaba)} (${summary.value.margin}%)`,
    formatRp(setoran.value.jumlah)
  ])

  autoTable(doc, {
    startY: 35,
    head: [['Toko Pelanggan', 'Nama Produk', 'Qty', 'Omzet', 'Modal (HPP)', 'Laba (Margin)', 'Uang Disetor']],
    body: rows,
    styles: { fontSize: 7.5 },
    headStyles: { fillColor: [0, 107, 63] },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === rows.length - 1) {
        data.cell.styles.fontStyle = 'bold'
        data.cell.styles.fillColor = [243, 244, 246]
      }
    },
    margin: { left: 14, right: 14 }
  })

  doc.save(`Rincian_Setoran_${setoran.value.tanggal}.pdf`)
}
</script>

<template>
  <Layout>
    <div class="space-y-6">
      <!-- Back & Header -->
      <div class="flex flex-col gap-2">
        <button 
          @click="router.push('/setoran')" 
          class="flex items-center gap-1.5 text-sm font-semibold text-gray-500 hover:text-[#006B3F] transition-colors self-start"
        >
          <ChevronLeft class="w-4 h-4" /> Kembali ke Setoran
        </button>
        <div class="flex items-start justify-between gap-4 mt-2">
          <div>
            <h1 class="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
              <Banknote class="w-7 h-7 text-[#006B3F]" />
              Rincian Setoran
            </h1>
            <p v-if="setoran" class="text-gray-500 mt-1 text-sm">
              Setoran yang dibuat pada {{ formatTanggal(setoran.tanggal) }}
            </p>
          </div>
          <!-- Download Buttons -->
          <div v-if="setoran && !loading" class="flex gap-2 shrink-0">
            <button 
              @click="exportExcel" 
              class="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-all active:scale-95 shadow-sm"
            >
              <FileSpreadsheet class="w-4 h-4" /> Excel
            </button>
            <button 
              @click="downloadPDF" 
              class="flex items-center gap-1.5 px-3 py-2 bg-red-500 hover:bg-red-600 text-white text-xs font-semibold rounded-xl transition-all active:scale-95 shadow-sm"
            >
              <FileText class="w-4 h-4" /> PDF
            </button>
          </div>
        </div>
      </div>


      <!-- Loading -->
      <div v-if="loading" class="text-center py-20">
        <Loader2 class="w-8 h-8 mx-auto text-[#006B3F] animate-spin" />
        <p class="text-gray-400 mt-2 text-sm">Memuat rincian setoran...</p>
      </div>

      <template v-else-if="setoran">
        <!-- Summary Cards Section -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <p class="text-xs font-medium text-gray-500">Total Omzet</p>
            <p class="text-xl font-bold text-gray-900 mt-1">{{ formatRp(summary.totalOmzet) }}</p>
            <p class="text-[10px] text-gray-400 mt-0.5">Nilai kotor transaksi</p>
          </div>

          <div class="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <p class="text-xs font-medium text-gray-500">Total Modal (HPP)</p>
            <p class="text-xl font-bold text-gray-600 mt-1">{{ formatRp(summary.totalModal) }}</p>
            <p class="text-[10px] text-gray-400 mt-0.5">Harga beli × unit terjual</p>
          </div>

          <div class="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <p class="text-xs font-medium text-gray-500">Laba Bersih</p>
            <p class="text-xl font-bold text-emerald-600 mt-1">{{ formatRp(summary.totalLaba) }}</p>
            <p class="text-[10px] text-emerald-500 font-semibold mt-0.5">Margin {{ summary.margin }}%</p>
          </div>

          <div class="bg-gradient-to-br from-[#006B3F] to-emerald-600 rounded-2xl p-5 text-white shadow-lg shadow-[#006B3F]/20">
            <p class="text-xs font-medium text-green-100">Total Uang Disetor</p>
            <p class="text-xl font-extrabold mt-1">{{ formatRp(setoran.jumlah) }}</p>
            <p class="text-[10px] text-green-200 mt-0.5">{{ setoran.setoran_items?.length || 0 }} transaksi disetor</p>
          </div>
        </div>

        <!-- Notes / Keterangan -->
        <div v-if="setoran.keterangan" class="bg-amber-50/50 border border-amber-100 rounded-2xl p-4 text-sm text-amber-800">
          <span class="font-bold">Keterangan Setoran:</span> {{ setoran.keterangan }}
        </div>

        <!-- Product Table: Desktop View -->
        <div class="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div class="px-6 py-4 border-b border-gray-100 bg-gray-50/50">
            <h2 class="text-base font-bold text-gray-900">📦 Daftar Transaksi & Produk yang Disetor</h2>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-gray-50/50 border-b border-gray-100">
                  <th class="py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Toko Pelanggan</th>
                  <th class="py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Nama Produk</th>
                  <th class="py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider text-right">Qty</th>
                  <th class="py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider text-right">Omzet</th>
                  <th class="py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider text-right">Modal</th>
                  <th class="py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider text-right">Laba (Margin)</th>
                  <th class="py-3 px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider text-right">Disetorkan</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-50">
                <tr v-for="item in setoran.setoran_items" :key="item.id" class="hover:bg-emerald-50/30 transition-colors">
                  <td class="py-3.5 px-4">
                    <p class="text-sm font-semibold text-gray-900">{{ item.sales?.nama_toko || '-' }}</p>
                  </td>
                  <td class="py-3.5 px-4 text-sm text-gray-700">
                    {{ item.sales?.products?.name || 'Produk Dihapus' }}
                  </td>
                  <td class="py-3.5 px-4 text-sm text-gray-600 text-right">
                    <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-[#006B3F]">
                      {{ item.sales?.quantity || 0 }} unit
                    </span>
                  </td>
                  <td class="py-3.5 px-4 text-sm text-gray-900 font-medium text-right">
                    {{ formatRp((item.sales?.harga_jual || 0) * (item.sales?.quantity || 0)) }}
                  </td>
                  <td class="py-3.5 px-4 text-sm text-gray-500 text-right">
                    {{ formatRp((item.sales?.harga_beli || 0) * (item.sales?.quantity || 0)) }}
                  </td>
                  <td class="py-3.5 px-4 text-right">
                    <p class="text-sm font-bold text-emerald-600">
                      {{ formatRp(((item.sales?.harga_jual || 0) - (item.sales?.harga_beli || 0)) * (item.sales?.quantity || 0)) }}
                    </p>
                    <p class="text-[10px] text-gray-400 mt-0.5">
                      Margin {{ (item.sales?.harga_jual || 0) > 0 ? ((( (item.sales?.harga_jual || 0) - (item.sales?.harga_beli || 0) ) / (item.sales?.harga_jual || 0)) * 100).toFixed(1) : 0 }}%
                    </p>
                  </td>
                  <td class="py-3.5 px-4 text-sm font-bold text-right text-[#006B3F]">
                    {{ formatRp(item.jumlah) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Product Cards: Mobile View -->
        <div class="md:hidden space-y-3">
          <h2 class="text-sm font-bold text-gray-500 uppercase tracking-wider">📦 Daftar Transaksi (Mobile)</h2>
          <div v-for="item in setoran.setoran_items" :key="item.id" class="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm space-y-3">
            <div class="flex items-start justify-between gap-2 border-b border-gray-50 pb-2">
              <div>
                <p class="font-bold text-gray-950 text-sm">{{ item.sales?.nama_toko || '-' }}</p>
                <p class="text-xs text-gray-500 mt-0.5">{{ item.sales?.products?.name || 'Produk Dihapus' }}</p>
              </div>
              <span class="text-xs font-bold text-[#006B3F] bg-emerald-50 px-2 py-1 rounded-xl">
                {{ item.sales?.quantity || 0 }} unit
              </span>
            </div>
            <div class="grid grid-cols-2 gap-2 text-xs">
              <div>
                <p class="text-gray-400">Omzet</p>
                <p class="font-semibold text-gray-900 mt-0.5">{{ formatRp((item.sales?.harga_jual || 0) * (item.sales?.quantity || 0)) }}</p>
              </div>
              <div>
                <p class="text-gray-400">Modal</p>
                <p class="font-semibold text-gray-600 mt-0.5">{{ formatRp((item.sales?.harga_beli || 0) * (item.sales?.quantity || 0)) }}</p>
              </div>
              <div class="col-span-2 border-t border-gray-50 pt-2 flex justify-between items-end">
                <div>
                  <p class="text-gray-400">Laba (Margin)</p>
                  <p class="font-bold text-emerald-600 mt-0.5">
                    {{ formatRp(((item.sales?.harga_jual || 0) - (item.sales?.harga_beli || 0)) * (item.sales?.quantity || 0)) }}
                    <span class="text-[10px] text-gray-400 font-normal">
                      ({{ (item.sales?.harga_jual || 0) > 0 ? ((( (item.sales?.harga_jual || 0) - (item.sales?.harga_beli || 0) ) / (item.sales?.harga_jual || 0)) * 100).toFixed(1) : 0 }}%)
                    </span>
                  </p>
                </div>
                <div class="text-right">
                  <p class="text-[10px] text-gray-400">Uang Disetor</p>
                  <p class="font-extrabold text-[#006B3F] text-sm mt-0.5">{{ formatRp(item.jumlah) }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>
  </Layout>
</template>
