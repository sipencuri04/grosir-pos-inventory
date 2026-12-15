<script setup>
import { ref, onMounted, computed, watch } from 'vue'
import Layout from '../components/Layout.vue'
import { supabase } from '../lib/supabaseClient'
import { ShoppingCart, Plus, Minus, X, Search, Package, Loader2, Trash2, CheckCircle, Navigation, MapPin, Monitor, Smartphone } from 'lucide-vue-next'

const products = ref([])
const salesData = ref([])
const customerData = ref([])
const restocksData = ref([])
const loading = ref(true)
const saving = ref(false)
const searchQuery = ref('')
const activeCategory = ref('Semua')
const categories = ['Semua', 'Minyak', 'Umum', 'Minuman', 'Makanan', 'Snack', 'Bumbu', 'Sabun & Detergen', 'Rokok', 'Susu', 'Beras', 'Lainnya']
const successMsg = ref('')
const errorMsg = ref('')
const showCheckout = ref(false)
const viewMode = ref('mobile') // 'mobile' | 'desktop'

const cart = ref([])
const namaToko = ref('')
const jenisToko = ref('kelontong')
const pembayaran = ref('cash')
const tanggalPengambilan = ref(new Date().toISOString().split('T')[0])
const nomorWa = ref('')
const alamat = ref('')
const latitude = ref(null)
const longitude = ref(null)
const uangMasuk = ref(0)
const showTokoDropdown = ref(false)

const tokoSuggestions = computed(() => {
  const map = {}
  salesData.value.forEach(s => {
    const name = s.nama_toko
    if (!name) return
    if (!map[name]) map[name] = { nama: name, piutang: 0, nomor_wa: s.nomor_wa || '', jenis_toko: s.jenis_toko || '' }
    if (s.pembayaran === 'tempo') {
      const sisa = Math.max(0, (s.quantity || 0) * (s.harga_jual || 0) - (s.uang_masuk || 0))
      map[name].piutang += sisa
    }
    if (s.nomor_wa) map[name].nomor_wa = s.nomor_wa
    if (s.jenis_toko) map[name].jenis_toko = s.jenis_toko
  })
  return Object.values(map)
})

const filteredTokoSuggestions = computed(() => {
  if (!namaToko.value) return tokoSuggestions.value
  return tokoSuggestions.value.filter(t => t.nama.toLowerCase().includes(namaToko.value.toLowerCase()))
})

const selectToko = (toko) => {
  namaToko.value = toko.nama
  if (toko.nomor_wa) nomorWa.value = toko.nomor_wa
  if (toko.jenis_toko) jenisToko.value = toko.jenis_toko
  const detail = customerData.value.find(c => c.nama_toko === toko.nama)
  if (detail) { alamat.value = detail.alamat || ''; latitude.value = detail.latitude; longitude.value = detail.longitude }
  else { alamat.value = ''; latitude.value = null; longitude.value = null }
  showTokoDropdown.value = false
}

const getMyLocation = () => {
  if (!navigator.geolocation) return alert('GPS tidak didukung.')
  navigator.geolocation.getCurrentPosition(pos => {
    latitude.value = pos.coords.latitude
    longitude.value = pos.coords.longitude
  }, () => alert('Gagal mendapatkan lokasi GPS.'))
}

const fetchData = async () => {
  loading.value = true
  const [{ data: pData }, { data: sData }, { data: rData }, { data: cData }] = await Promise.all([
    supabase.from('products').select('*').order('name', { ascending: true }),
    supabase.from('sales').select('*'),
    supabase.from('restocks').select('product_id, quantity'),
    supabase.from('customers').select('*')
  ])
  if (pData) products.value = pData
  if (sData) salesData.value = sData
  if (rData) restocksData.value = rData
  if (cData) customerData.value = cData
  loading.value = false
}

onMounted(() => fetchData())

// ======= UNIT SELECTION HELPER =======
const selectedUnits = ref({})
const getSelectedUnit = (productId) => selectedUnits.value[productId] || 'pcs'
const setSelectedUnit = (productId, unit) => { selectedUnits.value[productId] = unit }

const getProductUnitPrice = (product, unit) => {
  if (unit === 'dus') return product.harga_jual_dus || (product.harga_jual * (product.items_per_dus || 10) * (product.items_per_pack || 12))
  if (unit === 'pack') return product.harga_jual_pack || (product.harga_jual * (product.items_per_pack || 12))
  return product.harga_jual
}

const getUnitPcsFactor = (product, unit) => {
  if (unit === 'dus') return (product.items_per_dus || 10) * (product.items_per_pack || 12)
  if (unit === 'pack') return (product.items_per_pack || 12)
  return 1
}

const getProductCartTotalPcs = (productId) => {
  return cart.value
    .filter(c => c.id === productId)
    .reduce((acc, c) => acc + (c.qty * (c.pcsFactor || 1)), 0)
}

const getRemainingStock = (productId, initial) => {
  const sold = salesData.value.filter(s => s.product_id === productId).reduce((a, c) => a + c.quantity, 0)
  const restocked = restocksData.value.filter(r => r.product_id === productId).reduce((a, r) => a + r.quantity, 0)
  const inCartPcs = getProductCartTotalPcs(productId)
  return initial - sold + restocked - inCartPcs
}

const filteredProducts = computed(() => {
  let result = products.value
  if (activeCategory.value !== 'Semua') result = result.filter(p => p.category === activeCategory.value)
  if (searchQuery.value) result = result.filter(p => p.name.toLowerCase().includes(searchQuery.value.toLowerCase()))
  return result
})

const addToCart = (product, forcedUnit = null) => {
  const unit = forcedUnit || getSelectedUnit(product.id)
  const key = `${product.id}_${unit}`
  const factor = getUnitPcsFactor(product, unit)
  
  const remaining = getRemainingStock(product.id, product.initial_stock)
  if (remaining < factor) {
    alert(`Stok tidak mencukupi! Tersisa: ${remaining} Pcs, dibutuhkan: ${factor} Pcs`)
    return
  }
  
  const existing = cart.value.find(c => c.key === key)
  if (existing) {
    existing.qty++
  } else {
    const price = getProductUnitPrice(product, unit)
    cart.value.push({
      key,
      id: product.id,
      name: product.name,
      harga_beli: product.harga_beli || 0,
      harga_jual: price,
      unit,
      qty: 1,
      pcsFactor: factor
    })
  }
}

const removeFromCart = (productId, forcedUnit = null) => {
  const unit = forcedUnit || getSelectedUnit(productId)
  const key = `${productId}_${unit}`
  const idx = cart.value.findIndex(c => c.key === key)
  if (idx !== -1) {
    if (cart.value[idx].qty > 1) {
      cart.value[idx].qty--
    } else {
      cart.value.splice(idx, 1)
    }
  }
}

const removeItemFromCart = (key) => {
  cart.value = cart.value.filter(c => c.key !== key)
}

const updateQty = (key, newQty) => {
  const item = cart.value.find(c => c.key === key)
  if (!item) return
  const product = products.value.find(p => p.id === item.id)
  if (!product) return
  
  const currentCartItemPcs = item.qty * item.pcsFactor
  const otherCartPcs = getProductCartTotalPcs(item.id) - currentCartItemPcs
  const sold = salesData.value.filter(s => s.product_id === item.id).reduce((a, c) => a + c.quantity, 0)
  const restocked = restocksData.value.filter(r => r.product_id === item.id).reduce((a, r) => a + r.quantity, 0)
  const maxAvailablePcs = product.initial_stock - sold + restocked - otherCartPcs
  const maxQty = Math.floor(maxAvailablePcs / item.pcsFactor)
  
  item.qty = Math.max(1, Math.min(newQty, maxQty))
}

const updatePrice = (key, newPrice) => {
  const item = cart.value.find(c => c.key === key)
  if (!item) return
  item.harga_jual = Math.max(0, newPrice)
}

const getCartQty = (productId, unit) => {
  const key = `${productId}_${unit}`
  const item = cart.value.find(c => c.key === key)
  return item ? item.qty : 0
}

const incrementCartItem = (item) => {
  const product = products.value.find(p => p.id === item.id)
  if (!product) return
  addToCart(product, item.unit)
}

const cartTotal = computed(() => cart.value.reduce((a, c) => a + (c.harga_jual * c.qty), 0))
const cartCount = computed(() => cart.value.reduce((a, c) => a + c.qty, 0))

watch([cartTotal, pembayaran], ([newTotal, newPem]) => { if (newPem === 'cash') uangMasuk.value = newTotal })

const formatRp = (val) => 'Rp ' + (val || 0).toLocaleString('id-ID')
const generateInvoice = () => { const d = new Date().toISOString().slice(0,10).replace(/-/g,''); const r = Math.random().toString(36).substring(2,6).toUpperCase(); return `INV-${d}-${r}` }

const handleCheckout = async () => {
  successMsg.value = ''; errorMsg.value = ''
  if (cart.value.length === 0) { errorMsg.value = 'Keranjang masih kosong!'; return }
  if (!namaToko.value) { errorMsg.value = 'Nama toko harus diisi!'; return }

  saving.value = true
  const invoiceNumber = generateInvoice()
  const totalHarga = cartTotal.value
  const rows = cart.value.map(item => {
    const itemTotal = item.harga_jual * item.qty
    const itemUangMasuk = pembayaran.value === 'cash' ? itemTotal : totalHarga > 0 ? Math.round((itemTotal / totalHarga) * uangMasuk.value) : 0
    const factor = item.pcsFactor || 1
    return {
      product_id: item.id,
      quantity: item.qty * factor,
      nama_toko: namaToko.value,
      jenis_toko: jenisToko.value,
      pembayaran: pembayaran.value,
      tanggal_pengambilan: tanggalPengambilan.value,
      nomor_wa: nomorWa.value,
      harga_beli: item.harga_beli,
      harga_jual: item.harga_jual / factor,
      uang_masuk: itemUangMasuk,
      invoice_number: invoiceNumber
    }
  })

  const { error } = await supabase.from('sales').insert(rows)

  if (!error) {
    const custPayload = { nama_toko: namaToko.value, jenis_toko: jenisToko.value, nomor_wa: nomorWa.value, alamat: alamat.value, latitude: latitude.value, longitude: longitude.value, updated_at: new Date().toISOString() }
    const existing = customerData.value.find(c => c.nama_toko === namaToko.value)
    if (existing) await supabase.from('customers').update(custPayload).eq('id', existing.id)
    else await supabase.from('customers').insert([custPayload])
  }

  saving.value = false
  if (error) {
    errorMsg.value = 'Gagal menyimpan: ' + error.message
  } else {
    successMsg.value = `Berhasil! Invoice: ${invoiceNumber}`
    cart.value = []; showCheckout.value = false
    namaToko.value = ''; jenisToko.value = 'kelontong'; pembayaran.value = 'cash'
    nomorWa.value = ''; alamat.value = ''; latitude.value = null; longitude.value = null
    uangMasuk.value = 0; tanggalPengambilan.value = new Date().toISOString().split('T')[0]
    fetchData()
    setTimeout(() => { successMsg.value = '' }, 4000)
  }
}
</script>

<template>
  <Layout>
    <div :class="viewMode === 'desktop' ? 'max-w-7xl mx-auto' : 'max-w-2xl mx-auto'">
      <!-- Header -->
      <div class="mb-4 flex items-center justify-between">
        <h1 class="text-xl font-bold text-gray-900 flex items-center gap-2">
          <ShoppingCart class="w-6 h-6 text-[#006B3F]" /> Input Penjualan
        </h1>
        <!-- Mode Toggle -->
        <div class="flex items-center gap-1 bg-gray-100 p-1 rounded-xl">
          <button @click="viewMode = 'mobile'" class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
            :class="viewMode === 'mobile' ? 'bg-white text-[#006B3F] shadow-sm' : 'text-gray-400 hover:text-gray-600'">
            <Smartphone class="w-3.5 h-3.5" /> Mobile
          </button>
          <button @click="viewMode = 'desktop'" class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
            :class="viewMode === 'desktop' ? 'bg-white text-[#006B3F] shadow-sm' : 'text-gray-400 hover:text-gray-600'">
            <Monitor class="w-3.5 h-3.5" /> Desktop
          </button>
        </div>
      </div>

      <!-- Success/Error -->
      <div v-if="successMsg" class="mb-3 text-sm text-emerald-700 bg-emerald-50 p-3 rounded-xl border border-emerald-200 flex items-center gap-2">✅ {{ successMsg }}</div>
      <div v-if="errorMsg" class="mb-3 text-sm text-red-600 bg-red-50 p-3 rounded-xl border border-red-100">{{ errorMsg }}</div>

      <!-- Search -->
      <div class="relative mb-3">
        <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input v-model="searchQuery" type="text" placeholder="Cari produk..."
          class="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F]" />
      </div>

      <!-- Category Tabs -->
      <div class="flex gap-2 overflow-x-auto pb-3 no-scrollbar mb-3">
        <button v-for="cat in categories" :key="cat" @click="activeCategory = cat"
          class="px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border shrink-0"
          :class="activeCategory === cat ? 'bg-[#006B3F] text-white border-[#006B3F]' : 'bg-white text-gray-500 border-gray-200'">
          {{ cat }}
        </button>
      </div>

      <!-- ========== MOBILE MODE ========== -->
      <template v-if="viewMode === 'mobile'">
      <!-- Product List -->
      <div v-if="loading" class="space-y-2">
        <div v-for="i in 6" :key="i" class="bg-white rounded-xl p-3 animate-pulse border border-gray-100 flex items-center gap-3">
          <div class="w-10 h-10 bg-gray-100 rounded-lg shrink-0"></div>
          <div class="flex-1 space-y-2"><div class="h-3 bg-gray-100 rounded w-1/2"></div><div class="h-2 bg-gray-100 rounded w-1/4"></div></div>
        </div>
      </div>

      <div v-else class="space-y-2 pb-36">
        <div v-if="filteredProducts.length === 0" class="text-center py-16 text-gray-400">
          <Package class="w-10 h-10 mx-auto mb-2 opacity-20" />
          <p class="text-sm">Produk tidak ditemukan</p>
        </div>

        <div v-for="product in filteredProducts" :key="product.id"
          class="bg-white rounded-xl border border-gray-100 shadow-sm px-3 py-2.5 flex flex-col gap-2 transition-all"
          :class="getRemainingStock(product.id, product.initial_stock) <= 0 ? 'opacity-40' : ''">
          <div class="flex items-center gap-3">
            <!-- Thumbnail -->
            <div class="w-10 h-10 rounded-lg bg-gray-100 border border-gray-200 shrink-0 overflow-hidden flex items-center justify-center">
              <img v-if="product.image_url" :src="product.image_url" class="w-full h-full object-cover" />
              <Package v-else class="w-5 h-5 text-gray-300" />
            </div>
            <!-- Info -->
            <div class="flex-1 min-w-0">
              <p class="font-semibold text-gray-900 text-sm truncate leading-tight">{{ product.name }}</p>
              <div class="flex items-center gap-2 mt-0.5">
                <span class="text-[#006B3F] font-bold text-xs">{{ formatRp(getProductUnitPrice(product, getSelectedUnit(product.id))) }}</span>
                <span class="text-[9px] px-1.5 py-0.5 rounded-full font-bold"
                  :class="getRemainingStock(product.id, product.initial_stock) > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'">
                  Stok {{ getRemainingStock(product.id, product.initial_stock) }} Pcs
                </span>
              </div>
            </div>
            <!-- Cart Controls -->
            <div class="flex items-center gap-1.5 shrink-0">
              <button v-if="getCartQty(product.id, getSelectedUnit(product.id)) > 0" @click="removeFromCart(product.id, getSelectedUnit(product.id))"
                class="w-7 h-7 bg-red-100 text-red-600 rounded-lg flex items-center justify-center active:scale-90">
                <Minus class="w-3.5 h-3.5" />
              </button>
              <span v-if="getCartQty(product.id, getSelectedUnit(product.id)) > 0" class="w-5 text-center font-bold text-xs">{{ getCartQty(product.id, getSelectedUnit(product.id)) }}</span>
              <button @click="addToCart(product, getSelectedUnit(product.id))" :disabled="getRemainingStock(product.id, product.initial_stock) < getUnitPcsFactor(product, getSelectedUnit(product.id))"
                class="w-7 h-7 bg-[#006B3F] text-white rounded-lg flex items-center justify-center active:scale-90 disabled:opacity-30">
                <Plus class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <!-- Unit Selector Row -->
          <div class="flex items-center justify-between gap-4 mt-1 pt-1 border-t border-gray-55">
            <div class="flex bg-gray-50 p-0.5 rounded-lg border border-gray-200/50 text-[10px] select-none w-36">
              <button 
                @click.stop="setSelectedUnit(product.id, 'pcs')"
                :class="getSelectedUnit(product.id) === 'pcs' ? 'bg-[#006B3F] text-white font-bold shadow-sm' : 'text-gray-400'"
                class="flex-1 py-0.5 rounded-md transition-all text-center"
              >
                Ecer
              </button>
              <button 
                @click.stop="setSelectedUnit(product.id, 'pack')"
                :class="getSelectedUnit(product.id) === 'pack' ? 'bg-[#006B3F] text-white font-bold shadow-sm' : 'text-gray-400'"
                class="flex-1 py-0.5 rounded-md transition-all text-center"
              >
                Pack
              </button>
              <button 
                @click.stop="setSelectedUnit(product.id, 'dus')"
                :class="getSelectedUnit(product.id) === 'dus' ? 'bg-[#006B3F] text-white font-bold shadow-sm' : 'text-gray-400'"
                class="flex-1 py-0.5 rounded-md transition-all text-center"
              >
                Dus
              </button>
            </div>
            <p class="text-[9px] text-gray-400 font-medium" v-if="getSelectedUnit(product.id) !== 'pcs'">
              Isi {{ getSelectedUnit(product.id) === 'pack' ? `${product.items_per_pack || 12} Pcs` : `${product.items_per_dus || 10} Pack` }}
            </p>
          </div>
        </div>
      </div>
      </template><!-- end mobile mode -->

      <!-- ========== DESKTOP MODE ========== -->
      <div v-if="viewMode === 'desktop'" class="flex gap-5 items-start pb-10">
        <!-- Left: Product Table -->
        <div class="flex-1 min-w-0">
          <div v-if="loading" class="space-y-2">
            <div v-for="i in 8" :key="i" class="bg-white rounded-xl p-3 animate-pulse border border-gray-100 flex items-center gap-3">
              <div class="w-9 h-9 bg-gray-100 rounded-lg shrink-0"></div>
              <div class="flex-1 space-y-2"><div class="h-3 bg-gray-100 rounded w-1/2"></div><div class="h-2 bg-gray-100 rounded w-1/3"></div></div>
            </div>
          </div>
          <div v-else class="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <table class="w-full text-left text-sm border-collapse">
              <thead class="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th class="px-4 py-3 font-bold text-gray-600">Produk</th>
                  <th class="px-4 py-3 font-bold text-gray-600 text-center w-20">Stok</th>
                  <th class="px-4 py-3 font-bold text-gray-600 text-right w-24">Harga</th>
                  <th class="px-4 py-3 font-bold text-gray-600 text-center w-32">Unit</th>
                  <th class="px-4 py-3 font-bold text-gray-600 text-center w-28">Qty</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100">
                <tr v-if="filteredProducts.length === 0">
                  <td colspan="5" class="px-4 py-12 text-center text-gray-400">
                    <Package class="w-8 h-8 mx-auto mb-2 opacity-20" />
                    <p class="text-sm">Produk tidak ditemukan</p>
                  </td>
                </tr>
                <tr v-for="product in filteredProducts" :key="product.id + 'd'"
                  class="hover:bg-emerald-50/30 transition-colors"
                  :class="getRemainingStock(product.id, product.initial_stock) <= 0 ? 'opacity-40' : ''">
                  <td class="px-4 py-2.5">
                    <div class="flex items-center gap-3">
                      <div class="w-9 h-9 rounded-lg bg-gray-100 border border-gray-200 shrink-0 overflow-hidden flex items-center justify-center">
                        <img v-if="product.image_url" :src="product.image_url" class="w-full h-full object-cover" />
                        <Package v-else class="w-4 h-4 text-gray-300" />
                      </div>
                      <div class="min-w-0">
                        <p class="font-semibold text-gray-900 text-sm truncate">{{ product.name }}</p>
                        <p class="text-[10px] text-gray-400">{{ product.category || 'Umum' }}</p>
                      </div>
                    </div>
                  </td>
                  <td class="px-4 py-2.5 text-center">
                    <span class="text-[10px] px-2 py-0.5 rounded-full font-bold"
                      :class="getRemainingStock(product.id, product.initial_stock) > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'">
                      {{ getRemainingStock(product.id, product.initial_stock) }} Pcs
                    </span>
                  </td>
                  <td class="px-4 py-2.5 text-right font-bold text-[#006B3F] text-sm whitespace-nowrap">
                    {{ formatRp(getProductUnitPrice(product, getSelectedUnit(product.id))) }}
                  </td>
                  <td class="px-4 py-2.5">
                    <div class="flex flex-col items-center gap-1">
                      <div class="flex bg-gray-50 p-0.5 rounded-lg border border-gray-200/50 text-[9px] select-none w-28 mx-auto">
                        <button 
                          @click.stop="setSelectedUnit(product.id, 'pcs')"
                          :class="getSelectedUnit(product.id) === 'pcs' ? 'bg-[#006B3F] text-white font-bold shadow-sm' : 'text-gray-400'"
                          class="flex-1 py-0.5 rounded transition-all text-center text-[9px]"
                        >
                          Ecer
                        </button>
                        <button 
                          @click.stop="setSelectedUnit(product.id, 'pack')"
                          :class="getSelectedUnit(product.id) === 'pack' ? 'bg-[#006B3F] text-white font-bold shadow-sm' : 'text-gray-400'"
                          class="flex-1 py-0.5 rounded transition-all text-center text-[9px]"
                        >
                          Pack
                        </button>
                        <button 
                          @click.stop="setSelectedUnit(product.id, 'dus')"
                          :class="getSelectedUnit(product.id) === 'dus' ? 'bg-[#006B3F] text-white font-bold shadow-sm' : 'text-gray-400'"
                          class="flex-1 py-0.5 rounded transition-all text-center text-[9px]"
                        >
                          Dus
                        </button>
                      </div>
                      <span class="text-[8px] text-gray-400 font-medium" v-if="getSelectedUnit(product.id) !== 'pcs'">
                        Isi {{ getSelectedUnit(product.id) === 'pack' ? `${product.items_per_pack || 12} Pcs` : `${product.items_per_dus || 10} Pack` }}
                      </span>
                    </div>
                  </td>
                  <td class="px-4 py-2.5">
                    <div class="flex items-center justify-center gap-1.5">
                      <button v-if="getCartQty(product.id, getSelectedUnit(product.id)) > 0" @click="removeFromCart(product.id, getSelectedUnit(product.id))"
                        class="w-7 h-7 bg-red-100 text-red-600 rounded-lg flex items-center justify-center active:scale-90">
                        <Minus class="w-3.5 h-3.5" />
                      </button>
                      <span v-if="getCartQty(product.id, getSelectedUnit(product.id)) > 0" class="w-6 text-center font-bold text-xs">{{ getCartQty(product.id, getSelectedUnit(product.id)) }}</span>
                      <button @click="addToCart(product, getSelectedUnit(product.id))" :disabled="getRemainingStock(product.id, product.initial_stock) < getUnitPcsFactor(product, getSelectedUnit(product.id))"
                        class="w-7 h-7 bg-[#006B3F] text-white rounded-lg flex items-center justify-center active:scale-90 disabled:opacity-30">
                        <Plus class="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Right: Inline Checkout Panel -->
        <div class="w-[320px] shrink-0 sticky top-4">
          <div v-if="cart.length === 0" class="bg-white rounded-2xl border border-gray-200 shadow-sm p-8 text-center text-gray-400">
            <ShoppingCart class="w-10 h-10 mx-auto mb-3 opacity-20" />
            <p class="text-sm font-medium">Belum ada item dipilih</p>
            <p class="text-xs mt-1 text-gray-300">Klik + pada produk di sebelah kiri</p>
          </div>
          <div v-else class="bg-white rounded-2xl border-2 border-[#006B3F]/20 shadow-xl overflow-hidden">
            <div class="bg-[#006B3F] px-4 py-3 flex items-center justify-between">
              <span class="text-sm font-bold text-white flex items-center gap-2"><ShoppingCart class="w-4 h-4" /> Detail Transaksi</span>
              <span class="bg-white/20 text-white px-2 py-0.5 rounded-full text-xs font-bold">{{ cartCount }} item</span>
            </div>
            <div class="p-4 space-y-3 max-h-[calc(100vh-180px)] overflow-y-auto">
              <!-- Cart items -->
              <div class="space-y-2">
                <p class="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Item Terpilih</p>
                <div v-for="item in cart" :key="item.key" class="bg-gray-50 rounded-xl p-2.5 border border-gray-100">
                  <div class="flex items-center justify-between gap-1 mb-2">
                    <p class="text-xs font-bold text-gray-900 leading-tight flex-1 min-w-0 truncate">
                      {{ item.name }} <span class="text-xs text-[#006B3F] font-bold">({{ item.unit.toUpperCase() }})</span>
                    </p>
                    <button @click="removeItemFromCart(item.key)" class="w-5 h-5 text-red-400 shrink-0 flex items-center justify-center">
                      <X class="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1">
                      <span class="text-[9px] text-gray-400">Rp</span>
                      <input type="number" :value="item.harga_jual" @input="updatePrice(item.key, Number($event.target.value))"
                        class="w-20 px-1.5 py-1 text-[11px] font-bold bg-white border border-gray-200 rounded outline-none" />
                    </div>
                    <div class="flex items-center gap-1">
                      <button @click="removeFromCart(item.id, item.unit)" class="w-6 h-6 bg-white border border-gray-200 rounded flex items-center justify-center"><Minus class="w-3 h-3" /></button>
                      <input type="number" :value="item.qty" min="1" @change="updateQty(item.key, Number($event.target.value))"
                        class="w-8 text-center text-xs font-bold bg-white border border-gray-200 rounded py-1 outline-none" />
                      <button @click="incrementCartItem(item)" class="w-6 h-6 bg-white border border-gray-200 rounded flex items-center justify-center"><Plus class="w-3 h-3" /></button>
                    </div>
                    <span class="text-xs font-bold text-[#006B3F] shrink-0">{{ formatRp(item.harga_jual * item.qty) }}</span>
                  </div>
                </div>
              </div>

              <!-- Form -->
              <div class="space-y-2 pt-2 border-t border-gray-100">
                <p class="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Info Pembeli</p>
                <div class="relative">
                  <input v-model="namaToko" type="text" placeholder="Nama Toko *"
                    @focus="showTokoDropdown = true" @blur="setTimeout(() => showTokoDropdown = false, 200)" autocomplete="off"
                    class="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#006B3F]" />
                  <div v-if="showTokoDropdown && filteredTokoSuggestions.length > 0"
                    class="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-xl max-h-36 overflow-y-auto">
                    <div v-for="toko in filteredTokoSuggestions" :key="toko.nama" @mousedown.prevent="selectToko(toko)"
                      class="px-3 py-2 hover:bg-emerald-50 cursor-pointer border-b border-gray-50 last:border-0 flex items-center justify-between">
                      <div><p class="text-xs font-bold">{{ toko.nama }}</p><p class="text-[9px] text-gray-400">{{ toko.jenis_toko }}</p></div>
                      <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-full" :class="toko.piutang > 0 ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-600'">
                        {{ toko.piutang > 0 ? 'Hutang' : '✓' }}
                      </span>
                    </div>
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <select v-model="jenisToko" class="px-2 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-[#006B3F]">
                    <option value="kelontong">Kelontong</option><option value="grosiran">Grosiran</option>
                  </select>
                  <select v-model="pembayaran" class="px-2 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-[#006B3F]">
                    <option value="cash">Cash</option><option value="tempo">Tempo</option>
                  </select>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <input v-model="nomorWa" type="text" placeholder="No. WA" class="px-2 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-[#006B3F]" />
                  <input v-model="tanggalPengambilan" type="date" class="px-2 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-[#006B3F]" />
                </div>
                <div v-if="pembayaran === 'tempo'" class="bg-amber-50 border border-amber-200 rounded-xl p-2.5 space-y-1.5">
                  <div class="flex items-center gap-2">
                    <span class="text-xs text-gray-500 shrink-0">Uang Muka</span>
                    <input v-model.number="uangMasuk" type="number" min="0" :max="cartTotal"
                      class="flex-1 px-2 py-1.5 border border-amber-300 rounded-lg text-xs font-bold outline-none bg-white" />
                  </div>
                  <div class="flex justify-between px-2 py-1.5 bg-red-50 rounded-lg">
                    <span class="text-[10px] font-bold text-red-700">Sisa Hutang</span>
                    <span class="text-[10px] font-extrabold text-red-700">{{ formatRp(Math.max(0, cartTotal - uangMasuk)) }}</span>
                  </div>
                </div>
              </div>

              <!-- Total + Save -->
              <div class="pt-2 border-t border-gray-100 space-y-2">
                <div class="flex justify-between items-center">
                  <span class="text-sm text-gray-500 font-medium">Total ({{ cartCount }} item)</span>
                  <span class="text-lg font-extrabold text-gray-900">{{ formatRp(cartTotal) }}</span>
                </div>
                <button @click="handleCheckout" :disabled="saving"
                  class="w-full py-3 bg-[#006B3F] hover:bg-[#00522F] text-white font-bold rounded-xl transition-all active:scale-[0.98] shadow-lg shadow-[#006B3F]/30 flex items-center justify-center gap-2 text-sm disabled:opacity-60">
                  <Loader2 v-if="saving" class="w-4 h-4 animate-spin" />
                  <CheckCircle v-else class="w-4 h-4" />
                  {{ saving ? 'Menyimpan...' : 'Simpan Transaksi' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div><!-- end desktop mode -->

    </div>

    <!-- Floating Cart Bar (mobile only) -->
    <div v-if="viewMode === 'mobile' && cartCount > 0 && !showCheckout"
      @click="showCheckout = true"
      class="fixed bottom-16 sm:bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-lg bg-[#006B3F] text-white rounded-2xl px-4 py-3 shadow-2xl shadow-[#006B3F]/40 z-40 cursor-pointer active:scale-[0.98] transition-all">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center">
            <ShoppingCart class="w-4 h-4" />
          </div>
          <div>
            <p class="text-sm font-bold">{{ cartCount }} item · {{ cart.length }} produk</p>
            <p class="text-[10px] text-emerald-200">Tap untuk checkout</p>
          </div>
        </div>
        <p class="text-base font-extrabold">{{ formatRp(cartTotal) }}</p>
      </div>
    </div>

    <!-- Checkout Drawer (mobile only) -->
    <div v-if="viewMode === 'mobile' && showCheckout" class="fixed inset-0 z-50">
      <div @click="showCheckout = false" class="absolute inset-0 bg-black/40 backdrop-blur-sm"></div>

      <div class="absolute bottom-0 left-0 right-0 bg-white rounded-t-3xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <!-- Handle -->
        <div class="flex justify-center pt-3 pb-1 cursor-pointer" @click="showCheckout = false">
          <div class="w-10 h-1 bg-gray-300 rounded-full"></div>
        </div>

        <!-- Drawer Header -->
        <div class="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h2 class="text-base font-bold text-gray-900">Detail Transaksi</h2>
            <p class="text-xs text-gray-400">{{ cartCount }} item · {{ formatRp(cartTotal) }}</p>
          </div>
          <button @click="showCheckout = false" class="p-2 bg-gray-100 rounded-xl"><X class="w-4 h-4 text-gray-500" /></button>
        </div>

        <div class="flex-1 overflow-y-auto px-4 py-3 space-y-4">
          <!-- Cart Items -->
          <div>
            <p class="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-2">Item Terpilih</p>
            <div class="space-y-2">
              <div v-for="item in cart" :key="item.key" class="bg-gray-50 rounded-xl p-3 border border-gray-100">
                <div class="flex items-start justify-between gap-2 mb-2">
                  <p class="font-bold text-gray-900 text-sm leading-tight flex-1">
                    {{ item.name }} <span class="text-xs text-[#006B3F] font-bold">({{ item.unit.toUpperCase() }})</span>
                  </p>
                  <button @click="removeItemFromCart(item.key)" class="w-6 h-6 bg-red-50 text-red-400 rounded-lg flex items-center justify-center shrink-0">
                    <X class="w-3 h-3" />
                  </button>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <!-- Price input -->
                  <div class="flex items-center gap-1">
                    <span class="text-[10px] text-gray-400">Rp</span>
                    <input type="number" :value="item.harga_jual" @input="updatePrice(item.key, Number($event.target.value))"
                      class="w-20 px-1.5 py-1 text-xs font-bold bg-white border border-gray-200 rounded-lg outline-none focus:ring-1 focus:ring-[#006B3F]/30" />
                  </div>
                  <!-- Qty controls -->
                  <div class="flex items-center gap-1">
                    <button @click="removeFromCart(item.id, item.unit)" class="w-7 h-7 bg-white border border-gray-200 rounded-lg flex items-center justify-center active:scale-90">
                      <Minus class="w-3.5 h-3.5" />
                    </button>
                    <input type="number" :value="item.qty" min="1" @change="updateQty(item.key, Number($event.target.value))"
                      class="w-9 text-center text-sm font-bold bg-white border border-gray-200 rounded-lg py-1 outline-none" />
                    <button @click="incrementCartItem(item)"
                      class="w-7 h-7 bg-white border border-gray-200 rounded-lg flex items-center justify-center active:scale-90">
                      <Plus class="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p class="text-sm font-bold text-[#006B3F] w-20 text-right">{{ formatRp(item.harga_jual * item.qty) }}</p>
                </div>
              </div>
            </div>
          </div>

          <!-- Buyer Info -->
          <div class="space-y-3">
            <p class="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Informasi Pembeli</p>

            <!-- Nama Toko -->
            <div class="relative">
              <input v-model="namaToko" type="text" required placeholder="Nama Toko *"
                @focus="showTokoDropdown = true" @blur="setTimeout(() => showTokoDropdown = false, 200)" autocomplete="off"
                class="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#006B3F] focus:bg-white" />
              <div v-if="showTokoDropdown && filteredTokoSuggestions.length > 0"
                class="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-xl max-h-40 overflow-y-auto">
                <div v-for="toko in filteredTokoSuggestions" :key="toko.nama" @mousedown.prevent="selectToko(toko)"
                  class="px-3 py-2.5 hover:bg-emerald-50 cursor-pointer border-b border-gray-50 last:border-0 flex items-center justify-between">
                  <div>
                    <p class="text-sm font-bold text-gray-900">{{ toko.nama }}</p>
                    <p class="text-[10px] text-gray-400">{{ toko.jenis_toko }}</p>
                  </div>
                  <span class="text-[10px] font-bold px-2 py-0.5 rounded-full"
                    :class="toko.piutang > 0 ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-600'">
                    {{ toko.piutang > 0 ? 'Hutang ' + formatRp(toko.piutang) : '✓ Lunas' }}
                  </span>
                </div>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <select v-model="jenisToko" class="px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#006B3F]">
                <option value="kelontong">Kelontong</option>
                <option value="grosiran">Grosiran</option>
              </select>
              <select v-model="pembayaran" class="px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#006B3F]">
                <option value="cash">Cash (Lunas)</option>
                <option value="tempo">Tempo (Kredit)</option>
              </select>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <input v-model="nomorWa" type="text" placeholder="No. WhatsApp"
                class="px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#006B3F]" />
              <input v-model="tanggalPengambilan" type="date" required
                class="px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#006B3F]" />
            </div>

            <!-- Alamat + GPS -->
            <div class="relative">
              <div class="flex items-center justify-between mb-1">
                <label class="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Alamat Toko</label>
                <button @click="getMyLocation" type="button" class="text-[10px] font-bold text-[#006B3F] flex items-center gap-1">
                  <Navigation class="w-2.5 h-2.5" /> Ambil GPS
                </button>
              </div>
              <div class="relative">
                <MapPin class="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <input v-model="alamat" type="text" placeholder="Alamat lengkap..."
                  class="w-full pl-9 pr-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#006B3F]" />
              </div>
              <p v-if="latitude" class="text-[9px] text-emerald-600 mt-1 flex items-center gap-1">
                <Navigation class="w-2.5 h-2.5" /> {{ latitude.toFixed(5) }}, {{ longitude.toFixed(5) }}
              </p>
            </div>

            <!-- Tempo: Uang Muka -->
            <div v-if="pembayaran === 'tempo'" class="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
              <p class="text-xs font-bold text-amber-800">Pembayaran Tempo</p>
              <div class="flex items-center gap-2">
                <span class="text-sm text-gray-500 shrink-0">Uang Muka</span>
                <div class="relative flex-1">
                  <span class="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">Rp</span>
                  <input v-model.number="uangMasuk" type="number" min="0" :max="cartTotal"
                    class="w-full pl-9 pr-3 py-2 border border-amber-300 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-amber-500 bg-white" />
                </div>
              </div>
              <div class="flex justify-between items-center px-3 py-2 bg-red-50 rounded-lg">
                <span class="text-xs font-bold text-red-700">SISA HUTANG</span>
                <span class="font-extrabold text-red-700">{{ formatRp(Math.max(0, cartTotal - uangMasuk)) }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="px-4 py-3 border-t border-gray-100 bg-gray-50 space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-sm text-gray-500 font-medium">Total ({{ cartCount }} item)</span>
            <span class="text-xl font-extrabold text-gray-900">{{ formatRp(cartTotal) }}</span>
          </div>
          <button @click="handleCheckout" :disabled="saving"
            class="w-full py-3.5 bg-[#006B3F] hover:bg-[#00522F] text-white font-bold rounded-2xl transition-all active:scale-[0.98] shadow-lg shadow-[#006B3F]/30 flex items-center justify-center gap-2 disabled:opacity-60">
            <Loader2 v-if="saving" class="w-4 h-4 animate-spin" />
            <CheckCircle v-else class="w-4 h-4" />
            {{ saving ? 'Menyimpan...' : 'Simpan Transaksi' }}
          </button>
        </div>
      </div>
    </div>
  </Layout>
</template>
