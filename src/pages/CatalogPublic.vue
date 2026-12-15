<script setup>
import { ref, onMounted, computed } from 'vue'
import { supabase } from '../lib/supabaseClient'
import { ShoppingCart, Plus, Minus, Send, Package, Search, X, ChevronUp, MapPin, Loader2 } from 'lucide-vue-next'

const products = ref([])
const sales = ref([])
const restocks = ref([])
const settings = ref({ store_name: 'My Grosir', whatsapp_number: '', wa_message_template: '' })
const loading = ref(true)
const searchQuery = ref('')
const cart = ref([])
const showCart = ref(false)
const showDetail = ref(false)
const selectedProduct = ref(null)
const customerName = ref('')
const customerAddress = ref('')
const activeCategory = ref('Semua')
const customerLocation = ref(null)
const gettingLocation = ref(false)

const fetchData = async () => {
  loading.value = true
  const [{ data: pData }, { data: sData }, { data: rData }, { data: stData }] = await Promise.all([
    supabase.from('products').select('*').eq('show_in_catalog', true).order('name', { ascending: true }),
    supabase.from('sales').select('product_id, quantity'),
    supabase.from('restocks').select('product_id, quantity'),
    supabase.from('store_settings').select('*').limit(1).single()
  ])
  if (pData) products.value = pData
  if (sData) sales.value = sData
  if (rData) restocks.value = rData
  if (stData) settings.value = stData
  loading.value = false
}

onMounted(() => fetchData())

const getRemainingStock = (productId, initial) => {
  const sold = sales.value.filter(s => s.product_id === productId).reduce((acc, curr) => acc + curr.quantity, 0)
  const restocked = restocks.value.filter(r => r.product_id === productId).reduce((acc, curr) => acc + curr.quantity, 0)
  return initial - sold + restocked
}

const filteredProducts = computed(() => {
  return products.value.filter(p => {
    const remaining = getRemainingStock(p.id, p.initial_stock)
    const matchSearch = !searchQuery.value || p.name.toLowerCase().includes(searchQuery.value.toLowerCase())
    return matchSearch && remaining > 0
  })
})

const formatRp = (val) => 'Rp ' + (val || 0).toLocaleString('id-ID')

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
    .reduce((acc, c) => acc + (c.qty * c.pcsFactor), 0)
}

const getProductCartSummaryText = (product) => {
  const items = cart.value.filter(c => c.id === product.id)
  if (items.length === 0) return ''
  return items.map(c => `${c.qty} ${c.unit.toUpperCase()}`).join(', ')
}

// ======= CART ACTIONS =======
const addToCart = (product) => {
  const unit = getSelectedUnit(product.id)
  const key = `${product.id}_${unit}`
  const existing = cart.value.find(c => c.key === key)
  
  const currentCartPcs = getProductCartTotalPcs(product.id)
  const factor = getUnitPcsFactor(product, unit)
  const remaining = getRemainingStock(product.id, product.initial_stock)
  
  if (currentCartPcs + factor <= remaining) {
    if (existing) {
      existing.qty++
    } else {
      const price = getProductUnitPrice(product, unit)
      cart.value.push({
        key,
        id: product.id,
        name: product.name,
        unit,
        price,
        qty: 1,
        pcsFactor: factor
      })
    }
  } else {
    alert(`Stok tidak mencukupi untuk menambah item ini! Tersisa: ${remaining} Pcs, di keranjang: ${currentCartPcs} Pcs`)
  }
}

const removeFromCart = (productId, unit) => {
  const key = `${productId}_${unit}`
  const idx = cart.value.findIndex(c => c.key === key)
  if (idx !== -1) {
    if (cart.value[idx].qty > 1) cart.value[idx].qty--
    else cart.value.splice(idx, 1)
  }
}

const removeItemFromCart = (key) => {
  cart.value = cart.value.filter(c => c.key !== key)
}

const getCartItemQty = (productId, unit) => {
  const item = cart.value.find(c => c.id === productId && c.unit === unit)
  return item ? item.qty : 0
}

const incrementCartItem = (item) => {
  const product = products.value.find(p => p.id === item.id)
  if (!product) return
  
  const prevUnit = getSelectedUnit(product.id)
  setSelectedUnit(product.id, item.unit)
  addToCart(product)
  setSelectedUnit(product.id, prevUnit)
}

const cartTotal = computed(() => cart.value.reduce((acc, c) => acc + (c.price * c.qty), 0))
const cartCount = computed(() => cart.value.reduce((acc, c) => acc + c.qty, 0))

// GPS Location
const getMyLocation = () => {
  if (!navigator.geolocation) {
    alert('GPS tidak didukung di browser ini')
    return
  }
  gettingLocation.value = true
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      customerLocation.value = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude
      }
      gettingLocation.value = false
    },
    (err) => {
      alert('Gagal mendapatkan lokasi. Pastikan izin GPS aktif.')
      gettingLocation.value = false
    },
    { enableHighAccuracy: true, timeout: 10000 }
  )
}

const clearLocation = () => {
  customerLocation.value = null
}

// WhatsApp order + Save to DB
const submitting = ref(false)

const sendWhatsAppOrder = async () => {
  if (!settings.value.whatsapp_number) {
    alert('Nomor WhatsApp toko belum diatur!')
    return
  }
  if (cart.value.length === 0) {
    alert('Keranjang masih kosong!')
    return
  }

  submitting.value = true

  // Save order to database
  const orderData = {
    customer_name: customerName.value || 'Pelanggan',
    customer_phone: '',
    items: cart.value.map(c => ({
      product_id: c.id,
      name: `${c.name} (${c.unit.toUpperCase()})`,
      price: c.price,
      qty: c.qty,
      unit: c.unit,
      pcs_factor: c.pcsFactor
    })),
    total_amount: cartTotal.value,
    status: 'pending',
    notes: customerAddress.value || ''
  }

  const { error } = await supabase.from('orders').insert([orderData])
  if (error) {
    console.error('Gagal simpan pesanan:', error)
  }

  submitting.value = false

  // Build WA message
  let productList = cart.value.map((c, i) => `${i + 1}. ${c.name} (${c.unit.toUpperCase()}) x${c.qty} = ${formatRp(c.price * c.qty)}`).join('\n')

  let template = settings.value.wa_message_template || 'Halo, saya ingin memesan:\n\n{products}\n\nTotal: {total}\n\nTerima kasih!'
  template = template.replace(/\\n/g, '\n')
  let message = template
    .replace('{products}', productList)
    .replace('{total}', formatRp(cartTotal.value))
    .replace('{customer_name}', customerName.value || 'Pelanggan')
    .replace('{customer_address}', customerAddress.value || '-')

  if (customerLocation.value) {
    message += `\n\n📍 Lokasi saya:\nhttps://www.google.com/maps?q=${customerLocation.value.lat},${customerLocation.value.lng}`
  }

  let waNumber = settings.value.whatsapp_number.replace(/[^0-9]/g, '')
  if (waNumber.startsWith('0')) waNumber = '62' + waNumber.substring(1)
  if (!waNumber.startsWith('62')) waNumber = '62' + waNumber

  const url = `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`
  window.open(url, '_blank')

  // Clear cart after order
  cart.value = []
  showCart.value = false
  customerName.value = ''
  customerAddress.value = ''
}

// Product emoji based on name keywords
const getProductEmoji = (name) => {
  const n = name.toLowerCase()
  if (n.includes('mie') || n.includes('indomie')) return '🍜'
  if (n.includes('gula')) return '🍬'
  if (n.includes('kopi')) return '☕'
  if (n.includes('teh')) return '🍵'
  if (n.includes('minyak')) return '🫗'
  if (n.includes('beras')) return '🍚'
  if (n.includes('sabun')) return '🧴'
  if (n.includes('rokok')) return '🚬'
  if (n.includes('susu')) return '🥛'
  if (n.includes('air')) return '💧'
  if (n.includes('roti')) return '🍞'
  if (n.includes('telur')) return '🥚'
  if (n.includes('snack') || n.includes('keripik')) return '🍿'
  if (n.includes('bumbu') || n.includes('masako') || n.includes('royco')) return '🧂'
  if (n.includes('sambal')) return '🌶️'
  if (n.includes('coklat') || n.includes('cokelat')) return '🍫'
  if (n.includes('permen')) return '🍭'
  if (n.includes('tissue') || n.includes('tisu')) return '🧻'
  return '📦'
}

// Background colors for cards
const cardBgColors = [
  'bg-[#006B3F]/5', 'bg-[#006B3F]/8', 'bg-[#006B3F]/4', 'bg-[#FFC107]/10',
  'bg-[#006B3F]/6', 'bg-[#FFC107]/8'
]
const getCardBg = (index) => cardBgColors[index % cardBgColors.length]
const openDetail = (product) => {
  selectedProduct.value = product
  showDetail.value = true
}
const closeDetail = () => {
  showDetail.value = false
}
</script>

<template>
  <div class="min-h-screen bg-gray-50">
    <!-- Header -->
    <div class="sticky top-0 z-40 bg-[#006B3F] rounded-b-3xl shadow-lg shadow-[#006B3F]/30">
      <div class="max-w-lg mx-auto px-5 pt-4 pb-5">
        <!-- Top Row -->
        <div class="flex items-center justify-between mb-4">
          <div class="flex items-center gap-3">
            <div>
              <h1 class="text-[#FFC107] font-extrabold text-lg leading-tight">GNZ Grosiran</h1>
              <p class="text-emerald-200 text-[10px] font-medium tracking-wider uppercase">Katalog Online</p>
            </div>
          </div>
          <button 
            @click="showCart = true"
            class="relative p-2.5 bg-white/20 hover:bg-white/30 text-white rounded-2xl transition-all backdrop-blur-sm active:scale-95"
          >
            <ShoppingCart class="w-5 h-5" />
            <span 
              v-if="cartCount > 0"
              class="absolute -top-1.5 -right-1.5 w-5 h-5 bg-[#FFC107] text-[#006B3F] text-[10px] font-bold rounded-full flex items-center justify-center shadow-md"
            >
              {{ cartCount }}
            </span>
          </button>
        </div>

        <!-- Search Bar -->
        <div class="relative">
          <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <Search class="h-4 w-4 text-white/50" />
          </div>
          <input 
            v-model="searchQuery"
            type="text"
            placeholder="Cari produk..."
            class="w-full pl-11 pr-4 py-3 bg-white/15 backdrop-blur-sm border border-white/20 rounded-2xl text-white placeholder-emerald-200 text-sm outline-none focus:bg-white/25 focus:border-white/40 transition-all"
          >
        </div>
      </div>
    </div>

    <!-- Content -->
    <div class="max-w-lg mx-auto px-4 py-5 pb-32">
      <!-- Loading Skeleton -->
      <div v-if="loading" class="grid grid-cols-2 gap-3">
        <div v-for="i in 6" :key="i" class="bg-white rounded-2xl p-4 animate-pulse">
          <div class="w-full aspect-square bg-gray-200 rounded-xl mb-3"></div>
          <div class="h-3 bg-gray-200 rounded w-3/4 mb-2"></div>
          <div class="h-3 bg-gray-200 rounded w-1/2"></div>
        </div>
      </div>

      <!-- Empty State -->
      <div v-else-if="filteredProducts.length === 0" class="text-center py-20">
        <div class="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Package class="w-10 h-10 text-emerald-400" />
        </div>
        <p class="text-gray-600 font-semibold">Produk tidak ditemukan</p>
        <p class="text-gray-400 text-sm mt-1">Coba kata kunci lain</p>
      </div>

      <!-- Product Grid 2 Columns -->
      <div v-else>
        <p class="text-xs text-gray-400 font-semibold uppercase tracking-wider mb-3">{{ filteredProducts.length }} produk tersedia</p>
        
        <div class="grid grid-cols-2 gap-3">
          <div 
            v-for="(product, index) in filteredProducts" 
            :key="product.id"
            class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition-all duration-300 group"
          >
            <!-- Product Image/Emoji Area (clickable for detail) -->
            <div 
              class="w-full aspect-square flex items-center justify-center relative overflow-hidden cursor-pointer"
              :class="getCardBg(index)"
              @click="openDetail(product)"
            >
              <!-- Actual Image -->
              <img 
                v-if="product.image_url" 
                :src="product.image_url" 
                :alt="product.name"
                class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
              />
              <!-- Fallback Emoji -->
              <span v-else class="text-5xl group-hover:scale-110 transition-transform duration-300">{{ getProductEmoji(product.name) }}</span>

              <!-- Cart Qty Badge -->
              <div v-if="getProductCartTotalPcs(product.id) > 0" class="absolute top-2 right-2 max-w-[85%] truncate">
                <span class="text-[8px] px-1.5 py-0.5 rounded-md font-extrabold bg-red-500 text-white shadow-sm block truncate">
                  {{ getProductCartSummaryText(product) }}
                </span>
              </div>
            </div>

            <!-- Product Info -->
            <div class="p-3 space-y-2">
              <h3 class="font-semibold text-gray-800 text-xs leading-tight truncate cursor-pointer" @click="openDetail(product)">{{ product.name }}</h3>
              
              <!-- Prices List at a glance -->
              <div class="space-y-0.5 text-[9px] text-gray-500 pt-1">
                <div class="flex justify-between items-center" :class="getSelectedUnit(product.id) === 'pcs' ? 'text-[#006B3F] font-bold' : ''">
                  <span>Ecer (Pcs)</span>
                  <span>{{ formatRp(getProductUnitPrice(product, 'pcs')) }}</span>
                </div>
                <div class="flex justify-between items-center" :class="getSelectedUnit(product.id) === 'pack' ? 'text-[#006B3F] font-bold' : ''">
                  <span>Pack ({{ product.items_per_pack || 12 }} Pcs)</span>
                  <span>{{ formatRp(getProductUnitPrice(product, 'pack')) }}</span>
                </div>
                <div class="flex justify-between items-center" :class="getSelectedUnit(product.id) === 'dus' ? 'text-[#006B3F] font-bold' : ''">
                  <span>Dus ({{ product.items_per_dus || 10 }} Pck)</span>
                  <span>{{ formatRp(getProductUnitPrice(product, 'dus')) }}</span>
                </div>
              </div>

              <div class="flex bg-gray-50 p-0.5 rounded-lg border border-gray-200/50 text-[10px] select-none">
                <button 
                  @click.stop="setSelectedUnit(product.id, 'pcs')"
                  :class="getSelectedUnit(product.id) === 'pcs' ? 'bg-[#006B3F] text-white font-bold shadow-sm' : 'text-gray-400'"
                  class="flex-1 py-1 rounded-md transition-all text-center"
                >
                  Ecer
                </button>
                <button 
                  @click.stop="setSelectedUnit(product.id, 'pack')"
                  :class="getSelectedUnit(product.id) === 'pack' ? 'bg-[#006B3F] text-white font-bold shadow-sm' : 'text-gray-400'"
                  class="flex-1 py-1 rounded-md transition-all text-center"
                >
                  Pack
                </button>
                <button 
                  @click.stop="setSelectedUnit(product.id, 'dus')"
                  :class="getSelectedUnit(product.id) === 'dus' ? 'bg-[#006B3F] text-white font-bold shadow-sm' : 'text-gray-400'"
                  class="flex-1 py-1 rounded-md transition-all text-center"
                >
                  Dus
                </button>
              </div>

              <div class="flex items-end justify-between gap-1 pt-1">
                <div class="min-w-0">
                  <span class="text-[8px] text-gray-400">Pilihan Aktif:</span>
                  <p class="text-xs font-bold text-[#006B3F] truncate">{{ formatRp(getProductUnitPrice(product, getSelectedUnit(product.id))) }}</p>
                </div>
                
                <!-- Add/Remove Buttons -->
                <div v-if="getCartItemQty(product.id, getSelectedUnit(product.id)) === 0" class="shrink-0">
                  <button 
                    @click="addToCart(product)"
                    class="w-7 h-7 bg-[#006B3F] hover:bg-[#00522F] text-white rounded-lg flex items-center justify-center transition-all active:scale-90 shadow-sm"
                  >
                    <Plus class="w-3.5 h-3.5" />
                  </button>
                </div>
                <div v-else class="flex items-center gap-1 shrink-0">
                  <button 
                    @click="removeFromCart(product.id, getSelectedUnit(product.id))"
                    class="w-6 h-6 bg-red-100 hover:bg-red-200 text-red-600 rounded-md flex items-center justify-center transition-all active:scale-90"
                  >
                    <Minus class="w-3 h-3" />
                  </button>
                  <span class="w-4 text-center text-xs font-bold text-gray-800">{{ getCartItemQty(product.id, getSelectedUnit(product.id)) }}</span>
                  <button 
                    @click="addToCart(product)"
                    class="w-6 h-6 bg-[#006B3F] hover:bg-[#00522F] text-white rounded-md flex items-center justify-center transition-all active:scale-90"
                  >
                    <Plus class="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Floating Cart Summary Bar -->
    <div 
      v-if="cartCount > 0 && !showCart"
      @click="showCart = true"
      class="fixed bottom-6 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-lg bg-[#006B3F] text-white rounded-2xl px-5 py-4 shadow-2xl shadow-[#006B3F]/40 z-40 cursor-pointer active:scale-[0.98] transition-transform"
    >
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm">
            <ShoppingCart class="w-5 h-5" />
          </div>
          <div>
            <p class="text-sm font-bold">{{ cartCount }} item</p>
            <p class="text-[11px] text-emerald-200">Tap untuk lihat keranjang</p>
          </div>
        </div>
        <div class="text-right">
          <p class="text-lg font-extrabold">{{ formatRp(cartTotal) }}</p>
        </div>
      </div>
    </div>

    <!-- Cart Drawer (Bottom Sheet) -->
    <div v-if="showCart" class="fixed inset-0 z-50">
      <div @click="showCart = false" class="absolute inset-0 bg-black/40 backdrop-blur-sm"></div>
      
      <div class="absolute bottom-0 left-0 right-0 bg-white rounded-t-3xl shadow-2xl max-h-[85vh] flex flex-col overflow-hidden animate-slide-up">
        <div class="flex justify-center pt-3 pb-1">
          <div class="w-10 h-1 bg-gray-300 rounded-full"></div>
        </div>

        <div class="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 bg-[#006B3F]/10 rounded-xl flex items-center justify-center">
              <ShoppingCart class="w-5 h-5 text-[#006B3F]" />
            </div>
            <div>
              <h2 class="text-lg font-bold text-gray-900">Keranjang</h2>
              <p class="text-xs text-gray-400">{{ cartCount }} item</p>
            </div>
          </div>
          <button @click="showCart = false" class="p-2 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors">
            <X class="w-5 h-5 text-gray-500" />
          </button>
        </div>

        <div class="flex-1 overflow-y-auto px-5 py-3 space-y-3">
          <div v-if="cart.length === 0" class="text-center py-12">
            <ShoppingCart class="w-12 h-12 mx-auto text-gray-300 mb-3" />
            <p class="text-gray-500 font-medium">Keranjang kosong</p>
          </div>

          <div v-for="item in cart" :key="item.key" class="bg-gray-50 rounded-xl p-3 flex items-center gap-3">
            <div class="flex-1 min-w-0">
              <p class="font-semibold text-gray-900 text-sm truncate">{{ item.name }}</p>
              <p class="text-xs text-gray-400 font-medium text-[#006B3F] mt-0.5">{{ item.unit.toUpperCase() }} · {{ formatRp(item.price) }}</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button @click="removeFromCart(item.id, item.unit)" class="w-7 h-7 bg-red-100 text-red-600 rounded-lg flex items-center justify-center active:scale-90">
                <Minus class="w-3.5 h-3.5" />
              </button>
              <span class="w-6 text-center text-sm font-bold">{{ item.qty }}</span>
              <button @click="incrementCartItem(item)" class="w-7 h-7 bg-[#006B3F]/10 text-[#006B3F] rounded-lg flex items-center justify-center active:scale-90">
                <Plus class="w-3.5 h-3.5" />
              </button>
              <button @click="removeItemFromCart(item.key)" class="w-7 h-7 bg-gray-200 text-gray-500 rounded-lg flex items-center justify-center ml-1 active:scale-90">
                <X class="w-3.5 h-3.5" />
              </button>
            </div>
            <p class="text-sm font-bold text-gray-900 shrink-0 w-20 text-right">{{ formatRp(item.price * item.qty) }}</p>
          </div>

          <!-- Customer Info -->
          <div v-if="cart.length > 0" class="space-y-3 pt-3 border-t border-gray-200">
            <p class="text-xs text-gray-400 font-semibold uppercase tracking-wider">Info Pemesan (Opsional)</p>
            <input v-model="customerName" type="text" placeholder="Nama Anda / Nama Toko"
              class="w-full px-4 py-2.5 bg-gray-100 border-0 rounded-xl focus:ring-2 focus:ring-[#006B3F] focus:bg-white text-sm outline-none transition-all">
            <input v-model="customerAddress" type="text" placeholder="Alamat pengiriman"
              class="w-full px-4 py-2.5 bg-gray-100 border-0 rounded-xl focus:ring-2 focus:ring-[#006B3F] focus:bg-white text-sm outline-none transition-all">
            
            <!-- Location Button -->
            <div v-if="!customerLocation" class="flex">
              <button 
                @click="getMyLocation"
                :disabled="gettingLocation"
                class="flex items-center gap-2 px-4 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-xl transition-all text-sm font-medium disabled:opacity-60 active:scale-95 border border-blue-100"
              >
                <Loader2 v-if="gettingLocation" class="w-4 h-4 animate-spin" />
                <MapPin v-else class="w-4 h-4" />
                {{ gettingLocation ? 'Mencari lokasi...' : '📍 Kirim Lokasi Saya' }}
              </button>
            </div>
            <div class="flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5" v-else>
              <MapPin class="w-4 h-4 text-emerald-600 shrink-0" />
              <div class="flex-1 min-w-0">
                <p class="text-xs font-semibold text-[#006B3F]">Lokasi berhasil ditandai ✓</p>
                <p class="text-[10px] text-[#006B3F]/70 truncate">{{ customerLocation.lat.toFixed(5) }}, {{ customerLocation.lng.toFixed(5) }}</p>
              </div>
              <button @click="clearLocation" class="p-1 bg-[#006B3F]/20 hover:bg-[#006B3F]/30 rounded-lg transition-colors shrink-0">
                <X class="w-3.5 h-3.5 text-emerald-700" />
              </button>
            </div>
          </div>
        </div>

        <div v-if="cart.length > 0" class="px-5 py-4 border-t border-gray-100 bg-gray-50/80 space-y-3">
          <div class="flex items-center justify-between">
            <span class="text-sm text-gray-500 font-medium">Total Pesanan</span>
            <span class="text-xl font-extrabold text-gray-900">{{ formatRp(cartTotal) }}</span>
          </div>
          <button 
            @click="sendWhatsAppOrder"
            class="w-full py-3.5 bg-[#006B3F] hover:bg-[#00522F] text-white font-bold rounded-2xl transition-all active:scale-[0.98] shadow-lg shadow-[#006B3F]/30 flex items-center justify-center gap-2 text-sm"
          >
            <Send class="w-4 h-4" />
            Pesan via WhatsApp
          </button>
        </div>
      </div>
    </div>

    <!-- Product Detail Modal -->
    <div v-if="showDetail && selectedProduct" class="fixed inset-0 z-50">
      <div @click="closeDetail" class="absolute inset-0 bg-black/50 backdrop-blur-sm"></div>
      
      <div class="absolute bottom-0 left-0 right-0 bg-white rounded-t-3xl shadow-2xl overflow-hidden animate-slide-up max-h-[92vh] flex flex-col">
        <!-- Handle -->
        <div class="flex justify-center pt-3 pb-1 shrink-0" @click="closeDetail">
          <div class="w-10 h-1.5 bg-gray-300 rounded-full cursor-pointer"></div>
        </div>

        <!-- Product Image -->
        <div class="w-full h-56 bg-gray-50 flex items-center justify-center overflow-hidden shrink-0">
          <img 
            v-if="selectedProduct.image_url" 
            :src="selectedProduct.image_url" 
            :alt="selectedProduct.name"
            class="w-full h-full object-contain p-4"
          />
          <span v-else class="text-8xl">{{ getProductEmoji(selectedProduct.name) }}</span>
        </div>

        <!-- Info -->
        <div class="px-5 py-4 space-y-4 overflow-y-auto flex-1 pb-10">
          <!-- Name & Category -->
          <div>
            <div class="flex items-center gap-2 mb-1">
              <span class="text-[10px] font-bold uppercase tracking-wider text-white bg-[#006B3F] px-2 py-0.5 rounded-full">{{ selectedProduct.category || 'Umum' }}</span>
            </div>
            <h2 class="text-lg font-bold text-gray-900 leading-tight">{{ selectedProduct.name }}</h2>
          </div>

          <!-- Unit Selector -->
          <div class="flex bg-gray-100 p-0.5 rounded-xl border border-gray-200/50 text-xs select-none">
            <button 
              @click="setSelectedUnit(selectedProduct.id, 'pcs')"
              :class="getSelectedUnit(selectedProduct.id) === 'pcs' ? 'bg-[#006B3F] text-white font-bold shadow-sm' : 'text-gray-500 hover:text-gray-800'"
              class="flex-1 py-1.5 rounded-lg transition-all text-center"
            >
              Ecer (Pcs)
            </button>
            <button 
              @click="setSelectedUnit(selectedProduct.id, 'pack')"
              :class="getSelectedUnit(selectedProduct.id) === 'pack' ? 'bg-[#006B3F] text-white font-bold shadow-sm' : 'text-gray-500 hover:text-gray-800'"
              class="flex-1 py-1.5 rounded-lg transition-all text-center"
            >
              Grosir (Pack)
            </button>
            <button 
              @click="setSelectedUnit(selectedProduct.id, 'dus')"
              :class="getSelectedUnit(selectedProduct.id) === 'dus' ? 'bg-[#006B3F] text-white font-bold shadow-sm' : 'text-gray-500 hover:text-gray-800'"
              class="flex-1 py-1.5 rounded-lg transition-all text-center"
            >
              Grosir (Dus)
            </button>
          </div>

          <!-- All Prices List -->
          <div class="bg-gray-50 rounded-2xl p-4 border border-gray-250 space-y-2">
            <p class="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Daftar Harga Grosir / Ecer</p>
            <div class="space-y-1.5 text-xs text-gray-600">
              <div class="flex justify-between items-center py-1 px-2.5 rounded-xl transition-all" :class="getSelectedUnit(selectedProduct.id) === 'pcs' ? 'text-[#006B3F] font-bold bg-[#006B3F]/10 border border-[#006B3F]/20' : 'border border-transparent'">
                <span>Eceran (1 Pcs)</span>
                <span>{{ formatRp(getProductUnitPrice(selectedProduct, 'pcs')) }}</span>
              </div>
              <div class="flex justify-between items-center py-1 px-2.5 rounded-xl transition-all" :class="getSelectedUnit(selectedProduct.id) === 'pack' ? 'text-[#006B3F] font-bold bg-[#006B3F]/10 border border-[#006B3F]/20' : 'border border-transparent'">
                <span>Grosir Pack (isi {{ selectedProduct.items_per_pack || 12 }} Pcs)</span>
                <span>{{ formatRp(getProductUnitPrice(selectedProduct, 'pack')) }}</span>
              </div>
              <div class="flex justify-between items-center py-1 px-2.5 rounded-xl transition-all" :class="getSelectedUnit(selectedProduct.id) === 'dus' ? 'text-[#006B3F] font-bold bg-[#006B3F]/10 border border-[#006B3F]/20' : 'border border-transparent'">
                <span>Grosir Dus (isi {{ selectedProduct.items_per_dus || 10 }} Pack)</span>
                <span>{{ formatRp(getProductUnitPrice(selectedProduct, 'dus')) }}</span>
              </div>
            </div>
          </div>

          <!-- Price -->
          <div class="flex items-center justify-between bg-gray-50 rounded-2xl px-4 py-3 border border-gray-100">
            <div>
              <span class="text-xs text-gray-500 font-semibold uppercase">Pilihan Aktif ({{ getSelectedUnit(selectedProduct.id).toUpperCase() }})</span>
              <p class="text-[10px] text-gray-400 mt-0.5" v-if="getSelectedUnit(selectedProduct.id) !== 'pcs'">
                Isi {{ getSelectedUnit(selectedProduct.id) === 'pack' ? `${selectedProduct.items_per_pack || 12} Pcs` : `${selectedProduct.items_per_dus || 10} Pack` }}
              </p>
            </div>
            <span class="text-2xl font-black text-[#006B3F]">{{ formatRp(getProductUnitPrice(selectedProduct, getSelectedUnit(selectedProduct.id))) }}</span>
          </div>

          <!-- Cart controls -->
          <div v-if="getCartItemQty(selectedProduct.id, getSelectedUnit(selectedProduct.id)) === 0">
            <button 
              @click="addToCart(selectedProduct); closeDetail()"
              class="w-full py-4 bg-[#006B3F] hover:bg-[#00522F] text-white font-bold rounded-2xl transition-all active:scale-[0.98] shadow-lg shadow-[#006B3F]/30 flex items-center justify-center gap-2"
            >
              <Plus class="w-5 h-5" />
              Tambah ke Keranjang
            </button>
          </div>
          <div v-else class="flex items-center gap-3">
            <button 
              @click="removeFromCart(selectedProduct.id, getSelectedUnit(selectedProduct.id))"
              class="w-12 h-12 bg-red-100 hover:bg-red-200 text-red-600 rounded-xl flex items-center justify-center active:scale-90 transition-all"
            >
              <Minus class="w-5 h-5" />
            </button>
            <div class="flex-1 text-center">
              <p class="text-2xl font-black text-gray-900">{{ getCartItemQty(selectedProduct.id, getSelectedUnit(selectedProduct.id)) }}</p>
              <p class="text-[10px] text-gray-400 font-medium">di keranjang ({{ getSelectedUnit(selectedProduct.id).toUpperCase() }})</p>
            </div>
            <button 
              @click="addToCart(selectedProduct)"
              class="w-12 h-12 bg-[#006B3F] hover:bg-[#00522F] text-white rounded-xl flex items-center justify-center active:scale-90 transition-all"
            >
              <Plus class="w-5 h-5" />
            </button>
          </div>

          <!-- Total in cart -->
          <p v-if="getCartItemQty(selectedProduct.id, getSelectedUnit(selectedProduct.id)) > 0" class="text-center text-sm text-gray-500">
            Subtotal Unit: <span class="font-bold text-[#006B3F]">{{ formatRp(getProductUnitPrice(selectedProduct, getSelectedUnit(selectedProduct.id)) * getCartItemQty(selectedProduct.id, getSelectedUnit(selectedProduct.id))) }}</span>
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
@keyframes slide-up {
  from { transform: translateY(100%); }
  to { transform: translateY(0); }
}
.animate-slide-up {
  animation: slide-up 0.3s ease-out;
}
</style>
