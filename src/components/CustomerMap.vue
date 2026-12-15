<script setup>
import { onMounted, watch, ref } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const props = defineProps({ customers: Array, pickMode: Boolean })
const emit = defineEmits(['pick'])
const mapEl = ref(null)
let map = null, markers = []

const initMap = () => {
  if (map) return
  map = L.map(mapEl.value).setView([-7.4861, 110.2176], 12)
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap'
  }).addTo(map)
  if (props.pickMode) {
    map.on('click', (e) => emit('pick', { lat: e.latlng.lat, lng: e.latlng.lng }))
  }
}

const updateMarkers = () => {
  if (!map) return
  markers.forEach(m => map.removeLayer(m))
  markers = []
  const bounds = []
  ;(props.customers || []).forEach(c => {
    if (!c.latitude || !c.longitude) return
    const icon = L.divIcon({
      className: '',
      html: `<div style="background:${c.totalPiutang > 0 ? '#ef4444' : '#10b981'};color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:12px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3)">${c.nama.charAt(0)}</div>`,
      iconSize: [28, 28], iconAnchor: [14, 14]
    })
    const m = L.marker([c.latitude, c.longitude], { icon }).addTo(map)
    m.bindPopup(`<b>${c.nama}</b><br>${c.alamat || ''}<br>${c.nomor_wa || ''}${c.totalPiutang > 0 ? '<br><span style="color:red">Piutang: Rp ' + c.totalPiutang.toLocaleString('id-ID') + '</span>' : ''}`)
    markers.push(m)
    bounds.push([c.latitude, c.longitude])
  })
  if (bounds.length) map.fitBounds(bounds, { padding: [30, 30] })
}

onMounted(() => { initMap(); updateMarkers() })
watch(() => props.customers, updateMarkers, { deep: true })
</script>
<template>
  <div ref="mapEl" style="width:100%;height:100%;min-height:300px;border-radius:16px;z-index:1"></div>
</template>
