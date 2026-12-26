// Online tavaf, tarayıcı tarafı: bağlantı, diğer kişilerin çizimi ve isimleri.
import * as T from 'three';
import { Kisiler } from './insan.js';
import { C } from './dil.js';
const { sin, cos, hypot, min, max, atan2 } = Math, aci = a => atan2(sin(a), cos(a));
export const VAR = /^(tavaf\.cc|newhal\.com|localhost)$/.test(location.hostname); // telefon uygulaması internetsizdir
function etiket(ad) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), F = '600 38px "Segoe UI",system-ui,sans-serif'; g.font = F; const w = Math.ceil(g.measureText(ad).width) + 74; c.width = w; c.height = 60;
  g.fillStyle = 'rgba(12,11,12,.78)'; g.fillRect(0, 0, w, 60); g.fillStyle = '#4be39a'; g.beginPath(); g.arc(28, 30, 9, 0, 7); g.fill(); g.fillStyle = '#f6f3ec'; g.font = F; g.textBaseline = 'middle'; g.fillText(ad, 50, 32);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false })); s.oran = w / 60; s.renderOrder = 20; s.visible = false; return s;
}
export class Online {
  constructor(sahne, duyur, durum) { this.sahne = sahne; this.duyur = duyur; this.durum = durum; this.kisi = new Map(); this.acik = false; this.w = null; this.g = 0; this.sonDuyuru = 0; }
  get sayi() { return this.kisi.size + 1; }
  gir(ad, kad) { this.ad = ad; this.kad = kad; this.acik = true; this.deneme = 0; return new Promise((r, h) => { this.ilk = { r, h }; this.baglan(); }); }
  baglan() {
    const u = new URL('ws', document.baseURI); u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'; const w = this.w = new WebSocket(u); let dolu = false; const sure = setTimeout(() => w.close(), 9000);
    w.onopen = () => w.send(JSON.stringify({ t: 'gir', ad: this.ad, kad: this.kad }));
    w.onmessage = e => {
      if (this.w !== w) return; const m = JSON.parse(e.data);
      if (m.t === 'dolu') dolu = true;
      if (m.t === 'tamam') { clearTimeout(sure); this.temizle(); this.bagli = true; for (const k of m.k) this.ekle(k); for (const d of m.d) this.yer(d); if (this.deneme) this.duyur('Yeniden bağlandın', 2200); this.deneme = 0; this.durum(); const i = this.ilk; this.ilk = null; i?.r(); }
      if (m.t === 'geldi') { this.ekle(m.k); this.durum(); const s = performance.now(); if (s - this.sonDuyuru > 8000) { this.sonDuyuru = s; this.duyur(`${this.kisi.get(m.k[0]).ad} katıldı`, 2400); } }
      if (m.t === 'gitti') { this.sil(m.id); this.durum(); }
      if (m.t === 'd') for (const d of m.d) this.yer(d);
    };
    w.onclose = () => {
      clearTimeout(sure); if (this.w !== w) return; this.bagli = false; this.temizle();
      if (this.ilk) { const i = this.ilk; this.ilk = null; this.acik = false; this.w = null; i.h(dolu ? 'Şu an yer kalmadı. Birazdan tekrar dene.' : 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.'); return; }
      if (!this.deneme++) this.duyur('Bağlantı koptu, yeniden bağlanılıyor', 3500); this.durum(); this.z = setTimeout(() => this.baglan(), min(15000, 1500 * this.deneme) + Math.random() * 1500);
    };
  }
  cik() { const w = this.w; this.w = null; this.acik = this.bagli = false; this.ilk = null; clearTimeout(this.z); w?.close(); this.temizle(); this.durum(); }
  temizle() { for (const id of [...this.kisi.keys()]) this.sil(id); this.cizim?.bos(); }
  ekle([id, ad, kad]) { if (this.kisi.has(id)) return; ad ||= `${C('Misafir')} ${id}`; const e = etiket(ad); this.sahne.add(e); this.kisi.set(id, { id, ad, kad, e, f: 0, am: 0, d: null }); }
  sil(id) { const k = this.kisi.get(id); if (!k) return; this.sahne.remove(k.e); k.e.material.map.dispose(); k.e.material.dispose(); this.kisi.delete(id); }
  yer([id, b, x, y, h, hiz, el, eg, diz, kol]) { const k = this.kisi.get(id); if (!k) return; if (!k.d || k.d.b !== b || hypot(x - k.x, y - k.y) > 8) Object.assign(k, { x, y, h, el, eg, diz, kol }); k.d = { b, x, y, h, hiz, el, eg, diz, kol, s: 0 }; }
  yolla(d) { const s = performance.now(); if (!this.bagli || s - this.g < 200 || this.w.readyState !== 1) return; const j = JSON.stringify({ t: 'd', d }); if (j === this.son && s - this.g < 20000) return; this.g = s; this.son = j; this.w.send(j); }
  // Yerleri ilerletir; görünenleri ve kalabalığın çekileceği en yakın kişileri verir
  ilerle(dt, bolum, bx, by, engel) {
    const gor = this.gor = []; if (!this.bagli) return;
    for (const k of this.kisi.values()) {
      const d = k.d; k.e.visible = false; if (!d || d.b !== bolum) continue;
      if ((d.s += dt) < .5) { d.x += sin(d.h) * d.hiz * dt; d.y -= cos(d.h) * d.hiz * dt; } // arada yürümeyi sürdür
      const ex = k.x, ey = k.y, q = min(1, dt * 7); k.x += (d.x - k.x) * q; k.y += (d.y - k.y) * q; k.h += aci(d.h - k.h) * q; for (const a of ['el', 'eg', 'diz', 'kol']) k[a] += (d[a] - k[a]) * q;
      const g = hypot(k.x - ex, k.y - ey); k.f += g * 4.1; k.am += (min(1, g / max(dt, .001) * .42) - k.am) * min(1, dt * 8);
      k.cx = k.x; k.cy = k.y; for (const o of [{ cx: bx, cy: by }, ...gor]) { const x = k.cx - o.cx, y = k.cy - o.cy, m = hypot(x, y); if (m < .72) { const a = m > .01 ? atan2(y, x) : k.id; k.cx = o.cx + cos(a) * .72; k.cy = o.cy + sin(a) * .72; } } // üst üste binmesinler
      k.u = hypot(k.cx - bx, k.cy - by); gor.push(k);
    }
    gor.sort((a, b) => a.u - b.u); for (const k of gor.slice(0, 6)) engel.push([k.cx, k.cy, .62, 1.4]);
  }
  ciz(kam, golge) {
    if (!this.gor?.length) { this.cizim?.bos(); return; } this.cizim ||= new Kisiler(this.sahne, 24);
    this.cizim.ciz(this.gor, golge); const p = kam.position;
    for (const k of this.gor) { const boy = 2.02 - k.diz * .6 - min(.5, k.eg * .3), u = hypot(k.cx - p.x, k.cy + p.z, 2 - p.y); k.e.visible = u < 60 && u > 1.2; const s = min(.62, max(.17, u * .026)); k.e.scale.set(s * k.e.oran, s, 1); k.e.position.set(k.cx, boy + s * .5, -k.cy); }
  }
}
