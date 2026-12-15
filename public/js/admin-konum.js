// ── Toplu Konum Düzenleme ────────────────────────────────────────
// Haritada görünen işletmeler sürüklenir, değişenler tek seferde kaydedilir.
const bulkLoc = {
  map: null,
  pins: new Map(),      // id -> işletme (kayıtlı konumuyla)
  icons: {},            // kategori -> simge
  cats: new Set(),      // boş: hepsi
  moved: new Map(),     // id -> { lat, lng } (kaydedilmemiş)
  markers: new Map(),   // ekrandaki iğneler
  undo: [],             // her adım: [{ id, prev }]
  saving: false,
};
const BULK_LOC_LIST_MAX = 200;

function bulkLocPos(id) {
  const p = bulkLoc.pins.get(id);
  return bulkLoc.moved.get(id) || { lat: Number(p.lat), lng: Number(p.lng) };
}

async function loadBulkLoc(force) {
  if (bulkLoc.map) setTimeout(() => bulkLoc.map.invalidateSize(), 50);
  if (bulkLoc.moved.size) {
    if (!force) return;   // bölüm değiştirip dönünce kaydedilmemiş iş kaybolmasın
    if (!confirm(`${bulkLoc.moved.size} kaydedilmemiş değişiklik silinecek. Devam edilsin mi?`)) return;
  }
  const [pinRes, catRes] = await Promise.all([api('/api/admin/pins?status=approved'), api('/api/categories')]);
  if (!pinRes || !catRes) return;
  if (!pinRes.ok || !catRes.ok) { showToast('Konumlar yüklenemedi', 'error'); return; }
  const pins = await pinRes.json();
  const cats = await catRes.json();
  bulkLoc.icons = Object.fromEntries(cats.map(c => [c.name, c.icon || '📍']));
  bulkLoc.pins = new Map(pins
    .filter(p => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)))
    .map(p => [Number(p.id), p]));
  bulkLoc.moved.clear();
  bulkLoc.undo = [];
  clearBulkLocMarkers();
  initBulkLocMap();
  renderBulkLocCats();
  renderBulkLoc();
}

function initBulkLocMap() {
  if (bulkLoc.map) return;
  bulkLoc.map = L.map('bulkLocMap', { center: [36.8445, 34.6934], zoom: 16 });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap', maxNativeZoom: 19, maxZoom: 21,
  }).addTo(bulkLoc.map);
  const pts = [...bulkLoc.pins.values()].map(p => [Number(p.lat), Number(p.lng)]);
  if (pts.length) bulkLoc.map.fitBounds(pts, { padding: [20, 20], maxZoom: 17 });
  bulkLoc.map.on('moveend', renderBulkLoc);
}

function clearBulkLocMarkers() {
  bulkLoc.markers.forEach(m => m.remove());
  bulkLoc.markers.clear();
}

// Kategori seçimine uyan ve o an haritada görünen işletmeler
function bulkLocVisible() {
  if (!bulkLoc.map) return [];
  const b = bulkLoc.map.getBounds();
  return [...bulkLoc.pins.values()].filter(p =>
    (!bulkLoc.cats.size || bulkLoc.cats.has(p.category)) && b.contains(bulkLocPos(Number(p.id))));
}

function bulkLocIcon(id) {
  const p = bulkLoc.pins.get(id);
  return L.divIcon({
    className: 'bulk-pin' + (bulkLoc.moved.has(id) ? ' is-moved' : ''),
    html: `<span>${esc(bulkLoc.icons[p.category] || '📍')}</span>`,
    iconSize: [30, 30], iconAnchor: [15, 15],
  });
}

function addBulkLocMarker(id) {
  const p = bulkLoc.pins.get(id);
  const m = L.marker(bulkLocPos(id), { draggable: true, icon: bulkLocIcon(id) })
    .bindTooltip(`<b>${esc(p.title)}</b><br>${esc(p.category)}`, { direction: 'top', offset: [0, -14] });
  let start = null;
  m.on('dragstart', () => {
    const together = document.getElementById('bulkLocTogether').checked;
    const ids = together ? [...bulkLoc.markers.keys()] : [id];
    start = { from: bulkLocPos(id), group: ids.map(i => ({ id: i, at: bulkLocPos(i), prev: bulkLoc.moved.get(i) || null })) };
  });
  m.on('drag', () => {
    if (start.group.length < 2) return;
    const now = m.getLatLng(), dLat = now.lat - start.from.lat, dLng = now.lng - start.from.lng;
    start.group.forEach(g => { if (g.id !== id) bulkLoc.markers.get(g.id)?.setLatLng([g.at.lat + dLat, g.at.lng + dLng]); });
  });
  m.on('dragend', () => {
    const now = m.getLatLng(), dLat = now.lat - start.from.lat, dLng = now.lng - start.from.lng;
    start.group.forEach(g => bulkLoc.moved.set(g.id, { lat: +(g.at.lat + dLat).toFixed(6), lng: +(g.at.lng + dLng).toFixed(6) }));
    bulkLoc.undo.push(start.group.map(g => ({ id: g.id, prev: g.prev })));
    start = null;
    renderBulkLoc();
  });
  m.addTo(bulkLoc.map);
  bulkLoc.markers.set(id, m);
}

function renderBulkLocCats() {
  const counts = {};
  bulkLoc.pins.forEach(p => { counts[p.category] = (counts[p.category] || 0) + 1; });
  const names = Object.keys(counts).sort((a, b) => a.localeCompare(b, 'tr'));
  bulkLoc.cats.forEach(c => { if (!counts[c]) bulkLoc.cats.delete(c); });
  document.getElementById('bulkLocCats').innerHTML =
    `<button type="button" class="bulk-cat${bulkLoc.cats.size ? '' : ' on'}" aria-pressed="${!bulkLoc.cats.size}" data-cat="" onclick="toggleBulkLocCat(this.dataset.cat)">Tümü (${bulkLoc.pins.size})</button>` +
    names.map(n => `<button type="button" class="bulk-cat${bulkLoc.cats.has(n) ? ' on' : ''}" aria-pressed="${bulkLoc.cats.has(n)}" data-cat="${esc(n)}" onclick="toggleBulkLocCat(this.dataset.cat)">${esc(bulkLoc.icons[n] || '📍')} ${esc(n)} (${counts[n]})</button>`).join('');
}

function toggleBulkLocCat(name) {
  if (!name) bulkLoc.cats.clear();
  else if (bulkLoc.cats.has(name)) bulkLoc.cats.delete(name);
  else bulkLoc.cats.add(name);
  renderBulkLocCats();
  renderBulkLoc();
}

function renderBulkLoc() {
  const visible = bulkLocVisible();
  const ids = new Set(visible.map(p => Number(p.id)));
  bulkLoc.markers.forEach((m, id) => { if (!ids.has(id)) { m.remove(); bulkLoc.markers.delete(id); } });
  ids.forEach(id => {
    const m = bulkLoc.markers.get(id);
    if (!m) { addBulkLocMarker(id); return; }
    m.setLatLng(bulkLocPos(id));
    m.getElement()?.classList.toggle('is-moved', bulkLoc.moved.has(id));
  });

  visible.sort((a, b) => a.title.localeCompare(b.title, 'tr'));
  document.getElementById('bulkLocCount').textContent = `Ekranda ${visible.length} işletme`;
  document.getElementById('bulkLocList').innerHTML = visible.slice(0, BULK_LOC_LIST_MAX).map(p => {
    const id = Number(p.id);
    return `<button type="button" class="bulk-row${bulkLoc.moved.has(id) ? ' is-moved' : ''}" onclick="focusBulkLoc(${id})">
      <strong>${esc(p.title)}</strong><span>${esc(p.category)}${bulkLoc.moved.has(id) ? ' · taşındı' : ''}</span></button>`;
  }).join('') + (visible.length > BULK_LOC_LIST_MAX ? `<p class="bulk-note">İlk ${BULK_LOC_LIST_MAX} işletme listede. Yaklaştırınca liste kısalır.</p>` : '')
    || '<p class="bulk-note">Bu alanda işletme yok. Haritayı kaydırın ya da kategori seçimini değiştirin.</p>';

  const n = bulkLoc.moved.size;
  const save = document.getElementById('bulkLocSave');
  save.disabled = !n || bulkLoc.saving;
  save.textContent = bulkLoc.saving ? 'Kaydediliyor...' : n ? `${n} değişikliği kaydet` : 'Kaydet';
  document.getElementById('bulkLocUndo').disabled = !bulkLoc.undo.length || bulkLoc.saving;
  document.getElementById('bulkLocReset').disabled = !n || bulkLoc.saving;
}

function focusBulkLoc(id) {
  bulkLoc.map.setView(bulkLocPos(id), Math.max(bulkLoc.map.getZoom(), 18), { animate: false });
  bulkLoc.markers.get(id)?.openTooltip();
}

function undoBulkLoc() {
  const step = bulkLoc.undo.pop();
  if (!step) return;
  step.forEach(s => { if (s.prev) bulkLoc.moved.set(s.id, s.prev); else bulkLoc.moved.delete(s.id); });
  renderBulkLoc();
}

function resetBulkLoc() {
  if (!confirm(`${bulkLoc.moved.size} kaydedilmemiş değişiklik silinsin mi?`)) return;
  bulkLoc.moved.clear();
  bulkLoc.undo = [];
  renderBulkLoc();
}

async function saveBulkLoc() {
  const items = [...bulkLoc.moved].map(([id, pos]) => ({ id, lat: pos.lat, lng: pos.lng }));
  if (!items.length || bulkLoc.saving) return;
  if (!confirm(`${items.length} işletmenin yeni konumu yayına alınsın mı?`)) return;
  bulkLoc.saving = true;
  document.getElementById('bulkLocMap').classList.add('is-saving');
  renderBulkLoc();
  let ok = 0, failed = 0;
  try {
    for (let i = 0; i < items.length; i += 200) {
      const res = await api('/api/admin/pin-locations', { method: 'PUT', body: JSON.stringify({ items: items.slice(i, i + 200) }) });
      const data = res && res.ok ? await res.json() : null;
      if (!data) { failed = items.length - ok; break; }
      data.updated.forEach(id => {
        const pos = bulkLoc.moved.get(id), p = bulkLoc.pins.get(id);
        if (!pos || !p) return;
        p.lat = pos.lat; p.lng = pos.lng;
        if (allPinsCache[id]) { allPinsCache[id].lat = pos.lat; allPinsCache[id].lng = pos.lng; }
        bulkLoc.moved.delete(id);
        ok++;
      });
      failed += data.failed.length;
    }
  } catch { failed = items.length - ok; }
  bulkLoc.saving = false;
  document.getElementById('bulkLocMap').classList.remove('is-saving');
  bulkLoc.undo = [];
  renderBulkLoc();
  if (failed) showToast(`${ok} konum kaydedildi, ${failed} konum kaydedilemedi. Tekrar deneyin.`, 'error');
  else showToast(`✅ ${ok} konum kaydedildi`, 'success');
}

window.addEventListener('beforeunload', e => { if (bulkLoc.moved.size) e.preventDefault(); });
