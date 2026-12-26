// Tavaf oyunu: akis, kontroller ve ekran.
import * as T from 'three';
import { dunyaKur, carpis, hatimde, yol, yolK, lerp, yumusak, TAU, FI0, KOSE, HATIM, HN, MAKAM } from './dunya.js';
import { Kalabalik, Oyuncu, GOREVLI } from './insan.js';
import { SY, sayKur, carpisSay } from './say.js';
import { fonYukle } from './fon.js';
import { C } from './dil.js';
import { Online, VAR, DAVETLI, BAGLANTI, SELAMLAR } from './online.js';
import { CEMRE, TS, YIGIN, carpisTas, havuzda, tasAdim, tasKur } from './tas.js';
const { PI, sin, cos, hypot, atan2, max, min, abs, floor } = Math, $ = s => document.querySelector(s);
const aci = a => ((a + PI) % TAU + TAU) % TAU - PI;

const DUA = [
  ['رَبَّنَا تَقَبَّلْ مِنَّا إِنَّكَ أَنْتَ السَّمِيعُ الْعَلِيمُ', 'Rabbena tekabbel minna inneke entes-semiul-alim', 'Rabbimiz! Bizden kabul buyur. Şüphesiz sen işitensin, bilensin.', 'Bakara 127, Kabe yapılırken edilen dua'],
  ['رَبَّنَا ظَلَمْنَا أَنْفُسَنَا وَإِنْ لَمْ تَغْفِرْ لَنَا وَتَرْحَمْنَا لَنَكُونَنَّ مِنَ الْخَاسِرِينَ', 'Rabbena zalemna enfüsena ve in lem tağfir lena ve terhamna lenekunenne minel-hasirin', 'Rabbimiz! Kendimize zulmettik. Bizi bağışlamaz ve bize acımazsan kaybedenlerden oluruz.', 'Araf 23'],
  ['رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِنْ لَدُنْكَ رَحْمَةً إِنَّكَ أَنْتَ الْوَهَّابُ', 'Rabbena la tüziğ kulubena bade iz hedeytena veheb lena min ledünke rahmeh, inneke entel-vehhab', 'Rabbimiz! Bizi doğru yola ilettikten sonra kalplerimizi kaydırma, bize katından rahmet ver. Şüphesiz sen çok bağışta bulunansın.', 'Al-i İmran 8'],
  ['رَبِّ اجْعَلْنِي مُقِيمَ الصَّلَاةِ وَمِنْ ذُرِّيَّتِي رَبَّنَا وَتَقَبَّلْ دُعَاءِ', 'Rabbic-alni mukimes-salati ve min zürriyyeti, rabbena ve tekabbel dua', 'Rabbim! Beni ve soyumdan gelenleri namazı kılanlardan eyle. Duamı kabul et.', 'İbrahim 40'],
  ['رَبَّنَا اغْفِرْ لِي وَلِوَالِدَيَّ وَلِلْمُؤْمِنِينَ يَوْمَ يَقُومُ الْحِسَابُ', 'Rabbenağfir li ve li-valideyye ve lil-müminine yevme yekumül-hisab', 'Rabbimiz! Hesap günü beni, anamı, babamı ve müminleri bağışla.', 'İbrahim 41'],
  ['رَبَّنَا هَبْ لَنَا مِنْ أَزْوَاجِنَا وَذُرِّيَّاتِنَا قُرَّةَ أَعْيُنٍ وَاجْعَلْنَا لِلْمُتَّقِينَ إِمَامًا', 'Rabbena heb lena min ezvacina ve zürriyyatina kurrete ayünin vecalna lil-müttekine imama', 'Rabbimiz! Bize gözümüzün nuru eşler ve çocuklar ver. Bizi takva sahiplerine önder eyle.', 'Furkan 74'],
  ['رَبِّ زِدْنِي عِلْمًا', 'Rabbi zidni ilma', 'Rabbim! İlmimi artır.', 'Taha 114']];
const RABBENA = ['رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ', 'Rabbena atina fid-dünya haseneten ve fil-ahireti haseneten ve kına azaben-nar', 'Rabbimiz! Bize dünyada da iyilik ver, ahirette de iyilik ver. Bizi ateş azabından koru.', 'Bakara 201, Rüknü Yemani ile Hacerülesved arasında okunur'];
const D_SAFA = ['إِنَّ الصَّفَا وَالْمَرْوَةَ مِنْ شَعَائِرِ اللَّهِ', 'İnnes-safa vel-mervete min şeairillah', 'Şüphesiz Safa ile Merve, Allah\'ın nişanelerindendir.', 'Bakara 158'];
const D_TEPE = ['لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ', 'La ilahe illallahü vahdehu la şerike leh, lehül-mülkü ve lehül-hamdü ve hüve ala külli şeyin kadir', 'Allah\'tan başka ilah yoktur, tektir, ortağı yoktur. Mülk onundur, hamd onadır, her şeye gücü yeter.', 'Safa ve Merve tepelerinde okunur'];
const D_YESIL = ['رَبِّ اغْفِرْ وَارْحَمْ إِنَّكَ أَنْتَ الْأَعَزُّ الْأَكْرَمُ', 'Rabbiğfir verham, inneke entel-eazzül-ekrem', 'Rabbim! Bağışla ve merhamet et. Sen en güçlü ve en cömert olansın.', 'Yeşil ışıklar arasında okunur'];
const D_LEB = ['لَبَّيْكَ اللَّهُمَّ لَبَّيْكَ، لَبَّيْكَ لَا شَرِيكَ لَكَ لَبَّيْكَ، إِنَّ الْحَمْدَ وَالنِّعْمَةَ لَكَ وَالْمُلْكَ، لَا شَرِيكَ لَكَ', 'Lebbeyk Allahümme lebbeyk, lebbeyke la şerike leke lebbeyk, innel-hamde ven-nimete leke vel-mülk, la şerike lek', 'Buyur Allah\'ım, buyur! Buyur, senin hiçbir ortağın yoktur, buyur! Hamd de nimet de mülk de senindir. Senin ortağın yoktur.', 'Telbiye, ihrama girince okunur'];
// Duaların sesi. uclu.mp3 ve turkce.mp3 içinde kayıtlar art arda durur: PARCA = [dosya, başlangıç, bitiş]
const SESLER = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'rabbena', 'safa', 'tepe', 'uclu', 'turkce', 'lebbeyk', 'tr-lebbeyk'];
const PARCA = { yesil: ['uclu', 0, 5.1], besmele: ['uclu', 6.7, 8.9], tekbir: ['uclu', 10.7, 12],
  'tr-d1': ['turkce', 0.05, 6.6], 'tr-d2': ['turkce', 8, 15.4], 'tr-d3': ['turkce', 16.65, 27.2], 'tr-d4': ['turkce', 27.8, 35.2], 'tr-d5': ['turkce', 35.8, 41.1], 'tr-d6': ['turkce', 42.35, 50.3], 'tr-d7': ['turkce', 50.85, 54.1], 'tr-rabbena': ['turkce', 54.6, 61.6], 'tr-safa': ['turkce', 62.75, 67.2], 'tr-tepe': ['turkce', 67.88, 76.9], 'tr-yesil': ['turkce', 78.05, 84] };
const sesAdi = new Map([...DUA.map((d, i) => [d, 'd' + (i + 1)]), [RABBENA, 'rabbena'], [D_SAFA, 'safa'], [D_TEPE, 'tepe'], [D_YESIL, 'yesil'], [D_LEB, 'lebbeyk']]);
const YER_SAY = [
  ['Safa', 'Sa\'y bu tepede başlar. Hz. Hacer, oğlu İsmail\'e su ararken iki tepe arasında yedi kez gidip geldi.', [0, -108], 9],
  ['Yeşil ışıklar', 'Hz. Hacer\'in koştuğu yer. Erkekler burada hızlanır, kadınlar normal yürür.', [0, -45], 12],
  ['Merve', 'Yedinci şavt burada biter. İki tepe arası gerçekte 400 metreye yakındır, oyunda yarıya indirildi.', [0, 108], 9]];
const YER_TAS = [
  ['Taş toplama', 'Hacılar taşları çoğunlukla Müzdelife\'de toplar. Taşlar nohut büyüklüğünde olur.', [0, -103], 9],
  ['Küçük Cemre', 'Bayramın ikinci günü ilk burası taşlanır. Yedi taş tek tek atılır, sonra kıbleye dönüp dua edilir.', [0, CEMRE[0].y], 17],
  ['Orta Cemre', 'Taşlama, Hz. İbrahim\'in kendisini vazgeçirmek isteyen şeytanı taşlamasını hatırlatır.', [0, CEMRE[1].y], 17],
  ['Büyük Cemre', 'Akabe Cemresi de denir. Bayramın ilk günü yalnız burası taşlanır. Buradan sonra durup dua edilmez.', [0, CEMRE[2].y], 17]];
const ara = (a, b, t, d) => { const x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), r = hypot(x, y); return [x / r * (r + d), y / r * (r + d)]; };
const YER = [
  ['Hacerülesved', 'Siyah taş, gümüş çerçeve içindedir. Her şavt bu köşenin hizasında başlar ve biter.', ara(KOSE.hacer, KOSE.hacer, 0, 1), 3.6],
  ['Mültezem', 'Hacerülesved ile kapı arasındaki duvar. Burada dua edilir.', ara(KOSE.hacer, KOSE.irak, .13, 1), 2.6],
  ['Kabe kapısı', 'Altın kaplama kapı yerden 2 metreden fazla yüksektedir.', ara(KOSE.hacer, KOSE.irak, .3, 2), 3.4],
  ['Makam-ı İbrahim', 'Hz. İbrahim\'in Kabe\'yi yaparken üstünde durduğu taş bu mahfazanın içindedir.', MAKAM, 4],
  ['Hatim', 'Kabe\'nin içinden sayılır. Bu yüzden tavaf duvarın dışından yapılır.', [HATIM.x + HN[0] * 7.4, HATIM.y + HN[1] * 7.4], 5],
  ['Altınoluk', 'Damdaki yağmur suyunu Hatim\'e akıtan altın oluk. Yukarı bak.', (() => { const a = atan2(HN[1], HN[0]) + .5, r = yol(a, 3); return [cos(a) * r, sin(a) * r]; })(), 3],
  ['Rüknü Yemani', 'Yemen yönüne bakan köşe. Buradan sonra Rabbena duası okunur.', ara(KOSE.yemen, KOSE.yemen, 0, 1), 4]];

// ---- Sahne
const tuval = $('#sahne'), cizer = new T.WebGLRenderer({ canvas: tuval, antialias: true, powerPreference: 'high-performance' });
cizer.toneMapping = T.ACESFilmicToneMapping; cizer.shadowMap.enabled = true; cizer.shadowMap.type = T.PCFShadowMap; cizer.shadowMap.autoUpdate = false;
const sahne = new T.Scene(), kam = new T.PerspectiveCamera(58, 1, .15, 5000); let oran = min(devicePixelRatio || 1, 1.75);
const boyut = () => { cizer.setPixelRatio(oran); cizer.setSize(innerWidth, innerHeight, false); kam.aspect = innerWidth / innerHeight; kam.fov = kam.aspect < 1 ? 70 : 58; kam.clearViewOffset(); kam.updateProjectionMatrix(); }; addEventListener('resize', () => { boyut(); kay = 0; }); boyut();
const dunya = await dunyaKur(sahne), halk = new Kalabalik(sahne), ben = new Oyuncu(sahne);
const hedefH = new T.Mesh(new T.RingGeometry(1.0, 1.25, 48).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: 0x35d98a, transparent: true, opacity: .9, depthWrite: false })); hedefH.position.y = .05; hedefH.renderOrder = 5; hedefH.visible = false; sahne.add(hedefH);
const izH = new T.Mesh(new T.RingGeometry(.42, .5, 40).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: 0xe0a83c, transparent: true, opacity: .95, depthWrite: false })); izH.renderOrder = 6; sahne.add(izH);
const mu = hypot(...MAKAM), NAMAZ = [MAKAM[0] / mu * 27, MAKAM[1] / mu * 27], ZEM = [dunya.ZEMZEM[0] * .955, dunya.ZEMZEM[1] * .955], KAPI = [48, -36], sayG = sayKur(sahne), mina = tasKur(sahne); let icerde = false, ucan = [];

let vk = 'gece'; const vakit = a => { vk = a; const r = dunya.vakit(a, cizer); halk.gy = r.golge; $('#mvakit').textContent = C(r.ad); if (icerde) dunya.icMekan(icerde); if (icerde === 'say') halk.gy = [0, 0]; mina.cad.material.emissiveIntensity = a === 'gece' ? .5 : a === 'aksam' ? .2 : .04; mina.bez.emissiveIntensity = a === 'gece' ? .45 : .12; };
const mekan = v => { if (v === icerde) return; icerde = v; sayG.visible = v === 'say'; mina.g.visible = v === 'tas'; ben.entari = v === 'tas'; ucan = []; dunya.icMekan(v); halk.kur(halk.yogun, v); vakit(vk); };
const D = { asama: 'giris' };
const sifirla = () => Object.assign(D, { x: 34, y: -19, h: 0, yaw: 0, egim: .16, uz: 5.4, hiz: 0, f: 0, akis: false, k: 6, acik: 0, topl: 0, savt: 0, bozuk: false, selam: 0, el: 0, sel: -9, yol: 0, sure: 0, yer: new Set(), surukle: -9, namaz: 0, ic: 0, hatimde: false, dua: -9, duaN: 0, tepede: 1, tas: 0, yigin: 0, cem: 0, isabet: 0, attim: 0, atZ: -9, egilZ: -9 });
sifirla();
let t = 0; const tus = new Set(), cub = { x: 0, y: 0 }; let bakis = 0;

let dz; const duyur = (s, ms = 3200) => { const e = $('#duyuru'); e.textContent = C(s); e.classList.add('gor'); clearTimeout(dz); dz = setTimeout(() => e.classList.remove('gor'), ms); };
const on = new Online(sahne, duyur, () => { const e = $('#cevrim'); e.hidden = $('#birlik').hidden = !on.acik; if (!on.acik) birlikAc(false); e.classList.toggle('kopuk', !on.bagli); $('#cevrimn').textContent = on.bagli ? on.sayi : '...'; });
const gorev = (b, d) => { $('#gb').textContent = C(b); $('#gd').textContent = C(d); };
let sonDua = null; const dua = d => { if (d === sonDua) return; sonDua = d; if (d) oku(d); const e = $('#dua'); e.hidden = !d; if (d) { e.children[0].textContent = d[0]; e.children[1].textContent = C(d[1]); e.children[2].textContent = C(d[2]); e.children[3].textContent = C(d[3]); } };

function asama(a) {
  D.asama = a; hedefH.visible = a === 'makam' || a === 'zemzem' || a === 'safayol'; const p = a === 'makam' ? NAMAZ : a === 'safayol' ? KAPI : ZEM; dua(null); hedefH.position.set(p[0], .05, -p[1]); dunya.cizgi.visible = a === 'yaklas' || a === 'tavaf';
  if (a === 'yaklas') gorev('Başlangıç çizgisine yürü', 'Yeşil çizgi Hacerülesved hizasını gösterir.');
  if (a === 'makam') { gorev('Tavaf namazı kıl', 'Makam-ı İbrahim\'in arkasındaki yeşil halkaya git.'); dua(null); }
  if (a === 'zemzem') gorev('Zemzem iç', 'Dış taraftaki zemzem bidonlarının önüne git.');
  if (a === 'safayol') gorev('Safa\'ya geç', 'Yeşil halkaya yürü. Sa\'y alanının girişi orada.');
  if (a === 'topla') { hedefH.visible = true; hedefH.position.set(YIGIN[0][0], .14, -YIGIN[0][1]); gorev('Taş topla', 'Üç yığından toplam 27 taş al. 21\'i gerekli, 6\'sı yedek.'); }
  if (a === 'tasdua') gorev(`${CEMRE[D.cem].ad} tamamlandı`, 'Şimdi kıbleye dönüp dua edilir.');
  if (a === 'safa') { gorev('Safa tepesindesin', 'Kabe\'ye dön, niyet et ve sa\'ya başla.'); dua(D_SAFA); }
  if (a === 'sac') { gorev('Saçını kısalt', 'Sa\'y bitti. Saç kısaltılınca ihramdan çıkılır.'); dua(null); }
  if (a === 'gezi') gorev('Serbest gezi', 'Harem-i Şerif\'te dilediğin gibi dolaş.');
  if (a !== 'tavaf' && D.akis) akis(false);
}
const akis = v => { D.akis = v; if (icerde === 'tas') D.k = D.x < 0 ? -1 : 1; else if (icerde) D.k = min(9.6, max(1.6, abs(D.x))); else D.k = max(.5, yolK(atan2(D.y, D.x), hypot(D.x, D.y))); $('#akis').classList.toggle('acik', v); $('#akis').lastChild.textContent = C(v ? ' Akıştan çık' : ' Akışa katıl'); };
const cizgiYakin = () => abs(aci(atan2(D.y, D.x) - FI0)) * hypot(D.x, D.y) < 2.4 && hypot(D.x, D.y) < 50;
function eylemNe() {
  if (D.asama === 'safayol' && hypot(D.x - KAPI[0], D.y - KAPI[1]) < 2.4) return 'Sa\'y alanına gir';
  if (D.asama === 'safa') return 'Niyet et ve başla';
  if (D.asama === 'topla' && hypot(D.x - YIGIN[D.yigin][0], D.y - YIGIN[D.yigin][1]) < 2.2 && t - D.egilZ > 1.2) return 'Taş topla';
  if (D.asama === 'tasla' && D.tas && t - D.atZ > .8 && menzil() && D.isabet + ucan.filter(s => s.dur === undefined).length < 7) return 'Taş at';
  if (D.asama === 'tasdua') return 'Kıbleye dönüp dua et';
  if (D.asama === 'say' && abs(D.y) > SY.tepe && t - D.dua > 7) return 'Kabe\'ye dönüp dua et';
  if (D.asama === 'sac') return 'Saçını kısalt';
  if (D.asama === 'yaklas' && cizgiYakin()) return 'Niyet et ve başla';
  if (D.asama === 'tavaf' && cizgiYakin() && t - D.sel > 6) return 'Hacerülesved\'i selamla';
  if (D.asama === 'makam' && hypot(D.x - NAMAZ[0], D.y - NAMAZ[1]) < 1.6) return 'İki rekat namaz kıl';
  if (D.asama === 'zemzem' && hypot(D.x - ZEM[0], D.y - ZEM[1]) < 3) return 'Zemzem iç';
}
function eylem() {
  const e = eylemNe(); if (!e) return;
  if (D.asama === 'safayol') { safaya(); return; }
  if (D.asama === 'topla') { D.tas += 9; D.yigin++; D.egilZ = t; duyur(`${D.tas} taşın var`, 1800); if (D.yigin === 3) { D.sure = D.yol = 0; asama('tasla'); } else hedefH.position.set(YIGIN[D.yigin][0], .14, -YIGIN[D.yigin][1]); return; }
  if (D.asama === 'tasla') { D.tas--; D.attim++; D.atZ = t; D.h = D.yaw; ucan.push({ ...atis(), bek: .16 }); tekbir('besmele'); duyur('Bismillahi Allahü ekber', 1100); return; }
  if (D.asama === 'tasdua') { D.dua = t; D.duaN++; dua(DUA[0]); D.cem++; D.isabet = 0; asama('tasla'); dua(DUA[0]); return; }
  if (D.asama === 'safa') { D.asama = 'say'; D.savt = 0; D.sure = D.yol = 0; D.tepede = -1; D.duaN = 1; D.dua = t; tekbir('tekbir'); duyur('Allahü ekber', 2600); sayBak(); return; }
  if (D.asama === 'say') { D.duaN++; D.dua = t; tekbir('tekbir'); duyur('Allahü ekber', 2200); return; }
  if (D.asama === 'sac') { D.asama = 'kesim'; D.ic = 0; duyur('Saçın kısaltıldı', 2400); return; }
  if (D.asama === 'yaklas') { D.asama = 'tavaf'; D.topl = aci(atan2(D.y, D.x) - FI0); D.sure = 0; D.yol = 0; dua(null); tekbir('besmele'); savtBak(0); selam(); duyur('Bismillahi Allahü ekber', 3000); }
  else if (D.asama === 'tavaf') { selam(); tekbir('besmele'); duyur('Bismillahi Allahü ekber', 2200); }
  else if (D.asama === 'makam') { D.asama = 'namaz'; D.namaz = 0; D.x = NAMAZ[0]; D.y = NAMAZ[1]; D.h = atan2(-D.x, D.y); D.yaw = D.h + .75; D.egim = .2; gorev('Tavaf namazı', 'İki rekat kılınıyor.'); }
  else if (D.asama === 'zemzem') { D.asama = 'icis'; D.ic = 0; D.h = atan2(dunya.ZEMZEM[0] - D.x, -(dunya.ZEMZEM[1] - D.y)); gorev('Zemzem', 'Kabe\'ye dönüp dua ederek içilir.'); }
}
const selam = () => { D.selam++; D.sel = t; };

const menzil = () => { const c = CEMRE[D.cem], x = D.x / (TS.a + 6.5), y = (D.y - c.y) / (TS.b + 5); return hypot(x, y) < 1; };
function atis() { const e = max(.05, min(1.15, .5 - D.egim * .95)), v = 10.2, sx = sin(D.yaw), sy = -cos(D.yaw); return { x: D.x + sx * .45 + cos(D.yaw) * -.22, y: D.y + sy * .45 - sin(D.yaw) * .22, z: 1.95, vx: sx * v * cos(e), vy: sy * v * cos(e), vz: v * sin(e) }; }
function minaya() { mekan('tas'); Object.assign(D, { x: 0, y: -117, h: PI, yaw: PI, egim: .16, hiz: 0, savt: 0, topl: 0, surukle: -9, tas: 0, yigin: 0, cem: 0, isabet: 0, attim: 0, duaN: 0 }); asama('topla'); halkaCiz(); }
function tasBak(dt) {
  ucan = ucan.filter(s => {
    if (s.bek > 0) { s.bek -= dt; if (s.bek <= 0) Object.assign(s, atis()); return true; } if (s.dur !== undefined) return (s.dur -= dt) > 0;
    if (!tasAdim(s, dt)) return true; s.dur = 6; if (D.asama !== 'tasla') return true;
    if (s.sonuc === 'isabet' && s.c === CEMRE[D.cem]) { D.isabet++; if (D.isabet === 7) { if (D.cem === 2) { duyur('Üç cemre de taşlandı', 3000); D.asama = 'tasson'; D.ic = 0; gorev('Taşlama bitti', 'Büyük Cemre\'den sonra durulmaz, yola devam edilir.'); } else asama('tasdua'); } }
    else duyur('Taş havuza düşmedi, bu atış sayılmadı', 2200); return true;
  });
  if (D.asama === 'tasla') {
    if (!D.tas && !ucan.some(s => s.dur === undefined)) { D.tas = 7; duyur('Yanındaki hacı sana 7 taş verdi', 2800); }
    gorev(`${CEMRE[D.cem].ad}: ${D.isabet} / 7`, menzil() ? 'Duvara dön ve taşı at. Yukarı ya da aşağı bakınca atış mesafesi değişir.' : `${CEMRE[D.cem].ad}'ye yürü.`);
  }
  if (D.asama === 'tasson') { D.ic += dt; if (D.ic > 3.4) bitir('tas'); }
}
function safaya() { mekan('say'); Object.assign(D, { x: 2.5, y: -109, h: PI, yaw: PI, egim: .16, hiz: 0, savt: 0, topl: 0, surukle: -9 }); asama('safa'); halkaCiz(); }
function sayBak() { // her varista bir savt; tek savtlar Merve'de, ciftler Safa'da biter
  const yon = D.savt % 2 ? -1 : 1;
  if (D.y * yon > SY.tepe) { D.savt++; D.dua = -9; if (D.savt === 7) { duyur('Yedi şavt tamamlandı', 4200); asama('sac'); return; } duyur(`${D.savt}. şavt tamamlandı`); }
  const m = D.savt % 2 ? 'Safa' : 'Merve', yesil = D.y > SY.ya && D.y < SY.yb;
  gorev(`${D.savt + 1}. şavt: ${m}'${m === 'Safa' ? 'ya' : 'ye'} yürü`, yesil ? (ben.kad ? 'Yeşil ışıklar arası. Kadınlar normal yürür.' : `Yeşil ışıklar arası, hızlan. ${document.body.classList.contains('dokun') ? 'Çubuğu sonuna kadar it.' : 'Shift tuşuna bas.'}`) : 'Yolun sağından git, dilediğin duayı et.');
  dua(abs(D.y) > SY.tepe - 4 ? D_TEPE : yesil ? D_YESIL : DUA[D.savt]);
}
function bitir(tur) {
  const say = !!tur, tas = tur === 'tas';
  asama('son'); $('#sonb').textContent = C(tas ? 'Taşlama tamamlandı' : say ? 'Sa\'yın tamamlandı' : 'Tavafın tamamlandı'); $('#sonm').textContent = C(tas ? 'Allah kabul etsin.' : say ? 'Allah kabul etsin. Umrenin son adımı da bitti. Şeytan taşlama yalnız hacda yapılır.' : 'Allah kabul etsin. Sırada Safa ile Merve var.'); $('#saygec').hidden = tas; $('#saygec').textContent = C(say ? 'Mina\'ya geç' : 'Sa\'ya geç'); $('#gez').textContent = C(say ? 'Harem\'de gez' : 'Gezmeye devam et'); $('#gez').classList.toggle('ana', tas); $('#s3b').textContent = C(tas ? 'Atılan taş' : say ? 'Tepede dua' : 'Selamlama'); $('#s4b').parentNode.hidden = !!say; $('#s1').textContent = C(`${floor(D.sure / 60)} dk ${floor(D.sure % 60)} sn`); $('#s2').textContent = C(`${Math.round(D.yol)} metre`); $('#s3').textContent = C(`${tas ? D.attim + ' adet' : (say ? D.duaN : D.selam) + ' kez'}`); $('#s4').textContent = `${D.yer.size} / ${YER.length}`; $('#son').hidden = false; $('#oyun').hidden = true; $(tas ? '#gez' : '#saygec').focus();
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
  const digerleri = f => { if (!on.acik) return; for (const k of [...on.gor || []].sort((a, b) => a.grup - b.grup)) { const [x, y] = f(k); g.fillStyle = k.grup ? '#ffd27a' : '#4be39a'; g.beginPath(); g.arc(x, y, k.grup ? 9 : 6, 0, TAU); g.fill(); } };
  if (icerde === 'tas') { // uc cemre ve yedisi birer nokta
    const Y = y => -y / TS.son * 128; g.font = '600 21px "Segoe UI",sans-serif'; g.textAlign = 'center';
    CEMRE.forEach((c, i) => { const n = D.cem > i || D.asama === 'tasson' ? 7 : D.cem === i ? D.isabet : 0, y = Y(c.y); g.lineWidth = 4; g.strokeStyle = D.cem === i && D.asama === 'tasla' ? '#4be39a' : 'rgba(246,243,236,.4)'; g.fillStyle = 'rgba(246,243,236,.14)'; g.beginPath(); g.ellipse(0, y, 13, 21, 0, 0, TAU); g.fill(); g.stroke(); for (let k = 0; k < 7; k++) { g.fillStyle = k < n ? '#e0b257' : 'rgba(246,243,236,.25)'; g.beginPath(); g.arc(-102 + (k % 4) * 20 + (k > 3 ? 10 : 0), y - 9 + (k > 3 ? 19 : 0), 7, 0, TAU); g.fill(); } g.fillStyle = '#f6f3ec'; g.fillText(C(['Küçük', 'Orta', 'Büyük'][i]), 84, y + 7); });
    digerleri(k => [k.x / TS.yan * 40, max(-140, min(140, Y(k.y)))]); g.fillStyle = '#fff'; g.beginPath(); g.arc(D.x / TS.yan * 40, max(-140, min(140, Y(D.y))), 8, 0, TAU); g.fill(); g.restore(); return;
  }
  if (icerde) { // yedi serit: altta Safa, ustte Merve
    const Y = y => -y / SY.boy * 104; g.fillStyle = 'rgba(75,227,154,.28)'; g.fillRect(-114, Y(SY.yb), 228, Y(SY.ya) - Y(SY.yb));
    for (let i = 0; i < 7; i++) { const x = (i - 3) * 32, bas = i % 2 ? -104 : 104, p = D.savt > i ? 1 : D.savt === i && D.asama === 'say' ? min(1, max(0, (1 + (i % 2 ? -D.y : D.y) / SY.boy) / 2)) : 0; g.lineWidth = 6; g.strokeStyle = 'rgba(246,243,236,.2)'; g.beginPath(); g.moveTo(x, -104); g.lineTo(x, 104); g.stroke(); if (p) { g.lineWidth = 9; g.strokeStyle = '#e0b257'; g.beginPath(); g.moveTo(x, bas); g.lineTo(x, bas * (1 - 2 * p)); g.stroke(); } if (D.savt === i) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, max(-112, min(112, Y(D.y))), 9, 0, TAU); g.fill(); } }
    g.fillStyle = '#f6f3ec'; g.font = '600 23px "Segoe UI",sans-serif'; g.textAlign = 'center'; g.fillText(C('Merve'), 0, -126); g.fillText('Safa', 0, 143); g.restore(); return;
  }
  const tp = Math.max(0, D.topl || 0) / TAU, R = i => 86 + i * 11.4; g.lineCap = 'butt';
  for (let i = 0; i < 7; i++) { g.lineWidth = 5; g.strokeStyle = 'rgba(246,243,236,.17)'; g.beginPath(); g.arc(0, 0, R(i), 0, TAU); g.stroke(); const p = D.savt > i ? 1 : D.savt === i ? min(1, max(0, tp - i)) : 0; if (p && D.asama !== 'yaklas') { g.lineWidth = 7.5; g.strokeStyle = D.savt === i && D.bozuk ? '#d86a4a' : '#e0b257'; g.beginPath(); g.arc(0, 0, R(i), -FI0, -FI0 - p * TAU, true); g.stroke(); } }
  g.strokeStyle = '#4be39a'; g.lineWidth = 4; g.beginPath(); g.moveTo(cos(FI0) * 66, -sin(FI0) * 66); g.lineTo(cos(FI0) * 163, -sin(FI0) * 163); g.stroke();
  g.fillStyle = '#0a090a'; g.strokeStyle = '#e0b257'; g.lineWidth = 3; g.beginPath(); for (const k of ['hacer', 'irak', 'sam', 'yemen']) g.lineTo(KOSE[k][0] * s * .62, -KOSE[k][1] * s * .62); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = '#f6f3ec'; g.lineWidth = 4; const a0 = atan2(HN[1], HN[0]); g.beginPath(); g.arc(HATIM.x * s * .62, -HATIM.y * s * .62, 6.2 * s * .62, -a0 - PI / 2, -a0 + PI / 2); g.stroke();
  digerleri(k => { const a = atan2(k.y, k.x), r = min(160, 40 + hypot(k.x, k.y) * 2.6); return [cos(a) * r, -sin(a) * r]; });
  const a = atan2(D.y, D.x), r = min(160, 40 + hypot(D.x, D.y) * 2.6); g.fillStyle = '#fff'; g.strokeStyle = '#0f0d0e'; g.lineWidth = 3; g.beginPath(); g.arc(cos(a) * r, -sin(a) * r, 8, 0, TAU); g.fill(); g.stroke();
  if (hedefH.visible) { const p = D.asama === 'makam' ? NAMAZ : D.asama === 'safayol' ? KAPI : ZEM, b = atan2(p[1], p[0]), q = min(156, 40 + hypot(...p) * 2.6); g.strokeStyle = '#4be39a'; g.lineWidth = 5; g.beginPath(); g.arc(cos(b) * q, -sin(b) * q, 9, 0, TAU); g.stroke(); }
  g.restore();
}

// ---- Namaz pozlari: [bitis sn, egilme, diz, kol]
const REKAT = [[1.2, 0, 0, 2.3], [4.2, 0, 0, .75], [6.2, 1.45, 0, .95], [7.4, 0, 0, 0], [9.6, 2.05, 1, 3.4], [10.8, .05, 1, .75], [13, 2.05, 1, 3.4]];
const NP = [...REKAT, ...REKAT.map((p, i) => [p[0] + 13.4, p[1], p[2], i ? p[3] : .75]), [30, .05, 1, .75], [31, 0, 0, 0]];

// Gorevliler: Kabe'ye fazla yaklasani uyarir ve durdurur
const GV = { son: -99, el: -99, n: 0 };
function uyar() { GV.el = t; if (t - GV.son < 6) return; GV.son = t; duyur(['Lütfen yaklaşmayın, tavafa devam edin', 'Bu çizgiden içeri geçilmiyor', 'Lütfen geride durun'][GV.n++ % 3], 2600); }
function gorevliSinir(p) {
  const a = atan2(p.y, p.x), r = hypot(p.x, p.y), k = yolK(a, r), ice = -(sin(D.h) * cos(a) - cos(D.h) * sin(a)) * D.hiz;
  if (!D.akis && k < GOREVLI.UYARI && ice > .7) uyar(); if (k < GOREVLI.SINIR) { const q = yol(a, GOREVLI.SINIR); p.x = cos(a) * q; p.y = sin(a) * q; }
}
function hareket(dt) {
  let ix = (tus.has('KeyD') || tus.has('ArrowRight') ? 1 : 0) - (tus.has('KeyA') || tus.has('ArrowLeft') ? 1 : 0) + cub.x, iy = (tus.has('KeyW') || tus.has('ArrowUp') ? 1 : 0) - (tus.has('KeyS') || tus.has('ArrowDown') ? 1 : 0) + cub.y;
  const kos = tus.has('ShiftLeft') || tus.has('ShiftRight') || hypot(cub.x, cub.y) > .94; let hh = null, hedef = 0;
  if (D.akis && iy < -.5) akis(false);
  if (D.akis && icerde === 'tas') {
    const c = CEMRE[D.cem], hx = D.k * (TS.a + 1.7), dy = c.y - D.y; let gx = D.k * 9.5, gy = D.y + 4;
    if (dy < 9) { gx = hx; gy = c.y; } if (dy < -9) gy = D.y - 4;
    hh = atan2(gx - D.x, -(gy - D.y)); hedef = kos ? 4.2 : 3; if (ix || iy || hypot(hx - D.x, dy) < .5) { akis(false); if (!ix && !iy) { hh = null; hedef = D.hiz = 0; D.h = D.yaw = atan2(-D.x, 0); D.egim = .16; } }
  } else if (D.akis && icerde) {
    D.k = min(9.8, max(1.4, D.k + ix * 2.2 * dt)); const yon = D.savt % 2 ? -1 : 1, taraf = D.x < 0 ? -1 : 1, uc = abs(D.y) > SY.boy + .8; let hx, hy;
    if (taraf !== yon && uc) { hx = yon * D.k; hy = Math.sign(D.y) * 103.5; } else { hx = taraf * D.k; hy = D.y + yon * 3; }
    hh = atan2(hx - D.x, -(hy - D.y)); hedef = kos || (!ben.kad && D.y > SY.ya && D.y < SY.yb) ? 4.2 : 2.7;
  } else if (D.akis) {
    if (ix < -.3 && D.k < GOREVLI.SINIR + .4) uyar(); D.k = min(34, max(GOREVLI.SINIR + .35, D.k + ix * 2.2 * dt)); const a = atan2(D.y, D.x), b = a + 1.6 / hypot(D.x, D.y), r = yol(b, D.k); let hx = cos(b) * r, hy = sin(b) * r;
    const ex = hx - MAKAM[0], ey = hy - MAKAM[1], d = hypot(ex, ey) || 1; if (d < 3.6) { const q = (2 + d * 1.6 / 3.6) / d; hx = MAKAM[0] + ex * q; hy = MAKAM[1] + ey * q; }
    hh = atan2(hx - D.x, -(hy - D.y)); hedef = kos ? 4 : 2.5;
  } else { const b = hypot(ix, iy); if (b > .12) { const q = min(1, b); hh = D.yaw + atan2(-ix, iy); hedef = (kos ? 4.3 : 2.6) * q; } }
  hedef /= 1 + min(4, halk.yakin || 0) * .09; D.hiz += (hedef - D.hiz) * min(1, dt * 7);
  if (hh !== null) D.h += aci(hh - D.h) * min(1, dt * 9);
  if (D.hiz > .03) { const p = { x: D.x + sin(D.h) * D.hiz * dt, y: D.y - cos(D.h) * D.hiz * dt }, a0 = atan2(D.y, D.x); (icerde === 'tas' ? carpisTas : icerde ? carpisSay : carpis)(p); if (!icerde) gorevliSinir(p); const g = hypot(p.x - D.x, p.y - D.y); D.x = p.x; D.y = p.y; D.f += g * 4.1; const da = aci(atan2(D.y, D.x) - a0); if (D.asama === 'tavaf') { D.yol += g; savtBak(da); } else if (D.asama === 'say') { D.yol += g; sayBak(); } else if (D.asama === 'tasla') D.yol += g; }
  if (t - D.surukle > 1.4 && hh !== null) { let q = D.h; if (D.akis) q += icerde ? 0 : .28; else if (iy < -.2) q = D.yaw; D.yaw += aci(q - D.yaw) * min(1, dt * (D.akis ? 2 : 1.1)); }
}
const kb = new T.Vector3(), bak = new T.Vector3();
function adim(dt) {
  t += dt; const m = ben.m.poz; let am = 0, el = 0; m.eg.value = m.diz.value = m.kol.value = 0;
  if (D.asama === 'giris') { const a = FI0 - .5 + t * .025; kam.position.set(cos(a) * 31, 6.8, -sin(a) * 31); const s = kam.aspect > 1.2 ? .32 : 0; bak.set(sin(a) * s * 30, 6.2, cos(a) * s * 30); kam.lookAt(bak); }
  else {
    const dur = D.asama === 'namaz' || D.asama === 'icis' || D.asama === 'kesim' || D.asama === 'son' || D.asama === 'tasson'; if (dur) D.hiz = 0; else hareket(dt); if (D.asama === 'tavaf' || D.asama === 'say' || D.asama === 'tasla') D.sure += dt; am = min(1, D.hiz * .42);
    const e = t - D.sel; if (e < 2.4) { el = min(1, e / .35, (2.4 - e) / .5); if (D.hiz < 1) D.h += aci(atan2(KOSE.hacer[0] - D.x, D.y - KOSE.hacer[1]) - D.h) * min(1, dt * 6); }
    if (icerde === 'tas') {
      tasBak(dt); const u = t - D.dua, a = t - D.atZ, e = t - D.egilZ; if (u < 5) { m.kol.value = 1.35 * min(1, u / .6, (5 - u) / .6); if (D.hiz < .6) D.h += aci(PI - D.h) * min(1, dt * 4); else dua(null); } else if (sonDua && (!ses || ses.kapali || !ses.calan)) dua(null);
      if (a < .7) el = a < .16 ? .75 + a * 1.5 : max(0, 1 - (a - .16) / .22); if (e < 1.1) { const k = sin(e / 1.1 * PI); m.eg.value = 1.1 * k; m.diz.value = .7 * k; m.kol.value = 1.5 * k; }
      mina.nisanla(D.asama === 'tasla' && D.tas && menzil() && a > .5 ? atis() : null);
    } else if (icerde) { const u = t - D.dua; if (u < 5) { m.kol.value = 1.35 * min(1, u / .6, (5 - u) / .6); if (D.hiz < .6) D.h += aci((D.y > 0 ? -.36 : -PI + .93) - D.h) * min(1, dt * 4); } if (D.asama === 'kesim') { D.ic += dt; el = min(.95, D.ic / .6, max(0, (3 - D.ic) / .6)); if (D.ic > 3.2) bitir(true); } }
    if (D.asama === 'namaz') { D.namaz += dt; let i = NP.findIndex(p => D.namaz < p[0]); if (i < 0) { asama('zemzem'); duyur('Namaz tamamlandı'); } else { const p = NP[i], o = NP[i - 1] || [0, 0, 0, 0], k = yumusak(0, .8, D.namaz - o[0]); m.eg.value = lerp(o[1], p[1], k); m.diz.value = lerp(o[2], p[2], k); m.kol.value = lerp(o[3], p[3], k); } D.yaw += dt * .025; }
    if (D.asama === 'icis') { D.ic += dt; el = min(.66, D.ic / .8, max(0, (4.5 - D.ic) / .8)); if (D.ic > 4.6) bitir(); }
    // kamera
    const f = bakis ? 0 : D.uz, ce = cos(D.egim), gx = sin(D.yaw), gz = cos(D.yaw), hz = bakis ? 1.62 : 1.75; let u = f;
    if (!bakis && icerde === 'tas') for (; u > 1.2; u -= .25) { const q = { x: D.x - gx * ce * u, y: D.y + gz * ce * u }, x = q.x, y = q.y; carpisTas(q, .1); if (hypot(q.x - x, q.y - y) < .02 || hz + sin(D.egim) * u > 1.6 && abs(x) < TS.yan && !CEMRE.some(c => hypot(x / 2, (y - c.y) / (TS.db + 1)) < 1)) break; }
    if (!bakis && icerde === 'say') for (; u > 1.2; u -= .25) { const x = D.x - gx * ce * u, y = D.y + gz * ce * u; if (abs(x) < SY.yan && abs(y) < SY.son + .6 && hz + sin(D.egim) * u < 7.4 && !(abs(x) < .7 && abs(y) < SY.boy + .7)) break; }
    if (!bakis && !icerde) for (; u > 1.2; u -= .25) { const q = { x: D.x - gx * ce * u, y: D.y + gz * ce * u }, x = q.x, y = q.y; carpis(q, -.1); const hat = hypot(x - HATIM.x, y - HATIM.y) < 7.1; if (hypot(q.x - x, q.y - y) < .02 || (hat && hz + sin(D.egim) * u > 1.7 && hypot(x, y) > 9)) break; }
    kb.set(D.x - gx * ce * u, max(.35, hz + sin(D.egim) * u), -D.y - gz * ce * u); kam.position.copy(kb);
    bak.set(D.x + gx * 6, hz + (bakis ? -sin(D.egim) * 6 / ce : .35 - Math.tan(D.egim) * 6 * .8), -D.y + gz * 6); kam.lookAt(bak);
    const en = eylemNe(), b = $('#eylem'); b.hidden = !en; if (en && b.dataset.e !== en) { b.dataset.e = en; b.textContent = C(en); }
    let yk = null; for (const y of icerde === 'tas' ? YER_TAS : icerde ? YER_SAY : YER) if (hypot(D.x - y[2][0], D.y - y[2][1]) < y[3] + 1.6 && !dur) { const d = hypot(D.x - y[2][0], D.y - y[2][1]); if (!yk || d < yk[1]) yk = [y, d]; } const ye = $('#yer'); ye.hidden = !yk; if (yk) { if (!icerde) D.yer.add(yk[0][0]); if (ye.dataset.y !== yk[0][0]) { ye.dataset.y = yk[0][0]; ye.children[0].textContent = C(yk[0][0]); ye.children[1].textContent = C(yk[0][1]); } }
    $('#savt').textContent = icerde === 'tas' ? D.tas : D.savt; $('#savte').textContent = C(icerde === 'tas' ? 'taş' : '/ 7 şavt'); if (floor(t * 12) !== floor((t - dt) * 12)) halkaCiz();
    if (hedefH.visible) hedefH.scale.setScalar(1 + .08 * sin(t * 3));
  }
  kam.updateMatrixWorld(); kam.getWorldDirection(bak);
  const oyunda = D.asama !== 'giris', eng = icerde ? [] : [[...MAKAM, 1.9, 3.6]]; if (oyunda) eng.push([D.x, D.y, .62, 1.5, 1]); if (D.asama === 'namaz' || D.asama === 'makam') eng.push([...NAMAZ, 2.6, 5]);
  if (on.acik) { const b = icerde === 'tas' ? 2 : icerde ? 1 : 0; if (oyunda) { on.ilerle(dt, b, D.x, D.y, eng); on.yolla([b, D.x, D.y, aci(D.h), D.hiz, el, m.eg.value, m.diz.value, m.kol.value, D.savt]); } else on.gor = []; }
  halk.oyuncu = oyunda && !icerde ? { x: D.x, y: D.y, a: atan2(D.y, D.x), k: yolK(atan2(D.y, D.x), hypot(D.x, D.y)), uyar: t - GV.el < 1.6 } : null;
  halk.kare(dt, kam.position, bak, eng); if (oyunda && !bakis) halk.oyuncuGolge(D.x, -D.y); if (on.acik) on.ciz(kam, (x, z) => halk.oyuncuGolge(x, z)); halk.golgeBitir(); if (icerde === 'tas') { for (const s of ucan) if (!(s.bek > 0)) halk.ucan.push([s.x, s.y, s.z, .055]); halk.ucan.reverse(); mina.taslar(halk.ucan); } izH.visible = oyunda && !bakis && D.asama !== 'namaz'; izH.position.set(D.x, .045, -D.y); ben.ciz(D.x, -D.y, D.h, D.f, am, el, oyunda && !bakis);
  dunya.kare(t, dt, kam); cizer.render(sahne, kam);
}

// ---- Ses: uzaktan gelen kalabalik ugultusu
let ses;
// Sıra: Arapça kayıt, sonra Türkçe anlam ('tr-' kaydı varsa o, yoksa cihazın Türkçe sesi). Başlayan cümle yarıda kesilmez.
const parca = ad => { const p = PARCA[ad] || [ad], b = ses.tampon.get(p[0]); return b && [b, p[1] || 0, (p[2] || b.duration) - (p[1] || 0)]; };
function sus() { if (!ses) return; ses.sira = []; const o = ses.calan; ses.calan = null; if (o?.dur) o.dur(); kis(false); }
const kis = v => { const g = ses.ana.gain, z = ses.c.currentTime; g.cancelScheduledValues(z); g.setTargetAtTime(v ? .06 : .16, z, .3); };
function oku(d) { if (!ses || ses.kapali) return; const ad = sesAdi.get(d); ses.sira = [{ ad }, { ad: 'tr-' + ad, tr: d[2] }]; if (!ses.calan) siradaki(); }
function tekbir(ad) { if (!ses || ses.kapali) return; const s = ses.calan?.tek ? ses.sira : []; sus(); ses.sira = [{ ad, tek: true }, ...s]; siradaki(); }
function siradaki() {
  const o = ses.sira.shift(); ses.calan = null; if (!o) { kis(false); return; } kis(true); ses.calan = o; tlSus(); const bit = () => { if (ses.calan === o) siradaki(); }, p = parca(o.ad), c = ses.c;
  if (p) { const s = c.createBufferSource(), g = c.createGain(), z = c.currentTime + (o.tek ? .02 : .3); s.buffer = p[0]; g.gain.value = .95; s.connect(g).connect(c.destination); s.start(z, p[1], p[2]); s.onended = bit; o.dur = () => { g.gain.setTargetAtTime(0, c.currentTime, .06); s.stop(c.currentTime + .3); }; return; }
  const k = window.speechSynthesis, v = o.tr && k ? k.getVoices().filter(v => /^tr/i.test(v.lang)) : []; if (!v.length) { bit(); return; }
  const u = new SpeechSynthesisUtterance(o.tr); u.voice = v.find(v => /natural|online/i.test(v.name)) || v[0]; u.lang = 'tr-TR'; u.rate = .9; o.u = u; const w = setTimeout(() => { k.cancel(); bit(); }, 20000); u.onend = u.onerror = () => { clearTimeout(w); bit(); }; o.dur = () => { clearTimeout(w); k.cancel(); }; k.speak(u);
}
// Arka planda arada bir kısık sesle Kur'an tilaveti. Dua başlayınca susar, sonra yarım kalan bölümün başından sürer.
const KURAN = ['fatiha', 'insirah', 'duha', 'kadir', 'ihlas'].map(a => 'kuran-' + a);
const TL = { i: floor(Math.random() * KURAN.length), yer: 0, sonra: 12, bos: 0, calan: null, b: null, es: [0], yuk: false, seviye: .3 };
function tlHazir(b) { // sessiz aralar: devam noktaları; ses düzeyi kayıtlar arasında eşitlenir
  const d = b.getChannelData(0), n = floor(b.sampleRate * .05), l = []; for (let i = 0; i + n < d.length; i += n) { let q = 0; for (let j = 0; j < n; j += 4) q += d[i + j] * d[i + j]; l.push(Math.sqrt(q * 4 / n)); }
  const o = Math.sqrt(l.reduce((a, v) => a + v * v, 0) / l.length); TL.es = [0]; let u = 0; l.forEach((v, i) => { if (v < o * .12) u++; else { if (u >= 7) TL.es.push((i - 2) * .05); u = 0; } }); TL.kaz = min(3, .1 / max(.01, o)); TL.b = b;
}
function tlSus() { const o = TL.calan; if (!o) return; TL.calan = null; const z = ses.c.currentTime, y = o.yer + z - o.bas; TL.yer = TL.es.filter(e => e <= y).pop() || 0; o.g.gain.cancelScheduledValues(z); o.g.gain.setTargetAtTime(0, z, .15); o.s.stop(z + .8); }
function tlBak() {
  if (!ses || ses.kapali || ses.c.state !== 'running') return; const z = ses.c.currentTime, bos = !ses.calan && !ses.sira.length && !['giris', 'son'].includes(D.asama);
  if (!bos) { tlSus(); TL.bos = z; return; } if (TL.calan || z < TL.sonra || z - TL.bos < 1.5) return;
  if (!TL.b) { if (TL.yuk) return; TL.yuk = true; const ad = KURAN[TL.i]; fetch(`ses/${ad}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(v => ses.c.decodeAudioData(v)).then(tlHazir).catch(h => { console.warn('Tilavet yüklenemedi:', ad, h); TL.i = (TL.i + 1) % KURAN.length; TL.sonra = ses.c.currentTime + 30; }).finally(() => { TL.yuk = false; }); return; }
  const s = ses.c.createBufferSource(), g = ses.c.createGain(), o = { s, g, bas: z, yer: TL.yer, ad: KURAN[TL.i] }; s.buffer = TL.b; g.gain.setValueAtTime(0, z); g.gain.linearRampToValueAtTime(TL.seviye * TL.kaz * 2, z + .8); s.connect(g).connect(ses.c.destination); s.start(z, TL.yer); TL.calan = o;
  s.onended = () => { if (TL.calan !== o) return; TL.calan = null; TL.b = null; TL.yer = 0; TL.i = (TL.i + 1) % KURAN.length; TL.sonra = ses.c.currentTime + 35 + Math.random() * 30; };
}
// Telbiye: tavafa başlayana kadar ve Mina'da ilk taştan önce, aralıklarla. İlkinde yazısı ve Türkçesi, sonra toplulukla yalnız Arapçası.
const LB = { yer: null, sonra: 0, n: 0, koro: [] };
const koroSus = () => { for (const [s, g] of LB.koro) { g.gain.setTargetAtTime(0, ses.c.currentTime, .1); s.stop(ses.c.currentTime + .5); } LB.koro = []; };
function lbBak() {
  if (!ses || ses.kapali || ses.c.state !== 'running') return; const c = ses.c, z = c.currentTime, yer = ['yaklas', 'topla'].includes(D.asama) ? D.asama : null;
  if (yer !== LB.yer) { LB.yer = yer; LB.n = 0; LB.sonra = z + 1.2; if (!yer && /lebbeyk/.test(ses.calan?.ad)) sus(); }
  if (LB.koro.length && !ses.calan?.leb) koroSus(); if (sonDua === D_LEB && LB.n && !ses.calan && !ses.sira.length) { dua(null); LB.sonra = z + 22; }
  if (!yer || z < LB.sonra || ses.calan || ses.sira.length || TL.calan || !parca('lebbeyk') || !parca('tr-lebbeyk')) return;
  if (!LB.n++) { dua(D_LEB); return; }
  const b = parca('lebbeyk')[0]; LB.sonra = z + b.duration + 22; ses.sira = [{ ad: 'lebbeyk', leb: true }]; siradaki();
  for (const [hiz, gec, v, pa] of [[.93, .16, .2, -.6], [1.05, .3, .16, .6], [.88, .42, .15, .3], [1.1, .24, .1, -.3]]) { const s = c.createBufferSource(), g = c.createGain(), l = c.createBiquadFilter(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = pa; s.buffer = b; s.playbackRate.value = hiz; g.gain.value = v; l.type = 'lowpass'; l.frequency.value = 1900; s.connect(l).connect(g).connect(p).connect(c.destination); s.start(z + .3 + gec); LB.koro.push([s, g]); }
}
// Fon yalnız dua, tilavet ve namaz dışındaki boşluklarda duyulur, ayetlerin altında çalmaz.
const KM = { acik: true, g: null, yuk: false, ses: false };
function kmBak() {
  if (!ses || ses.kapali || ses.c.state !== 'running') return; const c = ses.c, z = c.currentTime;
  if (KM.acik && !KM.yuk) { KM.yuk = true; fonYukle().then(b => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g).connect(c.destination); s.start(); KM.g = g; KM.k = b.kazanc; }).catch(h => console.warn('Fon yüklenemedi:', h)); }
  if (!KM.g) return; const v = KM.acik && !ses.calan && !ses.sira.length && !TL.calan && !(TL.b && z >= TL.sonra) && !['giris', 'son', 'namaz'].includes(D.asama);
  if (v !== KM.ses) { KM.ses = v; KM.g.gain.cancelScheduledValues(z); KM.g.gain.setTargetAtTime(v ? KM.k : 0, z, v ? .9 : .15); }
}
$('#mkem').onclick = () => { KM.acik = !KM.acik; $('#mkem').textContent = C(KM.acik ? 'Fon açık' : 'Fon kapalı'); };
setInterval(() => { lbBak(); tlBak(); kmBak(); }, 200);
function sesAc() { if (ses) { const a = !ses.kapali; if (a) sus(); ses.kapali = a; ses.c[a ? 'suspend' : 'resume'](); $('#mses').textContent = C(a ? 'Ses kapalı' : 'Ses açık'); return; }
  const c = new (window.AudioContext || window.webkitAudioContext)(), n = c.sampleRate * 6, b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let u = 0; for (let i = 0; i < n; i++) { u = u * .97 + (Math.random() * 2 - 1) * .03; d[i] = u * 3; } for (let i = 0; i < 4000; i++) d[i] = lerp(d[n - 4000 + i], d[i], i / 4000); }
  const ana = c.createGain(); ana.gain.value = .16; ana.connect(c.destination); for (const [f, q, v, r] of [[320, .8, 1, .11], [620, 1.4, .7, .17], [1300, 2, .22, .23]]) { const s = c.createBufferSource(), y = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); s.buffer = b; s.loop = true; s.playbackRate.value = .9 + r; y.type = 'bandpass'; y.frequency.value = f; y.Q.value = q; g.gain.value = v; l.frequency.value = r; lg.gain.value = v * .35; l.connect(lg).connect(g.gain); s.connect(y).connect(g).connect(ana); s.start(); l.start(); }
  ses = { c, ana, tampon: new Map(), calan: null, sira: [], kapali: false };
  for (const ad of SESLER) fetch(`ses/${ad}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(v => c.decodeAudioData(v)).then(b => { ses.tampon.set(ad, b); if (sonDua && !ses.calan && (PARCA[sesAdi.get(sonDua)]?.[0] || sesAdi.get(sonDua)) === ad) oku(sonDua); }).catch(h => console.warn('Ses yüklenemedi:', ad, h));
  $('#mses').textContent = C('Ses açık'); }

// ---- Girdiler
addEventListener('keydown', e => { if (D.asama === 'giris' || D.asama === 'son') return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return; tus.add(e.code); if (e.code === 'KeyE' || e.code === 'Space') { document.activeElement?.blur?.(); eylem(); } if (e.code === 'KeyF') $('#akis').click(); if (e.code === 'KeyV') $('#mbakis').click(); });
addEventListener('keyup', e => tus.delete(e.code)); addEventListener('blur', () => tus.clear());
let isa = null; tuval.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.body.classList.add('dokun'); if (D.asama === 'giris' || isa) return; isa = { id: e.pointerId, x: e.clientX, y: e.clientY }; tuval.setPointerCapture(e.pointerId); document.activeElement?.blur?.(); });
tuval.addEventListener('pointermove', e => { if (!isa || isa.id !== e.pointerId) return; D.yaw -= (e.clientX - isa.x) * .0055; D.egim = min(1.1, max(-.75, D.egim + (e.clientY - isa.y) * .004)); isa.x = e.clientX; isa.y = e.clientY; D.surukle = t; });
for (const k of ['pointerup', 'pointercancel']) tuval.addEventListener(k, e => { if (isa?.id === e.pointerId) isa = null; });
tuval.addEventListener('wheel', e => { D.uz = min(14, max(2.6, D.uz + e.deltaY * .006)); }, { passive: true });
if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('dokun');
{ const c = $('#cubuk'), i = c.firstElementChild; let id = null; const o = e => { const r = c.getBoundingClientRect(); let x = (e.clientX - r.left - 61) / 48, y = (e.clientY - r.top - 61) / 48; const l = max(1, hypot(x, y)); x /= l; y /= l; cub.x = x; cub.y = -y; i.style.transform = `translate(${x * 38}px,${y * 38}px)`; }, b = () => { id = null; cub.x = cub.y = 0; i.style.transform = ''; }; c.addEventListener('pointerdown', e => { id = e.pointerId; c.setPointerCapture(id); o(e); }); c.addEventListener('pointermove', e => { if (e.pointerId === id) o(e); }); c.addEventListener('pointerup', b); c.addEventListener('pointercancel', b); }
$('#eylem').onclick = eylem; $('#mses').onclick = sesAc; $('#dua').onclick = () => { if (sonDua) { sus(); oku(sonDua); } };
const menuAc = v => { $('#oyun').classList.toggle('menu', v); $('#mac').setAttribute('aria-expanded', v); $('#mac').textContent = C(v ? 'Kapat' : 'Ayarlar'); };
$('#mac').onclick = () => menuAc(!$('#oyun').classList.contains('menu')); tuval.addEventListener('pointerdown', () => menuAc(false));
$('#akis').onclick = () => { if (['tavaf', 'yaklas', 'gezi', 'say', 'tasla'].includes(D.asama)) akis(!D.akis); else duyur('Önce sıradaki adımı tamamla', 1800); };
$('#mbakis').onclick = () => { bakis = 1 - bakis; D.egim = bakis ? -.08 : .16; $('#mbakis').textContent = C(bakis ? 'Dışarıdan bak' : 'Kendi gözünden'); };
const SIRA = ['sabah', 'ogle', 'aksam', 'gece']; $('#mvakit').onclick = () => vakit(SIRA[(SIRA.indexOf(vk) + 1) % 4]);
document.querySelectorAll('[name=vakit]').forEach(e => e.onchange = () => vakit(e.value)); document.querySelectorAll('[name=yogun]').forEach(e => e.onchange = () => halk.kur(+e.value, icerde));
$('#form').onsubmit = e => { e.preventDefault(); const f = new FormData(e.target); ben.kad = f.get('kim') === 'kadin' ? 1 : 0; sifirla(); mekan(false); akis(false); menuAc(false); D.h = D.yaw = atan2(-D.x, D.y) + .25; $('#giris').hidden = true; $('#son').hidden = true; $('#oyun').hidden = false; document.activeElement?.blur?.(); if (f.get('bolum') === 'say') safaya(); else if (f.get('bolum') === 'tas') minaya(); else asama('yaklas'); if (on.acik) yaninaKoy(); halkaCiz(); if (!ses) sesAc(); };
$('#gez').onclick = () => { $('#son').hidden = true; $('#oyun').hidden = false; if (icerde) { mekan(false); Object.assign(D, { x: KAPI[0], y: KAPI[1], yaw: atan2(-KAPI[0], KAPI[1]), savt: 7, topl: 7 * TAU }); D.h = D.yaw; } asama('gezi'); };
$('#saygec').onclick = () => { $('#son').hidden = true; $('#oyun').hidden = false; if (icerde) { minaya(); return; } D.yaw = atan2(KAPI[0] - D.x, -(KAPI[1] - D.y)); asama('safayol'); };
// Sayfa arka plana gidince ses susar, dönünce kaldığı yerden sürer
document.addEventListener('visibilitychange', () => { if (ses && !ses.kapali) ses.c[document.hidden ? 'suspend' : 'resume'](); });
const birlikAc = v => { $('#birlikm').hidden = !v; $('#birlik').setAttribute('aria-expanded', v); };
// Online başlayan, arkadaşı varsa onun bölümünde ve yanında, yoksa kalabalık olmasın diye biraz dağınık başlar
function yaninaKoy() {
  const k = on.arkadas.find(k => k.d), a = Math.random() * TAU, r = k ? 1.3 : Math.random() * 2.5; if (k) { if (k.d.b === 1 && icerde !== 'say') safaya(); else if (k.d.b === 2 && icerde !== 'tas') minaya(); else if (!k.d.b && icerde) { mekan(false); asama('yaklas'); } D.x = k.d.x; D.y = k.d.y; }
  const p = { x: D.x + cos(a) * r, y: D.y + sin(a) * r }; D.akis = false; (icerde === 'tas' ? carpisTas : icerde ? carpisSay : carpis)(p); if (!icerde) { const e = D.hiz; D.hiz = 0; gorevliSinir(p); D.hiz = e; } D.x = p.x; D.y = p.y; if (k) { D.h = D.yaw = k.d.h; duyur(`${k.ad} yanında`, 2600); }
}
$('#yeniden').onclick = () => { $('#son').hidden = true; $('#giris').hidden = false; dua(null); sus(); mekan(false); D.asama = 'giris'; on.cik(); };
// Online giriş: önce ad sorulur, bağlanınca oyun başlar
if (VAR) {
  const p = $('#onpanel'), h = $('#onhata'), gir = $('#ongir'); $('#online').hidden = false; $('#online').onclick = () => { h.hidden = true; p.showModal(); };
  $('#onkapat').onclick = () => p.close(); p.onclose = () => { if (on.ilk) on.cik(); gir.disabled = false; gir.textContent = C('Gir'); };
  const mesaj = $('#ondavet').dataset.mesaj + BAGLANTI; for (const a of [$('#ondavet'), $('#bdavet')]) a.href = 'https://wa.me/?text=' + encodeURIComponent(mesaj);
  $('#bkopya').onclick = async () => { try { await navigator.clipboard.writeText(BAGLANTI); $('#bkopya').textContent = C('Kopyalandı'); } catch { $('#bkopya').textContent = C('Kopyalanamadı'); } setTimeout(() => { $('#bkopya').textContent = C('Bağlantıyı kopyala'); }, 2500); };
  $('#birlik').onclick = () => birlikAc($('#birlikm').hidden); tuval.addEventListener('pointerdown', () => birlikAc(false));
  SELAMLAR.forEach((s, n) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = C(s); b.onclick = () => { if (!on.selam(n)) { duyur(on.bagli ? 'Biraz bekle' : 'Bağlantı koptu, yeniden bağlanılıyor', 1500); return; } birlikAc(false); duyur(s, 1800); }; $('#selamlar').append(b); });
  if (DAVETLI) { $('#onacik').textContent = C('Arkadaşın seni birlikte tavafa çağırdı. Adını yaz, onun yanında başla.'); $('#dil').search = location.search; }
  $('#onform').onsubmit = async e => { e.preventDefault(); if (!ses) sesAc(); h.hidden = true; gir.disabled = true; gir.textContent = C('Bağlanıyor'); try { await on.gir($('#onad').value, new FormData($('#form')).get('kim') === 'kadin' ? 1 : 0); p.close(); $('#form').requestSubmit(); } catch (x) { h.textContent = C(x); h.hidden = false; gir.disabled = false; gir.textContent = C('Gir'); } };
}

halk.kur(1); vakit('gece'); $('#basla').disabled = $('#online').disabled = false; if (DAVETLI) $('#online').click(); $('#basla').textContent = C('Başla');
// Cihaz yetişemezse önce çözünürlük, sonra kalabalık azalır
const hafifle = fps => { window.__fps = fps; if (fps >= 32) return; const alt = fps < 15 ? .5 : .7; if (oran > alt) { oran = max(alt, oran * (fps < 15 ? .6 : .82)); boyut(); } else if (fps < 22 && halk.yogun > .2) halk.kur(max(.2, halk.yogun * .55), icerde); };
// Küçük ekranda dua karakterin başının üstünde durur; kutu uzunsa görüntü aşağı kayar, baş açıkta kalır
const dar = matchMedia('(max-width:700px),(max-height:520px)'); let kay = 0;
const kaydir = g => { const h = dar.matches && !bakis && D.asama !== 'giris' && !$('#dua').hidden ? -max(0, min(.2, ($('#dua').offsetTop + $('#dua').offsetHeight) / innerHeight - .48)) : 0; if (abs(h - kay) < .0005 && kay === h) return; kay = abs(h - kay) < .001 ? h : kay + (h - kay) * min(1, g * 5); if (kay) kam.setViewOffset(innerWidth, innerHeight, 0, kay * innerHeight, innerWidth, innerHeight); else kam.clearViewOffset(); };
let son = performance.now(), sayi = 0, top = 0, onceki = 0; const dongu = n => { requestAnimationFrame(dongu); const g = (n - son) / 1000; son = n; if (window.__dur) return; kaydir(min(.05, g)); adim(min(.05, max(.001, g))); const tek = g > .3 && onceki <= .3; onceki = g; if (g < 2 && !tek && !document.hidden) { top += g; if (++sayi >= 60 || top > 3) { hafifle(sayi / top); sayi = top = 0; } } }; requestAnimationFrame(dongu);
if (/^(localhost|oyun\.tavaf\.cc)$/.test(location.hostname)) window.__t = { on, LB, YER, yolK, yol, GV, TL, KM, get ses() { return ses; }, D, adim, tus, eylem, akis, vakit, kam, cizer, halk, NAMAZ, ZEM, KAPI };
