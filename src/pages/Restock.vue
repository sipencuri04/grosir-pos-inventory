<script setup>
import { ref, onMounted, computed } from 'vue'
import Layout from '../components/Layout.vue'
import { supabase } from '../lib/supabaseClient'
import { PackagePlus, History, Plus, X, Package, Loader2, Trash2, Search, ChevronDown, ChevronUp } from 'lucide-vue-next'

const products = ref([])
const sales = ref([])
const restocks = ref([])
const loading = ref(true)
const saving = ref(false)
const showRestockModal = ref(false)
const searchQuery = ref('')
const activeTab = ref('restock') // 'restock' | 'history'
const expandedProduct = ref(null)

const form = ref({
  product_id: null,
  product_name: '',
  quantity: 1,
  harga_beli: 0,
  notes: ''
})

const fetchData = async () => {
  loading.value = true
  const [{ data: pData }, { data: sData }, { data: rData }] = await Promise.all([
    supabase.from('products').select('*').order('name', { ascending: true }),
    supabase.from('sales').select('product_id, quantity'),
    supabase.from('restocks').select('*, products(name, image_url)').order('created_at', { ascending: false })
  ])
  if (pData) products.value = pData
  if (sData) sales.value = sData
  if (rData) restocks.value = rData
  loading.value = false
}

onMounted(() => fetchData())

const getRemainingStock = (productId, initial) => {
  const sold = sales.value.filter(s => s.product_id === productId).reduce((a, c) => a + c.quantity, 0)
  const restocked = restocks.value.filter(r => r.product_id === productId).reduce((a, c) => a + c.quantity, 0)
  return initial - sold + restocked
}

const getStockColor = (remaining) => {
  if (remaining > 50) return 'text-emerald-600 bg-emerald-50 border-emerald-200'
  if (remaining > 10) return 'text-yellow-600 bg-yellow-50 border-yellow-200'
  return 'text-red-600 bg-red-50 border-red-200'
}

const filteredProducts = computed(() => {
  if (!searchQuery.value) return products.value
  return products.value.filter(p => p.name.toLowerCase().includes(searchQuery.value.toLowerCase()))
})

const formatRp = (val) => 'Rp ' + (val || 0).toLocaleString('id-ID')
const formatDate = (d) => {
  const date = new Date(d)
  return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

// Get restock total for a product
const getRestockTotal = (productId) => {
  return restocks.value.filter(r => r.product_id === productId).reduce((a, c) => a + c.quantity, 0)
}

// Get restocks for a specific product
const getProductRestocks = (productId) => {
  return restocks.value.filter(r => r.product_id === productId)
}

const openRestockModal = (product) => {
  form.value = {
    product_id: product.id,
    product_name: product.name,
    quantity: 1,
    harga_beli: product.harga_beli || 0,
    notes: ''
  }
  showRestockModal.value = true
}

const saveRestock = async () => {
  if (!form.value.product_id || form.value.quantity < 1) return
  saving.value = true

  const { error } = await supabase.from('restocks').insert([{
    product_id: form.value.product_id,
    quantity: form.value.quantity,
    harga_beli: form.value.harga_beli,
    notes: form.value.notes || null
  }])

  if (error) {
    alert('Gagal menyimpan restok: ' + error.message)
  } else {
    showRestockModal.value = false
    fetchData()
  }
  saving.value = false
}

const deleteRestock = async (id) => {
  if (!confirm('Hapus riwayat restok ini?')) return
  await supabase.from('restocks').delete().eq('id', id)
  fetchData()
}

const toggleExpand = (id) => {
  expandedProduct.value = expandedProduct.value === id ? null : id
}

// Summary stats
const totalRestocks = computed(() => restocks.value.length)
const totalRestockQty = computed(() => restocks.value.reduce((a, c) => a + c.quantity, 0))
const totalRestockCost = computed(() => restocks.value.reduce((a, c) => a + (c.quantity * (c.harga_beli || 0)), 0))
</script>

<template>
  <Layout>
    <!-- Header -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <PackagePlus class="w-7 h-7 text-[#006B3F]" />
          Restok Barang
        </h1>
        <p class="text-gray-500 mt-1">Tambah stok & lihat riwayat restok</p>
      </div>
    </div>

    <!-- Summary Cards -->
    <div class="grid grid-cols-3 gap-3 mb-6">
      <div class="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm">
        <p class="text-xs text-gray-400 font-medium uppercase tracking-wider">Total Restok</p>
        <p class="text-2xl font-extrabold text-gray-900 mt-1">{{ totalRestocks }}x</p>
      </div>
      <div class="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm">
        <p class="text-xs text-gray-400 font-medium uppercase tracking-wider">Jumlah Unit</p>
        <p class="text-2xl font-extrabold text-[#006B3F] mt-1">{{ totalRestockQty.toLocaleString('id-ID') }}</p>
      </div>
      <div class="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm">
        <p class="text-xs text-gray-400 font-medium uppercase tracking-wider">Total Biaya</p>
        <p class="text-xl font-extrabold text-gray-900 mt-1">{{ formatRp(totalRestockCost) }}</p>
      </div>
    </div>

    <!-- Tabs -->
    <div class="flex bg-gray-100 rounded-xl p-1 mb-5">
      <button 
        @click="activeTab = 'restock'"
        class="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition-all"
        :class="activeTab === 'restock' ? 'bg-white text-[#006B3F] shadow-sm' : 'text-gray-500 hover:text-gray-700'"
      >
        <PackagePlus class="w-4 h-4" />
        Restok
      </button>
      <button 
        @click="activeTab = 'history'"
        class="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition-all"
        :class="activeTab === 'history' ? 'bg-white text-[#006B3F] shadow-sm' : 'text-gray-500 hover:text-gray-700'"
      >
        <History class="w-4 h-4" />
        Riwayat
      </button>
    </div>

    <!-- TAB: Restok -->
    <div v-if="activeTab === 'restock'">
      <!-- Search -->
      <div class="relative mb-4">
        <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input 
          v-model="searchQuery"
          type="text" 
          placeholder="Cari produk untuk restok..."
          class="w-full pl-10 pr-4 py-3 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F] transition-all"
        />
      </div>

      <!-- Loading -->
      <div v-if="loading" class="space-y-3">
        <div v-for="i in 5" :key="i" class="bg-white rounded-xl p-4 animate-pulse flex gap-3">
          <div class="w-12 h-12 bg-gray-200 rounded-xl"></div>
          <div class="flex-1">
            <div class="h-4 bg-gray-200 rounded w-1/2 mb-2"></div>
            <div class="h-3 bg-gray-200 rounded w-1/3"></div>
          </div>
        </div>
      </div>

      <!-- Product List -->
      <div v-else class="space-y-2">
        <div v-if="filteredProducts.length === 0" class="text-center py-12">
          <Package class="w-12 h-12 mx-auto text-gray-300 mb-3" />
          <p class="text-gray-500">Produk tidak ditemukan</p>
        </div>

        <div 
          v-for="product in filteredProducts" 
          :key="product.id" 
          class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden"
        >
          <div class="flex items-center gap-3 p-3">
            <!-- Product Image -->
            <div class="w-12 h-12 rounded-xl overflow-hidden bg-gray-100 flex items-center justify-center border border-gray-200 shrink-0">
              <img v-if="product.image_url" :src="product.image_url" :alt="product.name" class="w-full h-full object-cover" />
              <Package v-else class="w-5 h-5 text-gray-300" />
            </div>

            <!-- Info -->
            <div class="flex-1 min-w-0">
              <p class="font-semibold text-gray-900 text-sm truncate">{{ product.name }}</p>
              <div class="flex items-center gap-2 mt-0.5">
                <span 
                  class="text-[10px] px-2 py-0.5 rounded-full font-bold border"
                  :class="getStockColor(getRemainingStock(product.id, product.initial_stock))"
                >
                  Stok: {{ getRemainingStock(product.id, product.initial_stock) }}
                </span>
                <span v-if="getRestockTotal(product.id) > 0" class="text-[10px] px-2 py-0.5 rounded-full font-bold bg-blue-50 text-blue-600 border border-blue-200">
                  +{{ getRestockTotal(product.id) }} restok
                </span>
              </div>
            </div>

            <!-- Action Buttons -->
            <div class="flex items-center gap-2 shrink-0">
              <button 
                v-if="getProductRestocks(product.id).length > 0"
                @click="toggleExpand(product.id)"
                class="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <ChevronDown v-if="expandedProduct !== product.id" class="w-4 h-4" />
                <ChevronUp v-else class="w-4 h-4" />
              </button>
              <button 
                @click="openRestockModal(product)"
                class="flex items-center gap-1.5 px-3 py-2 bg-[#006B3F] hover:bg-[#00522F] text-white text-xs font-semibold rounded-xl transition-all active:scale-95 shadow-sm shadow-[#006B3F]/20"
              >
                <Plus class="w-3.5 h-3.5" />
                Restok
              </button>
            </div>
          </div>

          <!-- Expanded Restock History per Product -->
          <div v-if="expandedProduct === product.id" class="border-t border-gray-100 bg-gray-50/50 px-3 py-2 space-y-2">
            <div 
              v-for="r in getProductRestocks(product.id)" 
              :key="r.id"
              class="flex items-center gap-3 bg-white rounded-lg px-3 py-2 border border-gray-100"
            >
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-bold text-[#006B3F]">+{{ r.quantity }} unit</span>
                  <span class="text-[10px] text-gray-400">{{ formatDate(r.created_at) }}</span>
                </div>
                <p v-if="r.notes" class="text-[11px] text-gray-500 truncate mt-0.5">{{ r.notes }}</p>
                <p class="text-[10px] text-gray-400">Harga beli: {{ formatRp(r.harga_beli) }}</p>
              </div>
              <button @click="deleteRestock(r.id)" class="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                <Trash2 class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- TAB: History -->
    <div v-if="activeTab === 'history'">
      <div v-if="loading" class="text-center py-12">
        <Loader2 class="w-8 h-8 mx-auto text-gray-400 animate-spin" />
      </div>

      <div v-else-if="restocks.length === 0" class="text-center py-16">
        <History class="w-14 h-14 mx-auto text-gray-300 mb-3" />
        <p class="text-gray-500 font-medium">Belum ada riwayat restok</p>
        <p class="text-gray-400 text-sm mt-1">Restok produk terlebih dahulu</p>
      </div>

      <div v-else class="space-y-2">
        <div 
          v-for="r in restocks" 
          :key="r.id"
          class="bg-white rounded-xl border border-gray-200 shadow-sm p-3 flex items-center gap-3"
        >
          <!-- Product Image -->
          <div class="w-11 h-11 rounded-xl overflow-hidden bg-gray-100 flex items-center justify-center border border-gray-200 shrink-0">
            <img v-if="r.products?.image_url" :src="r.products.image_url" class="w-full h-full object-cover" />
            <Package v-else class="w-5 h-5 text-gray-300" />
          </div>

          <!-- Info -->
          <div class="flex-1 min-w-0">
            <p class="font-semibold text-gray-900 text-sm truncate">{{ r.products?.name || 'Produk dihapus' }}</p>
            <div class="flex items-center gap-2 mt-0.5">
              <span class="text-xs font-bold text-[#006B3F]">+{{ r.quantity }} unit</span>
              <span class="text-[10px] text-gray-400">{{ formatRp(r.harga_beli) }}/unit</span>
            </div>
            <p v-if="r.notes" class="text-[11px] text-gray-500 truncate mt-0.5">{{ r.notes }}</p>
          </div>

          <!-- Date & Delete -->
          <div class="text-right shrink-0 flex flex-col items-end gap-1">
            <p class="text-[10px] text-gray-400 whitespace-nowrap">{{ formatDate(r.created_at) }}</p>
            <p class="text-xs font-bold text-gray-700">{{ formatRp(r.quantity * (r.harga_beli || 0)) }}</p>
            <button @click="deleteRestock(r.id)" class="p-1 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
              <Trash2 class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Restock Modal -->
    <div v-if="showRestockModal" class="fixed inset-0 bg-gray-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div class="bg-white rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden">
        <div class="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
          <div>
            <h3 class="text-lg font-semibold text-gray-900">Restok Barang</h3>
            <p class="text-xs text-gray-500 mt-0.5">{{ form.product_name }}</p>
          </div>
          <button @click="showRestockModal = false" class="text-gray-400 hover:text-gray-600 transition-colors">
            <X class="w-5 h-5" />
          </button>
        </div>

        <form @submit.prevent="saveRestock" class="p-6 space-y-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Jumlah Restok</label>
            <input 
              v-model.number="form.quantity" 
              type="number" 
              required 
              min="1"
              class="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F] transition-all outline-none text-lg font-bold text-center"
              placeholder="0"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Harga Beli / Unit</label>
            <input 
              v-model.number="form.harga_beli" 
              type="number" 
              min="0"
              class="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F] transition-all outline-none"
            />
            <p class="text-xs text-gray-400 mt-1">Total: {{ formatRp(form.quantity * form.harga_beli) }}</p>
          </div>

          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Catatan (Opsional)</label>
            <input 
              v-model="form.notes" 
              type="text"
              class="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F] transition-all outline-none text-sm"
              placeholder="Contoh: Restok dari supplier A"
            />
          </div>

          <div class="flex gap-3 pt-2">
            <button 
              type="button" 
              @click="showRestockModal = false"
              class="flex-1 px-4 py-2.5 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors font-medium"
            >
              Batal
            </button>
            <button 
              type="submit" 
              :disabled="saving || form.quantity < 1"
              class="flex-1 px-4 py-2.5 text-white bg-[#006B3F] hover:bg-[#00522F] rounded-xl transition-all shadow-md shadow-[#006B3F]/20 font-medium disabled:opacity-70 flex items-center justify-center gap-2"
            >
              <Loader2 v-if="saving" class="w-4 h-4 animate-spin" />
              {{ saving ? 'Menyimpan...' : 'Simpan Restok' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </Layout>
</template>
