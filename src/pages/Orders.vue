<script setup>
import { ref, onMounted, computed } from 'vue'
import Layout from '../components/Layout.vue'
import { supabase } from '../lib/supabaseClient'
import { format } from 'date-fns'
import { id as localeId } from 'date-fns/locale'
import { ClipboardList, CheckCircle, XCircle, Clock, Package, Loader2, ChevronDown, ChevronUp } from 'lucide-vue-next'

const orders = ref([])
const products = ref([])
const salesData = ref([])
const restocksData = ref([])
const loading = ref(true)
const processingId = ref(null)
const filterStatus = ref('pending')
const expandedId = ref(null)

// Payment form per order
const paymentForms = ref({})

const fetchData = async () => {
  loading.value = true
  const [{ data: oData }, { data: pData }, { data: sData }, { data: rData }] = await Promise.all([
    supabase.from('orders').select('*').order('created_at', { ascending: false }),
    supabase.from('products').select('*'),
    supabase.from('sales').select('product_id, quantity'),
    supabase.from('restocks').select('product_id, quantity')
  ])
  if (oData) orders.value = oData
  if (pData) products.value = pData
  if (sData) salesData.value = sData
  if (rData) restocksData.value = rData
  loading.value = false
}

onMounted(() => fetchData())

const filteredOrders = computed(() => {
  if (!filterStatus.value) return orders.value
  return orders.value.filter(o => o.status === filterStatus.value)
})

const pendingCount = computed(() => orders.value.filter(o => o.status === 'pending').length)
const completedCount = computed(() => orders.value.filter(o => o.status === 'completed').length)

const formatRp = (val) => 'Rp ' + (val || 0).toLocaleString('id-ID')
const formatDate = (d) => format(new Date(d), 'dd MMM yyyy, HH:mm', { locale: localeId })

const toggleExpand = (id) => {
  expandedId.value = expandedId.value === id ? null : id
  // Init payment form for this order
  if (!paymentForms.value[id]) {
    paymentForms.value[id] = {
      namaToko: '',
      jenisToko: 'kelontong',
      pembayaran: 'cash',
      nomorWa: '',
      uangMasuk: 0
    }
  }
}

const getRemainingStock = (productId) => {
  const product = products.value.find(p => p.id === productId)
  if (!product) return 0
  const sold = salesData.value.filter(s => s.product_id === productId).reduce((a, c) => a + c.quantity, 0)
  const restocked = restocksData.value.filter(r => r.product_id === productId).reduce((a, r) => a + r.quantity, 0)
  return product.initial_stock - sold + restocked
}

// Complete order → create sales records
const completeOrder = async (order) => {
  const form = paymentForms.value[order.id]
  if (!form || !form.namaToko) {
    alert('Nama toko harus diisi!')
    return
  }

  processingId.value = order.id

  // Check stock availability
  const items = order.items || []
  for (const item of items) {
    const remaining = getRemainingStock(item.product_id)
    const requiredPcs = item.qty * (item.pcs_factor || 1)
    if (remaining < requiredPcs) {
      alert(`Stok ${item.name} tidak cukup! Tersisa: ${remaining} Pcs, dibutuhkan: ${requiredPcs} Pcs`)
      processingId.value = null
      return
    }
  }

  // Generate invoice
  const now = new Date()
  const d = now.toISOString().slice(0, 10).replace(/-/g, '')
  const r = Math.random().toString(36).substring(2, 6).toUpperCase()
  const invoiceNumber = `INV-${d}-${r}`

  // Create sales records for each item
  const totalHarga = order.total_amount || 0
  const salesRows = items.map(item => {
    const itemTotal = item.price * item.qty
    const itemUangMasuk = form.pembayaran === 'cash'
      ? itemTotal
      : totalHarga > 0 ? Math.round((itemTotal / totalHarga) * form.uangMasuk) : 0

    const product = products.value.find(p => p.id === item.product_id)
    const factor = item.pcs_factor || 1
    return {
      product_id: item.product_id,
      quantity: item.qty * factor,
      nama_toko: form.namaToko,
      jenis_toko: form.jenisToko,
      pembayaran: form.pembayaran,
      tanggal_pengambilan: new Date().toISOString().split('T')[0],
      nomor_wa: form.nomorWa,
      harga_beli: product?.harga_beli || 0,
      harga_jual: item.price / factor,
      uang_masuk: itemUangMasuk,
      invoice_number: invoiceNumber
    }
  })


  const { error: salesError } = await supabase.from('sales').insert(salesRows)
  if (salesError) {
    alert('Gagal mencatat penjualan: ' + salesError.message)
    processingId.value = null
    return
  }

  // Update order status
  await supabase.from('orders').update({ 
    status: 'completed', 
    completed_at: new Date().toISOString() 
  }).eq('id', order.id)

  processingId.value = null
  expandedId.value = null
  fetchData()
}

// Cancel order
const cancelOrder = async (orderId) => {
  if (!confirm('Yakin ingin membatalkan pesanan ini?')) return
  processingId.value = orderId
  await supabase.from('orders').update({ status: 'cancelled' }).eq('id', orderId)
  processingId.value = null
  fetchData()
}
</script>

<template>
  <Layout>
    <div class="space-y-6">
      <!-- Header -->
      <div>
        <h1 class="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <ClipboardList class="w-7 h-7 text-[#006B3F]" />
          Pesanan Masuk
        </h1>
        <p class="text-gray-500 mt-1">Kelola pesanan dari katalog online</p>
      </div>

      <!-- Stats -->
      <div class="grid grid-cols-2 gap-4">
        <div class="bg-amber-50 rounded-2xl p-4 border border-amber-100">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center">
              <Clock class="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <p class="text-xs text-amber-600 font-medium">Menunggu</p>
              <p class="text-2xl font-bold text-amber-700">{{ pendingCount }}</p>
            </div>
          </div>
        </div>
        <div class="bg-emerald-50 rounded-2xl p-4 border border-emerald-100">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center">
              <CheckCircle class="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <p class="text-xs text-emerald-600 font-medium">Selesai</p>
              <p class="text-2xl font-bold text-emerald-700">{{ completedCount }}</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Filter Tabs -->
      <div class="flex gap-2 bg-white p-1.5 rounded-xl border border-gray-200">
        <button 
          v-for="tab in [
            { value: 'pending', label: 'Menunggu', icon: Clock },
            { value: 'completed', label: 'Selesai', icon: CheckCircle },
            { value: '', label: 'Semua', icon: ClipboardList }
          ]"
          :key="tab.value"
          @click="filterStatus = tab.value"
          class="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-sm font-medium transition-all"
          :class="filterStatus === tab.value 
            ? 'bg-[#006B3F] text-white shadow-sm' 
            : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'"
        >
          <component :is="tab.icon" class="w-4 h-4" />
          {{ tab.label }}
        </button>
      </div>

      <!-- Loading -->
      <div v-if="loading" class="py-16 text-center text-gray-400 animate-pulse">
        Memuat pesanan...
      </div>

      <!-- Empty -->
      <div v-else-if="filteredOrders.length === 0" class="py-16 text-center">
        <ClipboardList class="w-12 h-12 text-gray-300 mx-auto mb-3" />
        <p class="text-gray-400">Tidak ada pesanan {{ filterStatus === 'pending' ? 'menunggu' : '' }}</p>
      </div>

      <!-- Orders List -->
      <div v-else class="space-y-3">
        <div 
          v-for="order in filteredOrders" 
          :key="order.id"
          class="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden transition-all"
          :class="expandedId === order.id ? 'ring-2 ring-[#006B3F]/20' : ''"
        >
          <!-- Order Header -->
          <div 
            @click="toggleExpand(order.id)"
            class="flex items-center justify-between px-5 py-4 cursor-pointer hover:bg-gray-50 transition-colors"
          >
            <div class="flex items-center gap-3 flex-1 min-w-0">
              <div class="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
                :class="order.status === 'pending' ? 'bg-amber-100 text-amber-700' : 
                         order.status === 'completed' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'"
              >
                {{ (order.customer_name || 'P').charAt(0).toUpperCase() }}
              </div>
              <div class="min-w-0">
                <p class="font-semibold text-gray-900 truncate">{{ order.customer_name }}</p>
                <p class="text-xs text-gray-400 mt-0.5">{{ formatDate(order.created_at) }}</p>
              </div>
            </div>

            <div class="flex items-center gap-3 shrink-0">
              <div class="text-right">
                <p class="text-sm font-bold text-gray-900">{{ formatRp(order.total_amount) }}</p>
                <p class="text-[10px] mt-0.5">
                  <span v-if="order.status === 'pending'" class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold">Menunggu</span>
                  <span v-else-if="order.status === 'completed'" class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold">Selesai</span>
                  <span v-else class="px-2 py-0.5 rounded-full bg-red-100 text-red-600 font-semibold">Batal</span>
                </p>
              </div>
              <component :is="expandedId === order.id ? ChevronUp : ChevronDown" class="w-5 h-5 text-gray-300" />
            </div>
          </div>

          <!-- Expanded Detail -->
          <div v-if="expandedId === order.id" class="border-t border-gray-100 bg-gray-50 p-5 space-y-4">
            <!-- Items -->
            <div>
              <p class="text-xs text-gray-400 font-semibold uppercase tracking-wider mb-2">Item Pesanan</p>
              <div class="space-y-2">
                <div v-for="item in (order.items || [])" :key="item.product_id" 
                  class="bg-white rounded-xl p-3 border border-gray-100 flex items-center justify-between">
                  <div class="flex items-center gap-3">
                    <div class="w-8 h-8 bg-[#006B3F]/10 rounded-lg flex items-center justify-center">
                      <Package class="w-4 h-4 text-[#006B3F]" />
                    </div>
                    <div>
                      <p class="text-sm font-medium text-gray-900">{{ item.name }}</p>
                      <p class="text-xs text-gray-400">{{ item.qty }} × {{ formatRp(item.price) }}</p>
                    </div>
                  </div>
                  <p class="text-sm font-bold text-gray-900">{{ formatRp(item.price * item.qty) }}</p>
                </div>
              </div>
            </div>

            <!-- Notes -->
            <div v-if="order.notes" class="bg-white rounded-xl p-3 border border-gray-100">
              <p class="text-xs text-gray-400 font-medium">Alamat/Catatan:</p>
              <p class="text-sm text-gray-700 mt-1">{{ order.notes }}</p>
            </div>

            <!-- Pending: Complete Form -->
            <div v-if="order.status === 'pending'" class="space-y-3 pt-2">
              <p class="text-xs text-gray-400 font-semibold uppercase tracking-wider">Lengkapi Data Penjualan</p>
              
              <input 
                v-model="paymentForms[order.id].namaToko" type="text" 
                :placeholder="'Nama Toko (contoh: ' + order.customer_name + ')'"
                class="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30"
              >
              
              <div class="grid grid-cols-2 gap-3">
                <select v-model="paymentForms[order.id].jenisToko" class="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30">
                  <option value="kelontong">Kelontong</option>
                  <option value="grosiran">Grosiran</option>
                </select>
                <select v-model="paymentForms[order.id].pembayaran" class="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30">
                  <option value="cash">Cash</option>
                  <option value="tempo">Tempo (Kredit)</option>
                </select>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <input 
                  v-model="paymentForms[order.id].nomorWa" type="text" placeholder="No. WhatsApp"
                  class="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30"
                >
                <div v-if="paymentForms[order.id].pembayaran === 'tempo'">
                  <input 
                    v-model.number="paymentForms[order.id].uangMasuk" type="number" min="0" placeholder="Uang Muka"
                    class="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30"
                  >
                </div>
              </div>

              <!-- Tempo info -->
              <div v-if="paymentForms[order.id].pembayaran === 'tempo'" class="bg-amber-50 p-3 rounded-xl border border-amber-200 flex items-center justify-between text-sm">
                <span class="text-amber-800 font-medium">Sisa Hutang:</span>
                <span class="font-bold text-red-600">{{ formatRp(Math.max(0, order.total_amount - paymentForms[order.id].uangMasuk)) }}</span>
              </div>

              <!-- Action Buttons -->
              <div class="flex gap-2 pt-1">
                <button 
                  @click="completeOrder(order)"
                  :disabled="processingId === order.id"
                  class="flex-1 flex items-center justify-center gap-2 py-3 bg-[#006B3F] hover:bg-[#00522F] text-white font-semibold rounded-xl transition-all active:scale-[0.98] shadow-lg shadow-[#006B3F]/20 text-sm disabled:opacity-60"
                >
                  <Loader2 v-if="processingId === order.id" class="w-4 h-4 animate-spin" />
                  <CheckCircle v-else class="w-4 h-4" />
                  {{ processingId === order.id ? 'Memproses...' : 'Selesaikan & Catat' }}
                </button>
                <button 
                  @click="cancelOrder(order.id)"
                  :disabled="processingId === order.id"
                  class="px-4 py-3 bg-red-500 hover:bg-red-600 text-white font-semibold rounded-xl transition-all active:scale-[0.98] text-sm disabled:opacity-60"
                >
                  <XCircle class="w-4 h-4" />
                </button>
              </div>
            </div>

            <!-- Completed info -->
            <div v-if="order.status === 'completed' && order.completed_at" class="bg-emerald-50 p-3 rounded-xl border border-emerald-200 text-sm text-emerald-700">
              ✅ Selesai pada {{ formatDate(order.completed_at) }}
            </div>
          </div>
        </div>
      </div>
    </div>
  </Layout>
</template>
