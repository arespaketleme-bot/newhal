import * as T from 'three';
import { Dunya, Karolar, karakter, gucModeli, MEYVELER } from './dunya.js';
const F = window.Fizik, $ = (i) => document.getElementById(i);
const GUC = [['Tantuni', 'hızlandın'], ['Şalgam', 'sıradaki itişin çok güçlü'], ['Cezerye', 'bir itişten korunursun']];

// ── Sahne ──
const cizer = new T.WebGLRenderer({ canvas: $('sahne'), antialias: true, powerPreference: 'high-performance' });
cizer.shadowMap.enabled = true; cizer.shadowMap.type = T.PCFSoftShadowMap;
const sahne = new T.Scene(), kam = new T.PerspectiveCamera(55, 1, .5, 330);
const dunya = new Dunya(sahne), karolar = new Karolar(sahne);
function boyut() {
  cizer.setPixelRatio(Math.min(devicePixelRatio, document.body.classList.contains('dokun') ? 1.5 : 2));
  cizer.setSize(innerWidth, innerHeight, false); kam.aspect = innerWidth / innerHeight; kam.updateProjectionMatrix();
}
addEventListener('resize', boyut);
function harita(no, k) { dunya.kur(no); karolar.harita = no; karolar.ayarla(k, true); const h = F.HARITALAR[no]; $('yer').innerHTML = `${h.ad}<small>${h.yer}, Mersin</small>`; }
harita(0, F.HARITALAR[0].karolar());

// ── Durum ──
let ws = null, benId = 0, kod = '', faz = 'giris', sure = 0, kurucu = 0, liste = [], kasten = false, deneme = 0;
let ben = null, seq = 0, bekleyen = [], birikim = 0, itBekleme = 0, onceki = null;
const duzelt = new T.Vector3();
const oyuncular = new Map(), kutular = new Map();
let anlar = [];
const kimlik = (() => { try { let k = sessionStorage.sonadacik; if (!k) sessionStorage.sonadacik = k = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16)).join(''); return k; } catch { return String(Math.random()); } })();
try { $('ad').value = localStorage.sonadacikAd || ''; } catch {}

// ── Ses ──
let sesli = true, ac = null;
function ton(f1, f2, s, tur = 'sine', v = .16, gec = 0) {
  if (!sesli || !ac) return;
  const t = ac.currentTime + gec, o = ac.createOscillator(), g = ac.createGain();
  o.type = tur; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + s);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + s); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + s);
}
const SES = {
  it: () => ton(320, 110, .14, 'triangle'), vur: () => { ton(150, 50, .22, 'square', .1); ton(700, 240, .16, 'sine', .14); },
  zip: () => ton(260, 560, .13, 'sine', .09), dus: () => { ton(800, 90, .7, 'sine', .15); ton(170, 40, .3, 'triangle', .2, .65); },
  al: () => [523, 659, 880].forEach((f, i) => ton(f, f, .12, 'triangle', .13, i * .07)), say: () => ton(440, 440, .13, 'triangle', .13), git: () => ton(880, 880, .35, 'triangle', .15),
  kazan: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => ton(f, f, .2, 'triangle', .15, i * .12)),
};
const sesAc = () => { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); };
$('ses').onclick = () => { sesli = !sesli; $('ses').textContent = sesli ? 'Ses açık' : 'Ses kapalı'; $('ses').setAttribute('aria-label', sesli ? 'Sesi kapat' : 'Sesi aç'); $('ses').blur(); };

// ── Ekran yazıları ──
let duyuruSaat;
function duyuru(b, a = '', ms = 0) {
  const d = $('duyuru'); clearTimeout(duyuruSaat); d.textContent = b; if (a) { const s = document.createElement('small'); s.textContent = a; d.append(s); }
  d.classList.remove('pat'); void d.offsetWidth; if (b || a) d.classList.add('pat');
  if (ms) duyuruSaat = setTimeout(() => { d.textContent = ''; }, ms);
}
const meyve = (r) => { const i = document.createElement('i'); i.className = 'meyve'; i.style.background = MEYVELER[r % 8].renk; return i; };
function ekran() {
  $('giris').hidden = faz !== 'giris'; $('lobi').hidden = faz !== 'bekle';
  const o = faz !== 'giris' && faz !== 'bekle'; $('ust').hidden = $('alt').hidden = $('tuslar').hidden = !o;
}
function listeCiz() {
  const u = $('lobiliste'); u.textContent = '';
  for (const p of liste) { const li = document.createElement('li'), s = document.createElement('small'); li.append(meyve(p.renk), p.ad + (p.id === benId ? ' (sen)' : '')); s.textContent = p.id === kurucu ? 'Oda sahibi' : MEYVELER[p.renk % 8].ad; li.append(s); u.append(li); }
  $('basla').hidden = kurucu !== benId;
  $('lobinot').textContent = kurucu !== benId ? 'Oda sahibi oyunu başlatınca giriyorsun.' : liste.length < 2 ? 'Tek başına başlarsan 3 bilgisayar rakip gelir.' : `${liste.length} kişi hazır. 3 tur kazanan maçı alır.`;
  const p = $('puanlar'); p.textContent = '';
  for (const o of [...liste].sort((a, b) => b.puan - a.puan)) { const d = document.createElement('div'), b = document.createElement('b'); b.textContent = o.puan; if (!o.canli) d.className = 'elendi'; const ad = document.createElement('span'); ad.textContent = o.ad; d.append(meyve(o.renk), ad, b); p.append(d); }
  $('kalan').textContent = `${liste.filter((o) => o.canli).length} kişi kaldı`;
}

// ── Bağlantı ──
function baglan(k) {
  sesAc(); $('hata').textContent = ''; const ad = $('ad').value.trim(); try { localStorage.sonadacikAd = ad; } catch {}
  $('kur').disabled = $('gir').disabled = true;
  const u = new URL('ws', location.href); u.protocol = u.protocol.replace('http', 'ws'); u.search = u.hash = '';
  const w = ws = new WebSocket(u); let oldu = false, hata = '';
  w.onopen = () => w.send(JSON.stringify({ t: 'katil', kod: k, ad, kimlik }));
  w.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'hata') hata = m.h; else { if (m.t === 'hosgeldin') { oldu = true; deneme = 0; } isle(m); } };
  w.onclose = () => {
    if (w !== ws) return; $('kur').disabled = $('gir').disabled = false;
    if (!hata && kod && deneme < 5) { deneme++; duyuru('', 'Bağlantı koptu, yeniden bağlanıyor'); setTimeout(() => baglan(kod), 1200); return; }
    kod = ''; faz = 'giris'; temizle(); duyuru(''); ekran(); $('hata').textContent = hata || 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.';
    if (hata) { $('davet').hidden = true; $('kodla').hidden = false; $('kur').textContent = 'Oda kur'; davetKod = ''; }
  };
}
function temizle() { for (const o of oyuncular.values()) { sahne.remove(o.m.g); o.et.remove(); } oyuncular.clear(); for (const k of kutular.values()) sahne.remove(k); kutular.clear(); ben = null; bekleyen = []; anlar = []; }
function isle(m) {
  if (m.t === 'hosgeldin') {
    temizle(); benId = m.id; kod = m.kod; faz = m.faz; sure = m.sure; $('lobikod').textContent = kod; harita(m.harita, m.k); $('kur').disabled = $('gir').disabled = false; history.replaceState(null, '', '?oda=' + kod);
    duyuru('', faz === 'bekle' ? '' : 'Tur sürüyor. Bir sonrakinde sen de varsın.', 4000); ekran();
  } else if (m.t === 'liste') {
    liste = m.o; kurucu = m.kurucu;
    for (const p of liste) if (!oyuncular.has(p.id)) {
      const k = karakter(p.renk), et = document.createElement('span'); et.textContent = p.ad; if (p.id === benId) et.className = 'ben'; $('adlar').append(et);
      k.g.visible = false; sahne.add(k.g); oyuncular.set(p.id, { m: k, et, p: new T.Vector3(), yon: 0, bay: 0, var: false });
    }
    for (const [id, o] of oyuncular) if (!liste.some((p) => p.id === id)) { sahne.remove(o.m.g); o.et.remove(); oyuncular.delete(id); }
    listeCiz();
  } else if (m.t === 'faz') {
    faz = m.faz; sure = m.sure; ekran();
    if (faz === 'geri') { harita(m.harita, m.k); anlar = []; ben = null; bekleyen = []; itBekleme = 0; onceki = null; duyuru(F.HARITALAR[m.harita].ad, 'Kareler kızarınca kaç!'); }
    if (faz === 'oyun') { duyuru('Başla!', '', 900); SES.git(); }
    if (faz === 'son') { duyuru(m.id == null ? 'Berabere!' : m.id === benId ? 'Turu kazandın!' : `${m.ad} kazandı`); if (m.id === benId) SES.kazan(); }
    if (faz === 'sampiyon') { duyuru(m.id === benId ? 'Şampiyon sensin!' : `Şampiyon: ${m.ad}`, 'Mersin seninle gurur duyuyor.'.replace('seninle', m.id === benId ? 'seninle' : 'onunla')); SES.kazan(); }
    if (faz === 'bekle') { duyuru(''); temizle(); }
  } else if (m.t === 'd') durum(m);
}
function durum(m) {
  sure = m.s; if (m.k) karolar.ayarla(m.k, false);
  const an = { z: performance.now(), o: new Map(m.o.map((a) => [a[0], a])) }; anlar.push(an); if (anlar.length > 30) anlar.shift();
  for (const [id, o] of oyuncular) { const a = an.o.get(id); o.var = !!a; if (a) o.bay = a[5]; }
  const var_ = new Set(m.kt.map((k) => k[0]));
  for (const k of m.kt) if (!kutular.has(k[0])) { const g = gucModeli(k[3]); g.position.set(k[1], 9, k[2]); sahne.add(g); kutular.set(k[0], g); }
  for (const [no, g] of kutular) if (!var_.has(no)) { sahne.remove(g); kutular.delete(no); }
  if (m.b) {
    const eski = ben && new T.Vector3(ben.x, ben.y, ben.z), b = m.b; itBekleme = b.bekleme;
    bekleyen = bekleyen.filter((g) => g.s > b.q); ben = b; for (const g of bekleyen) F.adim(ben, g, karolar.d);
    if (eski) { duzelt.add(eski.sub(new T.Vector3(ben.x, ben.y, ben.z))); if (duzelt.length() > 4) duzelt.set(0, 0, 0); } else { duzelt.set(0, 0, 0); onceki = null; }
  } else { ben = null; bekleyen = []; }
  for (const e of m.e || []) {
    const o = oyuncular.get(e.id);
    if (e.e === 'it') { if (o) o.m.itme = 1; e.vur.length ? SES.vur() : SES.it(); if (e.vur.includes(benId)) sars = .5; }
    if (e.e === 'dus') { SES.dus(); if (o) sicrat(o.p.x, o.p.z); const ad = (i) => liste.find((p) => p.id === i)?.ad; if (e.id === benId) duyuru('Suya düştün!', e.vuran ? `Seni iten: ${ad(e.vuran) || 'biri'}. Tur bitene kadar izle.` : 'Tur bitene kadar izle.', 2600); else if (e.vuran === benId) duyuru('', `${ad(e.id)} senin itişinle düştü!`, 1800); }
    if (e.e === 'al') { SES.al(); if (e.id === benId) duyuru('', `${GUC[e.g][0]}: ${GUC[e.g][1]}`, 2000); }
    if (e.e === 'kalkan') { ton(900, 500, .25, 'triangle'); if (e.id === benId) duyuru('', 'Cezerye seni korudu', 1500); }
  }
}

// ── Kumanda ──
const tus = new Set(); let zip = false, itIste = false, cub = { x: 0, z: 0, id: null };
const oyunda = () => faz === 'oyun' || faz === 'geri' || faz === 'son';
addEventListener('keydown', (e) => {
  if (!oyunda() || e.target.tagName === 'INPUT') return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return; tus.add(e.code); if (e.code === 'Space') zip = true; if (e.code === 'KeyE' || e.code === 'KeyF') itIste = true;
});
addEventListener('keyup', (e) => tus.delete(e.code)); addEventListener('blur', () => { tus.clear(); cub = { x: 0, z: 0, id: null }; });
const dokunmatik = () => { if (!document.body.classList.contains('dokun')) { document.body.classList.add('dokun'); boyut(); } };
if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('dokun');
$('sahne').addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') { if (oyunda()) itIste = true; return; } dokunmatik();
  if (cub.id === null && e.clientX < innerWidth * .6) { cub = { x: 0, z: 0, id: e.pointerId, bx: e.clientX, by: e.clientY }; $('sahne').setPointerCapture(e.pointerId); }
});
$('sahne').addEventListener('pointermove', (e) => { if (e.pointerId !== cub.id) return; let x = (e.clientX - cub.bx) / 48, z = (e.clientY - cub.by) / 48; const b = Math.hypot(x, z); if (b > 1) { x /= b; z /= b; } cub.x = x; cub.z = z; });
for (const t of ['pointerup', 'pointercancel']) $('sahne').addEventListener(t, (e) => { if (e.pointerId === cub.id) cub = { x: 0, z: 0, id: null }; });
$('bzip').addEventListener('pointerdown', () => { zip = true; }); $('bit').addEventListener('pointerdown', () => { itIste = true; });
addEventListener('contextmenu', (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
function komut() {
  const v = (...a) => a.some((k) => tus.has(k)) ? 1 : 0;
  let x = v('KeyD', 'ArrowRight') - v('KeyA', 'ArrowLeft') + cub.x, z = v('KeyS', 'ArrowDown') - v('KeyW', 'ArrowUp') + cub.z;
  const b = Math.hypot(x, z); if (b > 1) { x /= b; z /= b; }
  const g = { s: ++seq, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, zip: zip || tus.has('Space'), it: itIste }; zip = itIste = false; return g;
}

// ── Suya düşme sıçraması ──
const damla = new T.InstancedMesh(new T.SphereGeometry(.2, 6, 5), new T.MeshBasicMaterial({ color: '#e8fbff' }), 60), damlalar = []; damla.frustumCulled = false; damla.count = 0; sahne.add(damla);
function sicrat(x, z) { for (let i = 0; i < 20 && damlalar.length < 60; i++) { const a = Math.random() * 6.3, h = 1 + Math.random() * 3; damlalar.push({ x, y: -3.8, z, vx: Math.sin(a) * h, vy: 6 + Math.random() * 6, vz: Math.cos(a) * h }); } }

// ── Döngü ──
let son = performance.now(), sars = 0, eskiSay = 0; const bak = new T.Vector3(), kv = new T.Vector3(), mm = new T.Matrix4(), hareketAz = matchMedia('(prefers-reduced-motion:reduce)').matches;
function kare(simdi) {
  requestAnimationFrame(kare); const dt = Math.min(.1, (simdi - son) / 1000), t = simdi / 1000; son = simdi;
  if (faz === 'oyun' || faz === 'son') {
    birikim = Math.min(birikim + dt, .2);
    while (birikim >= F.DT) {
      birikim -= F.DT; if (!ben) { zip = itIste = false; continue; }
      const g = komut(); if (g.zip && ben.yer && ben.sersem <= 0) SES.zip();
      if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'g', s: g.s, x: g.x, z: g.z, j: g.zip ? 1 : 0, i: g.it ? 1 : 0 }));
      onceki = { x: ben.x, y: ben.y, z: ben.z }; F.adim(ben, g, karolar.d); bekleyen.push(g); if (bekleyen.length > 60) bekleyen.shift();
    }
  } else { zip = itIste = false; birikim = 0; }
  duzelt.multiplyScalar(Math.exp(-12 * dt)); itBekleme = Math.max(0, itBekleme - dt);

  // Diğer oyuncular 100 ms geriden, iki an arasında yumuşatılarak çizilir.
  const hz = simdi - 100; let i = anlar.length - 1; while (i > 0 && anlar[i].z > hz) i--;
  const A = anlar[i], B = anlar[i + 1] || A, o_ = A && B !== A ? Math.min(1, Math.max(0, (hz - A.z) / (B.z - A.z))) : 0;
  for (const [id, o] of oyuncular) {
    o.m.g.visible = o.var; const ex = o.p.x, ez = o.p.z;
    if (o.var) {
      if (id === benId && ben) { const q = onceki || ben, k = birikim / F.DT; o.p.set(q.x + (ben.x - q.x) * k, q.y + (ben.y - q.y) * k, q.z + (ben.z - q.z) * k).add(duzelt); o.yon = ben.yon; }
      else { const b = B?.o.get(id), a = A?.o.get(id) || b; if (a && b) { o.p.set(a[1] + (b[1] - a[1]) * o_, a[2] + (b[2] - a[2]) * o_, a[3] + (b[3] - a[3]) * o_); o.yon = b[4]; } }
      const m = o.m, h = Math.hypot(o.p.x - ex, o.p.z - ez) / Math.max(dt, .001), yer = o.bay & 1;
      m.g.position.copy(o.p); let f = o.yon - m.ic.rotation.y; f = Math.atan2(Math.sin(f), Math.cos(f)); m.ic.rotation.y += f * Math.min(1, dt * 16);
      m.yuru += Math.min(h, 10) * dt * 2.4; const y = yer && h > .5 ? 1 : 0; m.itme = Math.max(0, m.itme - dt * 4);
      m.ayaklar.forEach((a, j) => { a.position.z = .05 + Math.sin(m.yuru + j * Math.PI) * .24 * y; a.position.y = .12 + Math.max(0, Math.cos(m.yuru + j * Math.PI)) * .14 * y; });
      m.eller.forEach((e, j) => { e.position.z = .1 + m.itme * .75 - Math.sin(m.yuru + j * Math.PI) * .15 * y; e.position.x = (j ? 1 : -1) * (.58 - m.itme * .3); e.position.y = .62 + (yer ? 0 : .35); });
      m.ic.position.y = Math.abs(Math.sin(m.yuru)) * .07 * y; m.ic.rotation.x = o.bay & 2 ? -.5 : 0;
      m.eller.forEach((e) => e.scale.setScalar(o.bay & 8 ? .27 : .15)); m.kalkan.visible = !!(o.bay & 16);
      kv.copy(o.p); kv.y += 1.95; kv.project(kam); o.et.style.display = kv.z < 1 ? '' : 'none'; o.et.style.transform = `translate(${(kv.x + 1) / 2 * innerWidth}px,${(1 - kv.y) / 2 * innerHeight}px) translate(-50%,-50%)`;
    } else o.et.style.display = 'none';
  }
  for (const g of kutular.values()) { g.position.y = Math.max(.85, g.position.y - dt * 11); g.rotation.y += dt * 1.6; }
  for (let j = damlalar.length - 1; j >= 0; j--) { const d = damlalar[j]; d.vy -= 20 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.y < -4.5) damlalar.splice(j, 1); }
  damla.count = damlalar.length; damlalar.forEach((d, j) => damla.setMatrixAt(j, mm.makeTranslation(d.x, d.y, d.z))); damla.instanceMatrix.needsUpdate = true;
  karolar.ciz(t, dt); dunya.ciz(t);

  const dar = Math.max(1, 1.25 / kam.aspect) ** .55;
  if (faz === 'giris' || faz === 'bekle') { const a = hareketAz ? .3 : Math.sin(t * .1) * .45; kv.set(Math.sin(a) * 27, 11, Math.cos(a) * 27).multiplyScalar(dar); kam.position.lerp(kv, Math.min(1, dt * 2)); bak.lerp(kv.set(kam.aspect > 1 ? -6 : 0, kam.aspect > 1 ? 2 : -3, -4), Math.min(1, dt * 3)); }
  else {
    const h = oyuncular.get(benId), izle = h?.var && h.p.y > -3; if (izle) kv.copy(h.p).setY(Math.max(0, h.p.y * .3)); else kv.set(0, 0, 2);
    const u = (izle ? 1 : 1.55) * dar; bak.lerp(kv.add(new T.Vector3(0, .6, -2.2)), Math.min(1, dt * 7)); kam.position.lerp(kv.set(bak.x, bak.y + 12 * u, bak.z + 16.5 * u), Math.min(1, dt * 7));
  }
  sars = Math.max(0, sars - dt); if (sars && !hareketAz) kam.position.x += Math.sin(t * 70) * sars * .3;
  kam.lookAt(bak); cizer.render(sahne, kam);

  if (oyunda()) {
    if (faz === 'geri') { sure = Math.max(0, sure - 0); const n = Math.ceil(sure); if (n !== eskiSay && n > 0) SES.say(); eskiSay = n; } else eskiSay = 0;
    $('sure').textContent = faz === 'son' ? '' : Math.ceil(sure); $('bit').classList.toggle('bekle', itBekleme > 0);
    const b = oyuncular.get(benId)?.var ? oyuncular.get(benId).bay : 0, y = [b & 4 && 'Tantuni hızı', b & 8 && 'Şalgam gücü', b & 16 && 'Cezerye kalkanı'].filter(Boolean).join('|');
    if ($('guc').dataset.y !== y) { $('guc').dataset.y = y; $('guc').replaceChildren(...y.split('|').filter(Boolean).map((s) => { const e = document.createElement('span'); e.textContent = s; return e; })); }
  }
}

// ── Giriş ──
let davetKod = (new URLSearchParams(location.search).get('oda') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
if (davetKod) { $('davet').hidden = false; $('davet').textContent = `${davetKod} odasına davetlisin.`; $('kodla').hidden = true; $('kur').textContent = 'Odaya katıl'; }
$('form').onsubmit = (e) => { e.preventDefault(); baglan(document.activeElement === $('kod') ? $('kod').value.trim() : davetKod); };
$('gir').onclick = () => { const k = $('kod').value.trim(); if (k.length !== 4) { $('hata').textContent = 'Oda kodu 4 harf olmalı.'; return; } baglan(k); };
$('basla').onclick = () => ws?.send(JSON.stringify({ t: 'baslat' }));
$('paylas').onclick = async () => {
  const u = location.origin + location.pathname + '?oda=' + kod;
  try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: 'Son Adacık', text: 'Mersin batıyor, gel oynayalım!', url: u }); else { await navigator.clipboard.writeText(u); $('paylas').textContent = 'Link kopyalandı'; setTimeout(() => { $('paylas').textContent = 'Davet linkini gönder'; }, 2000); } }
  catch (e) { if (e.name !== 'AbortError') prompt('Bu linki arkadaşına gönder:', u); }
};
kam.position.set(8, 12, 30); boyut(); ekran(); requestAnimationFrame(kare);
