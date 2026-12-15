<script setup>
import { useRouter, useRoute } from 'vue-router'
import { supabase } from '../lib/supabaseClient'
import { 
  LayoutDashboard, Package, PackagePlus, ShoppingCart, History, Calculator, FileBarChart,
  Users, LogOut, Map, Settings, Banknote
} from 'lucide-vue-next'

const router = useRouter()
const route = useRoute()

// Full navigation for sidebar (desktop)
const navigation = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard },
  { name: 'Produk', path: '/products', icon: Package },
  { name: 'Restok', path: '/restock', icon: PackagePlus },
  { name: 'Input Penjualan', path: '/sales', icon: ShoppingCart },
  { name: 'Riwayat', path: '/history', icon: History },
  { name: 'Pelanggan', path: '/customers', icon: Users },
  { name: 'Peta', path: '/map', icon: Map },
  { name: 'Laporan', path: '/reports', icon: FileBarChart },
  { name: 'Setoran ke Bos', path: '/setoran', icon: Banknote },
  { name: 'Kalkulator', path: '/calculator', icon: Calculator },
  { name: 'Katalog Online', path: '/catalog-settings', icon: Settings },
]

// Mobile bottom nav - only 3 main items
const mobileNavigation = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard },
  { name: 'Input Penjualan', path: '/sales', icon: ShoppingCart },
  { name: 'Riwayat', path: '/history', icon: History },
]

const handleLogout = async () => {
  await supabase.auth.signOut()
  router.push('/login')
}
</script>

<template>
  <div class="flex h-screen bg-gray-50 text-gray-900">
    <!-- Sidebar -->
    <aside class="w-64 bg-white border-r border-gray-200 flex flex-col hidden sm:flex">
      <div class="h-16 flex items-center px-6 border-b border-gray-200">
        <img src="/logo.png" alt="GNZ Grosiran" class="h-10 object-contain" />
      </div>
      <nav class="flex-1 px-4 py-6 space-y-2">
        <router-link
          v-for="item in navigation"
          :key="item.name"
          :to="item.path"
          class="flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200"
          :class="[
            route.path === item.path 
              ? 'bg-[#006B3F] text-white shadow-md shadow-[#006B3F]/20' 
              : 'text-gray-600 hover:bg-[#006B3F]/10 hover:text-[#006B3F]'
          ]"
        >
          <component :is="item.icon" class="w-5 h-5" />
          <span class="font-medium">{{ item.name }}</span>
        </router-link>
      </nav>
      <div class="p-4 border-t border-gray-200">
        <button 
          @click="handleLogout"
          class="flex z-10 w-full items-center gap-3 px-4 py-3 rounded-xl text-gray-600 hover:bg-red-50 hover:text-red-500 transition-colors"
        >
          <LogOut class="w-5 h-5" />
          <span class="font-medium">Logout</span>
        </button>
      </div>
    </aside>

    <!-- Mobile Top Bar -->
    <div class="sm:hidden fixed top-0 w-full bg-white/80 backdrop-blur-lg border-b border-gray-100 z-50 px-5 h-16 flex items-center justify-between shadow-sm">
      <img src="/logo.png" alt="GNZ Grosiran" class="h-9 object-contain" />
      <button @click="handleLogout" class="p-2.5 text-gray-400 hover:text-red-500 hover:bg-red-50 bg-gray-50 rounded-full transition-colors border border-gray-200/50">
        <LogOut class="w-4 h-4" />
      </button>
    </div>

    <!-- Mobile Bottom Nav (only 3 items) -->
    <div class="sm:hidden fixed bottom-0 w-full bg-white/85 backdrop-blur-xl border-t border-gray-100 flex justify-around items-end px-4 pt-2 pb-3 z-50 shadow-[0_-15px_40px_-15px_rgba(0,0,0,0.05)]">
      <router-link
          v-for="item in mobileNavigation"
          :key="item.name"
          :to="item.path"
          class="flex flex-col items-center flex-1 transition-all duration-300 relative"
          :class="[route.path === item.path ? 'text-[#006B3F] -translate-y-2' : 'text-gray-400 hover:text-gray-600']"
      >
        <!-- Active indicator dot -->
        <div v-if="route.path === item.path" class="absolute -bottom-3 w-1 h-1 bg-[#006B3F] rounded-full"></div>
        
        <div class="transition-all duration-300" :class="[route.path === item.path ? 'bg-[#006B3F]/10 p-2.5 rounded-2xl shadow-sm shadow-[#006B3F]/20' : 'p-2']">
           <component :is="item.icon" class="w-5 h-5" :stroke-width="route.path === item.path ? 2.5 : 2" />
        </div>
        <span class="text-[10px] font-semibold mt-1 truncate w-full text-center px-1" :class="[route.path === item.path ? 'text-[#006B3F]' : '']">
          {{ item.name.split(' ')[0] }}
        </span>
      </router-link>
    </div>

    <!-- Main Content -->
    <main class="flex-1 overflow-x-hidden overflow-y-auto bg-gray-50/50 pt-16 pb-24 sm:pt-0 sm:pb-0">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full">
        <slot />
      </div>
    </main>
  </div>
</template>
