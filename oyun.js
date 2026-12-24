// newhal.com/oyun: Son Adacık. Kaynak proje: ANTIGRAVITY/Projeler/Mersin_Son_Adacik, sayfalar oyun/ klasöründe.
// Oyunun sunucu tarafı. Tek başına da çalışır (sunucu.js), mevcut bir siteye de takılır:
//   const oyun = require('./oyun')('/oyun');
//   app.use((req, res, next) => oyun.sayfa(req, res) || next());
//   oyun.bagla(httpSunucusu);
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { randomInt } = require('crypto');
const { WebSocketServer } = require('ws');
const F = require('./oyun/fizik.js');

const EN_COK_OYUNCU = 8, EN_COK_ODA = 20, IP_SINIRI = 16;
const TUR_SURESI = 90, HEDEF_PUAN = 3, ITME_ARASI = 2, UYARI = 1.5;
const HARFLER = 'ABCDEFGHJKLMNPRSTUVYZ';
const BOT_ADLARI = ['Tantunici Bekir', 'Şalgamcı Naciye', 'Kaptan Rıza', 'Cezeryeci Suna'];
const TURLER = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

const yuvar = (n) => Math.round(n * 100) / 100;
const adTemizle = (s) => String(s || '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 14) || 'Misafir';
const sinirla = (n) => (Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0);

class Oda {
  constructor(kod, kapat) {
    this.kod = kod; this.kapat = kapat;
    this.oyuncular = new Map(); this.puanlar = new Map();
    this.sonNo = 0; this.kutuNo = 0; this.tik = 0;
    this.faz = 'bekle'; this.sure = 0; this.haritaNo = randomInt(F.HARITALAR.length);
    this.bosSure = 0; this.sonuc = null;
    this.haritaKur();
    // Zamanlayıcılar tam aralıkla çalışmaz; geçen gerçek süre kadar adım atılır.
    let onceki = Date.now(), birikim = 0;
    this.saat = setInterval(() => {
      const s = Date.now(); birikim = Math.min(birikim + (s - onceki) / 1000, 0.25); onceki = s;
      try { while (birikim >= F.DT) { birikim -= F.DT; this.ilerle(); } } catch (e) { console.error('[oyun] oda hatası', e); this.bitir(); }
    }, 15);
  }
  bitir() {
    clearInterval(this.saat);
    for (const p of this.insanlar()) p.ws.close(4000, 'oda kapandi');
    this.kapat(this.kod);
  }
  insanlar() { return [...this.oyuncular.values()].filter((p) => !p.bot); }
  canlilar() { return [...this.oyuncular.values()].filter((p) => p.canli); }

  haritaKur() {
    this.karolar = F.HARITALAR[this.haritaNo].karolar();
    this.uyarilar = new Map(); this.kutular = [];
    this.karoSayaci = 1.5; this.kutuSayaci = 6; this.karoDegisti = true;
  }
  yeniOyuncu(ad, ek) {
    const kullanilan = new Set([...this.oyuncular.values()].map((p) => p.renk));
    let renk = 0; while (kullanilan.has(renk)) renk++;
    const p = { id: ++this.sonNo, ad, renk, puan: 0, canli: false, bot: false, sira: [], son: { x: 0, z: 0, zip: false }, seq: 0, ...ek };
    this.sifirla(p, 0, 0);
    this.oyuncular.set(p.id, p);
    return p;
  }
  sifirla(p, x, z) {
    Object.assign(p, { x, y: 0, z, vx: 0, vy: 0, vz: 0, yon: Math.atan2(-x, -z), yer: true, sersem: 0, hizli: 0, bekleme: 0, gucluItme: false, kalkan: false, dusunme: 0, vuran: null });
  }
  katil(ws, ad, kimlik) {
    const p = this.yeniOyuncu(ad, { ws, kimlik });
    p.puan = this.puanlar.get(kimlik) || 0;
    if (!this.kurucu) this.kurucu = p.id;
    this.yolla(p, { t: 'hosgeldin', id: p.id, kod: this.kod, harita: this.haritaNo, k: this.karolar.join(''), faz: this.faz, sure: this.sure });
    this.liste();
    return p;
  }
  ayril(p) {
    this.puanlar.set(p.kimlik, p.puan);
    this.oyuncular.delete(p.id);
    if (this.kurucu === p.id) this.kurucu = this.insanlar()[0]?.id;
    this.liste();
  }
  yolla(p, m) { if (p.ws?.readyState === 1 && p.ws.bufferedAmount < 65536) p.ws.send(JSON.stringify(m)); }
  herkese(m) {
    const s = JSON.stringify(m);
    for (const p of this.insanlar()) if (p.ws.readyState === 1) p.ws.send(s);
  }
  liste() {
    this.herkese({ t: 'liste', kurucu: this.kurucu, o: [...this.oyuncular.values()].map((p) => ({ id: p.id, ad: p.ad, renk: p.renk, puan: p.puan, bot: p.bot, canli: p.canli })) });
  }
  fazGec(faz, sure, ek) {
    this.faz = faz; this.sure = sure;
    this.herkese({ t: 'faz', faz, sure, ...ek });
  }
  baslat() {
    if (this.faz !== 'bekle') return;
    for (const p of this.oyuncular.values()) p.puan = 0;
    this.puanlar.clear();
    this.turKur();
  }
  turKur() {
    this.haritaNo = (this.haritaNo + 1) % F.HARITALAR.length;
    this.haritaKur(); this.karoDegisti = false;
    // Tek kişi varsa 3 rakip ekle, arkadaş gelince çıkar.
    const botlar = [...this.oyuncular.values()].filter((p) => p.bot);
    if (this.insanlar().length === 1) {
      for (let i = botlar.length; i < 3; i++) {
        const ad = BOT_ADLARI.find((a) => ![...this.oyuncular.values()].some((p) => p.ad === a));
        this.yeniOyuncu(ad, { bot: true });
      }
    } else for (const b of botlar) this.oyuncular.delete(b.id);
    const hepsi = [...this.oyuncular.values()], kay = Math.random() * 6.28;
    hepsi.forEach((p, i) => {
      const a = kay + (i / hepsi.length) * Math.PI * 2;
      this.sifirla(p, Math.sin(a) * 7, Math.cos(a) * 7);
      p.canli = true; p.sira = []; p.son = { x: 0, z: 0, zip: false };
    });
    this.fazGec('geri', 3, { harita: this.haritaNo, k: this.karolar.join('') });
    this.liste();
  }

  ilerle() {
    const dt = F.DT; this.tik++;
    if (!this.insanlar().length) { this.bosSure += dt; if (this.bosSure > 30) this.bitir(); return; }
    this.bosSure = 0;
    this.olaylar = this.olaylar || [];
    if (this.faz !== 'bekle') this.sure -= dt;
    if (this.faz === 'geri' && this.sure <= 0) this.fazGec('oyun', TUR_SURESI);
    else if (this.faz === 'oyun') this.oyna(dt);
    else if (this.faz === 'son') {
      this.hareket();
      if (this.sure <= 0) {
        const s = [...this.oyuncular.values()].find((p) => p.puan >= HEDEF_PUAN);
        if (s) { this.fazGec('sampiyon', 8, { id: s.id, ad: s.ad }); } else this.turKur();
      }
    } else if (this.faz === 'sampiyon' && this.sure <= 0) {
      for (const p of [...this.oyuncular.values()]) { p.puan = 0; p.canli = false; if (p.bot) this.oyuncular.delete(p.id); }
      this.puanlar.clear();
      this.fazGec('bekle', 0); this.liste();
    }
    if (this.faz !== 'oyun' && this.faz !== 'son') for (const p of this.insanlar()) { if (p.sira.length) p.seq = p.sira.at(-1).s; p.sira = []; }
    if (this.tik % 2 === 0) this.durumYolla();
  }

  hareket() {
    const canli = this.canlilar();
    for (const p of canli) {
      if (p.bot) { F.adim(p, this.faz === 'oyun' ? this.botDusun(p) : { x: 0, z: 0 }, this.karolar); }
      else {
        // Gecikme birikirse bir tikte iki komut işlenir, arayı kapatır.
        const kac = p.sira.length > 3 ? 2 : 1;
        for (let i = 0; i < kac; i++) {
          const g = p.sira.shift();
          if (g) { p.son = g; p.seq = g.s; }
          F.adim(p, p.son, this.karolar);
          if (p.son.it) { p.son = { ...p.son, it: false }; this.it(p); }
        }
      }
      p.bekleme = Math.max(0, p.bekleme - F.DT);
    }
    for (let i = 0; i < canli.length; i++) for (let j = i + 1; j < canli.length; j++) {
      const a = canli[i], b = canli[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d < 1.1 && Math.abs(a.y - b.y) < 1.2) {
        const n = d || 1, ux = d ? dx / n : 1, uz = d ? dz / n : 0, it = (1.1 - d) * 0.25;
        a.x -= ux * it; a.z -= uz * it; b.x += ux * it; b.z += uz * it;
      }
    }
  }
  it(p) {
    if (this.faz !== 'oyun' || p.bekleme > 0 || p.sersem > 0 || p.y < -0.5) return;
    p.bekleme = ITME_ARASI;
    const guclu = p.gucluItme; p.gucluItme = false;
    const vur = [], bx = Math.sin(p.yon), bz = Math.cos(p.yon);
    for (const h of this.canlilar()) {
      if (h === p) continue;
      const dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz) || 0.01;
      if (d > (guclu ? 3.6 : 2.7) || Math.abs(h.y - p.y) > 1.6 || (dx * bx + dz * bz) / d < 0.3) continue;
      if (h.kalkan) { h.kalkan = false; this.olaylar.push({ e: 'kalkan', id: h.id }); continue; }
      let ux = dx / d + bx, uz = dz / d + bz; const n = Math.hypot(ux, uz); ux /= n; uz /= n;
      const g = guclu ? 21 : 12.5;
      h.vx = ux * g; h.vz = uz * g; h.vy = guclu ? 6.5 : 4.5; h.yer = false; h.sersem = guclu ? 0.65 : 0.45; h.vuran = p.id;
      vur.push(h.id);
    }
    this.olaylar.push({ e: 'it', id: p.id, vur, g: guclu ? 1 : 0 });
  }

  oyna(dt) {
    const gecen = TUR_SURESI - this.sure;
    // Kareler: önce uyarı, sonra düşme. Zamanla hızlanır. İnsan kalmadıysa tur çabuk biter.
    const hizlandir = this.insanlar().some((p) => p.canli) ? 1 : 5;
    this.karoSayaci -= dt * hizlandir;
    if (this.karoSayaci <= 0) {
      this.karoSayaci = Math.max(0.28, 1.25 - gecen * 0.0135);
      const sag = []; for (let i = 0; i < this.karolar.length; i++) if (this.karolar[i] === 0) sag.push(i);
      if (sag.length > 4) {
        // Üç adaydan ortaya en uzağı: ada kenardan ortaya doğru küçülür.
        const uzak = (i) => { const m = F.merkez(i); return Math.hypot(m.x, m.z); };
        const i = [0, 1, 2].map(() => sag[randomInt(sag.length)]).sort((a, b) => uzak(b) - uzak(a))[randomInt(3) ? 0 : 1];
        this.karolar[i] = 1; this.uyarilar.set(i, UYARI); this.karoDegisti = true;
      }
    }
    for (const [i, s] of this.uyarilar) {
      if (s - dt <= 0) { this.uyarilar.delete(i); this.karolar[i] = 2; this.karoDegisti = true; this.kutular = this.kutular.filter((k) => k.i !== i); }
      else this.uyarilar.set(i, s - dt);
    }
    this.kutuSayaci -= dt;
    if (this.kutuSayaci <= 0) {
      this.kutuSayaci = 10;
      const bos = []; for (let i = 0; i < this.karolar.length; i++) if (this.karolar[i] === 0 && !this.kutular.some((k) => k.i === i)) bos.push(i);
      if (bos.length && this.kutular.length < 4) { const i = bos[randomInt(bos.length)]; this.kutular.push({ no: ++this.kutuNo, i, g: randomInt(3), ...F.merkez(i) }); }
    }
    this.hareket();
    let degisti = false;
    for (const p of this.canlilar()) {
      const k = this.kutular.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.2 && p.y > -0.3 && p.y < 1.5);
      if (k) {
        this.kutular.splice(this.kutular.indexOf(k), 1);
        if (k.g === 0) p.hizli = 5; else if (k.g === 1) { p.gucluItme = true; p.bekleme = 0; } else p.kalkan = true;
        this.olaylar.push({ e: 'al', id: p.id, g: k.g });
      }
      if (p.y < -5) { p.canli = false; degisti = true; this.olaylar.push({ e: 'dus', id: p.id, vuran: p.vuran }); }
      else if (p.yer && p.sersem <= 0) p.vuran = null;
    }
    const kalan = this.canlilar();
    if (degisti) this.liste();
    if (kalan.length <= 1 || this.sure <= 0) {
      const k = kalan.length === 1 ? kalan[0] : null;
      if (k) k.puan++;
      this.fazGec('son', 4, { id: k?.id ?? null, ad: k?.ad ?? null });
      this.liste();
    }
  }

  botDusun(p) {
    p.dusunme -= F.DT;
    const saglam = (x, z) => { const i = F.karoNo(x, z); return i >= 0 && this.karolar[i] === 0; };
    if (p.dusunme <= 0 || !p.hedef || !saglam(p.hedef.x, p.hedef.z)) {
      p.dusunme = 0.35 + Math.random() * 0.5;
      const rakip = this.canlilar().filter((o) => o !== p && o.y > -0.3).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      const kutu = this.kutular.find((k) => Math.hypot(k.x - p.x, k.z - p.z) < 8);
      p.hedef = null;
      if (saglam(p.x, p.z)) {
        if (kutu && saglam(kutu.x, kutu.z)) p.hedef = { x: kutu.x, z: kutu.z };
        else if (rakip && p.bekleme < 0.6 && saglam(rakip.x, rakip.z)) p.hedef = { x: rakip.x, z: rakip.z };
      }
      if (!p.hedef) {
        let en = -1e9;
        for (let i = 0; i < this.karolar.length; i++) if (this.karolar[i] === 0) {
          const m = F.merkez(i); let komsu = 0;
          for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) if (saglam(m.x + a, m.z + b)) komsu++;
          const s = komsu * 1.6 - Math.hypot(m.x - p.x, m.z - p.z) + Math.random() * 1.5;
          if (s > en) { en = s; p.hedef = m; }
        }
      }
    }
    if (p.bekleme <= 0 && Math.random() < 0.12) {
      const bx = Math.sin(p.yon), bz = Math.cos(p.yon);
      if (this.canlilar().some((h) => { if (h === p) return false; const dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz); return d < 2.4 && (dx * bx + dz * bz) / (d || 1) > 0.5; })) this.it(p);
    }
    if (!p.hedef) return { x: 0, z: 0, zip: false };
    const dx = p.hedef.x - p.x, dz = p.hedef.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.35) return { x: 0, z: 0, zip: false };
    const ux = dx / d, uz = dz / d;
    const bosluk = d > 0.9 && !F.varMi(this.karolar, p.x + ux * 0.9, p.z + uz * 0.9);
    if (bosluk && p.yer && d > 5.5) { p.dusunme = 0; return { x: 0, z: 0, zip: false }; }
    const y = Math.min(1, d) * 0.88;
    return { x: ux * y, z: uz * y, zip: bosluk };
  }

  durumYolla() {
    const ortak = {
      t: 'd', s: yuvar(Math.max(0, this.sure)),
      o: this.canlilar().map((p) => [p.id, yuvar(p.x), yuvar(p.y), yuvar(p.z), yuvar(p.yon), (p.yer ? 1 : 0) | (p.sersem > 0 ? 2 : 0) | (p.hizli > 0 ? 4 : 0) | (p.gucluItme ? 8 : 0) | (p.kalkan ? 16 : 0)]),
      kt: this.kutular.map((k) => [k.no, k.x, k.z, k.g]),
    };
    if (this.karoDegisti) { ortak.k = this.karolar.join(''); this.karoDegisti = false; }
    if (this.olaylar.length) { ortak.e = this.olaylar; this.olaylar = []; }
    for (const p of this.insanlar()) {
      const b = p.canli ? { q: p.seq, x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz, yon: p.yon, yer: p.yer, sersem: p.sersem, hizli: p.hizli, bekleme: yuvar(p.bekleme) } : undefined;
      if (p.ws.readyState === 1) p.ws.send(JSON.stringify(b ? { ...ortak, b } : ortak));
    }
  }
}

module.exports = function oyunKur(taban = '') {
  const odalar = new Map(), ipler = new Map(), dosyalar = new Map();
  const kok = path.join(__dirname, 'oyun');
  (function tara(k) {
    for (const d of fs.readdirSync(k, { withFileTypes: true })) {
      const y = path.join(k, d.name);
      if (d.isDirectory()) { tara(y); continue; }
      const ham = fs.readFileSync(y), uz = path.extname(y);
      dosyalar.set('/' + path.relative(kok, y).replace(/\\/g, '/'), { yol: y, ham, tur: TURLER[uz] || 'application/octet-stream', gz: uz === '.woff2' ? null : zlib.gzipSync(ham), kalici: y.includes('lib') });
    }
  })(kok);

  // Oyunun dosyasıysa cevaplar ve true döner, değilse false.
  function sayfa(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false;
    const [yol, sorgu] = req.url.split('?');
    if (taban && yol === taban) { res.writeHead(302, { Location: taban + '/' + (sorgu ? '?' + sorgu : '') }); res.end(); return true; }
    if (!yol.startsWith(taban + '/')) return false;
    const ic = yol.slice(taban.length), d = dosyalar.get(ic === '/' ? '/index.html' : ic);
    if (!d) return false;
    const gz = d.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const b = { 'Content-Type': d.tur, 'Cache-Control': d.kalici ? 'public, max-age=604800' : 'no-cache', 'X-Content-Type-Options': 'nosniff', Vary: 'Accept-Encoding' };
    if (gz) b['Content-Encoding'] = 'gzip';
    res.writeHead(200, b); res.end(req.method === 'HEAD' ? undefined : gz ? d.gz : d.ham);
    return true;
  }

  const wss = new WebSocketServer({ noServer: true, maxPayload: 512 });
  function odaAc() {
    if (odalar.size >= EN_COK_ODA) return null;
    let kod; do kod = Array.from({ length: 4 }, () => HARFLER[randomInt(HARFLER.length)]).join(''); while (odalar.has(kod));
    const oda = new Oda(kod, (k) => odalar.delete(k)); odalar.set(kod, oda);
    return oda;
  }
  wss.on('connection', (ws, req, ip) => {
    let oda = null, ben = null, sayac = 0, pencere = Date.now();
    ws.canli = true; ws.on('pong', () => { ws.canli = true; });
    ws.on('error', () => {});
    ws.on('close', () => { ipler.set(ip, ipler.get(ip) - 1); if (!ipler.get(ip)) ipler.delete(ip); if (oda) oda.ayril(ben); });
    const kati = setTimeout(() => { if (!oda) ws.close(); }, 10000);
    ws.on('close', () => clearTimeout(kati));
    ws.on('message', (v) => {
      const s = Date.now(); if (s - pencere > 1000) { pencere = s; sayac = 0; }
      if (++sayac > 90) return ws.close();
      let m; try { m = JSON.parse(v); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (!oda) {
        if (m.t !== 'katil') return;
        const kod = String(m.kod || '').toUpperCase().slice(0, 4);
        const hata = (h) => { ws.send(JSON.stringify({ t: 'hata', h })); ws.close(); };
        const o = kod ? odalar.get(kod) : odaAc();
        if (!o) return hata(kod ? 'Bu oda bulunamadı. Kapanmış olabilir, yeni oda kur.' : 'Şu an bütün odalar dolu. Birazdan tekrar dene.');
        if (o.insanlar().length >= EN_COK_OYUNCU) return hata('Bu oda dolu. En fazla 8 kişi girebilir.');
        oda = o; ben = o.katil(ws, adTemizle(m.ad), String(m.kimlik || '').slice(0, 40));
      } else if (m.t === 'g') {
        if (ben.sira.length < 12 && Number.isSafeInteger(m.s)) ben.sira.push({ s: m.s, x: sinirla(m.x), z: sinirla(m.z), zip: !!m.j, it: !!m.i });
      } else if (m.t === 'baslat') { if (oda.kurucu === ben.id) oda.baslat(); }
    });
  });
  const nabiz = setInterval(() => { for (const w of wss.clients) { if (!w.canli) { w.terminate(); continue; } w.canli = false; w.ping(); } }, 15000);
  nabiz.unref();

  function bagla(sunucu) {
    sunucu.on('upgrade', (req, soket, bas) => {
      if (req.url.split('?')[0] !== taban + '/ws') { if (sunucu.listenerCount('upgrade') === 1) soket.destroy(); return; }
      let ayni = true;
      try { if (req.headers.origin) ayni = new URL(req.headers.origin).host === req.headers.host; } catch { ayni = false; }
      const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim();
      if (!ayni || (ipler.get(ip) || 0) >= IP_SINIRI) return soket.destroy();
      wss.handleUpgrade(req, soket, bas, (ws) => { ipler.set(ip, (ipler.get(ip) || 0) + 1); wss.emit('connection', ws, req, ip); });
    });
  }
  return { sayfa, bagla, odalar };
};
