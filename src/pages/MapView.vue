<script setup>
import { ref, onMounted, computed, nextTick } from 'vue'
import Layout from '../components/Layout.vue'
import { supabase } from '../lib/supabaseClient'
import { MapPin, Store, Package, Search, Filter } from 'lucide-vue-next'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const sales = ref([])
const customerData = ref([])
const loading = ref(true)
const mapEl = ref(null)
const searchQuery = ref('')
const selectedCustomer = ref(null)
let map = null
let markers = []

const fetchData = async () => {
  loading.value = true
  const { data: sData } = await supabase.from('sales')
    .select('id, product_id, quantity, created_at, products(name), nama_toko, jenis_toko, nomor_wa, harga_jual, uang_masuk, pembayaran')
    .order('created_at', { ascending: false })
  const { data: cData } = await supabase.from('customers').select('*')
  if (sData) sales.value = sData
  if (cData) customerData.value = cData
  loading.value = false
  await nextTick()
  initMap()
}

onMounted(fetchData)

// Merge sales aggregation with customers table (for lat/lng)
const customers = computed(() => {
  const map = {}
  sales.value.forEach(s => {
    const name = s.nama_toko || 'Tidak Diketahui'
    if (!map[name]) {
      map[name] = { nama: name, jenis: s.jenis_toko || '-', nomor_wa: s.nomor_wa || '', products: {}, totalBarang: 0, totalOmzet: 0, totalPiutang: 0, latitude: null, longitude: null, alamat: '' }
    }
    const c = map[name]
    const pName = s.products?.name || 'Produk'
    if (!c.products[pName]) c.products[pName] = 0
    c.products[pName] += s.quantity || 0
    c.totalBarang += s.quantity || 0
    c.totalOmzet += s.quantity * (s.harga_jual || 0)
    if (s.pembayaran === 'tempo') {
      c.totalPiutang += Math.max(0, (s.quantity * (s.harga_jual || 0)) - (s.uang_masuk || 0))
    }
    if (s.nomor_wa) c.nomor_wa = s.nomor_wa
  })
  // Merge GPS from customers table
  customerData.value.forEach(cd => {
    if (map[cd.nama_toko]) {
      map[cd.nama_toko].latitude = cd.latitude
      map[cd.nama_toko].longitude = cd.longitude
      map[cd.nama_toko].alamat = cd.alamat || ''
    }
  })
  return Object.values(map)
})

const customersWithLocation = computed(() => customers.value.filter(c => c.latitude && c.longitude))
const customersNoLocation = computed(() => customers.value.filter(c => !c.latitude || !c.longitude))

const filtered = computed(() => {
  if (!searchQuery.value) return customersWithLocation.value
  return customersWithLocation.value.filter(c => c.nama.toLowerCase().includes(searchQuery.value.toLowerCase()))
})

const formatRp = (v) => 'Rp ' + (v || 0).toLocaleString('id-ID')

const initMap = () => {
  if (!mapEl.value || map) return
  map = L.map(mapEl.value).setView([-7.4861, 110.2176], 12)
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap'
  }).addTo(map)
  updateMarkers()
}

const updateMarkers = () => {
  if (!map) return
  markers.forEach(m => map.removeLayer(m))
  markers = []
  const bounds = []
  filtered.value.forEach(c => {
    const prodList = Object.entries(c.products).map(([n, q]) => `<li>${n}: <b>${q}</b> unit</li>`).join('')
    const color = c.totalPiutang > 0 ? '#ef4444' : '#10b981'
    const icon = L.divIcon({
      className: '',
      html: `<div style="background:${color};color:#fff;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:13px;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.3);cursor:pointer">${c.nama.charAt(0)}</div>`,
      iconSize: [32, 32], iconAnchor: [16, 16]
    })
    const m = L.marker([c.latitude, c.longitude], { icon }).addTo(map)
    m.bindPopup(`
      <div style="min-width:200px">
        <h3 style="margin:0 0 4px;font-size:14px;font-weight:700">${c.nama}</h3>
        <p style="margin:0 0 6px;color:#666;font-size:12px">${c.alamat || c.jenis}</p>
        <div style="background:#f3f4f6;border-radius:8px;padding:8px;margin-bottom:6px">
          <p style="margin:0 0 4px;font-size:11px;font-weight:600;color:#374151">📦 Barang Dikirim:</p>
          <ul style="margin:0;padding-left:16px;font-size:12px">${prodList}</ul>
        </div>
        <p style="margin:0;font-size:12px"><b>Total:</b> ${c.totalBarang} unit — ${formatRp(c.totalOmzet)}</p>
        ${c.totalPiutang > 0 ? `<p style="margin:4px 0 0;color:#ef4444;font-size:12px;font-weight:600">⚠ Piutang: ${formatRp(c.totalPiutang)}</p>` : ''}
      </div>
    `)
    markers.push(m)
    bounds.push([c.latitude, c.longitude])
  })
  if (bounds.length) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 })
}

const focusCustomer = (c) => {
  selectedCustomer.value = c.nama
  if (map && c.latitude && c.longitude) {
    map.setView([c.latitude, c.longitude], 16)
    const mk = markers.find((m, i) => filtered.value[i]?.nama === c.nama)
    if (mk) mk.openPopup()
  }
}

// Watch filtered changes
import { watch } from 'vue'
watch(filtered, () => { if (map) updateMarkers() }, { deep: true })
</script>

<template>
  <Layout>
    <div class="space-y-4">
      <div class="flex flex-col md:flex-row md:justify-between md:items-end gap-3">
        <div>
          <h1 class="text-2xl font-bold text-gray-900">🗺️ Peta Persebaran Barang</h1>
          <p class="text-gray-500 mt-1">Lihat lokasi pelanggan & barang yang dikirim</p>
        </div>
        <div class="flex items-center gap-2 text-sm">
          <span class="flex items-center gap-1.5 bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-lg font-medium">
            <MapPin class="w-4 h-4" /> {{ customersWithLocation.length }} berlokasi
          </span>
          <span class="flex items-center gap-1.5 bg-gray-100 text-gray-500 px-3 py-1.5 rounded-lg font-medium">
            {{ customersNoLocation.length }} belum ada lokasi
          </span>
        </div>
      </div>

      <!-- Search -->
      <div class="relative">
        <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none"><Search class="h-4 w-4 text-gray-400" /></div>
        <input v-model="searchQuery" type="text" placeholder="Cari pelanggan di peta..." class="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white text-sm outline-none shadow-sm">
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <!-- Map -->
        <div class="lg:col-span-3 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden" style="height:500px">
          <div v-if="loading" class="h-full flex items-center justify-center text-gray-400 animate-pulse">Memuat peta...</div>
          <div v-else ref="mapEl" style="width:100%;height:100%"></div>
        </div>

        <!-- Sidebar List -->
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex flex-col" style="max-height:500px">
          <div class="px-4 py-3 border-b border-gray-100 bg-gray-50/50">
            <h3 class="text-sm font-bold text-gray-700">📍 Daftar Lokasi ({{ filtered.length }})</h3>
          </div>
          <div class="flex-1 overflow-y-auto divide-y divide-gray-50">
            <div v-if="filtered.length === 0" class="p-6 text-center text-gray-400 text-sm">
              <MapPin class="w-8 h-8 mx-auto mb-2 text-gray-300" />
              Belum ada pelanggan berlokasi
            </div>
            <div v-for="c in filtered" :key="c.nama" @click="focusCustomer(c)"
              class="px-4 py-3 hover:bg-emerald-50/50 cursor-pointer transition-colors"
              :class="selectedCustomer === c.nama ? 'bg-emerald-50 border-l-4 border-emerald-500' : ''">
              <div class="flex items-center gap-2">
                <div class="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                  :class="c.totalPiutang > 0 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'">
                  {{ c.nama.charAt(0) }}
                </div>
                <div class="min-w-0">
                  <p class="text-sm font-medium text-gray-900 truncate">{{ c.nama }}</p>
                  <p class="text-xs text-gray-400">{{ c.totalBarang }} unit · {{ Object.keys(c.products).length }} produk</p>
                </div>
              </div>
            </div>
          </div>

          <!-- No location warning -->
          <div v-if="customersNoLocation.length > 0" class="px-4 py-3 border-t border-gray-100 bg-amber-50/50">
            <p class="text-xs text-amber-700 font-medium">⚠ {{ customersNoLocation.length }} pelanggan belum punya lokasi GPS</p>
            <p class="text-xs text-amber-600 mt-0.5">Edit di menu Pelanggan untuk set lokasi</p>
          </div>
        </div>
      </div>
    </div>
  </Layout>
</template>
