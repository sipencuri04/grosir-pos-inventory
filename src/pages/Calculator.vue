<script setup>
import { ref, computed } from 'vue'
import Layout from '../components/Layout.vue'
import { 
  Calculator, PackageOpen, LayoutGrid, Scale, Wallet, TrendingUp, Percent, 
  ArrowUpRight, ArrowDownRight, RefreshCw, Layers
} from 'lucide-vue-next'

const formatCurrency = (value) => {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value)
}

// Tipe Komoditas: 'weight' (Berat/Curah) atau 'package' (Kemasan/Unit)
const commodityType = ref('weight')

// Target Penjualan
const salesPerDay = ref('')

// --- STATE: Berat/Curah ---
const weightStockUnit = ref('ton') // 'ton', 'kg'
const weightStockQty = ref('') // Jumlah stok input
const weightCostPerUnit = ref('') // Harga beli per unit stok utama
const weightGrosirUnit = ref('kg') // Pilihan unit grosir: 'ton', 'kg'
const weightPriceGrosir = ref('') // Harga jual grosir
const weightPriceEceran = ref('') // Harga jual eceran
const weightEceranUnit = ref('gram') // Pilihan unit eceran: 'kg', 'gram'

// --- STATE: Kemasan/Unit ---
const packStockUnit = ref('dus') // 'dus', 'pack', 'pcs'
const packStockQty = ref('')
const packCostPerUnit = ref('')
const packItemsPerDus = ref('10') // 1 Dus = X Pack
const packItemsPerPack = ref('12') // 1 Pack = Y Pcs
const packGrosirUnit = ref('pack') // Pilihan unit grosir: 'dus', 'pack'
const packPriceGrosir = ref('') // Harga jual grosir per unit grosir
const packPriceEceran = ref('') // Harga jual eceran per Pcs

// Numerik Parsing
const parsedWeightStockQty = computed(() => parseFloat(weightStockQty.value) || 0)
const parsedWeightCost = computed(() => parseFloat(weightCostPerUnit.value) || 0)
const parsedWeightPriceGrosir = computed(() => parseFloat(weightPriceGrosir.value) || 0)
const parsedWeightPriceEceran = computed(() => parseFloat(weightPriceEceran.value) || 0)

const parsedPackStockQty = computed(() => parseFloat(packStockQty.value) || 0)
const parsedPackCost = computed(() => parseFloat(packCostPerUnit.value) || 0)
const parsedPackItemsPerDus = computed(() => parseFloat(packItemsPerDus.value) || 1)
const parsedPackItemsPerPack = computed(() => parseFloat(packItemsPerPack.value) || 1)
const parsedPackPriceGrosir = computed(() => parseFloat(packPriceGrosir.value) || 0)
const parsedPackPriceEceran = computed(() => parseFloat(packPriceEceran.value) || 0)

const parsedSales = computed(() => parseFloat(salesPerDay.value) || 0)

// 1. Konversi Total Berat (Base: Gram)
const totalGrams = computed(() => {
  if (weightStockUnit.value === 'ton') return parsedWeightStockQty.value * 1000000
  if (weightStockUnit.value === 'kg') return parsedWeightStockQty.value * 1000
  return 0
})

const weightTotalModal = computed(() => {
  return parsedWeightStockQty.value * parsedWeightCost.value
})

// 2. Konversi Total Kemasan (Base: Pcs)
const totalPcs = computed(() => {
  if (packStockUnit.value === 'dus') return parsedPackStockQty.value * parsedPackItemsPerDus.value * parsedPackItemsPerPack.value
  if (packStockUnit.value === 'pack') return parsedPackStockQty.value * parsedPackItemsPerPack.value
  if (packStockUnit.value === 'pcs') return parsedPackStockQty.value
  return 0
})

const packTotalModal = computed(() => {
  return parsedPackStockQty.value * parsedPackCost.value
})

// --- OUTPUT BERSAMA ---
const totalCapital = computed(() => {
  return commodityType.value === 'weight' ? weightTotalModal.value : packTotalModal.value
})

const totalStockDisplay = computed(() => {
  if (commodityType.value === 'weight') {
    return `${(totalGrams.value / 1000000).toLocaleString('id-ID')} Ton (${(totalGrams.value / 1000).toLocaleString('id-ID')} Kg)`
  } else {
    const dusFactor = parsedPackItemsPerDus.value * parsedPackItemsPerPack.value
    const dus = Math.floor(totalPcs.value / dusFactor)
    const remAfterDus = totalPcs.value % dusFactor
    const pack = Math.floor(remAfterDus / parsedPackItemsPerPack.value)
    const pcs = remAfterDus % parsedPackItemsPerPack.value
    
    let parts = []
    if (dus > 0) parts.push(`${dus} Dus`)
    if (pack > 0) parts.push(`${pack} Pack`)
    if (pcs > 0 || parts.length === 0) parts.push(`${pcs} Pcs`)
    return parts.join(' + ')
  }
})

const estimatedDays = computed(() => {
  if (parsedSales.value <= 0) return 0
  const total = commodityType.value === 'weight' ? (totalGrams.value / 1000) : totalPcs.value // Kg atau Pcs
  return Math.ceil(total / parsedSales.value)
})

// ---- SKENARIO ECERAN ----
const revenueEceran = computed(() => {
  if (commodityType.value === 'weight') {
    if (weightEceranUnit.value === 'gram') return totalGrams.value * parsedWeightPriceEceran.value
    if (weightEceranUnit.value === 'kg') return (totalGrams.value / 1000) * parsedWeightPriceEceran.value
  } else {
    return totalPcs.value * parsedPackPriceEceran.value
  }
  return 0
})
const profitEceran = computed(() => revenueEceran.value - totalCapital.value)

// ---- SKENARIO GROSIR ----
const revenueGrosir = computed(() => {
  if (commodityType.value === 'weight') {
    // Grosir unit
    const factor = weightGrosirUnit.value === 'ton' ? 1000000 : 1000
    const grosirQty = Math.floor(totalGrams.value / factor)
    const ecerQty = totalGrams.value % factor

    const revGrosir = grosirQty * parsedWeightPriceGrosir.value
    const revEcer = weightEceranUnit.value === 'gram'
      ? ecerQty * parsedWeightPriceEceran.value
      : (ecerQty / 1000) * parsedWeightPriceEceran.value
    return revGrosir + revEcer
  } else {
    // Grosir unit
    const factor = packGrosirUnit.value === 'dus'
      ? parsedPackItemsPerDus.value * parsedPackItemsPerPack.value
      : parsedPackItemsPerPack.value
    const grosirQty = Math.floor(totalPcs.value / factor)
    const ecerQty = totalPcs.value % factor

    const revGrosir = grosirQty * parsedPackPriceGrosir.value
    const revEcer = ecerQty * parsedPackPriceEceran.value
    return revGrosir + revEcer
  }
})
const profitGrosir = computed(() => revenueGrosir.value - totalCapital.value)
</script>

<template>
  <Layout>
    <div class="max-w-7xl mx-auto space-y-6">
      <!-- Header -->
      <div class="flex items-center gap-3">
        <div class="p-2.5 bg-gradient-to-br from-[#006B3F] to-emerald-500 text-white rounded-xl shadow-md shadow-[#006B3F]/20">
          <Calculator class="w-7 h-7" />
        </div>
        <div>
          <h1 class="text-2xl font-bold text-gray-900 tracking-tight">Kalkulator Simulasi Finansial</h1>
          <p class="text-gray-500 mt-1 text-sm font-medium">Hitung modal, margin profit, dan perbandingan ecer vs grosir secara presisi.</p>
        </div>
      </div>

      <!-- Tab Selector -->
      <div class="flex bg-gray-100 p-1 rounded-2xl w-full max-w-lg border border-gray-200/50">
        <button 
          @click="commodityType = 'weight'"
          :class="commodityType === 'weight' ? 'bg-[#006B3F] text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'"
          class="flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5"
        >
          <Scale class="w-3.5 h-3.5" /> Berat / Curah (Ton, Kg, g)
        </button>
        <button 
          @click="commodityType = 'package'"
          :class="commodityType === 'package' ? 'bg-[#006B3F] text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'"
          class="flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5"
        >
          <PackageOpen class="w-3.5 h-3.5" /> Kemasan / Unit (Dus, Pack, Pcs)
        </button>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- KOLOM INPUT (KIRI - 5 cols) -->
        <div class="lg:col-span-5 space-y-6">
          
          <!-- Section 1: Modal & Konfigurasi Stok -->
          <div class="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-4">
            <h2 class="text-sm font-bold text-gray-800 flex items-center gap-2 border-b border-gray-50 pb-3">
              <span class="w-1.5 h-4 bg-blue-600 rounded-full"></span>
              Stok & Harga Beli
            </h2>

            <!-- Weight Input Form -->
            <template v-if="commodityType === 'weight'">
              <div class="grid grid-cols-3 gap-3">
                <div class="col-span-2">
                  <label class="block text-xs font-semibold text-gray-500 mb-1">Jumlah Stok</label>
                  <input v-model="weightStockQty" type="number" min="0" placeholder="10" class="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F] transition-all" />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-gray-500 mb-1">Unit</label>
                  <select v-model="weightStockUnit" class="w-full px-2 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F]">
                    <option value="ton">Ton</option>
                    <option value="kg">Kg</option>
                  </select>
                </div>
              </div>

              <div>
                <label class="block text-xs font-semibold text-gray-500 mb-1">Harga Beli / Modal (Per {{ weightStockUnit === 'ton' ? 'Ton' : 'Kg' }})</label>
                <div class="relative">
                  <span class="absolute left-3 top-2.5 text-xs font-bold text-gray-400">Rp</span>
                  <input v-model="weightCostPerUnit" type="number" min="0" placeholder="12000000" class="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F] transition-all" />
                </div>
              </div>
            </template>

            <!-- Package Input Form -->
            <template v-else>
              <div class="grid grid-cols-3 gap-3">
                <div class="col-span-2">
                  <label class="block text-xs font-semibold text-gray-500 mb-1">Jumlah Stok</label>
                  <input v-model="packStockQty" type="number" min="0" placeholder="100" class="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F] transition-all" />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-gray-500 mb-1">Unit</label>
                  <select v-model="packStockUnit" class="w-full px-2 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F]">
                    <option value="dus">Dus</option>
                    <option value="pack">Pack</option>
                    <option value="pcs">Pcs</option>
                  </select>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-semibold text-indigo-600 mb-1">Isi per Dus</label>
                  <div class="relative">
                    <input v-model="packItemsPerDus" type="number" min="1" placeholder="10" class="w-full pr-12 pl-3 py-2 border border-indigo-150 rounded-xl bg-indigo-50/40 text-sm outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white text-indigo-900 font-bold" />
                    <span class="absolute right-3 top-2.5 text-xs text-indigo-400">Pack</span>
                  </div>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-indigo-600 mb-1">Isi per Pack</label>
                  <div class="relative">
                    <input v-model="packItemsPerPack" type="number" min="1" placeholder="12" class="w-full pr-12 pl-3 py-2 border border-indigo-150 rounded-xl bg-indigo-50/40 text-sm outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white text-indigo-900 font-bold" />
                    <span class="absolute right-3 top-2.5 text-xs text-indigo-400">Pcs</span>
                  </div>
                </div>
              </div>

              <div>
                <label class="block text-xs font-semibold text-gray-500 mb-1">Harga Beli / Modal (Per {{ packStockUnit.toUpperCase() }})</label>
                <div class="relative">
                  <span class="absolute left-3 top-2.5 text-xs font-bold text-gray-400">Rp</span>
                  <input v-model="packCostPerUnit" type="number" min="0" placeholder="150000" class="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F] transition-all" />
                </div>
              </div>
            </template>
          </div>

          <!-- Section 2: Simulasi Harga Jual -->
          <div class="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-4">
            <h2 class="text-sm font-bold text-gray-800 flex items-center gap-2 border-b border-gray-50 pb-3">
              <span class="w-1.5 h-4 bg-emerald-500 rounded-full"></span>
              Atur Skenario Harga Jual
            </h2>

            <!-- Weight Prices -->
            <template v-if="commodityType === 'weight'">
              <div class="grid grid-cols-3 gap-3">
                <div class="col-span-2">
                  <label class="block text-xs font-semibold text-gray-500 mb-1">Harga Jual Grosir</label>
                  <div class="relative">
                    <span class="absolute left-3 top-2.5 text-xs font-bold text-gray-400">Rp</span>
                    <input v-model="weightPriceGrosir" type="number" min="0" placeholder="15000" class="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F] transition-all" />
                  </div>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-gray-500 mb-1">Per Unit</label>
                  <select v-model="weightGrosirUnit" class="w-full px-2 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F]">
                    <option value="ton">Ton</option>
                    <option value="kg">Kg</option>
                  </select>
                </div>
              </div>

              <div class="grid grid-cols-3 gap-3">
                <div class="col-span-2">
                  <label class="block text-xs font-semibold text-gray-500 mb-1">Harga Jual Eceran</label>
                  <div class="relative">
                    <span class="absolute left-3 top-2.5 text-xs font-bold text-gray-400">Rp</span>
                    <input v-model="weightPriceEceran" type="number" min="0" placeholder="20" class="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F] transition-all" />
                  </div>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-gray-500 mb-1">Per Unit</label>
                  <select v-model="weightEceranUnit" class="w-full px-2 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F]">
                    <option value="kg">Kg</option>
                    <option value="gram">Gram</option>
                  </select>
                </div>
              </div>
            </template>

            <!-- Package Prices -->
            <template v-else>
              <div class="grid grid-cols-3 gap-3">
                <div class="col-span-2">
                  <label class="block text-xs font-semibold text-gray-500 mb-1">Harga Jual Grosir</label>
                  <div class="relative">
                    <span class="absolute left-3 top-2.5 text-xs font-bold text-gray-400">Rp</span>
                    <input v-model="packPriceGrosir" type="number" min="0" placeholder="18000" class="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F] transition-all" />
                  </div>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-gray-500 mb-1">Per Unit</label>
                  <select v-model="packGrosirUnit" class="w-full px-2 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F]">
                    <option value="dus">Dus</option>
                    <option value="pack">Pack</option>
                  </select>
                </div>
              </div>

              <div>
                <label class="block text-xs font-semibold text-gray-500 mb-1">Harga Jual Eceran (Per Pcs)</label>
                <div class="relative">
                  <span class="absolute left-3 top-2.5 text-xs font-bold text-gray-400">Rp</span>
                  <input v-model="packPriceEceran" type="number" min="0" placeholder="2000" class="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F] transition-all" />
                </div>
              </div>
            </template>

            <div class="border-t border-gray-50 pt-3 flex gap-3">
              <div class="flex-1">
                <label class="block text-xs font-semibold text-gray-500 mb-1">Target Penjualan Harian</label>
                <input v-model="salesPerDay" type="number" min="0" placeholder="50" class="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F] transition-all" />
              </div>
              <div class="w-24 shrink-0">
                <label class="block text-xs font-semibold text-gray-500 mb-1">Unit</label>
                <div class="px-3 py-2 bg-gray-100 text-gray-500 text-sm font-semibold rounded-xl text-center border border-gray-200/50">
                  {{ commodityType === 'weight' ? 'Kg' : 'Pcs' }} / hari
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- KOLOM HASIL OUTPUT (KANAN - 7 cols) -->
        <div class="lg:col-span-7 space-y-6">
          
          <!-- Tiga Kartu Ringkasan Atas -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div class="bg-gray-900 text-white p-5 rounded-2xl shadow-sm relative overflow-hidden flex flex-col justify-between">
              <Wallet class="absolute -right-4 -bottom-4 w-20 h-20 text-gray-800 opacity-40 pointer-events-none" />
              <p class="text-gray-400 text-xs font-semibold uppercase tracking-wider relative z-10">Total Modal Awal</p>
              <p class="text-2xl font-bold mt-2 relative z-10">{{ formatCurrency(totalCapital) }}</p>
            </div>

            <div class="bg-indigo-600 text-white p-5 rounded-2xl shadow-sm relative overflow-hidden flex flex-col justify-between">
              <Layers class="absolute -right-4 -bottom-4 w-20 h-20 text-indigo-500 opacity-40 pointer-events-none" />
              <p class="text-indigo-200 text-xs font-semibold uppercase tracking-wider relative z-10">Konversi Total</p>
              <p class="text-lg font-bold mt-2 leading-tight relative z-10">{{ totalStockDisplay }}</p>
            </div>

            <div class="bg-orange-500 text-white p-5 rounded-2xl shadow-sm relative overflow-hidden flex flex-col justify-between">
              <RefreshCw class="absolute -right-4 -bottom-4 w-20 h-20 text-orange-400 opacity-40 pointer-events-none" />
              <p class="text-orange-200 text-xs font-semibold uppercase tracking-wider relative z-10">Estimasi Habis</p>
              <p class="text-2xl font-bold mt-2 relative z-10">{{ estimatedDays > 0 ? `${estimatedDays} Hari` : '-' }}</p>
            </div>
          </div>

          <!-- Perbandingan Eceran vs Grosir -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            <!-- Skenario 100% Eceran -->
            <div class="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm flex flex-col">
              <div class="flex items-center gap-3 border-b border-gray-50 pb-3 mb-5">
                <div class="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <LayoutGrid class="w-4 h-4" />
                </div>
                <div>
                  <h3 class="font-bold text-gray-900 text-sm leading-none">Simulasi Eceran</h3>
                  <p class="text-[10px] text-gray-400 mt-1">Jika 100% stok terjual eceran</p>
                </div>
              </div>

              <div class="space-y-4 mb-6">
                <div>
                  <p class="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1">Pendapatan Kotor (Omzet)</p>
                  <p class="text-2xl font-extrabold text-gray-900 leading-tight">{{ formatCurrency(revenueEceran) }}</p>
                </div>
                <div>
                  <p class="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1">Laba Bersih & Margin</p>
                  <div class="flex flex-wrap items-baseline gap-2">
                    <p class="text-xl font-bold text-emerald-600 leading-none">{{ formatCurrency(profitEceran) }}</p>
                    <span 
                      v-if="profitEceran > 0 && totalCapital > 0" 
                      class="inline-flex items-center gap-0.5 px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-lg border border-emerald-100"
                    >
                      <ArrowUpRight class="w-3 h-3" /> +{{ ((profitEceran / totalCapital) * 100).toFixed(1) }}%
                    </span>
                    <span 
                      v-else-if="profitEceran < 0" 
                      class="inline-flex items-center gap-0.5 px-2 py-0.5 bg-red-50 text-red-700 text-[10px] font-bold rounded-lg border border-red-100"
                    >
                      <ArrowDownRight class="w-3 h-3" /> Rugi
                    </span>
                  </div>
                </div>
              </div>

              <div class="mt-auto bg-gray-50 rounded-xl p-3 text-[10px] text-gray-500 space-y-1">
                <p>• Total Jual: <b>{{ commodityType === 'weight' ? `${(totalGrams / 1000).toLocaleString('id-ID')} Kg` : `${totalPcs.toLocaleString('id-ID')} Pcs` }}</b></p>
                <p>• Modal Dasar: <b>{{ formatCurrency(totalCapital) }}</b></p>
              </div>
            </div>

            <!-- Skenario 100% Grosir (Terdistribusi) -->
            <div class="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm flex flex-col relative overflow-hidden">
              <div class="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-500"></div>
              <div class="flex items-center gap-3 border-b border-gray-50 pb-3 mb-5">
                <div class="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <PackageOpen class="w-4 h-4" />
                </div>
                <div>
                  <h3 class="font-bold text-gray-900 text-sm leading-none">Simulasi Grosir</h3>
                  <p class="text-[10px] text-gray-400 mt-1">Grosir sebesar mungkin + sisa ecer</p>
                </div>
              </div>

              <div class="space-y-4 mb-6">
                <div>
                  <p class="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1">Pendapatan Kotor (Omzet)</p>
                  <p class="text-2xl font-extrabold text-gray-900 leading-tight">{{ formatCurrency(revenueGrosir) }}</p>
                </div>
                <div>
                  <p class="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-1">Laba Bersih & Margin</p>
                  <div class="flex flex-wrap items-baseline gap-2">
                    <p class="text-xl font-bold text-emerald-600 leading-none">{{ formatCurrency(profitGrosir) }}</p>
                    <span 
                      v-if="profitGrosir > 0 && totalCapital > 0" 
                      class="inline-flex items-center gap-0.5 px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-lg border border-emerald-100"
                    >
                      <ArrowUpRight class="w-3 h-3" /> +{{ ((profitGrosir / totalCapital) * 100).toFixed(1) }}%
                    </span>
                    <span 
                      v-else-if="profitGrosir < 0" 
                      class="inline-flex items-center gap-0.5 px-2 py-0.5 bg-red-50 text-red-700 text-[10px] font-bold rounded-lg border border-red-100"
                    >
                      <ArrowDownRight class="w-3 h-3" /> Rugi
                    </span>
                  </div>
                </div>
              </div>

              <div class="mt-auto bg-gray-50 rounded-xl p-3 text-[10px] text-gray-500 space-y-1">
                <template v-if="commodityType === 'weight'">
                  <p>• Porsi Grosir: <b>{{ Math.floor(totalGrams / (weightGrosirUnit === 'ton' ? 1000000 : 1000)).toLocaleString('id-ID') }} {{ weightGrosirUnit === 'ton' ? 'Ton' : 'Kg' }}</b></p>
                  <p>• Porsi Sisa (Ecer): <b>{{ (totalGrams % (weightGrosirUnit === 'ton' ? 1000000 : 1000) / (weightEceranUnit === 'kg' ? 1000 : 1)).toLocaleString('id-ID') }} {{ weightEceranUnit === 'kg' ? 'Kg' : 'Gram' }}</b></p>
                </template>
                <template v-else>
                  <p>• Porsi Grosir: <b>{{ Math.floor(totalPcs / (packGrosirUnit === 'dus' ? (parsedPackItemsPerDus * parsedPackItemsPerPack) : parsedPackItemsPerPack)).toLocaleString('id-ID') }} {{ packGrosirUnit.toUpperCase() }}</b></p>
                  <p>• Porsi Sisa (Ecer): <b>{{ (totalPcs % (packGrosirUnit === 'dus' ? (parsedPackItemsPerDus * parsedPackItemsPerPack) : parsedPackItemsPerPack)).toLocaleString('id-ID') }} Pcs</b></p>
                </template>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  </Layout>
</template>
