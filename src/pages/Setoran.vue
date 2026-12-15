<script setup>
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import Layout from '../components/Layout.vue'
import { supabase } from '../lib/supabaseClient'
import { 
  Banknote, Plus, X, Trash2, Loader2, TrendingUp, Calendar, 
  ClipboardList, CheckSquare, Square, ShoppingCart, ChevronDown, ChevronUp, CheckCircle2
} from 'lucide-vue-next'
import { format } from 'date-fns'
import { id as localeId } from 'date-fns/locale'

const router = useRouter()
const setoran = ref([])
const unsetorSales = ref([])   // Transaksi yang belum disetorkan
const loading = ref(true)
const saving = ref(false)
const showModal = ref(false)
const selectedSaleIds = ref(new Set())
const modalKeterangan = ref('')
const modalTanggal = ref(new Date().toISOString().slice(0, 10))
const searchModal = ref('')

// Filter halaman utama
const filterFrom = ref('')
const filterTo = ref('')

// ======= FETCH =======
const fetchData = async () => {
  loading.value = true
  const [{ data: sData }, { data: uData }] = await Promise.all([
    supabase.from('setoran')
      .select('*, setoran_items(id, sale_id, jumlah, sales(nama_toko, products(name), created_at))')
      .order('tanggal', { ascending: false }),
    supabase.from('sales')
      .select('id, nama_toko, quantity, harga_jual, harga_beli, uang_masuk, pembayaran, created_at, products(name)')
      .is('setoran_id', null)
      .order('created_at', { ascending: false })
  ])
  if (sData) setoran.value = sData
  if (uData) unsetorSales.value = uData
  loading.value = false
}

onMounted(() => fetchData())

// ======= MODAL =======
const openModal = () => {
  selectedSaleIds.value = new Set()
  modalKeterangan.value = ''
  modalTanggal.value = new Date().toISOString().slice(0, 10)
  searchModal.value = ''
  showModal.value = true
}

const filteredModalSales = computed(() => {
  if (!searchModal.value) return unsetorSales.value
  const q = searchModal.value.toLowerCase()
  return unsetorSales.value.filter(s =>
    (s.nama_toko || '').toLowerCase().includes(q) ||
    (s.products?.name || '').toLowerCase().includes(q)
  )
})

const toggleSelect = (id) => {
  const s = new Set(selectedSaleIds.value)
  if (s.has(id)) s.delete(id)
  else s.add(id)
  selectedSaleIds.value = s
}

const selectAll = () => {
  const ids = filteredModalSales.value.map(s => s.id)
  const allSelected = ids.every(id => selectedSaleIds.value.has(id))
  const s = new Set(selectedSaleIds.value)
  if (allSelected) ids.forEach(id => s.delete(id))
  else ids.forEach(id => s.add(id))
  selectedSaleIds.value = s
}

const allFilteredSelected = computed(() => {
  const ids = filteredModalSales.value.map(s => s.id)
  return ids.length > 0 && ids.every(id => selectedSaleIds.value.has(id))
})

// Jumlah yang disetorkan per transaksi = uang_masuk (sudah diterima)
const getSaleUangMasuk = (s) => s.uang_masuk || 0

const totalSelected = computed(() => {
  return unsetorSales.value
    .filter(s => selectedSaleIds.value.has(s.id))
    .reduce((a, s) => a + getSaleUangMasuk(s), 0)
})

const selectedCount = computed(() => selectedSaleIds.value.size)

// ======= SAVE =======
const saveSetoran = async () => {
  if (selectedSaleIds.value.size === 0) return
  saving.value = true

  // 1. Insert setoran
  const { data: setoranData, error: setoranError } = await supabase
    .from('setoran')
    .insert([{
      tanggal: modalTanggal.value,
      jumlah: totalSelected.value,
      keterangan: modalKeterangan.value || null
    }])
    .select()
    .single()

  if (setoranError) {
    alert('Gagal menyimpan setoran: ' + setoranError.message)
    saving.value = false
    return
  }

  const setoranId = setoranData.id

  // 2. Insert setoran_items
  const selectedSalesList = unsetorSales.value.filter(s => selectedSaleIds.value.has(s.id))
  const items = selectedSalesList.map(s => ({
    setoran_id: setoranId,
    sale_id: s.id,
    jumlah: getSaleUangMasuk(s)
  }))

  const { error: itemError } = await supabase.from('setoran_items').insert(items)
  if (itemError) {
    alert('Gagal menyimpan item setoran: ' + itemError.message)
    saving.value = false
    return
  }

  // 3. Update sales setoran_id
  const { error: updateError } = await supabase
    .from('sales')
    .update({ setoran_id: setoranId })
    .in('id', Array.from(selectedSaleIds.value))

  if (updateError) {
    alert('Gagal update transaksi: ' + updateError.message)
    saving.value = false
    return
  }

  showModal.value = false
  await fetchData()
  saving.value = false
}

// ======= DELETE =======
const deleteSetoran = async (s) => {
  if (!confirm(`Hapus setoran ini? Transaksi terkait akan ditandai belum disetorkan.`)) return
  
  // Reset setoran_id di sales
  if (s.setoran_items?.length > 0) {
    const saleIds = s.setoran_items.map(i => i.sale_id)
    await supabase.from('sales').update({ setoran_id: null }).in('id', saleIds)
  }
  await supabase.from('setoran').delete().eq('id', s.id)
  fetchData()
}

// ======= HELPERS =======
const formatRp = (val) => 'Rp ' + (val || 0).toLocaleString('id-ID')
const formatTanggal = (d) => {
  try { return format(new Date(d + 'T00:00:00'), 'EEEE, dd MMMM yyyy', { locale: localeId }) }
  catch { return d }
}
const formatDateTime = (d) => {
  try { return format(new Date(d), 'dd/MM/yy HH:mm', { locale: localeId }) }
  catch { return d }
}

// ======= FILTER MAIN =======
const filtered = computed(() => {
  return setoran.value.filter(s => {
    let ok = true
    if (filterFrom.value) ok = ok && s.tanggal >= filterFrom.value
    if (filterTo.value) ok = ok && s.tanggal <= filterTo.value
    return ok
  })
})

const totalSetoran = computed(() => filtered.value.reduce((a, s) => a + (s.jumlah || 0), 0))

// Group by date
const groupedSetoran = computed(() => {
  const groups = {}
  filtered.value.forEach(s => {
    if (!groups[s.tanggal]) groups[s.tanggal] = []
    groups[s.tanggal].push(s)
  })
  return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]))
})

// Expand detail setoran
const expandedId = ref(null)
const toggleExpand = (id) => { expandedId.value = expandedId.value === id ? null : id }
</script>

<template>
  <Layout>
    <div class="space-y-5">
      <!-- Header -->
      <div class="flex items-start justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Banknote class="w-7 h-7 text-[#006B3F]" />
            Setoran ke Bos
          </h1>
          <p class="text-gray-500 mt-1 text-sm">Pilih transaksi untuk disetorkan ke bos / pemilik</p>
        </div>
        <button
          @click="openModal"
          class="flex items-center gap-2 px-4 py-2.5 bg-[#006B3F] hover:bg-[#00522F] text-white text-sm font-semibold rounded-xl transition-all active:scale-95 shadow-md shadow-[#006B3F]/20 shrink-0"
        >
          <Plus class="w-4 h-4" />
          Buat Setoran
        </button>
      </div>

      <!-- Notif transaksi belum disetorkan -->
      <div v-if="!loading && unsetorSales.length > 0" class="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center gap-3">
        <ShoppingCart class="w-5 h-5 text-amber-500 shrink-0" />
        <div class="flex-1">
          <p class="text-sm font-semibold text-amber-800">{{ unsetorSales.length }} transaksi belum disetorkan</p>
          <p class="text-xs text-amber-600 mt-0.5">Total uang masuk: {{ formatRp(unsetorSales.reduce((a, s) => a + (s.uang_masuk || 0), 0)) }}</p>
        </div>
        <button @click="openModal" class="text-xs font-bold text-amber-700 bg-amber-100 hover:bg-amber-200 px-3 py-1.5 rounded-lg transition-colors shrink-0">
          Stor Sekarang
        </button>
      </div>

      <!-- Filter Tanggal -->
      <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2 text-gray-700">
            <Calendar class="w-4 h-4 text-gray-400" />
            <span class="text-xs font-bold uppercase tracking-wider">Filter Periode</span>
          </div>
          <button 
            v-if="filterFrom || filterTo" 
            @click="filterFrom = ''; filterTo = ''" 
            class="text-xs font-semibold text-red-500 hover:text-red-600 transition-colors"
          >
            Reset Filter
          </button>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-[10px] font-semibold text-gray-400 mb-1">Dari Tanggal</label>
            <input 
              type="date" 
              v-model="filterFrom" 
              class="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F] transition-all" 
            />
          </div>
          <div>
            <label class="block text-[10px] font-semibold text-gray-400 mb-1">Sampai Tanggal</label>
            <input 
              type="date" 
              v-model="filterTo" 
              class="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F] transition-all" 
            />
          </div>
        </div>
      </div>

      <!-- Summary Cards -->
      <div class="grid grid-cols-2 gap-3">
        <div class="bg-gradient-to-br from-[#006B3F] to-emerald-600 rounded-2xl p-5 text-white shadow-lg shadow-[#006B3F]/20">
          <div class="flex items-center justify-between">
            <p class="text-green-100 text-sm font-medium">Total Sudah Disetor</p>
            <div class="bg-white/20 p-2 rounded-xl"><TrendingUp class="w-5 h-5" /></div>
          </div>
          <p class="text-2xl font-bold mt-3">{{ formatRp(totalSetoran) }}</p>
          <p class="text-green-200 text-xs mt-1">{{ filtered.length }} kali setoran</p>
        </div>
        <div class="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
          <div class="flex items-center justify-between">
            <p class="text-gray-500 text-sm font-medium">Belum Disetor</p>
            <div class="bg-amber-50 p-2 rounded-xl"><ClipboardList class="w-5 h-5 text-amber-500" /></div>
          </div>
          <p class="text-2xl font-bold text-amber-500 mt-3">{{ formatRp(unsetorSales.reduce((a, s) => a + (s.uang_masuk || 0), 0)) }}</p>
          <p class="text-gray-400 text-xs mt-1">{{ unsetorSales.length }} transaksi</p>
        </div>
      </div>

      <!-- Loading -->
      <div v-if="loading" class="text-center py-16">
        <Loader2 class="w-8 h-8 mx-auto text-[#006B3F] animate-spin" />
        <p class="text-gray-400 mt-2 text-sm">Memuat data...</p>
      </div>

      <!-- Empty -->
      <div v-else-if="filtered.length === 0" class="bg-white rounded-2xl border border-gray-100 shadow-sm p-12 text-center">
        <Banknote class="w-14 h-14 mx-auto text-gray-200 mb-3" />
        <p class="text-gray-500 font-medium">Belum ada catatan setoran</p>
        <p class="text-gray-400 text-sm mt-1">Tekan "Buat Setoran" untuk mulai</p>
      </div>

      <!-- Grouped List -->
      <div v-else class="space-y-4">
        <div v-for="[tanggal, items] in groupedSetoran" :key="tanggal">
          <!-- Date header -->
          <div class="flex items-center gap-3 mb-2">
            <span class="text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">{{ formatTanggal(tanggal) }}</span>
            <div class="flex-1 h-px bg-gray-100"></div>
            <span class="text-xs font-bold text-[#006B3F] bg-emerald-50 px-2 py-0.5 rounded-full whitespace-nowrap">
              {{ formatRp(items.reduce((a, s) => a + s.jumlah, 0)) }}
            </span>
          </div>

          <!-- Setoran cards -->
          <div class="space-y-2">
            <div v-for="s in items" :key="s.id" class="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
              <!-- Main row -->
              <div class="p-4 flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center shrink-0">
                  <CheckCircle2 class="w-5 h-5 text-[#006B3F]" />
                </div>
                <div class="flex-1 min-w-0 cursor-pointer group/item" @click="router.push('/setoran/' + s.id)">
                  <div class="flex items-center gap-1.5">
                    <p class="font-bold text-gray-900 group-hover/item:text-[#006B3F] transition-colors">{{ formatRp(s.jumlah) }}</p>
                    <span class="text-[9px] bg-emerald-50 text-[#006B3F] font-bold px-1.5 py-0.5 rounded-full opacity-80 group-hover/item:opacity-100 transition-opacity">Detail &rarr;</span>
                  </div>
                  <p class="text-xs text-gray-400 mt-0.5">
                    {{ s.keterangan || 'Setoran ke bos' }}
                    <span v-if="s.setoran_items?.length" class="ml-1 text-gray-500">· {{ s.setoran_items.length }} transaksi</span>
                  </p>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button v-if="s.setoran_items?.length" @click="toggleExpand(s.id)" class="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">
                    <ChevronDown v-if="expandedId !== s.id" class="w-4 h-4" />
                    <ChevronUp v-else class="w-4 h-4" />
                  </button>
                  <button @click="deleteSetoran(s)" class="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                    <Trash2 class="w-4 h-4" />
                  </button>
                </div>
              </div>

              <!-- Expanded: list of transactions -->
              <div v-if="expandedId === s.id && s.setoran_items?.length" class="border-t border-gray-50 bg-gray-50/60 divide-y divide-gray-100">
                <div v-for="item in s.setoran_items" :key="item.id" class="flex items-center gap-3 px-4 py-2.5">
                  <ShoppingCart class="w-3.5 h-3.5 text-gray-300 shrink-0" />
                  <div class="flex-1 min-w-0">
                    <p class="text-xs font-semibold text-gray-700 truncate">{{ item.sales?.nama_toko || '-' }}</p>
                    <p class="text-[10px] text-gray-400">{{ item.sales?.products?.name || '-' }} · {{ formatDateTime(item.sales?.created_at) }}</p>
                  </div>
                  <span class="text-xs font-bold text-[#006B3F] shrink-0">{{ formatRp(item.jumlah) }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ======= MODAL PILIH TRANSAKSI ======= -->
    <div v-if="showModal" class="fixed inset-0 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-3 z-50">
      <div class="bg-white rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col" style="max-height: 92vh">
        <!-- Header -->
        <div class="px-5 py-4 bg-[#006B3F] flex items-center justify-between shrink-0">
          <div>
            <h3 class="text-base font-bold text-white">Pilih Transaksi untuk Disetor</h3>
            <p class="text-xs text-green-200 mt-0.5">Centang transaksi yang mau disetorkan ke bos</p>
          </div>
          <button @click="showModal = false" class="text-white/70 hover:text-white p-1.5 hover:bg-white/20 rounded-full transition-colors">
            <X class="w-5 h-5" />
          </button>
        </div>

        <!-- Tanggal & Keterangan -->
        <div class="px-5 py-3 border-b border-gray-100 bg-gray-50/50 shrink-0 space-y-2">
          <div class="flex gap-3">
            <div class="flex-1">
              <label class="text-xs font-semibold text-gray-600 mb-1 block">Tanggal Setoran</label>
              <input type="date" v-model="modalTanggal" class="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F]" />
            </div>
            <div class="flex-1">
              <label class="text-xs font-semibold text-gray-600 mb-1 block">Keterangan <span class="text-gray-400 font-normal">(Opsional)</span></label>
              <input type="text" v-model="modalKeterangan" placeholder="cth: setoran sabtu" class="w-full px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F]" />
            </div>
          </div>

          <!-- Search & Select All -->
          <div class="flex gap-2">
            <input
              type="text"
              v-model="searchModal"
              placeholder="Cari nama toko / produk..."
              class="flex-1 px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm outline-none focus:ring-2 focus:ring-[#006B3F]/30 focus:border-[#006B3F]"
            />
            <button
              @click="selectAll"
              class="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-gray-200 rounded-xl hover:border-[#006B3F] hover:text-[#006B3F] hover:bg-emerald-50 transition-all shrink-0"
              :class="allFilteredSelected ? 'border-[#006B3F] text-[#006B3F] bg-emerald-50' : ''"
            >
              <CheckSquare v-if="allFilteredSelected" class="w-4 h-4" />
              <Square v-else class="w-4 h-4" />
              Semua
            </button>
          </div>
        </div>

        <!-- Transaction List -->
        <div class="flex-1 overflow-y-auto divide-y divide-gray-50">
          <!-- Empty -->
          <div v-if="unsetorSales.length === 0" class="py-12 text-center">
            <CheckCircle2 class="w-12 h-12 mx-auto text-gray-200 mb-2" />
            <p class="text-gray-500 text-sm font-medium">Semua transaksi sudah disetorkan</p>
          </div>
          <div v-else-if="filteredModalSales.length === 0" class="py-8 text-center text-gray-400 text-sm">
            Tidak ada transaksi yang cocok
          </div>

          <!-- Items -->
          <div
            v-for="s in filteredModalSales"
            :key="s.id"
            @click="toggleSelect(s.id)"
            class="flex items-center gap-3 px-5 py-3 cursor-pointer hover:bg-emerald-50/50 transition-colors"
            :class="selectedSaleIds.has(s.id) ? 'bg-emerald-50/80' : ''"
          >
            <!-- Checkbox -->
            <div class="shrink-0 transition-transform" :class="selectedSaleIds.has(s.id) ? 'scale-110' : ''">
              <CheckSquare v-if="selectedSaleIds.has(s.id)" class="w-5 h-5 text-[#006B3F]" />
              <Square v-else class="w-5 h-5 text-gray-300" />
            </div>

            <!-- Info -->
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-2">
                <p class="text-sm font-semibold text-gray-900 truncate">{{ s.nama_toko || '-' }}</p>
                <span class="text-[10px] px-1.5 py-0.5 rounded-full shrink-0"
                  :class="s.pembayaran === 'cash' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'">
                  {{ s.pembayaran === 'cash' ? 'Cash' : 'Tempo' }}
                </span>
              </div>
              <p class="text-xs text-gray-400 truncate mt-0.5">
                {{ s.products?.name || '-' }} · {{ s.quantity }} unit · {{ formatDateTime(s.created_at) }}
              </p>
            </div>

            <!-- Amount -->
            <div class="text-right shrink-0">
              <p class="text-sm font-bold text-[#006B3F]">{{ formatRp(getSaleUangMasuk(s)) }}</p>
              <p class="text-[10px] text-gray-400">uang masuk</p>
            </div>
          </div>
        </div>

        <!-- Footer: total & save -->
        <div class="border-t border-gray-100 bg-white px-5 py-4 shrink-0">
          <!-- Selected summary -->
          <div class="flex items-center justify-between mb-3">
            <span class="text-sm text-gray-500">
              <span class="font-bold text-gray-900">{{ selectedCount }}</span> transaksi dipilih
            </span>
            <span class="text-base font-extrabold text-[#006B3F]">{{ formatRp(totalSelected) }}</span>
          </div>
          <div class="flex gap-3">
            <button @click="showModal = false" class="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl transition-colors">
              Batal
            </button>
            <button
              @click="saveSetoran"
              :disabled="saving || selectedCount === 0"
              class="flex-1 py-2.5 bg-[#006B3F] hover:bg-[#00522F] text-white font-semibold rounded-xl transition-all shadow-md shadow-[#006B3F]/20 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Loader2 v-if="saving" class="w-4 h-4 animate-spin" />
              {{ saving ? 'Menyimpan...' : `Stor ${formatRp(totalSelected)}` }}
            </button>
          </div>
        </div>
      </div>
    </div>

  </Layout>
</template>
