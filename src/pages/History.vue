<script setup>
import { ref, onMounted, computed, watch } from 'vue'
import Layout from '../components/Layout.vue'
import { supabase } from '../lib/supabaseClient'
import { Calendar, Filter, FileDown, MessageCircle, Printer, Eye, X, Trash2 } from 'lucide-vue-next'
import { generateSingleNotaPDF, downloadSingleAndShareWA } from '../lib/pdfGenerator'
import { format } from 'date-fns'
import { id } from 'date-fns/locale'

const sales = ref([])
const returnsData = ref([])
const products = ref([])
const loading = ref(true)
const activeTab = ref('sales') // 'sales' | 'returns'

const filterProduct = ref('')
const filterDate = ref('')

const showDetailModal = ref(false)
const selectedSale = ref(null)
const isUpdating = ref(false)
const tambahanUangMasuk = ref(0)
const barangKembali = ref(0)
const savingUpdate = ref(false)

const originalDebt = computed(() => {
  if (!selectedSale.value) return 0
  return Math.max(0, (selectedSale.value.quantity * (selectedSale.value.harga_jual || 0)) - (selectedSale.value.uang_masuk || 0))
})

const isLunas = computed(() => {
  return originalDebt.value <= 0
})

const returnValue = computed(() => {
  return Number(barangKembali.value) * (selectedSale.value?.harga_jual || 0)
})

const estimatedRefund = computed(() => {
  if (!selectedSale.value) return 0
  return Math.max(0, returnValue.value - originalDebt.value)
})

const estimatedDebtReduction = computed(() => {
  if (!selectedSale.value) return 0
  return Math.min(originalDebt.value, returnValue.value)
})

const newTotal = computed(() => {
  if (!selectedSale.value) return 0
  return Math.max(0, selectedSale.value.quantity - Number(barangKembali.value)) * (selectedSale.value.harga_jual || 0)
})

const barangTerjual = computed(() => {
  if (!selectedSale.value) return 0
  return Math.max(0, selectedSale.value.quantity - Number(barangKembali.value))
})

const nominalTerjual = computed(() => {
  return barangTerjual.value * (selectedSale.value?.harga_jual || 0)
})

watch(barangKembali, () => {
  if (selectedSale.value) {
    tambahanUangMasuk.value = 0
  }
})

const openDetail = (sale) => {
  selectedSale.value = sale
  showDetailModal.value = true
  isUpdating.value = false
  tambahanUangMasuk.value = 0
  barangKembali.value = 0
}

const updateTagihan = async () => {
  if (!selectedSale.value) return
  savingUpdate.value = true
  
  const newQuantity = Math.max(0, selectedSale.value.quantity - Number(barangKembali.value))
  const newTotalVal = newQuantity * (selectedSale.value.harga_jual || 0)
  
  let newUangMasuk = selectedSale.value.uang_masuk
  const returnVal = Number(barangKembali.value) * (selectedSale.value.harga_jual || 0)
  const debt = originalDebt.value
  
  let surplusRefund = 0
  let debtReductionVal = 0
  
  if (returnVal > debt) {
    surplusRefund = returnVal - debt
    debtReductionVal = debt
    newUangMasuk = newUangMasuk - surplusRefund
  } else {
    debtReductionVal = returnVal
  }
  newUangMasuk = newUangMasuk + Number(tambahanUangMasuk.value)
  newUangMasuk = Math.max(0, Math.min(newUangMasuk, newTotalVal))
  
  const { error: updateError } = await supabase.from('sales').update({
    uang_masuk: newUangMasuk,
    quantity: newQuantity
  }).eq('id', selectedSale.value.id)
  
  if (updateError) {
    alert('Gagal mengupdate transaksi: ' + updateError.message)
    savingUpdate.value = false
    return
  }
  
  if (Number(barangKembali.value) > 0) {
    const { error: returnError } = await supabase.from('returns').insert([{
      sale_id: selectedSale.value.id,
      product_id: selectedSale.value.product_id,
      quantity: Number(barangKembali.value),
      unit: 'pcs',
      qty_unit: Number(barangKembali.value),
      refund_amount: surplusRefund,
      debt_reduction: debtReductionVal,
      nama_toko: selectedSale.value.nama_toko
    }])
    if (returnError) {
      console.error('Gagal mencatat riwayat retur:', returnError.message)
    }
  }
  
  savingUpdate.value = false
  showDetailModal.value = false
  fetchData()
}

const deleteSale = async (id) => {
  if (!confirm('Yakin ingin HAPUS transaksi ini? Data tidak bisa dikembalikan!')) return
  await supabase.from('sales').delete().eq('id', id)
  showDetailModal.value = false
  fetchData()
}

const deleteReturn = async (id) => {
  if (!confirm('Yakin ingin HAPUS catatan retur ini? (Tindakan ini tidak mengembalikan kuantitas produk ke penjualan)')) return
  await supabase.from('returns').delete().eq('id', id)
  fetchData()
}

const fetchData = async () => {
  loading.value = true
  const { data: pData } = await supabase.from('products').select('id, name')
  if (pData) products.value = pData

  const [{ data: sData }, { data: rData }] = await Promise.all([
    supabase.from('sales')
      .select('id, product_id, quantity, created_at, products(name), nama_toko, jenis_toko, pembayaran, tanggal_pengambilan, nomor_wa, harga_jual, uang_masuk')
      .order('created_at', { ascending: false }),
    supabase.from('returns')
      .select('id, sale_id, product_id, quantity, refund_amount, debt_reduction, nama_toko, created_at, products(name)')
      .order('created_at', { ascending: false })
  ])
  
  if (sData) sales.value = sData
  if (rData) returnsData.value = rData
  loading.value = false
}

onMounted(() => fetchData())

const filteredSales = computed(() => {
  return sales.value.filter(s => {
    let matchProduct = true
    let matchDate = true
    
    if (filterProduct.value) {
      matchProduct = s.product_id === filterProduct.value
    }
    
    if (filterDate.value) {
      const saleDate = new Date(s.created_at).toISOString().split('T')[0]
      matchDate = saleDate === filterDate.value
    }
    
    return matchProduct && matchDate
  })
})

const filteredReturns = computed(() => {
  return returnsData.value.filter(r => {
    let matchProduct = true
    let matchDate = true
    
    if (filterProduct.value) {
      matchProduct = r.product_id === filterProduct.value
    }
    
    if (filterDate.value) {
      const retDate = new Date(r.created_at).toISOString().split('T')[0]
      matchDate = retDate === filterDate.value
    }
    
    return matchProduct && matchDate
  })
})

const formatDate = (dateStr) => {
  return format(new Date(dateStr), 'dd MMMM yyyy, HH:mm', { locale: id })
}

// ====== PDF PREVIEW ======
const showPreviewModal = ref(false)
const previewPdfUrl = ref('')
const previewTitle = ref('')

const previewNotaPDF = (sale) => {
  const cust = {
    nama: sale.nama_toko,
    nomor_wa: sale.nomor_wa,
    totalPiutang: Math.max(0, (sale.quantity * (sale.harga_jual || 0)) - (sale.uang_masuk || 0))
  }
  const doc = generateSingleNotaPDF(cust, sale)
  const blob = doc.output('blob')
  if (previewPdfUrl.value) URL.revokeObjectURL(previewPdfUrl.value)
  previewPdfUrl.value = URL.createObjectURL(blob)
  previewTitle.value = `${sale.nama_toko || 'Toko'} — ${sale.products?.name || 'Produk'}`
  showPreviewModal.value = true
}

const closePreview = () => {
  showPreviewModal.value = false
  if (previewPdfUrl.value) {
    URL.revokeObjectURL(previewPdfUrl.value)
    previewPdfUrl.value = ''
  }
}

const printPreview = () => {
  const iframe = document.getElementById('pdf-preview-iframe-history')
  if (iframe) {
    iframe.contentWindow.focus()
    iframe.contentWindow.print()
  }
}
</script>

<template>
  <Layout>
    <div class="mb-6 flex flex-col md:flex-row md:justify-between md:items-end gap-4">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">Riwayat Transaksi</h1>
        <p class="text-gray-500 mt-1">Daftar penjualan stok ke agen/toko</p>
      </div>
      
      <div class="flex flex-col sm:flex-row gap-3 bg-white p-3 rounded-2xl shadow-sm border border-gray-100">
        <div class="relative">
          <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Filter class="h-4 w-4 text-gray-400" />
          </div>
          <select v-model="filterProduct" class="pl-9 pr-8 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 appearance-none bg-gray-50 text-sm outline-none w-full sm:w-auto">
            <option value="">Semua Produk</option>
            <option v-for="p in products" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
        </div>
        
        <div class="relative">
          <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Calendar class="h-4 w-4 text-gray-400" />
          </div>
          <input 
            type="date" 
            v-model="filterDate"
            class="pl-9 pr-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-gray-50 text-sm outline-none w-full sm:w-auto"
          >
        </div>
      </div>
    </div>

    <!-- Tabs -->
    <div class="flex bg-gray-100 rounded-xl p-1 mb-5 border border-gray-200/50 max-w-xs select-none">
      <button 
        @click="activeTab = 'sales'"
        :class="activeTab === 'sales' ? 'bg-[#006B3F] text-white shadow-sm font-bold' : 'text-gray-500 hover:text-gray-700'"
        class="flex-1 py-1.5 rounded-lg text-xs transition-all text-center outline-none"
      >
        Transaksi
      </button>
      <button 
        @click="activeTab = 'returns'"
        :class="activeTab === 'returns' ? 'bg-[#006B3F] text-white shadow-sm font-bold' : 'text-gray-500 hover:text-gray-700'"
        class="flex-1 py-1.5 rounded-lg text-xs transition-all text-center outline-none"
      >
        Riwayat Retur
      </button>
    </div>

    <!-- ========== TAB: SALES HISTORY ========== -->
    <template v-if="activeTab === 'sales'">
      <!-- MOBILE: Card List -->
      <div class="md:hidden space-y-3">
        <div v-if="loading" class="space-y-3">
          <div v-for="i in 5" :key="i" class="bg-white rounded-2xl p-4 animate-pulse border border-gray-100">
            <div class="flex justify-between mb-2"><div class="h-3 bg-gray-100 rounded w-1/3"></div><div class="h-5 bg-gray-100 rounded-full w-16"></div></div>
            <div class="h-4 bg-gray-100 rounded w-1/2"></div>
          </div>
        </div>
        <div v-else-if="filteredSales.length === 0" class="bg-white rounded-2xl p-12 text-center text-gray-400 border border-gray-100">
          <svg class="w-10 h-10 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path></svg>
          <p class="text-sm">Tidak ada transaksi ditemukan.</p>
        </div>
        <div v-for="sale in filteredSales" :key="sale.id"
          @click="openDetail(sale)"
          class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 active:scale-[0.98] transition-all cursor-pointer">
          <div class="flex items-start justify-between gap-2 mb-2">
            <div class="flex-1 min-w-0">
              <p class="font-bold text-gray-900 text-sm truncate">{{ sale.nama_toko || '-' }}</p>
              <p class="text-[11px] text-gray-400 mt-0.5">{{ sale.products?.name || 'Produk' }} · {{ sale.quantity }} unit</p>
            </div>
            <span
              class="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold"
              :class="sale.pembayaran === 'cash' || (sale.quantity * (sale.harga_jual || 0)) - (sale.uang_masuk || 0) <= 0
                ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'"
            >
              {{ sale.pembayaran === 'cash' || (sale.quantity * (sale.harga_jual || 0)) - (sale.uang_masuk || 0) <= 0 ? '✓ Selesai' : 'Belum Lunas' }}
            </span>
          </div>
          <div class="flex items-center justify-between">
            <p class="text-[11px] text-gray-400">{{ formatDate(sale.created_at) }}</p>
            <p class="text-sm font-extrabold text-[#006B3F]">Rp {{ (sale.quantity * (sale.harga_jual || 0)).toLocaleString('id-ID') }}</p>
          </div>
        </div>
      </div>

      <!-- DESKTOP: Table -->
      <div class="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-gray-50/50 border-b border-gray-100">
                <th class="py-4 px-6 text-sm font-semibold text-gray-600">Tanggal</th>
                <th class="py-4 px-6 text-sm font-semibold text-gray-600">Nama Toko</th>
                <th class="py-4 px-6 text-sm font-semibold text-gray-600">Produk</th>
                <th class="py-4 px-6 text-sm font-semibold text-gray-600">Total</th>
                <th class="py-4 px-6 text-sm font-semibold text-gray-600">Status</th>
                <th class="py-4 px-6 text-sm font-semibold text-gray-600">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-50">
               <tr v-if="loading">
                 <td colspan="6" class="py-12 text-center text-gray-400 animate-pulse">Memuat riwayat transaksi...</td>
               </tr>
               <tr v-else-if="filteredSales.length === 0">
                 <td colspan="6" class="py-12 text-center text-gray-500">Tidak ada transaksi ditemukan.</td>
               </tr>
               <tr v-for="sale in filteredSales" :key="sale.id" class="hover:bg-emerald-50/30 transition-colors">
                 <td class="py-3.5 px-6 text-sm text-gray-500 whitespace-nowrap">{{ formatDate(sale.created_at) }}</td>
                 <td class="py-3.5 px-6 text-sm text-gray-900 font-medium">{{ sale.nama_toko || '-' }}</td>
                 <td class="py-3.5 px-6 text-sm text-gray-500">{{ sale.products?.name || '-' }} <span class="text-gray-400">×{{ sale.quantity }}</span></td>
                 <td class="py-3.5 px-6 text-sm font-bold text-[#006B3F]">Rp {{ (sale.quantity * (sale.harga_jual || 0)).toLocaleString('id-ID') }}</td>
                 <td class="py-3.5 px-6">
                   <span
                     class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold"
                     :class="sale.pembayaran === 'cash' || (sale.quantity * (sale.harga_jual || 0)) - (sale.uang_masuk || 0) <= 0
                       ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'"
                   >
                     {{ sale.pembayaran === 'cash' || (sale.quantity * (sale.harga_jual || 0)) - (sale.uang_masuk || 0) <= 0 ? '✓ Selesai' : 'Belum Lunas' }}
                   </span>
                 </td>
                 <td class="py-3.5 px-6">
                   <button @click="openDetail(sale)" class="text-sm font-medium text-emerald-600 hover:text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg hover:bg-emerald-100 transition-colors">
                     Detail
                   </button>
                 </td>
               </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- ========== TAB: RETURNS HISTORY ========== -->
    <template v-if="activeTab === 'returns'">
      <!-- MOBILE: Returns Card List -->
      <div class="md:hidden space-y-3">
        <div v-if="loading" class="space-y-3">
          <div v-for="i in 3" :key="i" class="bg-white rounded-2xl p-4 animate-pulse border border-gray-100">
            <div class="flex justify-between mb-2"><div class="h-3 bg-gray-100 rounded w-1/3"></div><div class="h-5 bg-gray-100 rounded-full w-16"></div></div>
            <div class="h-4 bg-gray-100 rounded w-1/2"></div>
          </div>
        </div>
        <div v-else-if="filteredReturns.length === 0" class="bg-white rounded-2xl p-12 text-center text-gray-400 border border-gray-100">
          <svg class="w-10 h-10 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path></svg>
          <p class="text-sm">Tidak ada riwayat retur ditemukan.</p>
        </div>
        <div v-for="ret in filteredReturns" :key="ret.id"
          class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 relative">
          <button @click="deleteReturn(ret.id)" class="absolute top-4 right-4 text-red-500 p-1 hover:bg-red-50 rounded-lg">
            <Trash2 class="w-4 h-4" />
          </button>
          <div class="flex-1 min-w-0">
            <p class="font-bold text-gray-900 text-sm truncate pr-8">{{ ret.nama_toko || '-' }}</p>
            <p class="text-[11px] text-gray-500 mt-0.5">{{ ret.products?.name || 'Produk' }} · <span class="text-red-500 font-bold">{{ ret.quantity }} Pcs Diretur</span></p>
            <p class="text-[11px] text-gray-400 mt-0.5">{{ formatDate(ret.created_at) }}</p>
          </div>
          
          <div class="mt-3 pt-3 border-t border-dashed border-gray-150 flex flex-wrap gap-2">
            <span v-if="ret.debt_reduction > 0" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold">
              Potong Hutang: Rp {{ ret.debt_reduction.toLocaleString('id-ID') }}
            </span>
            <span v-if="ret.refund_amount > 0" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-green-50 text-green-700 text-[10px] font-bold">
              Refund Uang: Rp {{ ret.refund_amount.toLocaleString('id-ID') }}
            </span>
          </div>
        </div>
      </div>

      <!-- DESKTOP: Returns Table -->
      <div class="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-gray-50/50 border-b border-gray-100">
                <th class="py-4 px-6 text-sm font-semibold text-gray-600">Tanggal</th>
                <th class="py-4 px-6 text-sm font-semibold text-gray-600">Nama Toko</th>
                <th class="py-4 px-6 text-sm font-semibold text-gray-600">Produk</th>
                <th class="py-4 px-6 text-sm font-semibold text-gray-600 text-center">Jumlah Retur</th>
                <th class="py-4 px-6 text-sm font-semibold text-gray-600">Penyesuaian Laba / Hutang</th>
                <th class="py-4 px-6 text-sm font-semibold text-gray-600 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-50">
               <tr v-if="loading">
                 <td colspan="6" class="py-12 text-center text-gray-400 animate-pulse">Memuat riwayat retur...</td>
               </tr>
               <tr v-else-if="filteredReturns.length === 0">
                 <td colspan="6" class="py-12 text-center text-gray-500">Tidak ada riwayat retur ditemukan.</td>
               </tr>
               <tr v-for="ret in filteredReturns" :key="ret.id" class="hover:bg-red-50/10 transition-colors">
                 <td class="py-3.5 px-6 text-sm text-gray-500 whitespace-nowrap">{{ formatDate(ret.created_at) }}</td>
                 <td class="py-3.5 px-6 text-sm text-gray-900 font-medium">{{ ret.nama_toko || '-' }}</td>
                 <td class="py-3.5 px-6 text-sm text-gray-500">{{ ret.products?.name || '-' }}</td>
                 <td class="py-3.5 px-6 text-sm font-bold text-red-500 text-center">{{ ret.quantity }} Pcs</td>
                 <td class="py-3.5 px-6 space-y-1">
                   <div v-if="ret.debt_reduction > 0" class="text-xs text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg inline-block mr-2 font-medium">
                     Potong Hutang: Rp {{ ret.debt_reduction.toLocaleString('id-ID') }}
                   </div>
                   <div v-if="ret.refund_amount > 0" class="text-xs text-green-700 bg-green-50 px-2.5 py-1 rounded-lg inline-block font-medium">
                     Refund Uang: Rp {{ ret.refund_amount.toLocaleString('id-ID') }}
                   </div>
                 </td>
                 <td class="py-3.5 px-6 text-center">
                   <button @click="deleteReturn(ret.id)" class="text-sm font-medium text-red-600 hover:text-red-700 bg-red-50 px-3 py-1.5 rounded-lg hover:bg-red-100 transition-colors inline-flex items-center gap-1">
                     <Trash2 class="w-3.5 h-3.5" /> Hapus
                   </button>
                 </td>
               </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- Detail Modal -->
    <div v-if="showDetailModal" class="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div class="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div class="px-6 py-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
          <h3 class="text-xl font-bold text-gray-900">Detail Transaksi</h3>
          <button @click="showDetailModal = false" class="text-gray-400 hover:text-gray-600 transition-colors p-1 hover:bg-gray-200 rounded-full">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
          </button>
        </div>
        
        <div class="p-6 space-y-6" v-if="selectedSale">
          <!-- Info Toko -->
          <div class="grid grid-cols-2 gap-4 bg-gray-50 p-4 rounded-2xl border border-gray-100">
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Nama Toko</p>
              <p class="text-gray-900 font-medium">{{ selectedSale.nama_toko || '-' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Jenis Toko</p>
              <p class="text-gray-900 font-medium capitalize">{{ selectedSale.jenis_toko || '-' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Tanggal Diambil</p>
              <p class="text-gray-900 font-medium">{{ selectedSale.tanggal_pengambilan ? formatDate(selectedSale.tanggal_pengambilan).split(',')[0] : '-' }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">Status Pembayaran</p>
              <span :class="selectedSale.pembayaran === 'tempo' ? 'text-amber-700 bg-amber-100' : 'text-emerald-700 bg-emerald-100'" class="px-2 py-0.5 rounded-md text-sm font-medium capitalize">
                {{ selectedSale.pembayaran || '-' }}
              </span>
            </div>
          </div>

          <!-- Rincian Produk & Harga -->
          <div>
            <h4 class="text-sm font-bold text-gray-900 mb-3 uppercase tracking-wider border-b pb-2">Rincian Pembelian</h4>
            <div class="space-y-3">
              <div class="flex justify-between items-center">
                <span class="text-gray-600">Produk</span>
                <span class="font-medium text-gray-900">{{ selectedSale.products?.name || 'Produk dihapus' }}</span>
              </div>
              <div class="flex justify-between items-center">
                <span class="text-gray-600">Jumlah Diambil</span>
                <span class="font-medium text-gray-900">{{ selectedSale.quantity }} Unit</span>
              </div>
              <div class="flex justify-between items-center">
                <span class="text-gray-600">Harga Satuan</span>
                <span class="font-medium text-gray-900">Rp {{ (selectedSale.harga_jual || 0).toLocaleString('id-ID') }}</span>
              </div>
              <div class="pt-3 border-t border-dashed border-gray-200 flex justify-between items-center">
                <span class="text-gray-800 font-bold">Total Harga</span>
                <span class="font-bold text-gray-900 text-lg">Rp {{ (selectedSale.quantity * (selectedSale.harga_jual || 0)).toLocaleString('id-ID') }}</span>
              </div>
            </div>
          </div>

          <!-- Rincian Keuangan / Saldo -->
          <div class="bg-blue-50 p-4 rounded-2xl border border-blue-100 space-y-3">
             <h4 class="text-sm font-bold text-blue-900 mb-2 uppercase tracking-wider">Status Saldo</h4>
             <div class="flex justify-between items-center">
                <span class="text-blue-800">Uang Masuk / Dibayar</span>
                <span class="font-bold text-emerald-600">Rp {{ (selectedSale.uang_masuk || 0).toLocaleString('id-ID') }}</span>
             </div>
             <div class="flex justify-between items-center pt-2 border-t border-blue-200/50">
                <span class="text-blue-800 font-semibold">Sisa Tagihan (Belum Lunas)</span>
                <span class="font-bold text-red-600 text-lg">Rp {{ Math.max(0, (selectedSale.quantity * (selectedSale.harga_jual || 0)) - (selectedSale.uang_masuk || 0)).toLocaleString('id-ID') }}</span>
             </div>
          </div>

          <!-- Update Tagihan / Retur Form -->
          <div>
            <button 
              v-if="!isUpdating" 
              @click="isUpdating = true"
              class="w-full py-2.5 bg-emerald-100 text-emerald-700 font-semibold rounded-xl hover:bg-emerald-200 transition-colors"
            >
              {{ isLunas ? 'Retur Barang' : 'Retur / Bayar Hutang' }}
            </button>

            <div v-else class="bg-white border border-emerald-200 p-4 rounded-2xl shadow-sm space-y-4">
              <h4 class="text-sm font-bold text-emerald-800 uppercase">{{ isLunas ? 'Retur Barang' : 'Retur / Bayar Hutang' }}</h4>
              
              <!-- Input Barang Sisa FIRST -->
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Jumlah Barang Diretur</label>
                <input 
                  v-model="barangKembali" 
                  type="number" 
                  min="0"
                  :max="selectedSale.quantity"
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                  placeholder="0"
                >
                <p class="text-xs text-gray-500 mt-1">Masukkan jumlah barang yang ingin dikembalikan.</p>
              </div>

              <!-- Computed: Barang Terjual & Retur Feedback -->
              <div v-if="Number(barangKembali) > 0" class="bg-emerald-50 p-3 rounded-xl border border-emerald-100 space-y-2">
                <div class="flex justify-between items-center text-xs">
                  <span class="text-gray-500">Jumlah Awal</span>
                  <span class="font-semibold text-gray-900">{{ selectedSale.quantity }} Unit</span>
                </div>
                <div class="flex justify-between items-center text-xs">
                  <span class="text-gray-500">Barang Diretur</span>
                  <span class="font-semibold text-red-500">-{{ barangKembali }} Unit</span>
                </div>
                <div class="flex justify-between items-center text-xs pt-1 border-t border-gray-200/50">
                  <span class="font-bold text-gray-700">Sisa Barang Akhir</span>
                  <span class="font-bold text-gray-950">{{ barangTerjual }} Unit</span>
                </div>
                <div class="flex justify-between items-center text-xs">
                  <span class="text-gray-500">Nilai Barang Retur</span>
                  <span class="font-bold text-gray-900">Rp {{ returnValue.toLocaleString('id-ID') }}</span>
                </div>
                
                <!-- Feedback Refund/Debt Reduction -->
                <div class="pt-2 border-t border-dashed border-emerald-200 mt-1 space-y-1">
                  <div v-if="isLunas" class="bg-green-100 text-green-800 p-2 rounded-lg text-xs font-bold flex justify-between">
                    <span>Refund ke Pembeli:</span>
                    <span>Rp {{ estimatedRefund.toLocaleString('id-ID') }}</span>
                  </div>
                  <template v-else>
                    <div class="bg-blue-100 text-blue-800 p-2 rounded-lg text-xs font-bold flex justify-between">
                      <span>Pengurangan Hutang:</span>
                      <span>Rp {{ estimatedDebtReduction.toLocaleString('id-ID') }}</span>
                    </div>
                    <div v-if="estimatedRefund > 0" class="bg-green-100 text-green-800 p-2 rounded-lg text-xs font-bold flex justify-between">
                      <span>Refund ke Pembeli:</span>
                      <span>Rp {{ estimatedRefund.toLocaleString('id-ID') }}</span>
                    </div>
                  </template>
                </div>
              </div>

              <!-- Uang Masuk (Cicilan Hutang) - only show if there is debt -->
              <div v-if="!isLunas">
                <label class="block text-sm font-medium text-gray-700 mb-1">Tambahan Pembayaran Uang (Bayar Hutang)</label>
                <input 
                  v-model="tambahanUangMasuk" 
                  type="number" 
                  min="0"
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none bg-white"
                  placeholder="0"
                >
                <p class="text-xs text-gray-500 mt-1">
                  Masukkan jika pembeli membayar cicilan hutang tambahan saat melakukan retur.
                </p>
              </div>

              <div class="flex gap-2 pt-2">
                <button @click="isUpdating = false" class="flex-1 py-2 bg-gray-100 text-gray-700 font-medium rounded-lg hover:bg-gray-200 transition-colors">
                  Batal
                </button>
                <button @click="updateTagihan" :disabled="savingUpdate" class="flex-1 py-2 bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50">
                  {{ savingUpdate ? 'Menyimpan...' : 'Simpan Update' }}
                </button>
              </div>
            </div>
          </div>
        </div>
        
        <div class="p-6 pt-0 mt-4 space-y-2">
          <!-- Preview PDF & WA JPG buttons -->
          <div class="flex gap-2">
            <button 
              @click="previewNotaPDF(selectedSale)"
              class="flex-1 flex items-center justify-center gap-2 py-3 bg-blue-500 hover:bg-blue-600 text-white font-semibold rounded-xl transition-colors"
            >
              <Eye class="w-4 h-4" />
              Preview & Print
            </button>
            <button 
              v-if="selectedSale.nomor_wa"
              @click="(() => { const cust = { nama: selectedSale.nama_toko, nomor_wa: selectedSale.nomor_wa, totalPiutang: Math.max(0, (selectedSale.quantity * (selectedSale.harga_jual || 0)) - (selectedSale.uang_masuk || 0)) }; downloadSingleAndShareWA(cust, selectedSale) })()"
              class="flex-1 flex items-center justify-center gap-2 py-3 bg-green-500 hover:bg-green-600 text-white font-semibold rounded-xl transition-colors"
            >
              <MessageCircle class="w-4 h-4" />
              Kirim via WA
            </button>
          </div>
          <div class="flex gap-2">
            <button @click="showDetailModal = false" class="flex-1 py-3 bg-gray-900 hover:bg-gray-800 text-white font-semibold rounded-xl transition-colors shadow-lg shadow-gray-200">
              Tutup Detail
            </button>
            <button 
              @click="deleteSale(selectedSale.id)"
              class="px-5 py-3 bg-red-500 hover:bg-red-600 text-white font-semibold rounded-xl transition-colors flex items-center gap-2"
            >
              <Trash2 class="w-4 h-4" />
              Hapus
            </button>
          </div>
        </div>
      </div>
    </div>
    <!-- ====== PDF PREVIEW MODAL ====== -->
    <div v-if="showPreviewModal" class="fixed inset-0 bg-gray-900/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div class="bg-white rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col" style="max-height:90vh">
        <div class="px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-blue-500 to-indigo-600 flex items-center justify-between">
          <div class="flex items-center gap-3 text-white">
            <Printer class="w-6 h-6" />
            <div>
              <h3 class="text-lg font-bold">Preview Nota</h3>
              <p class="text-sm text-white/70">{{ previewTitle }}</p>
            </div>
          </div>
          <button @click="closePreview" class="text-white/70 hover:text-white p-1.5 hover:bg-white/20 rounded-full transition-colors"><X class="w-5 h-5" /></button>
        </div>
        <div class="flex-1 overflow-hidden bg-gray-100 p-4" style="min-height:400px">
          <iframe 
            id="pdf-preview-iframe-history"
            :src="previewPdfUrl" 
            class="w-full h-full rounded-xl border border-gray-200 bg-white shadow-inner"
            style="min-height:calc(90vh - 180px)"
          ></iframe>
        </div>
        <div class="px-6 py-4 border-t border-gray-100 bg-gray-50/50 flex gap-3">
          <button @click="closePreview" class="flex-1 py-3 bg-gray-200 hover:bg-gray-300 text-gray-700 font-semibold rounded-xl transition-colors">Tutup</button>
          <button @click="printPreview" class="flex-1 py-3 bg-blue-500 hover:bg-blue-600 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20">
            <Printer class="w-4 h-4" /> Print
          </button>
        </div>
      </div>
    </div>
  </Layout>
</template>
