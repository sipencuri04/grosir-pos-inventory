<script setup>
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import Layout from '../components/Layout.vue'
import { supabase } from '../lib/supabaseClient'
import { 
  PackageSearch, TrendingUp, AlertTriangle, CheckCircle,
  Package, Users, FileBarChart, Calculator, Map, Settings, Banknote
} from 'lucide-vue-next'

const router = useRouter()
const products = ref([])
const sales = ref([])
const restocks = ref([])
const loading = ref(true)
const showMenu = ref(false)

const fetchData = async () => {
  loading.value = true
  const [{ data: pData }, { data: sData }, { data: rData }] = await Promise.all([
    supabase.from('products').select('*'),
    supabase.from('sales').select('*'),
    supabase.from('restocks').select('product_id, quantity')
  ])
  if (pData) products.value = pData
  if (sData) sales.value = sData
  if (rData) restocks.value = rData
  loading.value = false
}

onMounted(() => fetchData())

const stats = computed(() => {
  const totalInitial = products.value.reduce((acc, p) => acc + (p.initial_stock || 0), 0)
  const totalSold = sales.value.reduce((acc, s) => acc + (s.quantity || 0), 0)
  const totalRestocked = restocks.value.reduce((acc, r) => acc + (r.quantity || 0), 0)
  const totalStock = totalInitial + totalRestocked
  const remaining = totalStock - totalSold
  const percentage = totalStock > 0 ? ((totalSold / totalStock) * 100).toFixed(1) : 0
  return { totalInitial, totalSold, totalRestocked, totalStock, remaining, percentage }
})

const lowStockProducts = computed(() => {
  return products.value.map(p => {
    const productSales = sales.value.filter(s => s.product_id === p.id).reduce((acc, s) => acc + s.quantity, 0)
    const productRestocks = restocks.value.filter(r => r.product_id === p.id).reduce((acc, r) => acc + r.quantity, 0)
    const remaining = p.initial_stock - productSales + productRestocks
    return { ...p, remaining }
  }).filter(p => p.remaining < 10)
})

const menuItems = [
  { 
    name: 'Kelola Produk', 
    desc: 'Tambah, edit, hapus stok barang', 
    path: '/products', 
    icon: Package,
    lightColor: 'bg-blue-50',
    textColor: 'text-blue-600',
  },
  { 
    name: 'Database Pelanggan', 
    desc: 'Data toko, piutang & tagihan WA', 
    path: '/customers', 
    icon: Users,
    lightColor: 'bg-purple-50',
    textColor: 'text-purple-600',
  },
  { 
    name: 'Laporan Keuangan', 
    desc: 'Omzet, laba, piutang & arus kas', 
    path: '/reports', 
    icon: FileBarChart,
    lightColor: 'bg-orange-50',
    textColor: 'text-orange-600',
    colSpan: true,
  },
  { 
    name: 'Setoran ke Bos', 
    desc: 'Catat uang yang disetor ke bos', 
    path: '/setoran', 
    icon: Banknote,
    lightColor: 'bg-emerald-50',
    textColor: 'text-emerald-600',
  },
  { 
    name: 'Kalkulator Simulasi', 
    desc: 'Hitung profit & margin penjualan', 
    path: '/calculator', 
    icon: Calculator,
    lightColor: 'bg-teal-50',
    textColor: 'text-teal-600',
  },
  { 
    name: 'Peta Pelanggan', 
    desc: 'Lihat persebaran toko & barang', 
    path: '/map', 
    icon: Map,
    lightColor: 'bg-indigo-50',
    textColor: 'text-indigo-600',
  },
  { 
    name: 'Katalog Online', 
    desc: 'Atur WA & katalog untuk pelanggan', 
    path: '/catalog-settings', 
    icon: Settings,
    lightColor: 'bg-pink-50',
    textColor: 'text-pink-600',
  },
]
</script>

<template>
  <Layout>
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-900 tracking-tight">Dashboard</h1>
        <p class="text-gray-500 mt-1">Pantau pergerakan stok dan penjualan Anda.</p>
      </div>

      <!-- Stats Cards -->
      <div v-if="!loading" class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center justify-between group hover:shadow-md transition-all">
          <div>
            <p class="text-xs font-medium text-gray-500">Total Stok</p>
            <p class="text-2xl font-bold text-gray-900 mt-1">{{ stats.totalStock }}</p>
            <p v-if="stats.totalRestocked > 0" class="text-[10px] text-blue-500 mt-0.5">+{{ stats.totalRestocked }} restok</p>
          </div>
          <div class="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-110 transition-transform">
            <PackageSearch class="w-5 h-5" />
          </div>
        </div>

        <div class="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center justify-between group hover:shadow-md transition-all">
          <div>
             <p class="text-xs font-medium text-gray-500">Terjual</p>
             <p class="text-2xl font-bold text-gray-900 mt-1">{{ stats.totalSold }}</p>
          </div>
          <div class="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center group-hover:scale-110 transition-transform">
             <TrendingUp class="w-5 h-5" />
          </div>
        </div>

        <div class="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center justify-between group hover:shadow-md transition-all">
          <div>
            <p class="text-xs font-medium text-gray-500">Sisa Stok</p>
            <p class="text-2xl font-bold text-emerald-600 mt-1">{{ stats.remaining }}</p>
          </div>
          <div class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-110 transition-transform">
             <CheckCircle class="w-5 h-5" />
          </div>
        </div>

        <div class="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center justify-between group hover:shadow-md transition-all">
          <div>
            <p class="text-xs font-medium text-gray-500">% Terjual</p>
            <p class="text-2xl font-bold text-gray-900 mt-1">{{ stats.percentage }}%</p>
          </div>
          <div class="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center group-hover:scale-110 transition-transform">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z"></path></svg>
          </div>
        </div>
      </div>

      <!-- ====== SEMUA MENU TOGGLE (mobile only) ====== -->
      <button 
        @click="showMenu = !showMenu"
        class="sm:hidden w-full flex items-center justify-between bg-white rounded-2xl px-5 py-4 shadow-sm border border-gray-100 hover:shadow-md transition-all"
      >
        <span class="text-sm font-bold text-gray-900">📋 Semua Menu</span>
        <svg 
          class="w-5 h-5 text-gray-400 transition-transform duration-300" 
          :class="showMenu ? 'rotate-180' : ''"
          fill="none" stroke="currentColor" viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
        </svg>
      </button>

      <!-- ====== MENU GRID (always on desktop, toggle on mobile) ====== -->
      <div 
        :class="showMenu ? 'grid' : 'hidden sm:grid'"
        class="grid-cols-2 sm:grid-cols-4 gap-4 transition-all"
      >
        <div 
          v-for="item in menuItems" 
          :key="item.name"
          @click="router.push(item.path)"
          :class="[
            item.colSpan ? 'col-span-2' : 'col-span-1',
            'bg-white rounded-2xl p-4 shadow-sm border border-gray-100 cursor-pointer hover:shadow-lg hover:-translate-y-1 transition-all duration-200 group'
          ]"
        >
          <div :class="[item.colSpan ? 'flex-row text-left justify-start gap-4' : 'flex-col text-center gap-2', 'flex items-center h-full w-full']">
            <div :class="[item.lightColor]" class="w-12 h-12 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
              <component :is="item.icon" class="w-6 h-6" :class="[item.textColor]" />
            </div>
            <div>
              <p class="text-sm font-semibold text-gray-900 leading-tight">{{ item.name }}</p>
              <p class="text-[10px] text-gray-400 mt-0.5 leading-tight" :class="item.colSpan ? 'block' : 'hidden sm:block'">{{ item.desc }}</p>
            </div>
          </div>
        </div>
      </div>


      <div v-if="loading" class="animate-pulse flex space-x-4">
        <div class="flex-1 space-y-4 py-1 mt-6">
          <div class="h-4 bg-gray-200 rounded w-3/4"></div>
          <div class="space-y-2">
            <div class="h-4 bg-gray-200 rounded"></div>
            <div class="h-4 bg-gray-200 rounded w-5/6"></div>
          </div>
        </div>
      </div>

      <!-- Alerts -->
      <div v-if="lowStockProducts.length > 0 && !loading" class="bg-red-50 border border-red-100 rounded-2xl p-5 shadow-sm">
        <div class="flex items-start">
          <div class="flex-shrink-0">
            <AlertTriangle class="h-5 w-5 text-red-500" />
          </div>
          <div class="ml-3">
            <h3 class="text-sm font-medium text-red-800">Stok Menipis!</h3>
            <div class="mt-2 text-sm text-red-700">
              <ul class="list-disc pl-5 space-y-1">
                <li v-for="p in lowStockProducts" :key="p.id">
                  {{ p.name }} tersisa {{ p.remaining }} unit.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

    </div>
  </Layout>
</template>
