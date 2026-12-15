<script setup>
import { ref, onMounted, computed, nextTick, watch } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import Layout from '../components/Layout.vue'
import { supabase } from '../lib/supabaseClient'
import { format } from 'date-fns'
import { id as localeId } from 'date-fns/locale'
import { 
  Search, MessageCircle, Mail, AlertTriangle, Clock, Store, Phone,
  ShoppingBag, ChevronRight, Send, FileDown, Pencil, Trash2, MapPin, X, Map, Printer, Eye
} from 'lucide-vue-next'
import CustomerMap from '../components/CustomerMap.vue'
import { generateNotaPDF, downloadAndShareWA, downloadSingleAndShareWA } from '../lib/pdfGenerator'

const sales = ref([])
const customerData = ref([])
const loading = ref(true)
const searchQuery = ref('')
const filterJenis = ref('')
const showReminderModal = ref(false)
const reminderEmail = ref('')
const showEditModal = ref(false)
const showDeleteModal = ref(false)
const showMapView = ref(false)
const editingCustomer = ref(null)
const deletingCustomer = ref(null)
const editForm = ref({ nama: '', jenis: '', nomor_wa: '', alamat: '', latitude: null, longitude: null })
const savingEdit = ref(false)
const pickingLocation = ref(false)
const showPreviewModal = ref(false)
const previewPdfUrl = ref('')
const previewCustomerName = ref('')

const fetchData = async () => {
  loading.value = true
  const { data } = await supabase.from('sales')
    .select('id, product_id, quantity, created_at, products(name), nama_toko, jenis_toko, pembayaran, tanggal_pengambilan, nomor_wa, harga_beli, harga_jual, uang_masuk')
    .order('created_at', { ascending: false })
  const { data: cData } = await supabase.from('customers').select('*')
  if (data) sales.value = data
  if (cData) customerData.value = cData
  loading.value = false
}

onMounted(() => fetchData())

// Normalize WA number for wa.me link
const normalizeWa = (num) => {
  if (!num) return ''
  let clean = num.replace(/[^0-9]/g, '')
  if (clean.startsWith('0')) clean = '62' + clean.substring(1)
  if (!clean.startsWith('62')) clean = '62' + clean
  return clean
}

// Aggregate customers from sales data
const customers = computed(() => {
  const map = {}
  sales.value.forEach(s => {
    const name = s.nama_toko || 'Tidak Diketahui'
    if (!map[name]) {
      map[name] = {
        nama: name,
        jenis: s.jenis_toko || '-',
        nomor_wa: s.nomor_wa || '',
        totalTransaksi: 0,
        totalOmzet: 0,
        totalDibayar: 0,
        totalPiutang: 0,
        lastTransaction: null,
        transactions: []
      }
    }
    const c = map[name]
    c.totalTransaksi++
    const tagihan = s.quantity * (s.harga_jual || 0)
    c.totalOmzet += tagihan
    c.totalDibayar += s.uang_masuk || 0

    if (s.pembayaran === 'tempo') {
      const sisa = Math.max(0, tagihan - (s.uang_masuk || 0))
      c.totalPiutang += sisa
    }

    // Keep latest WA number
    if (s.nomor_wa) c.nomor_wa = s.nomor_wa
    if (s.jenis_toko) c.jenis = s.jenis_toko

    // Track latest transaction date
    if (!c.lastTransaction || new Date(s.created_at) > new Date(c.lastTransaction)) {
      c.lastTransaction = s.created_at
    }

    c.transactions.push(s)
  })

  // Merge alamat/GPS from customers table
  customerData.value.forEach(cd => {
    if (map[cd.nama_toko]) {
      map[cd.nama_toko].alamat = cd.alamat || ''
      map[cd.nama_toko].latitude = cd.latitude
      map[cd.nama_toko].longitude = cd.longitude
    }
  })

  return Object.values(map).sort((a, b) => b.totalOmzet - a.totalOmzet)
})

// Filtered customers
const filteredCustomers = computed(() => {
  return customers.value.filter(c => {
    const matchSearch = !searchQuery.value || c.nama.toLowerCase().includes(searchQuery.value.toLowerCase())
    const matchJenis = !filterJenis.value || c.jenis === filterJenis.value
    return matchSearch && matchJenis
  })
})

// Customers with outstanding debt
const overdueCustomers = computed(() => {
  return customers.value.filter(c => c.totalPiutang > 0).sort((a, b) => b.totalPiutang - a.totalPiutang)
})

// Stats
const totalCustomers = computed(() => customers.value.length)
const totalPiutangAll = computed(() => customers.value.reduce((acc, c) => acc + c.totalPiutang, 0))
const customersWithDebt = computed(() => overdueCustomers.value.length)

const formatRp = (val) => 'Rp ' + (val || 0).toLocaleString('id-ID')

const formatDate = (dateStr) => {
  if (!dateStr) return '-'
  return format(new Date(dateStr), 'dd MMM yyyy', { locale: localeId })
}

// ====== PREVIEW NOTA PDF (tampilkan dulu, baru bisa print) ======
const previewNotaPDF = (customer) => {
  const doc = generateNotaPDF(customer)
  const blob = doc.output('blob')
  if (previewPdfUrl.value) URL.revokeObjectURL(previewPdfUrl.value)
  previewPdfUrl.value = URL.createObjectURL(blob)
  previewCustomerName.value = customer.nama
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
  const iframe = document.getElementById('pdf-preview-iframe')
  if (iframe) {
    iframe.contentWindow.focus()
    iframe.contentWindow.print()
  }
}

// ====== WHATSAPP + GAMBAR JPG TAGIHAN (semua piutang) ======
const sendWhatsAppTagihan = (customer) => {
  if (!customer.nomor_wa) {
    alert('Nomor WhatsApp tidak tersedia untuk toko ini!')
    return
  }
  downloadAndShareWA(null, null, customer)
}

// ====== WHATSAPP SINGLE TRANSAKSI + GAMBAR JPG ======
const sendWhatsAppSingle = (customer, sale) => {
  if (!customer.nomor_wa) {
    alert('Nomor WhatsApp tidak tersedia!')
    return
  }
  downloadSingleAndShareWA(customer, sale)
}

// ====== GMAIL REMINDER ======
const sendGmailReminder = () => {
  if (!reminderEmail.value) {
    alert('Masukkan alamat email Anda!')
    return
  }

  let body = '📋 REKAP PIUTANG — My Grosir\n'
  body += `Tanggal: ${format(new Date(), 'dd MMMM yyyy', { locale: localeId })}\n\n`
  body += '═══════════════════════════════\n\n'

  let grandTotal = 0
  overdueCustomers.value.forEach((c, i) => {
    body += `${i + 1}. ${c.nama}\n`
    body += `   Jenis: ${c.jenis}\n`
    body += `   WA: ${c.nomor_wa || '-'}\n`
    body += `   Total Piutang: Rp ${c.totalPiutang.toLocaleString('id-ID')}\n`
    
    // Detail per transaction
    c.transactions
      .filter(s => s.pembayaran === 'tempo' && Math.max(0, (s.quantity * (s.harga_jual || 0)) - (s.uang_masuk || 0)) > 0)
      .forEach(s => {
        const tagihan = s.quantity * (s.harga_jual || 0)
        const sisa = Math.max(0, tagihan - (s.uang_masuk || 0))
        body += `   • ${s.products?.name || 'Produk'} (${s.quantity} unit) — Sisa: Rp ${sisa.toLocaleString('id-ID')}\n`
      })
    
    body += '\n'
    grandTotal += c.totalPiutang
  })

  body += '═══════════════════════════════\n'
  body += `TOTAL PIUTANG: Rp ${grandTotal.toLocaleString('id-ID')}\n\n`
  body += '— Dikirim dari sistem My Grosir'

  const subject = `[My Grosir] Rekap Piutang — ${format(new Date(), 'dd MMMM yyyy', { locale: localeId })}`
  
  const gmailUrl = `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(reminderEmail.value)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  window.open(gmailUrl, '_blank')
  showReminderModal.value = false
}

// Expanded customer detail
const expandedCustomer = ref(null)
const toggleExpand = (nama) => {
  expandedCustomer.value = expandedCustomer.value === nama ? null : nama
}

// Edit customer
const openEditModal = (customer) => {
  editingCustomer.value = customer
  editForm.value = { nama: customer.nama, jenis: customer.jenis, nomor_wa: customer.nomor_wa, alamat: customer.alamat || '', latitude: customer.latitude || null, longitude: customer.longitude || null }
  showEditModal.value = true
}
const saveEdit = async () => {
  savingEdit.value = true
  const old = editingCustomer.value.nama
  const updates = { nama_toko: editForm.value.nama, jenis_toko: editForm.value.jenis, nomor_wa: editForm.value.nomor_wa }
  await supabase.from('sales').update(updates).eq('nama_toko', old)
  // Upsert to customers table (alamat, GPS)
  const existing = customerData.value.find(c => c.nama_toko === old)
  const custPayload = { nama_toko: editForm.value.nama, jenis_toko: editForm.value.jenis, nomor_wa: editForm.value.nomor_wa, alamat: editForm.value.alamat, latitude: editForm.value.latitude, longitude: editForm.value.longitude, updated_at: new Date().toISOString() }
  if (existing) {
    await supabase.from('customers').update(custPayload).eq('id', existing.id)
  } else {
    await supabase.from('customers').insert([custPayload])
  }
  savingEdit.value = false
  showEditModal.value = false
  fetchData()
}

// Delete customer
const openDeleteModal = (customer) => { deletingCustomer.value = customer; showDeleteModal.value = true }
const confirmDelete = async () => {
  await supabase.from('sales').delete().eq('nama_toko', deletingCustomer.value.nama)
  await supabase.from('customers').delete().eq('nama_toko', deletingCustomer.value.nama)
  showDeleteModal.value = false
  fetchData()
}

// GPS & Map Picker
const editMapEl = ref(null)
let editMap = null
let editMarker = null

const getMyLocation = () => {
  if (!navigator.geolocation) return alert('GPS tidak didukung')
  navigator.geolocation.getCurrentPosition((pos) => {
    editForm.value.latitude = pos.coords.latitude
    editForm.value.longitude = pos.coords.longitude
    updateEditMapMarker()
  }, () => alert('Gagal mendapatkan lokasi'))
}

const updateEditMapMarker = () => {
  if (!editMap) return
  const lat = editForm.value.latitude || -7.4861
  const lng = editForm.value.longitude || 110.2176
  if (editMarker) { editMarker.setLatLng([lat, lng]) }
  else { editMarker = L.marker([lat, lng], { draggable: true }).addTo(editMap); editMarker.on('dragend', () => { const p = editMarker.getLatLng(); editForm.value.latitude = p.lat; editForm.value.longitude = p.lng }) }
  editMap.setView([lat, lng], 15)
}

const initEditMap = async () => {
  await nextTick()
  if (!editMapEl.value || editMap) return
  const lat = editForm.value.latitude || -7.4861
  const lng = editForm.value.longitude || 110.2176
  editMap = L.map(editMapEl.value).setView([lat, lng], editForm.value.latitude ? 15 : 12)
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OSM' }).addTo(editMap)
  if (editForm.value.latitude) {
    editMarker = L.marker([lat, lng], { draggable: true }).addTo(editMap)
    editMarker.on('dragend', () => { const p = editMarker.getLatLng(); editForm.value.latitude = p.lat; editForm.value.longitude = p.lng })
  }
  editMap.on('click', (e) => {
    editForm.value.latitude = e.latlng.lat
    editForm.value.longitude = e.latlng.lng
    updateEditMapMarker()
  })
}

const destroyEditMap = () => {
  if (editMap) { editMap.remove(); editMap = null; editMarker = null }
}

watch(showEditModal, (v) => { if (v) setTimeout(initEditMap, 100); else destroyEditMap() })
</script>

<template>
  <Layout>
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-col md:flex-row md:justify-between md:items-end gap-4">
        <div>
          <h1 class="text-2xl font-bold text-gray-900">Database Pelanggan</h1>
          <p class="text-gray-500 mt-1">Kelola data toko, tracking piutang & kirim tagihan</p>
        </div>

        <div class="flex gap-2">
          <button @click="showMapView = !showMapView" class="flex items-center gap-2 px-4 py-2.5 bg-blue-500 hover:bg-blue-600 text-white rounded-xl transition-colors shadow-lg shadow-blue-500/20 text-sm font-medium">
            <Map class="w-4 h-4" /> {{ showMapView ? 'List' : 'Peta' }}
          </button>
          <button @click="showReminderModal = true" class="flex items-center gap-2 px-4 py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-xl transition-colors shadow-lg shadow-red-500/20 text-sm font-medium">
            <Mail class="w-4 h-4" /> Rekap Gmail
          </button>
        </div>
      </div>

      <!-- Stats -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm text-gray-500">Total Pelanggan</p>
              <p class="text-2xl font-bold text-gray-900 mt-1">{{ totalCustomers }}</p>
            </div>
            <div class="bg-blue-50 p-2.5 rounded-xl"><Store class="w-5 h-5 text-blue-600" /></div>
          </div>
        </div>
        <div class="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm text-gray-500">Pelanggan Berpiutang</p>
              <p class="text-2xl font-bold text-amber-600 mt-1">{{ customersWithDebt }}</p>
            </div>
            <div class="bg-amber-50 p-2.5 rounded-xl"><AlertTriangle class="w-5 h-5 text-amber-600" /></div>
          </div>
        </div>
        <div class="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm text-gray-500">Total Piutang</p>
              <p class="text-2xl font-bold text-red-500 mt-1">{{ formatRp(totalPiutangAll) }}</p>
            </div>
            <div class="bg-red-50 p-2.5 rounded-xl"><Clock class="w-5 h-5 text-red-500" /></div>
          </div>
        </div>
      </div>

      <!-- Search & Filter -->
      <div class="flex flex-col sm:flex-row gap-3 bg-white p-3 rounded-2xl shadow-sm border border-gray-100">
        <div class="relative flex-1">
          <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search class="h-4 w-4 text-gray-400" />
          </div>
          <input 
            v-model="searchQuery"
            type="text"
            placeholder="Cari nama toko..."
            class="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-gray-50 text-sm outline-none"
          >
        </div>
        <select v-model="filterJenis" class="px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 appearance-none bg-gray-50 text-sm outline-none">
          <option value="">Semua Jenis</option>
          <option value="kelontong">Kelontong</option>
          <option value="grosiran">Grosiran</option>
        </select>
      </div>


      <!-- ====== MAP VIEW ====== -->
      <div v-if="showMapView" class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden" style="height:450px">
        <CustomerMap :customers="filteredCustomers" />
      </div>

      <!-- ====== CUSTOMER LIST ====== -->
      <div v-if="!showMapView" class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div class="px-6 py-4 border-b border-gray-100 bg-gray-50/50">
          <h2 class="text-lg font-bold text-gray-900">👥 Daftar Pelanggan</h2>
        </div>
        
        <div v-if="loading" class="py-16 text-center text-gray-400 animate-pulse">Memuat data pelanggan...</div>
        
        <div v-else-if="filteredCustomers.length === 0" class="py-16 text-center text-gray-400">
          <Store class="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p>Tidak ada pelanggan ditemukan.</p>
        </div>

        <div v-else class="divide-y divide-gray-50">
          <div v-for="customer in filteredCustomers" :key="customer.nama">
            <!-- Customer Row -->
            <div 
              @click="toggleExpand(customer.nama)"
              class="flex items-center justify-between px-6 py-4 hover:bg-emerald-50/30 transition-colors cursor-pointer"
            >
              <div class="flex items-center gap-4 flex-1 min-w-0">
                <div class="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
                  :class="customer.totalPiutang > 0 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'">
                  {{ customer.nama.charAt(0).toUpperCase() }}
                </div>
                <div class="min-w-0">
                  <p class="font-medium text-gray-900 truncate">{{ customer.nama }}</p>
                  <div class="flex items-center gap-2 text-xs text-gray-400 mt-0.5 flex-wrap">
                    <span class="capitalize bg-gray-100 px-2 py-0.5 rounded-md">{{ customer.jenis }}</span>
                    <span v-if="customer.nomor_wa" class="flex items-center gap-1"><Phone class="w-3 h-3" /> {{ customer.nomor_wa }}</span>
                    <span v-if="customer.alamat" class="flex items-center gap-1"><MapPin class="w-3 h-3" /> {{ customer.alamat }}</span>
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-4 shrink-0">
                <div class="text-right hidden sm:block">
                  <p class="text-sm font-medium text-gray-900">{{ formatRp(customer.totalOmzet) }}</p>
                  <p v-if="customer.totalPiutang > 0" class="text-xs text-red-500 font-medium">Piutang: {{ formatRp(customer.totalPiutang) }}</p>
                  <p v-else class="text-xs text-emerald-500 font-medium">✓ Lunas</p>
                </div>

                <!-- Action buttons -->
                <div class="flex gap-1.5">
                  <button @click.stop="openEditModal(customer)" class="bg-amber-500 hover:bg-amber-600 text-white p-2 rounded-lg transition-colors" title="Edit Pelanggan"><Pencil class="w-4 h-4" /></button>
                  <button @click.stop="openDeleteModal(customer)" class="bg-red-500 hover:bg-red-600 text-white p-2 rounded-lg transition-colors" title="Hapus Pelanggan"><Trash2 class="w-4 h-4" /></button>
                  <button v-if="customer.totalPiutang > 0" @click.stop="previewNotaPDF(customer)" class="bg-blue-500 hover:bg-blue-600 text-white p-2 rounded-lg transition-colors" title="Preview & Print Nota"><Eye class="w-4 h-4" /></button>
                  <button v-if="customer.nomor_wa && customer.totalPiutang > 0" @click.stop="sendWhatsAppTagihan(customer)" class="bg-green-500 hover:bg-green-600 text-white p-2 rounded-lg transition-colors" title="Kirim Nota via WA (Gambar)"><MessageCircle class="w-4 h-4" /></button>
                </div>
                <ChevronRight class="w-5 h-5 text-gray-300 transition-transform" :class="expandedCustomer === customer.nama ? 'rotate-90' : ''"
                />
              </div>
            </div>

            <!-- Expanded Detail -->
            <div v-if="expandedCustomer === customer.nama" class="bg-gray-50 px-6 py-4 border-t border-gray-100">
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                <div class="bg-white p-3 rounded-xl border border-gray-100">
                  <p class="text-xs text-gray-500">Total Transaksi</p>
                  <p class="text-lg font-bold text-gray-900">{{ customer.totalTransaksi }}x</p>
                </div>
                <div class="bg-white p-3 rounded-xl border border-gray-100">
                  <p class="text-xs text-gray-500">Total Pembelian</p>
                  <p class="text-lg font-bold text-blue-600">{{ formatRp(customer.totalOmzet) }}</p>
                </div>
                <div class="bg-white p-3 rounded-xl border border-gray-100">
                  <p class="text-xs text-gray-500">Total Dibayar</p>
                  <p class="text-lg font-bold text-emerald-600">{{ formatRp(customer.totalDibayar) }}</p>
                </div>
                <div class="bg-white p-3 rounded-xl border border-gray-100">
                  <p class="text-xs text-gray-500">Sisa Piutang</p>
                  <p class="text-lg font-bold" :class="customer.totalPiutang > 0 ? 'text-red-500' : 'text-emerald-600'">{{ formatRp(customer.totalPiutang) }}</p>
                </div>
              </div>

              <!-- Transaction history for this customer -->
              <h4 class="text-sm font-bold text-gray-700 mb-2 uppercase tracking-wider">Riwayat Transaksi</h4>
              <div class="space-y-2 max-h-60 overflow-y-auto">
                <div 
                  v-for="s in customer.transactions" 
                  :key="s.id" 
                  class="bg-white p-3 rounded-xl border border-gray-100 flex items-center justify-between"
                >
                  <div>
                    <p class="text-sm font-medium text-gray-900">{{ s.products?.name || 'Produk dihapus' }}</p>
                    <div class="flex items-center gap-2 mt-1">
                      <span class="text-xs text-gray-400">{{ formatDate(s.created_at) }}</span>
                      <span class="text-xs px-1.5 py-0.5 rounded-md capitalize" :class="s.pembayaran === 'tempo' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'">{{ s.pembayaran }}</span>
                      <span class="text-xs text-gray-500">{{ s.quantity }} unit</span>
                    </div>
                  </div>
                  <div class="text-right flex items-center gap-2">
                    <div>
                      <p class="text-sm font-bold text-gray-900">{{ formatRp(s.quantity * (s.harga_jual || 0)) }}</p>
                      <p v-if="s.pembayaran === 'tempo' && Math.max(0, (s.quantity * (s.harga_jual || 0)) - (s.uang_masuk || 0)) > 0" class="text-xs text-red-500">
                        Sisa: {{ formatRp(Math.max(0, (s.quantity * (s.harga_jual || 0)) - (s.uang_masuk || 0))) }}
                      </p>
                    </div>
                    <!-- WA button per transaction -->
                    <button 
                      v-if="customer.nomor_wa && s.pembayaran === 'tempo' && Math.max(0, (s.quantity * (s.harga_jual || 0)) - (s.uang_masuk || 0)) > 0"
                      @click.stop="sendWhatsAppSingle(customer, s)"
                      class="bg-green-500 hover:bg-green-600 text-white p-1.5 rounded-lg transition-colors"
                      title="Kirim reminder via WA"
                    >
                      <Send class="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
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
              <p class="text-sm text-white/70">{{ previewCustomerName }}</p>
            </div>
          </div>
          <button @click="closePreview" class="text-white/70 hover:text-white p-1.5 hover:bg-white/20 rounded-full transition-colors"><X class="w-5 h-5" /></button>
        </div>
        <div class="flex-1 overflow-hidden bg-gray-100 p-4" style="min-height:400px">
          <iframe 
            id="pdf-preview-iframe"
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

    <!-- ====== GMAIL REMINDER MODAL ====== -->
    <div v-if="showReminderModal" class="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div class="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden">
        <div class="px-6 py-5 border-b border-gray-100 bg-gradient-to-r from-red-500 to-rose-600">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-3 text-white"><Mail class="w-6 h-6" /><h3 class="text-lg font-bold">Kirim Rekap Piutang ke Gmail</h3></div>
            <button @click="showReminderModal = false" class="text-white/70 hover:text-white p-1 hover:bg-white/20 rounded-full"><X class="w-5 h-5" /></button>
          </div>
        </div>
        <div class="p-6 space-y-4">
          <div class="bg-red-50 p-4 rounded-xl border border-red-100">
            <p class="text-sm text-red-800 font-medium">{{ overdueCustomers.length }} toko dengan piutang belum lunas</p>
            <p class="text-2xl font-bold text-red-600 mt-1">{{ formatRp(totalPiutangAll) }}</p>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">Alamat Email Anda</label>
            <input v-model="reminderEmail" type="email" placeholder="contoh@gmail.com" class="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none">
          </div>
          <div v-if="overdueCustomers.length > 0" class="max-h-32 overflow-y-auto bg-gray-50 rounded-xl p-3 space-y-1">
            <p class="text-xs font-semibold text-gray-500 uppercase mb-2">Preview Isi:</p>
            <div v-for="c in overdueCustomers" :key="c.nama" class="flex justify-between text-sm">
              <span class="text-gray-700">{{ c.nama }}</span>
              <span class="text-red-500 font-medium">{{ formatRp(c.totalPiutang) }}</span>
            </div>
          </div>
          <div v-else class="text-center py-4 text-gray-400 text-sm">🎉 Semua sudah lunas!</div>
          <div class="flex gap-2 pt-2">
            <button @click="showReminderModal = false" class="flex-1 py-2.5 bg-gray-100 text-gray-700 font-medium rounded-xl hover:bg-gray-200 transition-colors">Batal</button>
            <button @click="sendGmailReminder" :disabled="overdueCustomers.length === 0" class="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white font-medium rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50"><Mail class="w-4 h-4" /> Buka Gmail & Kirim</button>
          </div>
        </div>
      </div>
    </div>

    <!-- ====== EDIT CUSTOMER MODAL ====== -->
    <div v-if="showEditModal" class="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div class="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden">
        <div class="px-6 py-5 border-b border-gray-100 bg-gradient-to-r from-amber-500 to-orange-500">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-3 text-white"><Pencil class="w-6 h-6" /><h3 class="text-lg font-bold">Edit Pelanggan</h3></div>
            <button @click="showEditModal = false" class="text-white/70 hover:text-white p-1 hover:bg-white/20 rounded-full"><X class="w-5 h-5" /></button>
          </div>
        </div>
        <div class="p-6 space-y-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Nama Toko</label>
            <input v-model="editForm.nama" type="text" class="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none">
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Jenis Toko</label>
              <select v-model="editForm.jenis" class="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none">
                <option value="kelontong">Kelontong</option>
                <option value="grosiran">Grosiran</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Nomor WA</label>
              <input v-model="editForm.nomor_wa" type="text" class="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none">
            </div>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Alamat</label>
            <textarea v-model="editForm.alamat" rows="2" class="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none resize-none" placeholder="Alamat lengkap toko..."></textarea>
          </div>
          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="block text-sm font-medium text-gray-700">Lokasi</label>
              <button @click="getMyLocation" type="button" class="text-xs px-2.5 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition-colors flex items-center gap-1 font-medium"><MapPin class="w-3 h-3" /> Lokasi Saya</button>
            </div>
            <div ref="editMapEl" style="height:200px;border-radius:12px;z-index:1" class="border border-gray-200 mb-2"></div>
            <div class="flex items-center gap-2 text-xs text-gray-500">
              <MapPin class="w-3 h-3" />
              <span v-if="editForm.latitude && editForm.longitude">{{ editForm.latitude.toFixed(5) }}, {{ editForm.longitude.toFixed(5) }}</span>
              <span v-else class="text-gray-400">Klik peta atau drag pin untuk pilih lokasi</span>
            </div>
          </div>
          <div class="flex gap-2 pt-2">
            <button @click="showEditModal = false" class="flex-1 py-2.5 bg-gray-100 text-gray-700 font-medium rounded-xl hover:bg-gray-200 transition-colors">Batal</button>
            <button @click="saveEdit" :disabled="savingEdit" class="flex-1 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-medium rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50"><Pencil class="w-4 h-4" /> {{ savingEdit ? 'Menyimpan...' : 'Simpan' }}</button>
          </div>
        </div>
      </div>
    </div>

    <!-- ====== DELETE CONFIRMATION MODAL ====== -->
    <div v-if="showDeleteModal" class="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div class="bg-white rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden">
        <div class="px-6 py-5 border-b border-gray-100 bg-gradient-to-r from-red-500 to-rose-600">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-3 text-white"><Trash2 class="w-6 h-6" /><h3 class="text-lg font-bold">Hapus Pelanggan</h3></div>
            <button @click="showDeleteModal = false" class="text-white/70 hover:text-white p-1 hover:bg-white/20 rounded-full"><X class="w-5 h-5" /></button>
          </div>
        </div>
        <div class="p-6 space-y-4">
          <div class="text-center">
            <div class="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-3"><Trash2 class="w-8 h-8 text-red-500" /></div>
            <p class="text-gray-900 font-medium">Yakin hapus pelanggan <strong>{{ deletingCustomer?.nama }}</strong>?</p>
            <p class="text-sm text-gray-500 mt-1">Semua data transaksi pelanggan ini akan dihapus permanen.</p>
          </div>
          <div class="flex gap-2">
            <button @click="showDeleteModal = false" class="flex-1 py-2.5 bg-gray-100 text-gray-700 font-medium rounded-xl hover:bg-gray-200 transition-colors">Batal</button>
            <button @click="confirmDelete" class="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white font-medium rounded-xl transition-colors">Hapus</button>
          </div>
        </div>
      </div>
    </div>
  </Layout>
</template>
