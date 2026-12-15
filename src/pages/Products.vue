<script setup>
import { ref, onMounted, computed } from 'vue'
import Layout from '../components/Layout.vue'
import { supabase } from '../lib/supabaseClient'
import { Plus, Edit2, Trash2, X, Image, Eye, EyeOff, Upload, Loader2 } from 'lucide-vue-next'

const products = ref([])
const sales = ref([])
const restocks = ref([])
const showModal = ref(false)
const isEditing = ref(false)
const loading = ref(true)
const saving = ref(false)
const uploading = ref(false)
const imagePreview = ref(null)
const imageFile = ref(null)

const categories = ['Umum', 'Minuman', 'Makanan', 'Snack', 'Bumbu', 'Sabun & Detergen', 'Rokok', 'Susu', 'Minyak', 'Beras', 'Lainnya']

const form = ref({
  id: null,
  name: '',
  initial_stock: 0,
  harga_beli: 0,
  harga_jual: 0,
  image_url: null,
  show_in_catalog: true,
  category: 'Umum',
  items_per_dus: 10,
  items_per_pack: 12,
  harga_jual_pack: null,
  harga_jual_dus: null
})

const fetchProducts = async () => {
  loading.value = true
  const [{ data: pData }, { data: sData }, { data: rData }] = await Promise.all([
    supabase.from('products').select('*').order('created_at', { ascending: false }),
    supabase.from('sales').select('product_id, quantity'),
    supabase.from('restocks').select('product_id, quantity')
  ])
  
  if (pData) products.value = pData
  if (sData) sales.value = sData
  if (rData) restocks.value = rData
  
  loading.value = false
}

onMounted(() => fetchProducts())

const getRemainingStock = (productId, initial) => {
  const sold = sales.value.filter(s => s.product_id === productId).reduce((acc, curr) => acc + curr.quantity, 0)
  const restocked = restocks.value.filter(r => r.product_id === productId).reduce((acc, curr) => acc + curr.quantity, 0)
  return initial - sold + restocked
}

const getStockColor = (remaining) => {
  if (remaining > 50) return 'bg-emerald-100 text-emerald-800 border-emerald-200'
  if (remaining > 10) return 'bg-yellow-100 text-yellow-800 border-yellow-200'
  return 'bg-red-100 text-red-800 border-red-200'
}

const openAddModal = () => {
  isEditing.value = false
  form.value = { id: null, name: '', initial_stock: 0, harga_beli: 0, harga_jual: 0, image_url: null, show_in_catalog: true, category: 'Umum', items_per_dus: 10, items_per_pack: 12, harga_jual_pack: null, harga_jual_dus: null }
  imagePreview.value = null
  imageFile.value = null
  showModal.value = true
}

const openEditModal = (product) => {
  isEditing.value = true
  form.value = { ...product }
  imagePreview.value = product.image_url || null
  imageFile.value = null
  showModal.value = true
}

// Compress & crop image to 1:1 square, max 800x800, JPEG under 2MB
const compressAndCropImage = (file, maxSize = 800, maxBytes = 2 * 1024 * 1024) => {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = maxSize
      canvas.height = maxSize
      const ctx = canvas.getContext('2d')

      // Fill with white background (for transparent PNGs)
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, maxSize, maxSize)

      // Center-crop to square
      const srcSize = Math.min(img.width, img.height)
      const srcX = (img.width - srcSize) / 2
      const srcY = (img.height - srcSize) / 2

      ctx.drawImage(img, srcX, srcY, srcSize, srcSize, 0, 0, maxSize, maxSize)

      // Try compressing with decreasing quality until under maxBytes
      let quality = 0.9
      const tryCompress = () => {
        canvas.toBlob(
          (blob) => {
            if (!blob) return reject(new Error('Gagal compress gambar'))
            if (blob.size > maxBytes && quality > 0.3) {
              quality -= 0.1
              tryCompress()
            } else {
              resolve(new File([blob], `product-${Date.now()}.jpg`, { type: 'image/jpeg' }))
            }
          },
          'image/jpeg',
          quality
        )
      }
      tryCompress()
    }
    img.onerror = () => reject(new Error('Gagal membaca gambar'))
    img.src = URL.createObjectURL(file)
  })
}

const compressing = ref(false)

// Handle file selection with auto-compress
const onFileSelect = async (event) => {
  const file = event.target.files[0]
  if (!file) return

  // Validate file type
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
    alert('Format gambar harus JPEG, PNG, WebP, atau GIF!')
    event.target.value = ''
    return
  }

  try {
    compressing.value = true
    // Auto crop 1:1 & compress to under 2MB
    const compressed = await compressAndCropImage(file, 800, 2 * 1024 * 1024)
    imageFile.value = compressed
    imagePreview.value = URL.createObjectURL(compressed)
  } catch (err) {
    alert('Gagal memproses gambar: ' + err.message)
  } finally {
    compressing.value = false
    event.target.value = ''
  }
}

// Upload image to Supabase Storage
const uploadImage = async () => {
  if (!imageFile.value) return form.value.image_url

  uploading.value = true
  const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}.jpg`
  const filePath = `products/${fileName}`

  // Delete old image if exists
  if (form.value.image_url && isEditing.value) {
    try {
      const oldPath = form.value.image_url.split('/product-images/')[1]
      if (oldPath) {
        await supabase.storage.from('product-images').remove([oldPath])
      }
    } catch (e) {
      console.warn('Failed to delete old image:', e)
    }
  }

  const { data, error } = await supabase.storage
    .from('product-images')
    .upload(filePath, imageFile.value, {
      cacheControl: '3600',
      upsert: false,
      contentType: 'image/jpeg'
    })

  uploading.value = false

  if (error) {
    console.error('Upload error:', error)
    alert('Gagal upload gambar: ' + error.message)
    return form.value.image_url
  }

  // Get public URL
  const { data: urlData } = supabase.storage
    .from('product-images')
    .getPublicUrl(filePath)

  return urlData.publicUrl
}

// Remove image
const removeImage = () => {
  imagePreview.value = null
  imageFile.value = null
  form.value.image_url = null
}

const saveProduct = async () => {
  saving.value = true

  // Upload image first if there's a new file
  let imageUrl = form.value.image_url
  if (imageFile.value) {
    imageUrl = await uploadImage()
  }

  const productData = {
    name: form.value.name,
    initial_stock: form.value.initial_stock,
    harga_beli: form.value.harga_beli,
    harga_jual: form.value.harga_jual,
    image_url: imageUrl,
    show_in_catalog: form.value.show_in_catalog,
    category: form.value.category,
    items_per_dus: form.value.items_per_dus || 10,
    items_per_pack: form.value.items_per_pack || 12,
    harga_jual_pack: form.value.harga_jual_pack || null,
    harga_jual_dus: form.value.harga_jual_dus || null
  }

  if (isEditing.value) {
    await supabase.from('products').update(productData).eq('id', form.value.id)
  } else {
    await supabase.from('products').insert([productData])
  }
  saving.value = false
  showModal.value = false
  fetchProducts()
}

const deleteProduct = async (id) => {
  if (confirm('Yakin ingin menghapus produk ini? Sales terkait akan terpengaruh/error jika tidak cascade.')) {
    // Delete image from storage
    const product = products.value.find(p => p.id === id)
    if (product?.image_url) {
      try {
        const oldPath = product.image_url.split('/product-images/')[1]
        if (oldPath) {
          await supabase.storage.from('product-images').remove([oldPath])
        }
      } catch (e) {
        console.warn('Failed to delete image:', e)
      }
    }
    await supabase.from('products').delete().eq('id', id)
    fetchProducts()
  }
}

// Toggle show_in_catalog
const toggleCatalog = async (product) => {
  const newVal = !product.show_in_catalog
  await supabase.from('products').update({ show_in_catalog: newVal }).eq('id', product.id)
  product.show_in_catalog = newVal
}

const formatRp = (val) => 'Rp ' + (val || 0).toLocaleString('id-ID')
</script>

<template>
  <Layout>
    <div class="flex justify-between items-center mb-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">Manajemen Produk</h1>
        <p class="text-gray-500 mt-1">Kelola data stok awal supplier</p>
      </div>
      <button 
        @click="openAddModal"
        class="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-xl hover:bg-emerald-700 transition-colors shadow-md shadow-emerald-500/20"
      >
        <Plus class="w-5 h-5" />
        <span class="hidden sm:inline">Tambah Produk</span>
      </button>
    </div>

    <!-- MOBILE: Card List -->
    <div class="md:hidden space-y-3">
      <div v-if="loading" class="space-y-3">
        <div v-for="i in 5" :key="i" class="bg-white rounded-2xl p-4 animate-pulse border border-gray-100 flex gap-3">
          <div class="w-14 h-14 bg-gray-100 rounded-xl shrink-0"></div>
          <div class="flex-1 space-y-2 pt-1"><div class="h-3 bg-gray-100 rounded w-2/3"></div><div class="h-3 bg-gray-100 rounded w-1/3"></div></div>
        </div>
      </div>
      <div v-else-if="products.length === 0" class="bg-white rounded-2xl p-12 text-center text-gray-400 border border-gray-100">
        <p class="text-sm">Belum ada produk.</p>
      </div>
      <div v-for="product in products" :key="product.id"
        class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 flex items-center gap-3">
        <!-- Image -->
        <div class="w-14 h-14 rounded-xl overflow-hidden bg-gray-100 border border-gray-200 shrink-0 flex items-center justify-center">
          <img v-if="product.image_url" :src="product.image_url" :alt="product.name" class="w-full h-full object-cover" />
          <Image v-else class="w-6 h-6 text-gray-300" />
        </div>
        <!-- Info -->
        <div class="flex-1 min-w-0">
          <p class="font-bold text-gray-900 text-sm truncate">{{ product.name }}</p>
          <p class="text-[10px] text-gray-400 mt-0.5">{{ product.category }}</p>
          <div class="flex items-center gap-2 mt-1">
            <span class="text-xs font-bold text-[#006B3F]">{{ formatRp(product.harga_jual) }}</span>
            <span class="text-[9px] px-2 py-0.5 rounded-full font-bold border" :class="getStockColor(getRemainingStock(product.id, product.initial_stock))">
              {{ getRemainingStock(product.id, product.initial_stock) }} unit
            </span>
          </div>
        </div>
        <!-- Actions -->
        <div class="flex flex-col gap-1.5 shrink-0">
          <button @click="toggleCatalog(product)"
            class="text-[9px] px-2 py-1 rounded-full font-bold transition-all"
            :class="product.show_in_catalog ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-400'">
            {{ product.show_in_catalog ? '👁 Aktif' : '🚫 Off' }}
          </button>
          <div class="flex gap-1">
            <button @click="openEditModal(product)" class="p-1.5 text-blue-600 bg-blue-50 rounded-lg"><Edit2 class="w-3.5 h-3.5" /></button>
            <button @click="deleteProduct(product.id)" class="p-1.5 text-red-600 bg-red-50 rounded-lg"><Trash2 class="w-3.5 h-3.5" /></button>
          </div>
        </div>
      </div>
    </div>

    <!-- DESKTOP: Table -->
    <div class="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-gray-50 border-b border-gray-200">
              <th class="py-4 px-4 text-sm font-semibold text-gray-600">Gambar</th>
              <th class="py-4 px-4 text-sm font-semibold text-gray-600">Nama Produk</th>
              <th class="py-4 px-4 text-sm font-semibold text-gray-600">Harga Beli</th>
              <th class="py-4 px-4 text-sm font-semibold text-gray-600">Harga Jual</th>
              <th class="py-4 px-4 text-sm font-semibold text-gray-600">Sisa Stok</th>
              <th class="py-4 px-4 text-sm font-semibold text-gray-600 text-center">Katalog</th>
              <th class="py-4 px-4 text-sm font-semibold text-gray-600 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
             <tr v-if="loading">
               <td colspan="7" class="py-8 text-center text-gray-500 animate-pulse">Loading data...</td>
             </tr>
             <tr v-else-if="products.length === 0">
               <td colspan="7" class="py-8 text-center text-gray-500">Belum ada produk.</td>
             </tr>
             <tr v-for="product in products" :key="product.id" class="hover:bg-gray-50/50 transition-colors group">
               <td class="py-3 px-4">
                 <div class="w-12 h-12 rounded-xl overflow-hidden bg-gray-100 flex items-center justify-center border border-gray-200">
                   <img v-if="product.image_url" :src="product.image_url" :alt="product.name" class="w-full h-full object-cover" />
                   <Image v-else class="w-5 h-5 text-gray-300" />
                 </div>
               </td>
               <td class="py-3 px-4">
                 <div class="font-medium text-gray-900">{{ product.name }}</div>
                 <div class="text-xs text-gray-400">{{ product.category }}</div>
               </td>
               <td class="py-3 px-4 text-gray-600 text-sm">{{ formatRp(product.harga_beli) }}</td>
               <td class="py-3 px-4 text-gray-600 text-sm">{{ formatRp(product.harga_jual) }}</td>
               <td class="py-3 px-4">
                  <span class="px-3 py-1 rounded-full text-xs font-medium border" :class="getStockColor(getRemainingStock(product.id, product.initial_stock))">
                    {{ getRemainingStock(product.id, product.initial_stock) }} unit
                  </span>
               </td>
               <td class="py-3 px-4 text-center">
                 <button @click="toggleCatalog(product)"
                   class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all active:scale-95"
                   :class="product.show_in_catalog ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-gray-100 text-gray-400 hover:bg-gray-200'">
                   <Eye v-if="product.show_in_catalog" class="w-3.5 h-3.5" />
                   <EyeOff v-else class="w-3.5 h-3.5" />
                   {{ product.show_in_catalog ? 'Aktif' : 'Nonaktif' }}
                 </button>
               </td>
               <td class="py-3 px-4">
                 <div class="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                   <button @click="openEditModal(product)" class="p-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"><Edit2 class="w-4 h-4" /></button>
                   <button @click="deleteProduct(product.id)" class="p-2 text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"><Trash2 class="w-4 h-4" /></button>
                 </div>
               </td>
             </tr>
          </tbody>
        </table>
      </div>
    </div>


    <!-- Modal -->
    <div v-if="showModal" class="fixed inset-0 bg-gray-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div class="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div class="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 shrink-0">
          <h3 class="text-lg font-semibold text-gray-900">{{ isEditing ? 'Edit Produk' : 'Tambah Produk' }}</h3>
          <button @click="showModal = false" class="text-gray-400 hover:text-gray-600 transition-colors">
            <X class="w-5 h-5"/>
          </button>
        </div>
        <form @submit.prevent="saveProduct" class="p-6 space-y-4 overflow-y-auto">
          <!-- Image Upload -->
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">Gambar Produk</label>
            <div class="relative">
              <!-- Compressing State -->
              <div v-if="compressing" class="flex flex-col items-center justify-center w-full aspect-square bg-gray-50 border-2 border-dashed border-emerald-300 rounded-xl">
                <Loader2 class="w-8 h-8 text-emerald-500 animate-spin mb-2" />
                <span class="text-sm text-gray-500 font-medium">Memproses gambar...</span>
                <span class="text-xs text-gray-400 mt-1">Auto crop & compress</span>
              </div>
              <!-- Preview -->
              <div v-else-if="imagePreview" class="relative w-full aspect-square bg-gray-100 rounded-xl overflow-hidden border-2 border-dashed border-emerald-300 group">
                <img :src="imagePreview" class="w-full h-full object-cover" />
                <div class="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                  <label class="px-3 py-1.5 bg-white text-gray-700 rounded-lg text-xs font-medium cursor-pointer hover:bg-gray-100 transition-colors">
                    Ganti
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden" @change="onFileSelect" />
                  </label>
                  <button type="button" @click="removeImage" class="px-3 py-1.5 bg-red-500 text-white rounded-lg text-xs font-medium hover:bg-red-600 transition-colors">
                    Hapus
                  </button>
                </div>
              </div>
              <!-- Upload Button -->
              <label v-else class="flex flex-col items-center justify-center w-full aspect-square bg-gray-50 border-2 border-dashed border-gray-300 rounded-xl cursor-pointer hover:bg-gray-100 hover:border-emerald-400 transition-all">
                <Upload class="w-8 h-8 text-gray-400 mb-2" />
                <span class="text-sm text-gray-500 font-medium">Klik untuk upload gambar</span>
                <span class="text-xs text-gray-400 mt-1">Auto crop 1:1 & compress · Max 2MB</span>
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden" @change="onFileSelect" />
              </label>
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Nama Produk</label>
            <input 
              v-model="form.name" 
              type="text" 
              required
              class="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all outline-none"
              placeholder="Contoh: Indomie Goreng"
            >
          </div>
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Kategori</label>
              <select 
                v-model="form.category"
                class="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all outline-none bg-white"
              >
                <option v-for="cat in categories" :key="cat" :value="cat">{{ cat }}</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Stok Awal</label>
              <input 
                v-model="form.initial_stock" 
                type="number" 
                required
                min="0"
                class="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all outline-none"
              >
            </div>
          </div>
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Harga Beli</label>
              <input 
                v-model="form.harga_beli" 
                type="number" 
                required
                min="0"
                class="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all outline-none"
              >
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Harga Jual</label>
              <input 
                v-model="form.harga_jual" 
                type="number" 
                required
                min="0"
                class="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all outline-none"
            </div>
          </div>
          <!-- Unit Konversi & Harga Khusus Pack/Dus -->
          <div class="bg-gray-50/50 p-4 rounded-xl border border-gray-200/50 space-y-3">
            <p class="text-xs font-bold text-gray-700 uppercase tracking-wide">Pengaturan Grosir</p>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold text-gray-500 mb-1">Isi 1 Dus (Pack)</label>
                <input 
                  v-model="form.items_per_dus" 
                  type="number" 
                  min="1"
                  class="w-full px-3 py-2 border border-gray-350 rounded-xl bg-white text-xs outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                  placeholder="10"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold text-gray-500 mb-1">Isi 1 Pack (Pcs)</label>
                <input 
                  v-model="form.items_per_pack" 
                  type="number" 
                  min="1"
                  class="w-full px-3 py-2 border border-gray-350 rounded-xl bg-white text-xs outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                  placeholder="12"
                />
              </div>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold text-gray-500 mb-1">Harga Jual / Pack <span class="text-gray-400 font-normal">(Opsional)</span></label>
                <input 
                  v-model="form.harga_jual_pack" 
                  type="number" 
                  min="0"
                  class="w-full px-3 py-2 border border-gray-350 rounded-xl bg-white text-xs outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                  placeholder="Contoh: 54000"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold text-gray-500 mb-1">Harga Jual / Dus <span class="text-gray-400 font-normal">(Opsional)</span></label>
                <input 
                  v-model="form.harga_jual_dus" 
                  type="number" 
                  min="0"
                  class="w-full px-3 py-2 border border-gray-350 rounded-xl bg-white text-xs outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                  placeholder="Contoh: 500000"
                />
              </div>
            </div>
          </div>

          <!-- Show in Catalog Toggle -->
          <div class="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3">
            <div>
              <p class="text-sm font-medium text-gray-700">Tampilkan di Katalog</p>
              <p class="text-xs text-gray-400">Produk akan muncul di halaman katalog publik</p>
            </div>
            <button 
              type="button"
              @click="form.show_in_catalog = !form.show_in_catalog"
              class="relative w-11 h-6 rounded-full transition-colors duration-200 focus:outline-none"
              :class="form.show_in_catalog ? 'bg-emerald-500' : 'bg-gray-300'"
            >
              <span 
                class="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-md transition-transform duration-200"
                :class="form.show_in_catalog ? 'translate-x-5' : 'translate-x-0'"
              ></span>
            </button>
          </div>

          <div class="pt-4 flex gap-3">
             <button 
               type="button" 
               @click="showModal = false"
               class="flex-1 px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors font-medium"
             >
               Batal
             </button>
             <button 
               type="submit" 
               :disabled="saving || uploading"
               class="flex-1 px-4 py-2 text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-all shadow-md shadow-emerald-500/20 font-medium disabled:opacity-70 flex items-center justify-center gap-2"
             >
               <Loader2 v-if="saving || uploading" class="w-4 h-4 animate-spin" />
               {{ uploading ? 'Uploading...' : saving ? 'Menyimpan...' : 'Simpan' }}
             </button>
          </div>
        </form>
      </div>
    </div>

  </Layout>
</template>
