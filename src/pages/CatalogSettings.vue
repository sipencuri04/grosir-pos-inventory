<script setup>
import { ref, onMounted, computed } from 'vue'
import Layout from '../components/Layout.vue'
import { supabase } from '../lib/supabaseClient'
import { Settings, Save, MessageCircle, Store, FileText, Link, Eye, Copy, Check } from 'lucide-vue-next'

const settings = ref({
  id: null,
  store_name: 'My Grosir',
  whatsapp_number: '',
  wa_message_template: 'Halo kak, saya mau pesan:\n\n{products}\n\nTotal: {total}\n\nMohon dikonfirmasi ya. Terima kasih! 🙏',
  store_address: '',
  catalog_active: true
})
const loading = ref(true)
const saving = ref(false)
const saved = ref(false)
const copied = ref(false)

const fetchSettings = async () => {
  loading.value = true
  const { data } = await supabase.from('store_settings').select('*').limit(1).single()
  if (data) settings.value = data
  loading.value = false
}

onMounted(() => fetchSettings())

const saveSettings = async () => {
  saving.value = true
  if (settings.value.id) {
    await supabase.from('store_settings').update({
      store_name: settings.value.store_name,
      whatsapp_number: settings.value.whatsapp_number,
      wa_message_template: settings.value.wa_message_template,
      store_address: settings.value.store_address,
      catalog_active: settings.value.catalog_active,
      updated_at: new Date().toISOString()
    }).eq('id', settings.value.id)
  } else {
    const { data } = await supabase.from('store_settings').insert([{
      store_name: settings.value.store_name,
      whatsapp_number: settings.value.whatsapp_number,
      wa_message_template: settings.value.wa_message_template,
      store_address: settings.value.store_address,
      catalog_active: settings.value.catalog_active
    }]).select().single()
    if (data) settings.value = data
  }
  saving.value = false
  saved.value = true
  setTimeout(() => saved.value = false, 2000)
}

const catalogUrl = computed(() => {
  return `${window.location.origin}/katalog`
})

const copyLink = () => {
  navigator.clipboard.writeText(catalogUrl.value)
  copied.value = true
  setTimeout(() => copied.value = false, 2000)
}

const previewTemplate = computed(() => {
  let tpl = settings.value.wa_message_template || ''
  return tpl
    .replace('{products}', '1. Indomie Goreng x5 = Rp 15.000\n2. Gula Pasir x2 = Rp 30.000')
    .replace('{total}', 'Rp 45.000')
    .replace('{customer_name}', 'Toko Makmur')
    .replace('{customer_address}', 'Jl. Raya No. 123')
})

const templateVars = [
  { var: '{products}', desc: 'Daftar produk yang dipesan' },
  { var: '{total}', desc: 'Total harga pesanan' },
  { var: '{customer_name}', desc: 'Nama pelanggan' },
  { var: '{customer_address}', desc: 'Alamat pelanggan' },
]
</script>

<template>
  <Layout>
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-900 tracking-tight">Pengaturan Katalog</h1>
        <p class="text-gray-500 mt-1">Atur WhatsApp, template pesan & katalog online untuk pelanggan</p>
      </div>

      <div v-if="loading" class="animate-pulse space-y-4">
        <div class="h-20 bg-gray-200 rounded-2xl"></div>
        <div class="h-40 bg-gray-200 rounded-2xl"></div>
      </div>

      <div v-else class="space-y-5">
        <!-- Catalog Link Card -->
        <div class="bg-gradient-to-r from-emerald-500 to-teal-600 rounded-2xl p-5 text-white shadow-lg shadow-emerald-500/20">
          <div class="flex items-start gap-3">
            <div class="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm shrink-0">
              <Link class="w-5 h-5" />
            </div>
            <div class="flex-1 min-w-0">
              <h3 class="font-bold">Link Katalog Online</h3>
              <p class="text-emerald-100 text-sm mt-1">Bagikan ke pelanggan agar bisa lihat & pesan produk</p>
              <div class="mt-3 flex items-center gap-2">
                <div class="flex-1 bg-white/20 backdrop-blur-sm rounded-xl px-3 py-2 text-sm font-mono truncate">
                  {{ catalogUrl }}
                </div>
                <button @click="copyLink" class="shrink-0 px-3 py-2 bg-white text-emerald-600 font-medium text-sm rounded-xl hover:bg-emerald-50 transition-colors flex items-center gap-1.5">
                  <Check v-if="copied" class="w-4 h-4" />
                  <Copy v-else class="w-4 h-4" />
                  {{ copied ? 'Tersalin!' : 'Salin' }}
                </button>
              </div>
              <div class="mt-3 flex gap-2">
                <router-link to="/katalog" target="_blank" class="px-3 py-2 bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-xl text-sm font-medium transition-colors flex items-center gap-1.5">
                  <Eye class="w-4 h-4" /> Preview
                </router-link>
              </div>
            </div>
          </div>
        </div>

        <!-- Store Settings -->
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div class="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center gap-3">
            <Store class="w-5 h-5 text-gray-600" />
            <h2 class="text-lg font-bold text-gray-900">Info Toko</h2>
          </div>
          <div class="p-6 space-y-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Nama Toko</label>
              <input v-model="settings.store_name" type="text" class="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all" placeholder="My Grosir">
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Alamat Toko</label>
              <input v-model="settings.store_address" type="text" class="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all" placeholder="Jl. Raya No. 123, Magelang">
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1 flex items-center gap-2">
                <MessageCircle class="w-4 h-4 text-green-600" /> Nomor WhatsApp Penerima Pesanan
              </label>
              <input v-model="settings.whatsapp_number" type="text" class="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all" placeholder="08123456789">
              <p class="text-xs text-gray-400 mt-1">Pesanan pelanggan akan dikirim ke nomor ini via WhatsApp</p>
            </div>
            <div class="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3">
              <div>
                <p class="text-sm font-medium text-gray-700">Katalog Aktif</p>
                <p class="text-xs text-gray-400">Matikan jika tidak ingin menerima pesanan</p>
              </div>
              <button @click="settings.catalog_active = !settings.catalog_active"
                class="w-12 h-7 rounded-full transition-colors relative"
                :class="settings.catalog_active ? 'bg-emerald-500' : 'bg-gray-300'"
              >
                <div class="w-5 h-5 bg-white rounded-full absolute top-1 transition-all shadow-sm"
                  :class="settings.catalog_active ? 'left-6' : 'left-1'"
                ></div>
              </button>
            </div>
          </div>
        </div>

        <!-- Message Template -->
        <div class="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div class="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center gap-3">
            <FileText class="w-5 h-5 text-gray-600" />
            <h2 class="text-lg font-bold text-gray-900">Template Pesan WhatsApp</h2>
          </div>
          <div class="p-6 space-y-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Template Pesan</label>
              <textarea v-model="settings.wa_message_template" rows="6" class="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all resize-none font-mono text-sm"></textarea>
            </div>
            <div class="bg-blue-50 rounded-xl p-4 border border-blue-100">
              <p class="text-xs font-bold text-blue-700 uppercase tracking-wider mb-2">Variabel yang tersedia:</p>
              <div class="space-y-1.5">
                <div v-for="v in templateVars" :key="v.var" class="flex items-center gap-2 text-sm">
                  <code class="bg-blue-100 text-blue-700 px-2 py-0.5 rounded-md text-xs font-bold">{{ v.var }}</code>
                  <span class="text-blue-600 text-xs">{{ v.desc }}</span>
                </div>
              </div>
            </div>
            <div class="bg-gray-50 rounded-xl p-4 border border-gray-200">
              <p class="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Preview Pesan:</p>
              <pre class="text-sm text-gray-700 whitespace-pre-wrap font-sans">{{ previewTemplate }}</pre>
            </div>
          </div>
        </div>

        <!-- Save Button -->
        <button @click="saveSettings" :disabled="saving" 
          class="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-all shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 disabled:opacity-70 active:scale-[0.98]"
        >
          <Check v-if="saved" class="w-5 h-5" />
          <Save v-else class="w-5 h-5" />
          {{ saved ? 'Tersimpan!' : saving ? 'Menyimpan...' : 'Simpan Pengaturan' }}
        </button>
      </div>
    </div>
  </Layout>
</template>
