// Tavaf oyunu: akis, kontroller ve ekran.
import * as T from 'three';
import { dunyaKur, carpis, hatimde, yol, yolK, lerp, yumusak, TAU, FI0, KOSE, HATIM, HN, MAKAM } from './dunya.js';
import { Kalabalik, Oyuncu } from './insan.js';
const { PI, sin, cos, hypot, atan2, max, min, abs, floor } = Math, $ = s => document.querySelector(s);
const aci = a => ((a + PI) % TAU + TAU) % TAU - PI;

const DUA = [
  ['رَبَّنَا تَقَبَّلْ مِنَّا إِنَّكَ أَنْتَ السَّمِيعُ الْعَلِيمُ', 'Rabbena tekabbel minna inneke entes-semiul-alim', 'Rabbimiz! Bizden kabul buyur. Şüphesiz sen işitensin, bilensin.', 'Bakara 127, Kabe yapılırken edilen dua'],
  ['رَبَّنَا ظَلَمْنَا أَنْفُسَنَا وَإِنْ لَمْ تَغْفِرْ لَنَا وَتَرْحَمْنَا لَنَكُونَنَّ مِنَ الْخَاسِرِينَ', 'Rabbena zalemna enfüsena ve in lem tağfir lena ve terhamna lenekunenne minel-hasirin', 'Rabbimiz! Kendimize zulmettik. Bizi bağışlamaz ve bize acımazsan kaybedenlerden oluruz.', 'Araf 23'],
  ['رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِنْ لَدُنْكَ رَحْمَةً إِنَّكَ أَنْتَ الْوَهَّابُ', 'Rabbena la tüziğ kulubena bade iz hedeytena veheb lena min ledünke rahmeh, inneke entel-vehhab', 'Rabbimiz! Bizi doğru yola ilettikten sonra kalplerimizi kaydırma, bize katından rahmet ver.', 'Al-i İmran 8'],
  ['رَبِّ اجْعَلْنِي مُقِيمَ الصَّلَاةِ وَمِنْ ذُرِّيَّتِي رَبَّنَا وَتَقَبَّلْ دُعَاءِ', 'Rabbic-alni mukimes-salati ve min zürriyyeti, rabbena ve tekabbel dua', 'Rabbim! Beni ve soyumdan gelenleri namazı kılanlardan eyle. Duamı kabul et.', 'İbrahim 40'],
  ['رَبَّنَا اغْفِرْ لِي وَلِوَالِدَيَّ وَلِلْمُؤْمِنِينَ يَوْمَ يَقُومُ الْحِسَابُ', 'Rabbenağfir li ve li-valideyye ve lil-müminine yevme yekumül-hisab', 'Rabbimiz! Hesap günü beni, anamı, babamı ve müminleri bağışla.', 'İbrahim 41'],
  ['رَبَّنَا هَبْ لَنَا مِنْ أَزْوَاجِنَا وَذُرِّيَّاتِنَا قُرَّةَ أَعْيُنٍ وَاجْعَلْنَا لِلْمُتَّقِينَ إِمَامًا', 'Rabbena heb lena min ezvacina ve zürriyyatina kurrete ayünin vecalna lil-müttekine imama', 'Rabbimiz! Bize gözümüzün nuru eşler ve çocuklar ver.', 'Furkan 74'],
  ['رَبِّ زِدْنِي عِلْمًا', 'Rabbi zidni ilma', 'Rabbim! İlmimi artır.', 'Taha 114']];
const RABBENA = ['رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ', 'Rabbena atina fid-dünya haseneten ve fil-ahireti haseneten ve kına azaben-nar', 'Rabbimiz! Bize dünyada da iyilik ver, ahirette de iyilik ver. Bizi ateş azabından koru.', 'Bakara 201, Rüknü Yemani ile Hacerülesved arasında okunur'];
const ara = (a, b, t, d) => { const x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), r = hypot(x, y); return [x / r * (r + d), y / r * (r + d)]; };
const YER = [
  ['Hacerülesved', 'Siyah taş, gümüş çerçeve içindedir. Her şavt bu köşenin hizasında başlar ve biter.', ara(KOSE.hacer, KOSE.hacer, 0, 1), 3.6],
  ['Mültezem', 'Hacerülesved ile kapı arasındaki duvar. Burada dua edilir.', ara(KOSE.hacer, KOSE.irak, .13, 1), 2.6],
  ['Kabe kapısı', 'Altın kaplama kapı yerden 2 metreden fazla yüksektedir.', ara(KOSE.hacer, KOSE.irak, .3, 2), 3.4],
  ['Makam-ı İbrahim', 'Hz. İbrahim\'in Kabe\'yi yaparken üstünde durduğu taş bu mahfazanın içindedir.', MAKAM, 4],
  ['Hatim', 'Kabe\'nin içinden sayılır. Bu yüzden tavaf duvarın dışından yapılır.', [HATIM.x + HN[0] * 7.4, HATIM.y + HN[1] * 7.4], 5],
  ['Altınoluk', 'Damdaki yağmur suyunu Hatim\'e akıtan altın oluk. Yukarı bak.', [HATIM.x + HN[0] * 1, HATIM.y + HN[1] * 1], 4.5],
  ['Rüknü Yemani', 'Yemen yönüne bakan köşe. Buradan sonra Rabbena duası okunur.', ara(KOSE.yemen, KOSE.yemen, 0, 1), 4]];

// ---- Sahne
const tuval = $('#sahne'), cizer = new T.WebGLRenderer({ canvas: tuval, antialias: true, powerPreference: 'high-performance' });
cizer.toneMapping = T.ACESFilmicToneMapping; cizer.shadowMap.enabled = true; cizer.shadowMap.type = T.PCFShadowMap; cizer.shadowMap.autoUpdate = false;
const sahne = new T.Scene(), kam = new T.PerspectiveCamera(58, 1, .15, 5000); let oran = min(devicePixelRatio || 1, 1.75);
const boyut = () => { cizer.setPixelRatio(oran); cizer.setSize(innerWidth, innerHeight, false); kam.aspect = innerWidth / innerHeight; kam.fov = kam.aspect < 1 ? 70 : 58; kam.updateProjectionMatrix(); }; addEventListener('resize', boyut); boyut();
const dunya = await dunyaKur(sahne), halk = new Kalabalik(sahne), ben = new Oyuncu(sahne);
const hedefH = new T.Mesh(new T.RingGeometry(1.0, 1.25, 48).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: 0x35d98a, transparent: true, opacity: .9, depthWrite: false })); hedefH.position.y = .05; hedefH.renderOrder = 5; hedefH.visible = false; sahne.add(hedefH);
const izH = new T.Mesh(new T.RingGeometry(.42, .5, 40).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: 0xe0a83c, transparent: true, opacity: .95, depthWrite: false })); izH.renderOrder = 6; sahne.add(izH);
const mu = hypot(...MAKAM), NAMAZ = [MAKAM[0] / mu * 27, MAKAM[1] / mu * 27], ZEM = [dunya.ZEMZEM[0] * .955, dunya.ZEMZEM[1] * .955];

let vk = 'gece'; const vakit = a => { vk = a; const r = dunya.vakit(a, cizer); halk.gy = r.golge; $('#mvakit').textContent = r.ad; };
const D = { asama: 'giris' };
const sifirla = () => Object.assign(D, { x: 34, y: -19, h: 0, yaw: 0, egim: .16, uz: 5.4, hiz: 0, f: 0, akis: false, k: 6, acik: 0, topl: 0, savt: 0, bozuk: false, selam: 0, el: 0, sel: -9, yol: 0, sure: 0, yer: new Set(), surukle: -9, namaz: 0, ic: 0, hatimde: false });
sifirla();
let t = 0; const tus = new Set(), cub = { x: 0, y: 0 }; let bakis = 0;

let dz; const duyur = (s, ms = 3200) => { const e = $('#duyuru'); e.textContent = s; e.classList.add('gor'); clearTimeout(dz); dz = setTimeout(() => e.classList.remove('gor'), ms); };
const gorev = (b, d) => { $('#gb').textContent = b; $('#gd').textContent = d; };
let sonDua = null; const dua = d => { if (d === sonDua) return; sonDua = d; const e = $('#dua'); e.hidden = !d; if (d) { e.children[0].textContent = d[0]; e.children[1].textContent = d[1]; e.children[2].textContent = d[2]; e.children[3].textContent = d[3]; } };

function asama(a) {
  D.asama = a; hedefH.visible = a === 'makam' || a === 'zemzem'; const p = a === 'makam' ? NAMAZ : ZEM; hedefH.position.set(p[0], .05, -p[1]); dunya.cizgi.visible = a === 'yaklas' || a === 'tavaf';
  if (a === 'yaklas') gorev('Başlangıç çizgisine yürü', 'Yeşil çizgi Hacerülesved hizasını gösterir.');
  if (a === 'makam') { gorev('Tavaf namazı kıl', 'Makam-ı İbrahim\'in arkasındaki yeşil halkaya git.'); dua(null); }
  if (a === 'zemzem') gorev('Zemzem iç', 'Dış taraftaki zemzem bidonlarının önüne git.');
  if (a === 'gezi') gorev('Serbest gezi', 'Harem-i Şerif\'te dilediğin gibi dolaş.');
  if (a !== 'tavaf' && D.akis) akis(false);
}
const akis = v => { D.akis = v; D.k = max(.5, yolK(atan2(D.y, D.x), hypot(D.x, D.y))); $('#akis').classList.toggle('acik', v); $('#akis').lastChild.textContent = v ? ' Akıştan çık' : ' Akışa katıl'; };
const cizgiYakin = () => abs(aci(atan2(D.y, D.x) - FI0)) * hypot(D.x, D.y) < 2.4 && hypot(D.x, D.y) < 50;
function eylemNe() {
  if (D.asama === 'yaklas' && cizgiYakin()) return 'Niyet et ve başla';
  if (D.asama === 'tavaf' && cizgiYakin() && t - D.sel > 6) return 'Hacerülesved\'i selamla';
  if (D.asama === 'makam' && hypot(D.x - NAMAZ[0], D.y - NAMAZ[1]) < 1.6) return 'İki rekat namaz kıl';
  if (D.asama === 'zemzem' && hypot(D.x - ZEM[0], D.y - ZEM[1]) < 3) return 'Zemzem iç';
}
function eylem() {
  const e = eylemNe(); if (!e) return;
  if (D.asama === 'yaklas') { D.asama = 'tavaf'; D.topl = aci(atan2(D.y, D.x) - FI0); D.sure = 0; D.yol = 0; savtBak(0); selam(); duyur('Bismillahi Allahü ekber', 3000); }
  else if (D.asama === 'tavaf') { selam(); duyur('Bismillahi Allahü ekber', 2200); }
  else if (D.asama === 'makam') { D.asama = 'namaz'; D.namaz = 0; D.x = NAMAZ[0]; D.y = NAMAZ[1]; D.h = atan2(-D.x, D.y); D.yaw = D.h + .75; D.egim = .2; gorev('Tavaf namazı', 'İki rekat kılınıyor.'); }
  else if (D.asama === 'zemzem') { D.asama = 'icis'; D.ic = 0; D.h = atan2(dunya.ZEMZEM[0] - D.x, -(dunya.ZEMZEM[1] - D.y)); gorev('Zemzem', 'Kabe\'ye dönüp dua ederek içilir.'); }
}
const selam = () => { D.selam++; D.sel = t; };

function bitir() {
  asama('son'); $('#s1').textContent = `${floor(D.sure / 60)} dk ${floor(D.sure % 60)} sn`; $('#s2').textContent = `${Math.round(D.yol)} metre`; $('#s3').textContent = `${D.selam} kez`; $('#s4').textContent = `${D.yer.size} / ${YER.length}`; $('#son').hidden = false; $('#oyun').hidden = true; $('#gez').focus();
}
function savtBak(da) {
  D.topl += da; const n = D.savt;
  if (D.topl < -.6) { gorev('Ters yöne gidiyorsun', 'Kabe hep solunda kalmalı.'); return; }
  const ic = hatimde(D.x, D.y); if (ic && !D.bozuk) { D.bozuk = true; duyur('Hatim Kabe\'den sayılır. Bu şavt yeniden yapılacak.', 5000); }
  if (D.topl >= (n + 1) * TAU) {
    if (D.bozuk) { D.bozuk = false; D.topl -= TAU; duyur(`${n + 1}. şavta yeniden başlıyorsun`); }
    else { D.savt++; if (D.savt === 7) { asama('makam'); duyur('Yedi şavt tamamlandı', 4200); $('#savt').textContent = 7; halkaCiz(); return; } duyur(`${D.savt}. şavt tamamlandı`); }
  }
  if (D.bozuk) gorev('Bu şavt sayılmayacak', 'Hatim duvarının dışından yürü.');
  else gorev(`${D.savt + 1}. şavt`, D.savt < 3 && !ben.kad ? `İlk üç şavtta erkekler sa'y yapacaksa çalımlı yürür. ${document.body.classList.contains('dokun') ? 'Çubuğu sonuna kadar it.' : 'Shift ile dene.'}` : 'Kabe solunda kalsın, Hatim\'in dışından dön.');
  const a = atan2(D.y, D.x), y = atan2(KOSE.yemen[1], KOSE.yemen[0]); dua(aci(a - y) > 0 && aci(a - FI0) < 0 && aci(a - y) < 1.6 ? RABBENA : DUA[D.savt]);
}

// ---- Halka gostergesi: ic ice yedi tur
const hg = $('#halka').getContext('2d');
function halkaCiz() {
  const g = hg, W = 336, m = W / 2, s = 7.6; g.clearRect(0, 0, W, W); g.save(); g.translate(m, m);
  g.fillStyle = 'rgba(15,13,14,.62)'; g.beginPath(); g.arc(0, 0, m - 2, 0, TAU); g.fill();
  const tp = Math.max(0, D.topl || 0) / TAU, R = i => 86 + i * 11.4; g.lineCap = 'butt';
  for (let i = 0; i < 7; i++) { g.lineWidth = 5; g.strokeStyle = 'rgba(246,243,236,.17)'; g.beginPath(); g.arc(0, 0, R(i), 0, TAU); g.stroke(); const p = D.savt > i ? 1 : D.savt === i ? min(1, max(0, tp - i)) : 0; if (p && D.asama !== 'yaklas') { g.lineWidth = 7.5; g.strokeStyle = D.savt === i && D.bozuk ? '#d86a4a' : '#e0b257'; g.beginPath(); g.arc(0, 0, R(i), -FI0, -FI0 - p * TAU, true); g.stroke(); } }
  g.strokeStyle = '#4be39a'; g.lineWidth = 4; g.beginPath(); g.moveTo(cos(FI0) * 66, -sin(FI0) * 66); g.lineTo(cos(FI0) * 163, -sin(FI0) * 163); g.stroke();
  g.fillStyle = '#0a090a'; g.strokeStyle = '#e0b257'; g.lineWidth = 3; g.beginPath(); for (const k of ['hacer', 'irak', 'sam', 'yemen']) g.lineTo(KOSE[k][0] * s * .62, -KOSE[k][1] * s * .62); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = '#f6f3ec'; g.lineWidth = 4; const a0 = atan2(HN[1], HN[0]); g.beginPath(); g.arc(HATIM.x * s * .62, -HATIM.y * s * .62, 6.2 * s * .62, -a0 - PI / 2, -a0 + PI / 2); g.stroke();
  const a = atan2(D.y, D.x), r = min(160, 40 + hypot(D.x, D.y) * 2.6); g.fillStyle = '#fff'; g.strokeStyle = '#0f0d0e'; g.lineWidth = 3; g.beginPath(); g.arc(cos(a) * r, -sin(a) * r, 8, 0, TAU); g.fill(); g.stroke();
  if (hedefH.visible) { const p = D.asama === 'makam' ? NAMAZ : ZEM, b = atan2(p[1], p[0]), q = min(156, 40 + hypot(...p) * 2.6); g.strokeStyle = '#4be39a'; g.lineWidth = 5; g.beginPath(); g.arc(cos(b) * q, -sin(b) * q, 9, 0, TAU); g.stroke(); }
  g.restore();
}

// ---- Namaz pozlari: [bitis sn, egilme, diz, kol]
const REKAT = [[1.2, 0, 0, 2.3], [4.2, 0, 0, .75], [6.2, 1.45, 0, .95], [7.4, 0, 0, 0], [9.6, 2.05, 1, 3.4], [10.8, .05, 1, .75], [13, 2.05, 1, 3.4]];
const NP = [...REKAT, ...REKAT.map((p, i) => [p[0] + 13.4, p[1], p[2], i ? p[3] : .75]), [30, .05, 1, .75], [31, 0, 0, 0]];

function hareket(dt) {
  let ix = (tus.has('KeyD') || tus.has('ArrowRight') ? 1 : 0) - (tus.has('KeyA') || tus.has('ArrowLeft') ? 1 : 0) + cub.x, iy = (tus.has('KeyW') || tus.has('ArrowUp') ? 1 : 0) - (tus.has('KeyS') || tus.has('ArrowDown') ? 1 : 0) + cub.y;
  const kos = tus.has('ShiftLeft') || tus.has('ShiftRight') || hypot(cub.x, cub.y) > .94; let hh = null, hedef = 0;
  if (D.akis && iy < -.5) akis(false);
  if (D.akis) {
    D.k = min(34, max(.5, D.k + ix * 2.2 * dt)); const a = atan2(D.y, D.x), b = a + 1.6 / hypot(D.x, D.y), r = yol(b, D.k); let hx = cos(b) * r, hy = sin(b) * r;
    const ex = hx - MAKAM[0], ey = hy - MAKAM[1], d = hypot(ex, ey) || 1; if (d < 3.6) { const q = (2 + d * 1.6 / 3.6) / d; hx = MAKAM[0] + ex * q; hy = MAKAM[1] + ey * q; }
    hh = atan2(hx - D.x, -(hy - D.y)); hedef = kos ? 4 : 2.5;
  } else { const b = hypot(ix, iy); if (b > .12) { const q = min(1, b); hh = D.yaw + atan2(-ix, iy); hedef = (kos ? 4.3 : 2.6) * q; } }
  hedef /= 1 + min(4, halk.yakin || 0) * .09; D.hiz += (hedef - D.hiz) * min(1, dt * 7);
  if (hh !== null) D.h += aci(hh - D.h) * min(1, dt * 9);
  if (D.hiz > .03) { const p = { x: D.x + sin(D.h) * D.hiz * dt, y: D.y - cos(D.h) * D.hiz * dt }, a0 = atan2(D.y, D.x); carpis(p); const g = hypot(p.x - D.x, p.y - D.y); D.x = p.x; D.y = p.y; D.f += g * 4.1; const da = aci(atan2(D.y, D.x) - a0); if (D.asama === 'tavaf') { D.yol += g; savtBak(da); } }
  if (t - D.surukle > 1.4 && hh !== null) { let q = D.h; if (D.akis) q += .28; else if (iy < -.2) q = D.yaw; D.yaw += aci(q - D.yaw) * min(1, dt * (D.akis ? 2 : 1.1)); }
}
const kb = new T.Vector3(), bak = new T.Vector3();
function adim(dt) {
  t += dt; const m = ben.m.poz; let am = 0, el = 0; m.eg.value = m.diz.value = m.kol.value = 0;
  if (D.asama === 'giris') { const a = FI0 - .5 + t * .025; kam.position.set(cos(a) * 31, 6.8, -sin(a) * 31); const s = kam.aspect > 1.2 ? .32 : 0; bak.set(sin(a) * s * 30, 6.2, cos(a) * s * 30); kam.lookAt(bak); }
  else {
    const dur = D.asama === 'namaz' || D.asama === 'icis' || D.asama === 'son'; if (dur) D.hiz = 0; else hareket(dt); if (D.asama === 'tavaf') D.sure += dt; am = min(1, D.hiz * .42);
    const e = t - D.sel; if (e < 2.4) { el = min(1, e / .35, (2.4 - e) / .5); if (D.hiz < 1) D.h += aci(atan2(KOSE.hacer[0] - D.x, D.y - KOSE.hacer[1]) - D.h) * min(1, dt * 6); }
    if (D.asama === 'namaz') { D.namaz += dt; let i = NP.findIndex(p => D.namaz < p[0]); if (i < 0) { asama('zemzem'); duyur('Namaz tamamlandı'); } else { const p = NP[i], o = NP[i - 1] || [0, 0, 0, 0], k = yumusak(0, .8, D.namaz - o[0]); m.eg.value = lerp(o[1], p[1], k); m.diz.value = lerp(o[2], p[2], k); m.kol.value = lerp(o[3], p[3], k); } D.yaw += dt * .025; }
    if (D.asama === 'icis') { D.ic += dt; el = min(.66, D.ic / .8, max(0, (4.5 - D.ic) / .8)); if (D.ic > 4.6) bitir(); }
    // kamera
    const f = bakis ? 0 : D.uz, ce = cos(D.egim), gx = sin(D.yaw), gz = cos(D.yaw), hz = bakis ? 1.62 : 1.75; let u = f;
    if (!bakis) for (; u > 1.2; u -= .25) { const q = { x: D.x - gx * ce * u, y: D.y + gz * ce * u }, x = q.x, y = q.y; carpis(q, -.1); const hat = hypot(x - HATIM.x, y - HATIM.y) < 7.1; if (hypot(q.x - x, q.y - y) < .02 || (hat && hz + sin(D.egim) * u > 1.7 && hypot(x, y) > 9)) break; }
    kb.set(D.x - gx * ce * u, max(.35, hz + sin(D.egim) * u), -D.y - gz * ce * u); kam.position.copy(kb);
    bak.set(D.x + gx * 6, hz + (bakis ? -sin(D.egim) * 6 / ce : .35 - Math.tan(D.egim) * 6 * .8), -D.y + gz * 6); kam.lookAt(bak);
    const en = eylemNe(), b = $('#eylem'); b.hidden = !en; if (en && b.dataset.e !== en) { b.dataset.e = en; b.textContent = en; }
    let yk = null; for (const y of YER) if (hypot(D.x - y[2][0], D.y - y[2][1]) < y[3] + 1.6 && !dur) { const d = hypot(D.x - y[2][0], D.y - y[2][1]); if (!yk || d < yk[1]) yk = [y, d]; } const ye = $('#yer'); ye.hidden = !yk; if (yk) { D.yer.add(yk[0][0]); if (ye.dataset.y !== yk[0][0]) { ye.dataset.y = yk[0][0]; ye.children[0].textContent = yk[0][0]; ye.children[1].textContent = yk[0][1]; } }
    $('#savt').textContent = D.savt; if (floor(t * 12) !== floor((t - dt) * 12)) halkaCiz();
    if (hedefH.visible) hedefH.scale.setScalar(1 + .08 * sin(t * 3));
  }
  kam.updateMatrixWorld(); kam.getWorldDirection(bak);
  const oyunda = D.asama !== 'giris', eng = [[...MAKAM, 1.9, 3.6]]; if (oyunda) eng.push([D.x, D.y, .62, 1.5, 1]); if (D.asama === 'namaz' || D.asama === 'makam') eng.push([...NAMAZ, 2.6, 5]);
  halk.kare(dt, kam.position, bak, eng); if (oyunda && !bakis) halk.oyuncuGolge(D.x, -D.y); halk.golgeBitir(); izH.visible = oyunda && !bakis && D.asama !== 'namaz'; izH.position.set(D.x, .045, -D.y); ben.ciz(D.x, -D.y, D.h, D.f, am, el, oyunda && !bakis);
  dunya.kare(t, dt, kam); cizer.render(sahne, kam);
}

// ---- Ses: uzaktan gelen kalabalik ugultusu
let ses; function sesAc() { if (ses) { const a = ses.c.state === 'running'; ses.c[a ? 'suspend' : 'resume'](); $('#mses').textContent = a ? 'Ses kapalı' : 'Ses açık'; return; }
  const c = new (window.AudioContext || window.webkitAudioContext)(), n = c.sampleRate * 6, b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let u = 0; for (let i = 0; i < n; i++) { u = u * .97 + (Math.random() * 2 - 1) * .03; d[i] = u * 3; } for (let i = 0; i < 4000; i++) d[i] = lerp(d[n - 4000 + i], d[i], i / 4000); }
  const ana = c.createGain(); ana.gain.value = .16; ana.connect(c.destination); for (const [f, q, v, r] of [[320, .8, 1, .11], [620, 1.4, .7, .17], [1300, 2, .22, .23]]) { const s = c.createBufferSource(), y = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); s.buffer = b; s.loop = true; s.playbackRate.value = .9 + r; y.type = 'bandpass'; y.frequency.value = f; y.Q.value = q; g.gain.value = v; l.frequency.value = r; lg.gain.value = v * .35; l.connect(lg).connect(g.gain); s.connect(y).connect(g).connect(ana); s.start(); l.start(); }
  ses = { c }; $('#mses').textContent = 'Ses açık'; }

// ---- Girdiler
addEventListener('keydown', e => { if (D.asama === 'giris' || D.asama === 'son') return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return; tus.add(e.code); if (e.code === 'KeyE' || e.code === 'Space') { document.activeElement?.blur?.(); eylem(); } if (e.code === 'KeyF') $('#akis').click(); if (e.code === 'KeyV') $('#mbakis').click(); });
addEventListener('keyup', e => tus.delete(e.code)); addEventListener('blur', () => tus.clear());
let isa = null; tuval.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.body.classList.add('dokun'); if (D.asama === 'giris' || isa) return; isa = { id: e.pointerId, x: e.clientX, y: e.clientY }; tuval.setPointerCapture(e.pointerId); document.activeElement?.blur?.(); });
tuval.addEventListener('pointermove', e => { if (!isa || isa.id !== e.pointerId) return; D.yaw -= (e.clientX - isa.x) * .0055; D.egim = min(1.1, max(-.75, D.egim + (e.clientY - isa.y) * .004)); isa.x = e.clientX; isa.y = e.clientY; D.surukle = t; });
for (const k of ['pointerup', 'pointercancel']) tuval.addEventListener(k, e => { if (isa?.id === e.pointerId) isa = null; });
tuval.addEventListener('wheel', e => { D.uz = min(14, max(2.6, D.uz + e.deltaY * .006)); }, { passive: true });
if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('dokun');
{ const c = $('#cubuk'), i = c.firstElementChild; let id = null; const o = e => { const r = c.getBoundingClientRect(); let x = (e.clientX - r.left - 61) / 48, y = (e.clientY - r.top - 61) / 48; const l = max(1, hypot(x, y)); x /= l; y /= l; cub.x = x; cub.y = -y; i.style.transform = `translate(${x * 38}px,${y * 38}px)`; }, b = () => { id = null; cub.x = cub.y = 0; i.style.transform = ''; }; c.addEventListener('pointerdown', e => { id = e.pointerId; c.setPointerCapture(id); o(e); }); c.addEventListener('pointermove', e => { if (e.pointerId === id) o(e); }); c.addEventListener('pointerup', b); c.addEventListener('pointercancel', b); }
$('#eylem').onclick = eylem; $('#mses').onclick = sesAc;
$('#akis').onclick = () => { if (['tavaf', 'yaklas', 'gezi'].includes(D.asama)) akis(!D.akis); else duyur('Önce sıradaki adımı tamamla', 1800); };
$('#mbakis').onclick = () => { bakis = 1 - bakis; D.egim = bakis ? -.08 : .16; $('#mbakis').textContent = bakis ? 'Dışarıdan bak' : 'Kendi gözünden'; };
const SIRA = ['sabah', 'ogle', 'aksam', 'gece']; $('#mvakit').onclick = () => vakit(SIRA[(SIRA.indexOf(vk) + 1) % 4]);
document.querySelectorAll('[name=vakit]').forEach(e => e.onchange = () => vakit(e.value)); document.querySelectorAll('[name=yogun]').forEach(e => e.onchange = () => halk.kur(+e.value));
$('#form').onsubmit = e => { e.preventDefault(); const f = new FormData(e.target); ben.kad = f.get('kim') === 'kadin' ? 1 : 0; sifirla(); D.h = D.yaw = atan2(-D.x, D.y) + .25; $('#giris').hidden = true; $('#son').hidden = true; $('#oyun').hidden = false; document.activeElement?.blur?.(); asama('yaklas'); halkaCiz(); if (!ses) sesAc(); };
$('#gez').onclick = () => { $('#son').hidden = true; $('#oyun').hidden = false; asama('gezi'); dua(null); };
$('#yeniden').onclick = () => { $('#son').hidden = true; $('#giris').hidden = false; dua(null); D.asama = 'giris'; };

halk.kur(1); vakit('gece'); $('#basla').disabled = false; $('#basla').textContent = 'Başla';
let son = performance.now(), sayi = 0, top = 0; const dongu = n => { requestAnimationFrame(dongu); const g = (n - son) / 1000; son = n; if (window.__dur) return; adim(min(.05, max(.001, g))); if (g < .3) { top += g; if (++sayi === 60) { const fps = 60 / top; if (fps < 32 && oran > .7) { oran = max(.7, oran * .82); boyut(); } window.__fps = fps; sayi = top = 0; } } }; requestAnimationFrame(dongu);
if (location.hostname === 'localhost') window.__t = { D, adim, tus, eylem, akis, vakit, kam, cizer, halk, NAMAZ, ZEM };
