// Harem-i Serif: Kabe, mataf, revaklar, minareler ve cevre. Birim metre, x dogu, z guney, merkez Kabe.
import * as T from 'three';
const { PI, sin, cos, hypot, atan2, max, min, abs, floor } = Math;
export const TAU = PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const yumusak = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export function rasgele(t) { return () => { t = t + 0x6D2B79F5 | 0; let r = Math.imul(t ^ t >>> 15, 1 | t); r = r + Math.imul(r ^ r >>> 7, 61 | r) ^ r; return ((r ^ r >>> 14) >>> 0) / 4294967296; }; }

// ---- Gercek konumlar (harita verisinden), [dogu, kuzey]
export const KOSE = { hacer: [7.5, -2.1], irak: [1.0, 7.6], sam: [-7.6, 2.2], yemen: [-.9, -7.8] };
export const KABE_Y = 13.1;
const KP = [KOSE.hacer, KOSE.irak, KOSE.sam, KOSE.yemen]; // saat yonunun tersi
const orta = [(KOSE.irak[0] + KOSE.sam[0]) / 2, (KOSE.irak[1] + KOSE.sam[1]) / 2];
export const HN = (() => { const dx = KOSE.sam[0] - KOSE.irak[0], dy = KOSE.sam[1] - KOSE.irak[1], l = hypot(dx, dy); return [dy / l, -dx / l]; })(); // Hatim yonu, disa bakar
if (HN[0] * orta[0] + HN[1] * orta[1] < 0) { HN[0] *= -1; HN[1] *= -1; }
export const HATIM = { x: orta[0] + HN[0] * 2.9, y: orta[1] + HN[1] * 2.9, ic: 5.55, dis: 6.85, h: 1.32 };
export const MAKAM = [12.75, 6.8];
export const FI0 = atan2(KOSE.hacer[1], KOSE.hacer[0]); // baslangic hizasi

// Tavaf yolunun en ic siniri: Kabe ve Hatim'in dis zarfi
const zarf = new Float32Array(720);
{
  const p = KP.map(q => [...q]); const a0 = atan2(HN[1], HN[0]);
  for (let i = -20; i <= 20; i++) { const a = a0 + i / 20 * PI / 2; p.push([HATIM.x + cos(a) * HATIM.dis, HATIM.y + sin(a) * HATIM.dis]); }
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const yari = l => { const h = []; for (const q of l) { while (h.length > 1 && c(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  const hull = [...yari(p), ...yari([...p].reverse())];
  const ham = Array.from(zarf, (_, i) => isin(hull, i / 720 * TAU));
  for (let i = 0; i < 720; i++) { let t = 0, g = 0; for (let j = -16; j <= 16; j++) { const w = 17 - abs(j); t += w * ham[(i + j + 720) % 720]; g += w; } zarf[i] = max(t / g, ham[i]) ; }
}
export function isin(pol, a) { // merkezden a yonunde en uzak kesisim
  const dx = cos(a), dy = sin(a); let en = 0;
  for (let i = 0; i < pol.length; i++) { const p = pol[i], q = pol[(i + 1) % pol.length], ex = q[0] - p[0], ey = q[1] - p[1], d = dx * ey - dy * ex; if (abs(d) < 1e-9) continue; const t = (p[0] * ey - p[1] * ex) / d, s = (p[0] * dy - p[1] * dx) / d; if (t > 0 && s >= -1e-6 && s <= 1 + 1e-6 && t > en) en = t; }
  return en;
}
const tablo = (t, a) => { const n = t.length; let u = a / TAU * n % n; if (u < 0) u += n; const i = floor(u); return lerp(t[i % n], t[(i + 1) % n], u - i); };
export function yol(a, k) { const h = tablo(zarf, a); return lerp(h, 15, yumusak(0, 22, k)) + k; }
export function yolK(a, r) { let lo = 0, hi = 70; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (yol(a, m) < r) lo = m; else hi = m; } return lo; }

let duvar = new Float32Array(360).fill(68);
export const duvarR = a => tablo(duvar, a);

export function hatimde(x, y) { // Hatim'in ici (Kabe ile yarim duvar arasi)
  const dx = x - orta[0], dy = y - orta[1], ileri = dx * HN[0] + dy * HN[1], yan = abs(-dx * HN[1] + dy * HN[0]);
  return ileri > 0 && (ileri < 2.9 ? yan < 5.3 : hypot(x - HATIM.x, y - HATIM.y) < HATIM.ic);
}
export function carpis(p, r = .45) { // p: {x, y}
  // Kabe
  let en = -1e9, k = 0, kn;
  for (let i = 0; i < 4; i++) { const a = KP[i], b = KP[(i + 1) % 4], l = hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, d = (p.x - a[0]) * nx + (p.y - a[1]) * ny; if (d > en) { en = d; kn = [nx, ny]; } }
  if (en < r + .45) { p.x += kn[0] * (r + .45 - en); p.y += kn[1] * (r + .45 - en); }
  // Hatim duvari
  const hx = p.x - HATIM.x, hy = p.y - HATIM.y, hr = hypot(hx, hy) || 1, il = hx * HN[0] + hy * HN[1];
  if (il > 0) { if (hr > HATIM.ic - r && hr < HATIM.dis + r) { const o = (HATIM.ic + HATIM.dis) / 2, t = hr < o ? HATIM.ic - r : HATIM.dis + r; p.x = HATIM.x + hx / hr * t; p.y = HATIM.y + hy / hr * t; } }
  else for (const s of [-1, 1]) { const o = (HATIM.ic + HATIM.dis) / 2, ux = HATIM.x - HN[1] * o * s, uy = HATIM.y + HN[0] * o * s, dx = p.x - ux, dy = p.y - uy, d = hypot(dx, dy) || 1, g = .65 + r; if (d < g) { p.x = ux + dx / d * g; p.y = uy + dy / d * g; } }
  // Makam-i Ibrahim
  const mx = p.x - MAKAM[0], my = p.y - MAKAM[1], md = hypot(mx, my) || 1; if (md < 1.35 + r) { p.x = MAKAM[0] + mx / md * (1.35 + r); p.y = MAKAM[1] + my / md * (1.35 + r); }
  // Dis sinir
  const a = atan2(p.y, p.x), R = duvarR(a) - 1.2, q = hypot(p.x, p.y); if (q > R) { p.x *= R / q; p.y *= R / q; }
}

// ---- Dokular
export const tuval = (w, h, f, tekrar) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (tekrar) t.wrapS = t.wrapT = T.RepeatWrapping; return t; };
const HAT = '"Arabic Typesetting","Traditional Arabic","Geeza Pro","Noto Naskh Arabic","Droid Arabic Naskh",serif';
export function mermer(zemin, derz, damar, n, tohum) {
  return tuval(1024, 1024, (g, w) => {
    const r = rasgele(tohum), s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const l = zemin + (r() - .5) * 5; g.fillStyle = `hsl(45 9% ${l}%)`; g.fillRect(i * s, j * s, s, s);
      g.save(); g.beginPath(); g.rect(i * s, j * s, s, s); g.clip();
      for (let k = 0; k < 7; k++) { g.strokeStyle = `rgba(110,112,118,${damar * r()})`; g.lineWidth = .6 + r() * 3; let x = i * s + r() * s, y = j * s + r() * s; g.beginPath(); g.moveTo(x, y); for (let q = 0; q < 6; q++) { x += (r() - .4) * s * .4; y += (r() - .5) * s * .4; g.lineTo(x, y); } g.stroke(); }
      g.restore();
    }
    g.strokeStyle = derz; g.lineWidth = 2.4; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, w); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
  }, true);
}
const altin = (g, y0, y1) => { const a = g.createLinearGradient(0, y0, 0, y1); a.addColorStop(0, '#f1d58a'); a.addColorStop(.5, '#c99a3c'); a.addColorStop(1, '#e7c476'); return a; };
export function yaz(g, s, x, y, enFazla, boy) { g.font = `${boy}px ${HAT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(s).width, o = min(1.25, enFazla / w); g.save(); g.translate(x, y); g.scale(o, 1); g.fillText(s, 0, 0); g.restore(); }
function kisve(en, hat, sitare) { // en: metre
  const o = 150, W = Math.round(en * o), H = Math.round(KABE_Y * o), Y = m => H - m * o;
  const ciz = isik => tuval(W, H, g => {
    g.fillStyle = isik ? '#000' : '#0d0c0d'; g.fillRect(0, 0, W, H);
    if (!isik) { // siyah ustune siyah dokuma: zikzak seritler icinde yazi
      for (let y = 0; y < H + 90; y += 90) { g.strokeStyle = 'rgba(78,74,72,.42)'; g.lineWidth = 3; for (const e of [0, 34]) { g.beginPath(); for (let x = -60, i = 0; x < W + 120; x += 60, i++) g[i ? 'lineTo' : 'moveTo'](x, y + e + (i % 2 ? 26 : 0)); g.stroke(); } }
      g.fillStyle = 'rgba(92,87,84,.4)'; for (let y = 24, k = 0; y < H; y += 90, k++) for (let x = (k % 2) * 60; x < W + 60; x += 120) yaz(g, 'الله', x, y + 18, 70, 30);
      for (let x = 0; x < W; x += 142) { const a = g.createLinearGradient(x, 0, x + 142, 0); a.addColorStop(0, 'rgba(0,0,0,.42)'); a.addColorStop(.4, 'rgba(255,255,255,.035)'); a.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = a; g.fillRect(x, 0, 142, H); }
    }
    const a1 = Y(9.95), a0 = Y(9.0); // hizam kusagi
    if (!isik) { g.fillStyle = '#080708'; g.fillRect(0, a1, W, a0 - a1); }
    g.fillStyle = g.strokeStyle = altin(g, a1, a0);
    for (const y of [a1, a0 - 9]) g.fillRect(0, y, W, 9);
    g.lineWidth = 2; for (const y of [a1 + 17, a0 - 17]) { g.beginPath(); for (let x = 0; x < W; x += 12) { g.moveTo(x + 9, y); g.arc(x + 5, y, 4, 0, TAU); } g.stroke(); }
    yaz(g, hat, W / 2, (a0 + a1) / 2 - 2, W * .97, 128);
    // kusagin altindaki kandil ve kare motifler
    const n = Math.round(en / 2.4); for (let i = 0; i < n; i++) { const x = (i + .5) * W / n; if (sitare && abs(x - sitare * o) < 290) continue; const y = Y(8.05), t = altin(g, y - 55, y + 55); g.fillStyle = g.strokeStyle = t; g.lineWidth = 5; if (i % 2) { g.strokeRect(x - 100, y - 42, 200, 84); yaz(g, 'يا حي يا قيوم', x, y, 175, 62); } else { g.beginPath(); g.moveTo(x, y - 74); g.quadraticCurveTo(x + 62, y - 18, x + 34, y + 44); g.lineTo(x - 34, y + 44); g.quadraticCurveTo(x - 62, y - 18, x, y - 74); g.stroke(); yaz(g, 'الله', x, y - 4, 60, 62); } }
    if (sitare) { // kapi ortusu
      const x = sitare * o, w = 1.72 * o, u = Y(8.7), b = Y(2.1), t = altin(g, u, b);
      if (!isik) { g.fillStyle = '#0a090a'; g.fillRect(x - w, u, 2 * w, b - u); }
      g.fillStyle = g.strokeStyle = t; g.lineWidth = 9; g.strokeRect(x - w, u, 2 * w, b - u); g.lineWidth = 3; g.strokeRect(x - w + 18, u + 18, 2 * w - 36, b - u - 36);
      const pan = [['بسم الله الرحمن الرحيم', 8.35], ['الله نور السماوات والأرض', 7.75], ['قل هو الله أحد الله الصمد', 7.1], ['لا إله إلا الله محمد رسول الله', 6.4]];
      for (const [s, m] of pan) { yaz(g, s, x, Y(m), w * 1.7, 78); g.fillRect(x - w + 30, Y(m - .31), 2 * w - 60, 4); }
      for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const yy = Y(5.55 - i * .43), xx = x + s * 208; g.beginPath(); g.arc(xx, yy, 24, 0, TAU); g.lineWidth = 4; g.stroke(); g.beginPath(); for (let q = 0; q < 8; q++) { const a = q * PI / 4; g.moveTo(xx, yy); g.lineTo(xx + cos(a) * 20, yy + sin(a) * 20); } g.stroke(); }
    }
  });
  return [ciz(false), ciz(true)];
}

// ---- Geometri yardimcilari
class Orgu { // kose biriktirici
  constructor() { this.p = []; this.u = []; this.c = []; }
  dort(a, b, c, d, uv = [0, 0, 1, 0, 1, 1, 0, 1], r = [1, 1, 1]) { for (const i of [0, 1, 2, 0, 2, 3]) { const q = [a, b, c, d][i]; this.p.push(q[0], q[1], q[2]); this.u.push(uv[i * 2], uv[i * 2 + 1]); this.c.push(r[0], r[1], r[2]); } }
  geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals(); return g; }
}
export function birlestir(l) { // [geometri, renk]
  const p = [], n = [], c = [], u = []; const k = new T.Color();
  for (let [g, r] of l) { if (g.index) g = g.toNonIndexed(); p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); u.push(...(g.attributes.uv ? g.attributes.uv.array : new Array(g.attributes.position.count * 2).fill(0))); k.set(r); for (let i = 0; i < g.attributes.position.count; i++) c.push(k.r, k.g, k.b); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); return g;
}
const kutu = (w, h, d, x = 0, y = 0, z = 0) => new T.BoxGeometry(w, h, d).translate(x, y, z);
const sil = (a, b, h, n, x = 0, y = 0, z = 0) => new T.CylinderGeometry(a, b, h, n).translate(x, y, z);
const hilal = (r, x, y, z) => new T.TorusGeometry(r, r * .16, 5, 18, PI * 1.6).rotateZ(PI * .7).translate(x, y, z);

export async function dunyaKur(sahne) {
  const H = await (await fetch('harita.json')).json();
  const isikli = []; // gece parlayan malzemeler: [malzeme, gunduz, gece]
  const std = o => new T.MeshStandardMaterial({ roughness: .7, ...o });
  const ekle = (g, m, golge = 1, al = 1) => { const q = new T.Mesh(g, m); q.castShadow = !!golge; q.receiveShadow = !!al; sahne.add(q); return q; };

  // Mataf duvari: gercek sinirin yumusatilmis hali
  { const ham = Array.from(duvar, (_, i) => isin(H.mataf, i / 360 * TAU)); for (let i = 0; i < 360; i++) { let t = 0, g = 0; for (let j = -24; j <= 24; j++) { const w = 25 - abs(j); t += w * ham[(i + j + 360) % 360]; g += w; } duvar[i] = t / g; } }

  // ---- Zemin
  const zemin = mermer(87, 'rgba(120,118,115,.5)', .1, 6, 5);
  const zm = [];
  const bant = [[0, 12], [12, 18], [18, 26], [26, 36], [36, 50], [50, 104]];
  for (const [a, b] of bant) {
    const kare = 6 * 1.15, tur = Math.round(TAU * (a + b) / 2 / kare), t = zemin.clone(); t.needsUpdate = true;
    const m = std({ map: t, roughness: .2, metalness: .0, transparent: true, opacity: .92, envMapIntensity: .75 }); zm.push(m);
    const n = 360, g = new T.RingGeometry(max(a, .1), b, n, 1); const p = g.attributes.position, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const j = i % (n + 1); u.setXY(i, j / n * tur, hypot(p.getX(i), p.getY(i)) / kare); }
    const q = ekle(g.rotateX(-PI / 2), m, 0); q.renderOrder = 1;
    if (a) { const c = ekle(new T.RingGeometry(a - .14, a + .14, 144).rotateX(-PI / 2).translate(0, .012, 0), std({ color: 0x8b8a86, roughness: .3 }), 0); c.renderOrder = 2; }
  }
  const alt = new T.Mesh(new T.CircleGeometry(104, 48).rotateX(-PI / 2).translate(0, -16, 0), new T.MeshBasicMaterial({ color: 0xd8d6cf })); sahne.add(alt);

  // ---- Kabe (yansimasi icin iki kez eklenir)
  const kabe = new T.Group(); const altinM = std({ color: 0xd8a640, metalness: .85, roughness: .32, emissive: 0x3a2606, emissiveIntensity: .6 }), mer = std({ color: 0xe9e6de, roughness: .35 }), gum = std({ color: 0xe4e7ea, metalness: .55, roughness: .3, emissive: 0x55585c, emissiveIntensity: .7 });
  isikli.push([altinM, .5, 1]);
  const yazilar = ['إن أول بيت وضع للناس للذي ببكة مباركا وهدى للعالمين', 'ربنا تقبل منا إنك أنت السميع العليم', 'وإذ جعلنا البيت مثابة للناس وأمنا', 'فيه آيات بينات مقام إبراهيم ومن دخله كان آمنا'];
  for (let i = 0; i < 4; i++) {
    const a = KP[i], b = KP[(i + 1) % 4], l = hypot(b[0] - a[0], b[1] - a[1]), [m, e] = kisve(l, yazilar[i], i ? 0 : 2.95);
    const g = new T.PlaneGeometry(l, KABE_Y, 48, 1), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const x = p.getX(j), y = p.getY(j); if (abs(x) < l / 2 - .01) p.setZ(j, (y < 0 ? .05 : .012) * sin(x * 4.4)); } g.computeVertexNormals();
    const mt = std({ map: m, emissiveMap: e, emissive: 0xffffff, emissiveIntensity: .3, roughness: .82 }); isikli.push([mt, .22, .5]);
    const q = new T.Mesh(g, mt); q.position.set((a[0] + b[0]) / 2, KABE_Y / 2, -(a[1] + b[1]) / 2); q.rotation.y = atan2((b[1] - a[1]) / l, (b[0] - a[0]) / l); q.castShadow = q.receiveShadow = true; kabe.add(q);
    if (!i) { // altin kapi
      const kp = tuval(380, 620, (c, w, h) => { c.fillStyle = altin(c, 0, h); c.fillRect(0, 0, w, h); c.strokeStyle = '#7b5516'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); for (const x of [18, w / 2 + 6]) { c.lineWidth = 4; c.strokeRect(x, 22, w / 2 - 24, h - 44); for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(x + w / 4 - 12, 100 + k * 140, 52, 0, TAU); c.stroke(); c.fillStyle = '#6b4710'; yaz(c, k % 2 ? 'محمد' : 'الله', x + w / 4 - 12, 98 + k * 140, 70, 60); } } });
      const d = new T.Mesh(kutu(1.95, 3.15, .16), std({ map: kp, metalness: .55, roughness: .36, emissive: 0x4a3208, emissiveIntensity: .5 })), t = 2.95 / l, n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; d.position.set(lerp(a[0], b[0], t) + n[0] * .1, 2.2 + 1.57, -(lerp(a[1], b[1], t) + n[1] * .1)); d.rotation.y = q.rotation.y; kabe.add(d);
    }
  }
  const genis = (d) => KP.map((_, i) => { const o = KP[(i + 3) % 4], a = KP[i], b = KP[(i + 1) % 4], n = (p, q) => { const l = hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; }, u = n(o, a), v = n(a, b), k = d / (1 + u[0] * v[0] + u[1] * v[1]); return [a[0] + (u[0] + v[0]) * k, a[1] + (u[1] + v[1]) * k]; });
  { // sazirvan (egimli mermer etek), dam ve korkuluk
    const o = new Orgu(), kat = (A, ya, B, yb) => { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; o.dort([A[i][0], ya, -A[i][1]], [A[j][0], ya, -A[j][1]], [B[j][0], yb, -B[j][1]], [B[i][0], yb, -B[i][1]]); } };
    kat(genis(.62), 0, genis(.62), .16); kat(genis(.62), .16, genis(.04), .56); kat(genis(.06), KABE_Y - .12, genis(.06), KABE_Y + .1); kat(genis(.06), KABE_Y + .1, genis(-.5), KABE_Y + .1); kat(genis(-.5), KABE_Y + .1, genis(-.52), KABE_Y - .6);
    const D = genis(-.5).map(p => [p[0], KABE_Y - .5, -p[1]]); o.dort(...D); const q = new T.Mesh(o.geo(), mer); q.castShadow = q.receiveShadow = true; kabe.add(q);
    // altin oluk
    const ol = new T.Mesh(birlestir([[kutu(.28, .06, 1.9), '#fff'], [kutu(.05, .24, 1.9, .14, .12), '#fff'], [kutu(.05, .24, 1.9, -.14, .12), '#fff']]), altinM); ol.position.set(orta[0] + HN[0] * .7, KABE_Y - .2, -(orta[1] + HN[1] * .7)); ol.rotation.y = atan2(HN[0], -HN[1]); kabe.add(ol);
    // Hacer-i Esved: gumus mahfaza
    const h = new T.Group(), g1 = new T.Mesh(new T.SphereGeometry(.4, 24, 16).scale(.85, 1.1, .5), gum), g2 = new T.Mesh(new T.SphereGeometry(.19, 18, 12).scale(1, 1.25, .5).translate(0, 0, .16), std({ color: 0x120c0a, roughness: .15 })), hl = hypot(...KOSE.hacer);
    h.add(g1, g2); h.position.set(KOSE.hacer[0] * 1.0, 1.5, -KOSE.hacer[1]); h.rotation.y = atan2(KOSE.hacer[0] / hl, -KOSE.hacer[1] / hl); kabe.add(h);
    const y = new T.Mesh(kutu(.42, 1.1, .42), std({ color: 0x4a443d })); y.position.set(KOSE.yemen[0] * .972, 1.3, -KOSE.yemen[1] * .972); y.rotation.y = .55; kabe.add(y);
    // Hatim: yarim daire mermer duvar
    const s = new T.Shape(), a0 = atan2(HN[1], HN[0]); s.absarc(0, 0, HATIM.dis, a0 - PI / 2, a0 + PI / 2, false); s.absarc(0, 0, HATIM.ic, a0 + PI / 2, a0 - PI / 2, true);
    const hd = new T.Mesh(new T.ExtrudeGeometry(s, { depth: HATIM.h - .14, bevelEnabled: true, bevelSize: .07, bevelThickness: .07, bevelSegments: 2, curveSegments: 40 }).rotateX(-PI / 2).translate(HATIM.x, .07, -HATIM.y), mer); hd.castShadow = hd.receiveShadow = true; kabe.add(hd);
    const camM = std({ color: 0xfff0c8, emissive: 0xffd890, emissiveIntensity: .6 }); isikli.push([camM, .3, 2.2]);
    for (const q of [-1.45, 0, 1.45]) { const x = HATIM.x + cos(a0 + q) * 6.2, z = -(HATIM.y + sin(a0 + q) * 6.2); const f = new T.Mesh(birlestir([[sil(.17, .22, .12, 8, 0, 1.38, 0), '#fff'], [sil(.05, .05, .4, 6, 0, 1.6, 0), '#fff'], [new T.ConeGeometry(.2, .28, 8).translate(0, 2.38, 0), '#fff']]), altinM); f.position.set(x, 0, z); const c = new T.Mesh(sil(.18, .13, .45, 8, 0, 2.02, 0), camM); c.position.copy(f.position); kabe.add(f, c); }
  }
  sahne.add(kabe);
  const yans = kabe.clone(); yans.scale.y = -1; yans.position.y = -.02; yans.traverse(o => { o.castShadow = false; }); sahne.add(yans);
  { const s = new T.Shape(), a0 = atan2(HN[1], HN[0]); s.absarc(0, 0, HATIM.ic, a0 - PI / 2, a0 + PI / 2, false); ekle(new T.ShapeGeometry(s, 40).rotateX(-PI / 2).translate(HATIM.x, .02, -HATIM.y), std({ color: 0xcfd6cd, roughness: .3 }), 0).renderOrder = 2; }

  // ---- Makam-i Ibrahim
  {
    const m = new T.Group(); const cam = std({ color: 0xf7e9b8, transparent: true, opacity: .38, roughness: .05, emissive: 0xffdf9a, emissiveIntensity: .25 }); isikli.push([cam, .15, .7]);
    const l = [[sil(1.12, 1.2, .5, 8, 0, .25, 0), '#8d8577'], [sil(.95, .95, .12, 8, 0, .56, 0), '#fff'], [sil(.98, .92, .3, 8, 0, 2.3, 0), '#fff'], [new T.SphereGeometry(.82, 20, 10, 0, TAU, 0, PI / 2).translate(0, 2.44, 0), '#fff'], [sil(.03, .05, .4, 6, 0, 3.4, 0), '#fff'], [hilal(.14, 0, 3.74, 0), '#fff']];
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; l.push([sil(.05, .05, 1.6, 6, sin(a) * .88, 1.4, cos(a) * .88), '#fff']); for (let k = 1; k < 4; k++) l.push([kutu(.68, .03, .03).translate(0, .62 + k * .4, .82).rotateY(a + PI / 8), '#fff']); }
    const am = altinM.clone(); am.vertexColors = true; isikli.push([am, .5, 1]); const g = new T.Mesh(birlestir(l), am); g.castShadow = true;
    m.add(g, new T.Mesh(sil(.85, .85, 1.56, 8, 0, 1.4, 0), cam), new T.Mesh(kutu(.5, .3, .5, 0, .8, 0), gum)); m.position.set(MAKAM[0], 0, -MAKAM[1]); sahne.add(m);
  }

  // ---- Revaklar: uc katli kemer dizisi
  const KAT = [0, 7.4, 14.4, 21], yy = [];
  { let u = 0; const N = 1440; const d = [0]; const q = i => { const a = i / N * TAU, r = duvarR(a); return [cos(a) * r, sin(a) * r]; }; for (let i = 1; i <= N; i++) { const a = q(i - 1), b = q(i); u += hypot(a[0] - b[0], a[1] - b[1]); d.push(u); } const n = Math.round(u / 5.4); for (let i = 0, j = 0; i < n; i++) { while (d[j] < u * i / n) j++; yy.push(q(j)); } }
  const B = yy.length, tas = mermer(80, 'rgba(120,115,105,.5)', .3, 4, 9), tasM = std({ map: tas, roughness: .55 }), sicak = std({ color: 0xffe6bd, emissive: 0xffc777, emissiveIntensity: .2 });
  isikli.push([sicak, .12, 1.5]);
  const araM = new T.InstancedMesh((() => { // birim kemer gozu: 1 genis, 1 yuksek
    const s = new T.Shape(); s.moveTo(-.5, 0); s.lineTo(-.5, 1); s.lineTo(.5, 1); s.lineTo(.5, 0); s.lineTo(.4, 0); s.lineTo(.4, .5); s.bezierCurveTo(.4, .72, .16, .8, 0, .88); s.bezierCurveTo(-.16, .8, -.4, .72, -.4, .5); s.lineTo(-.4, 0); return new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 7 }).translate(0, 0, -1);
  })(), tasM, B * 3), sutun = new T.InstancedMesh(birlestir([[sil(.5, .5, .8, 10, 0, .4, 0), '#fff'], [sil(.8, .85, .05, 8, 0, .03, 0), '#fff'], [sil(.85, .55, .07, 8, 0, .83, 0), '#d9b765']]), std({ vertexColors: true, roughness: .35, color: 0xdedad2 }), B * 6), kandil = new T.InstancedMesh(new T.SphereGeometry(.32, 8, 6).scale(1, 1.3, 1), new T.MeshStandardMaterial({ color: 0xfff2d0, emissive: 0xffdf9f, emissiveIntensity: 1 }), B * 3);
  isikli.push([kandil.material, .7, 4]); araM.castShadow = araM.receiveShadow = sutun.receiveShadow = true;
  const ic = new Orgu(), dos = new Orgu(), M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), V = (x, y, z) => new T.Vector3(x, y, z); let si = 0, ki = 0;
  const ote = (p, d) => { const r = hypot(p[0], p[1]); return [p[0] * (r + d) / r, p[1] * (r + d) / r]; };
  for (let i = 0; i < B; i++) {
    const a = yy[i], b = yy[(i + 1) % B], w = hypot(b[0] - a[0], b[1] - a[1]), h = atan2(-(a[0] + b[0]), (a[1] + b[1])); Q.setFromAxisAngle(Y, h);
    const A = ote(a, 13), C = ote(b, 13), p3 = (p, y) => [p[0], y, -p[1]];
    for (let k = 0; k < 3; k++) {
      const y0 = KAT[k], y1 = KAT[k + 1];
      M.compose(V((a[0] + b[0]) / 2, y0, -(a[1] + b[1]) / 2), Q, V(w, y1 - y0 - .5, .9)); araM.setMatrixAt(i * 3 + k, M);
      for (const e of [.45, 6.5]) { const s = ote(a, e); M.compose(V(s[0], y0, -s[1]), Q, V(.85, (y1 - y0) * (e < 1 ? .62 : .95), .85)); sutun.setMatrixAt(si++, M); }
      const o = ote([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 3.4); M.compose(V(o[0], y1 - 2.4, -o[1]), Q, V(1, 1, 1)); kandil.setMatrixAt(ki++, M);
      ic.dort(p3(C, y0), p3(A, y0), p3(A, y1), p3(C, y1), [0, 0, 1, 0, 1, 1, 0, 1]);
      dos.dort(p3(ote(b, -.25), y1 - .5), p3(ote(a, -.25), y1 - .5), p3(ote(a, -.25), y1), p3(ote(b, -.25), y1), [0, 0, 1.4, 0, 1.4, .1, 0, .1]); // kat silmesi
      if (k) dos.dort(p3(a, y0), p3(b, y0), p3(C, y0), p3(A, y0), [0, 0, 1, 0, 1, 3, 0, 3]);
      dos.dort(p3(ote(a, -.25), y1 - .5), p3(ote(b, -.25), y1 - .5), p3(C, y1 - .5), p3(A, y1 - .5), [0, 0, 1, 0, 1, 3, 0, 3], [.8, .72, .6]);
    }
    if (i % 2 === 0) { const s = ote([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 4.5); yy[i].k = s; }
  }
  sahne.add(araM, sutun, kandil);
  const icD = tuval(256, 384, (g, w, h) => { g.fillStyle = '#c9b590'; g.fillRect(0, 0, w, h); const s = (x, W, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x - W, h); g.lineTo(x - W, h * .45); g.quadraticCurveTo(x - W, h * .25, x, h * .14); g.quadraticCurveTo(x + W, h * .25, x + W, h * .45); g.lineTo(x + W, h); g.fill(); }; s(w / 2, 104, '#f1e2bf'); s(w / 2, 88, '#7d6644'); s(w / 2, 62, '#b89a68'); g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(w / 2, h * .38, 13, 0, TAU); g.fill(); });
  const icM = std({ map: icD, emissiveMap: icD, emissive: 0xffd9a0, emissiveIntensity: .3 }); isikli.push([icM, .28, 1.05]);
  const icm = ekle(ic.geo(), icM, 0); icM.side = T.DoubleSide; const dm = tasM.clone(); dm.vertexColors = true; dm.side = T.DoubleSide; ekle(dos.geo(), dm, 1);

  // ---- Cami kutlesi: dam ve dis duvar
  const damM = std({ map: mermer(83, 'rgba(120,118,112,.5)', .2, 8, 12), roughness: .5 }); damM.map.repeat.set(.06, .06);
  const cepD = tuval(512, 512, (g, w) => { g.fillStyle = '#cfc8b8'; g.fillRect(0, 0, w, w); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const x = i * 128 + 64, y = j * 256; g.fillStyle = '#a79f8d'; g.beginPath(); g.moveTo(x - 46, y + 240); g.lineTo(x - 46, y + 120); g.quadraticCurveTo(x - 44, y + 60, x, y + 30); g.quadraticCurveTo(x + 44, y + 60, x + 46, y + 120); g.lineTo(x + 46, y + 240); g.fill(); g.fillStyle = '#5b5a58'; g.fillRect(x - 30, y + 120, 60, 120); } g.fillStyle = '#eee9dc'; g.fillRect(0, 0, w, 14); g.fillRect(0, 250, w, 10); }, true);
  const cepM = std({ map: cepD, emissiveMap: cepD, emissive: 0xffd9a0, emissiveIntensity: 0 }); isikli.push([cepM, 0, .55]);
  const poly = (pts, h, delik) => { const s = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))); if (delik) s.holes.push(new T.Path(delik.map(p => new T.Vector2(p[0], p[1])))); return new T.ShapeGeometry(s).rotateX(-PI / 2).translate(0, h, 0); };
  for (const c of H.cami) {
    let p = c.slice(0, -1); if (T.ShapeUtils.area(p.map(q => new T.Vector2(...q))) < 0) p.reverse();
    const ana = min(...p.map(q => hypot(...q))) < 175 && isinIcinde(p); const h = ana ? 21 : 24;
    ekle(poly(p, h, ana ? yy.map(q => ote(q, 0)) : null), damM, 0);
    const o = new Orgu(); let u = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], l = hypot(a[0] - b[0], a[1] - b[1]) / 26; o.dort([a[0], 0, -a[1]], [b[0], 0, -b[1]], [b[0], h + 1.3, -b[1]], [a[0], h + 1.3, -a[1]], [u, 0, u + l, 0, u + l, 1, u, 1]); u += l; } const m = ekle(o.geo(), cepM, 0); cepM.side = T.DoubleSide;
  }
  function isinIcinde(p) { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > 0 !== p[j][1] > 0 && 0 < (p[j][0] - p[i][0]) * (0 - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) s ^= 1; return s; }
  { // dam korkulugu ve kubbeler
    const o = [], kub = (x, y, r, h) => { o.push([sil(r * 1.04, r * 1.1, h, 16, x, 21 + h / 2, -y), '#e8e3d6'], [new T.SphereGeometry(r, 22, 12, 0, TAU, 0, PI / 2).scale(1, 1.12, 1).translate(x, 21 + h, -y), '#dfe2dc'], [sil(.06 * r, .1 * r, r * .5, 6, x, 21 + h + r * 1.3, -y), '#d8a640'], [hilal(r * .16, x, 21 + h + r * 1.68, -y), '#d8a640']); };
    kub(-150, -92, 9, 4); kub(-172, -122, 9, 4); kub(-128, -122, 9, 4);
    for (let i = 0; i < B; i += 2) if (yy[i].k) kub(yy[i].k[0], yy[i].k[1], 1.75, .5);
    ekle(birlestir(o), std({ vertexColors: true, roughness: .45 }), 1);
  }

  // ---- Minareler
  {
    const l = [[kutu(7.4, 30, 7.4, 0, 15, 0), '#e6e0d2'], [kutu(8.2, 1, 8.2, 0, 30, 0), '#f3efe4'], [sil(3.1, 3.4, 24, 8, 0, 42, 0), '#e9e3d5'], [sil(4.6, 3.2, 2.2, 8, 0, 54.5, 0), '#f3efe4'], [sil(4.5, 4.5, 1.1, 8, 0, 56.1, 0), '#d6cfbd'], [sil(2.3, 2.6, 15, 12, 0, 63.5, 0), '#ebe6da'], [sil(3.6, 2.4, 1.8, 12, 0, 71.6, 0), '#f3efe4'], [sil(3.5, 3.5, 1, 12, 0, 73, 0), '#d6cfbd'], [sil(1.5, 1.7, 7, 12, 0, 76.8, 0), '#ebe6da'], [new T.SphereGeometry(1.9, 14, 10).scale(1, 1.25, 1).translate(0, 81.4, 0), '#dfe2dc'], [sil(.12, .3, 4, 6, 0, 85.2, 0), '#d8a640'], [hilal(.85, 0, 88, 0), '#d8a640']];
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) l.push([kutu(3, 6, .3, 0, 7 + k * 9, 3.75).rotateY(i * PI / 2), '#b9b09a']);
    const m = std({ vertexColors: true, roughness: .6, emissive: 0xe8ffe9, emissiveIntensity: 0 }); isikli.push([m, 0, .42]);
    const mi = new T.InstancedMesh(birlestir(l), m, H.minare.length); H.minare.forEach(([x, y, h], i) => { const s = h > 100 ? 1.5 : 1; M.compose(V(x, 0, -y), Q.setFromAxisAngle(Y, atan2(x, -y)), V(s, s, s)); mi.setMatrixAt(i, M); }); mi.frustumCulled = false; mi.castShadow = true; sahne.add(mi);
  }

  // ---- Sehir
  ekle(new T.RingGeometry(66, 420, 64).rotateX(-PI / 2).translate(0, -.06, 0), std({ map: (() => { const t = mermer(80, 'rgba(120,118,112,.5)', .15, 8, 20); t.repeat.set(70, 70); return t; })(), roughness: .6 }), 0);
  ekle(new T.RingGeometry(400, 4200, 64).rotateX(-PI / 2).translate(0, -.4, 0), std({ color: 0xa8967c, roughness: 1 }), 0, 0);
  {
    const r = rasgele(3), pen = f => tuval(256, 256, (g, w) => { const q = rasgele(8); g.fillStyle = f ? '#000' : '#fff'; g.fillRect(0, 0, w, w); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const yan = q() < .27; g.fillStyle = f ? (yan ? `rgb(255,${200 + q() * 40},${130 + q() * 60})` : '#111') : `hsl(210 14% ${34 + q() * 14}%)`; g.fillRect(i * 32 + 7, j * 32 + 7, 18, 19); } }, true);
    const o = new Orgu(), d = new Orgu(), m = std({ map: pen(0), emissiveMap: pen(1), emissive: 0xffe0b0, emissiveIntensity: 0, vertexColors: true, roughness: .75 }); isikli.push([m, 0, .6]);
    for (const [h, h0, f] of H.bina) {
      const p = []; for (let i = 0; i < f.length; i += 2) p.push([f[i], f[i + 1]]); const l = .62 + r() * .3, c = [l, l * (.9 + r() * .06), l * (.74 + r() * .12)]; let u = 0;
      for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], w = hypot(a[0] - b[0], a[1] - b[1]) / 26; o.dort([a[0], h0, -a[1]], [b[0], h0, -b[1]], [b[0], h, -b[1]], [a[0], h, -a[1]], [u, h0 / 27, u + w, h0 / 27, u + w, h / 27, u, h / 27], c); u += w; }
      for (const t of T.ShapeUtils.triangulateShape(p.map(q => new T.Vector2(...q)), [])) for (const i of t) { d.p.push(p[i][0], h, -p[i][1]); d.u.push(0, 0); d.c.push(c[0] * .9, c[1] * .88, c[2] * .85); }
    }
    ekle(o.geo(), m, 0, 0); ekle(d.geo(), std({ vertexColors: true, side: T.DoubleSide }), 0, 0);
    // yamaclar ve uzak evler
    const n = 160, R = [900, 1150, 1450, 1850, 2400, 3300], gur = (a, s) => sin(a * 3 + s) * .4 + sin(a * 7 + s * 2.3) * .28 + sin(a * 17 + s * 4.1) * .17 + sin(a * 41 + s) * .09, yk = (a, i) => max(-2, [0, 50, 120, 210, 300, 260][i] * (.75 + gur(a, i * .7))), dg = new T.PlaneGeometry(1, 1, n, 5), dp = dg.attributes.position;
    for (let i = 0; i < dp.count; i++) { const k = 5 - floor(i / (n + 1)), a = (i % (n + 1)) / n * TAU; dp.setXYZ(i, cos(a) * R[k], yk(a, k) - 1, sin(a) * R[k]); } dg.computeVertexNormals();
    ekle(dg, std({ color: 0x86725a, roughness: 1, flatShading: true, side: T.DoubleSide }), 0, 0);
    const ev = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1).translate(0, .5, 0), (() => { const q = m.clone(); q.vertexColors = false; isikli.push([q, 0, .85]); return q; })(), 1500), k = new T.Color(); for (let i = 0; i < 1500; i++) { const a = r() * TAU, t = r() * 1.95, j = floor(t), rr = lerp(R[j], R[j + 1], t - j), y = lerp(yk(a, j), yk(a, j + 1), t - j); M.compose(V(cos(a) * rr, y - 8, sin(a) * rr), Q.setFromAxisAngle(Y, r() * 3), V(14 + r() * 16, 20 + r() * 26, 14 + r() * 16)); ev.setMatrixAt(i, M); const l = .6 + r() * .3; ev.setColorAt(i, k.setRGB(l, l * .92, l * .8)); } sahne.add(ev);
  }
  // Saat kulesi: saat gercek Mekke saatini gosterir
  const kule = new T.Group(); let saatT;
  {
    const c = document.createElement('canvas'); c.width = c.height = 512; saatT = new T.CanvasTexture(c); saatT.colorSpace = T.SRGBColorSpace;
    const g = c.getContext('2d'); const ciz = () => { g.fillStyle = '#0c5a3a'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#f2f6ee'; g.beginPath(); g.arc(256, 256, 246, 0, TAU); g.fill(); g.strokeStyle = '#0c6b43'; g.lineWidth = 12; g.beginPath(); g.arc(256, 256, 236, 0, TAU); g.stroke(); g.fillStyle = '#0c6b43'; for (let i = 0; i < 12; i++) { g.save(); g.translate(256, 256); g.rotate(i * PI / 6); g.fillRect(-9, -222, 18, i % 3 ? 40 : 66); g.restore(); } const t = new Date(Date.now() + 3 * 36e5), dk = t.getUTCMinutes(), s = t.getUTCHours() % 12 + dk / 60; for (const [a, l, w] of [[s / 12, 130, 24], [dk / 60, 200, 16]]) { g.save(); g.translate(256, 256); g.rotate(a * TAU); g.fillStyle = '#083d28'; g.fillRect(-w / 2, -l, w, l + 28); g.restore(); } saatT.needsUpdate = true; }; ciz(); setInterval(ciz, 30000);
    const kd = tuval(128, 256, (q, w, h) => { q.fillStyle = '#c8b898'; q.fillRect(0, 0, w, h); q.fillStyle = '#6f7c86'; for (let i = 0; i < 6; i++) for (let j = 0; j < 14; j++) q.fillRect(i * 21 + 5, j * 18 + 5, 11, 10); }, true); kd.repeat.set(3, 6);
    const gm = std({ map: kd, emissiveMap: kd, emissive: 0xffe7bd, emissiveIntensity: 0 }); isikli.push([gm, 0, .22]); const tm = std({ color: 0xd9caa8, emissive: 0x9affc0, emissiveIntensity: 0, vertexColors: true }); isikli.push([tm, 0, .3]); const sm = std({ map: saatT, emissiveMap: saatT, emissive: 0xffffff, emissiveIntensity: .3 }); isikli.push([sm, .3, 1.3]);
    const y = [[kutu(46, 300, 46, 0, 230, 0), '#fff'], [kutu(54, 8, 54, 0, 384, 0), '#fff'], [kutu(50, 54, 50, 0, 414, 0), '#fff'], [kutu(56, 6, 56, 0, 444, 0), '#e9d9a8'], [sil(20, 27, 22, 8, 0, 458, 0), '#fff'], [sil(13, 19, 26, 8, 0, 482, 0), '#fff'], [sil(8, 12, 26, 8, 0, 508, 0), '#fff'], [new T.ConeGeometry(8, 62, 12).translate(0, 552, 0), '#d8a640'], [new T.SphereGeometry(4.5, 12, 8).translate(0, 580, 0), '#d8a640'], [hilal(10, 0, 594, 0), '#ffd873']]; for (const i of [-1, 1]) for (const j of [-1, 1]) y.push([sil(3, 4, 60, 8, i * 26, 418, j * 26), '#fff'], [new T.ConeGeometry(4, 20, 8).translate(i * 26, 458, j * 26), '#d8a640']);
    kule.add(new T.Mesh(kutu(46.4, 290, 46.4, 0, 232, 0), gm), new T.Mesh(birlestir(y), tm)); for (let i = 0; i < 4; i++) { const s = new T.Mesh(new T.PlaneGeometry(44, 44).translate(0, 413, 25.4).rotateY(i * PI / 2), sm); kule.add(s); }
    kule.position.set(-72, 0, 468); kule.rotation.y = -.15 + PI; sahne.add(kule);
  }

  // ---- Baslangic hizasi: yesil isik ve yerde ince cizgi
  const yesil = new T.MeshBasicMaterial({ color: 0x35ff8f, toneMapped: false }); const R0 = duvarR(FI0), yon = [cos(FI0), sin(FI0)];
  { const g = new T.Mesh(kutu(.45, 6.2, .3), yesil); g.position.set(yon[0] * (R0 - .55), 10.9, -yon[1] * (R0 - .55)); g.rotation.y = atan2(-yon[0], yon[1]); sahne.add(g);
    const p = tuval(128, 128, q => { const a = q.createRadialGradient(64, 64, 2, 64, 64, 64); a.addColorStop(0, 'rgba(80,255,160,.75)'); a.addColorStop(1, 'rgba(80,255,160,0)'); q.fillStyle = a; q.fillRect(0, 0, 128, 128); }); const s = new T.Sprite(new T.SpriteMaterial({ map: p, blending: T.AdditiveBlending, depthWrite: false })); s.scale.set(9, 15, 1); s.position.set(yon[0] * (R0 - 1.4), 10.9, -yon[1] * (R0 - 1.4)); sahne.add(s); }
  const cizgi = new T.Mesh(new T.PlaneGeometry(R0 - 9.5, .34).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: 0x1fae66, transparent: true, opacity: .55, depthWrite: false })); { const o = (R0 + 8.2) / 2; cizgi.position.set(yon[0] * o, .03, -yon[1] * o); cizgi.rotation.y = FI0; cizgi.renderOrder = 3; sahne.add(cizgi); }

  // ---- Zemzem sebili
  const ZEMZEM = [26, 47];
  { const l = [[kutu(7.4, .5, 1.5, 0, .25, 0), '#cfc9bb'], [kutu(7.6, .1, 1.7, 0, .54, 0), '#f1ede3']]; for (let i = 0; i < 7; i++) { const x = -3 + i; l.push([sil(.33, .33, .72, 14, x, .95, 0), '#d9a860'], [sil(.35, .35, .1, 14, x, 1.35, 0), '#f4f1ea'], [kutu(.07, .07, .16, x, .74, -.37), '#a33'], [sil(.05, .04, .11, 8, x + .28, .65, -.5), '#fff']); } const m = ekle(birlestir(l), std({ vertexColors: true, roughness: .4 })); m.position.set(ZEMZEM[0], 0, -ZEMZEM[1]); m.rotation.y = atan2(ZEMZEM[0], -ZEMZEM[1]); }

  // ---- Gok
  const gokM = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { ust: { value: new T.Color() }, alt: { value: new T.Color() }, gunes: { value: V(0, 1, 0) }, gr: { value: new T.Color() }, yildiz: { value: 0 }, bulut: { value: 0 }, t: { value: 0 } },
    vertexShader: 'varying vec3 y;void main(){y=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 y;uniform vec3 ust,alt,gunes,gr;uniform float yildiz,bulut,t;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec3 d=normalize(y);float e=max(d.y,0.);vec3 c=mix(alt,ust,pow(smoothstep(0.,.75,e),.62));float g=max(dot(d,gunes),0.);
c+=gr*(pow(g,900.)*6.+pow(g,40.)*.35+pow(g,5.)*.16);
if(e>.02){vec2 p=d.xz/(e+.12)*1.6+t*.004;float b=n(p)*.5+n(p*2.1)*.27+n(p*4.3)*.15+n(p*9.)*.08;c=mix(c,mix(vec3(1.),gr+alt*.6,.55)*max(length(alt),.12),smoothstep(.52,.85,b)*bulut*smoothstep(.02,.2,e));}
if(yildiz>0.){vec2 q=floor(vec2(atan(d.z,d.x)*160.,asin(d.y)*160.));float s=h(q);vec2 f=fract(vec2(atan(d.z,d.x)*160.,asin(d.y)*160.))-.5;c+=yildiz*step(.9965,s)*smoothstep(.32,.0,length(f))*(.4+.6*h(q+3.))*smoothstep(.05,.35,e);}
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const gok = new T.Mesh(new T.SphereGeometry(3900, 32, 20), gokM); gok.frustumCulled = false; sahne.add(gok);
  const gunes = new T.DirectionalLight(0xffffff, 3); gunes.castShadow = true; gunes.shadow.mapSize.set(2048, 2048); Object.assign(gunes.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 10, far: 700 }); gunes.shadow.bias = -.0004; gunes.shadow.normalBias = .12;
  const yari = new T.HemisphereLight(0xffffff, 0xffffff, 1); sahne.add(gunes, gunes.target, yari);

  // ---- Kuslar
  const kg = new T.BufferGeometry(); kg.setAttribute('position', new T.Float32BufferAttribute([0, 0, .28, 0, 0, -.25, .55, 0, -.12, 0, 0, .28, -.55, 0, -.12, 0, 0, -.25], 3)); const kus = new T.InstancedMesh(kg, new T.MeshBasicMaterial({ color: 0x1b1b1f, side: T.DoubleSide }), 46), kr = rasgele(6), kv = Array.from({ length: 46 }, () => [14 + kr() * 30, 19 + kr() * 22, kr() * TAU, .22 + kr() * .2, kr() * 9]); kus.frustumCulled = false; sahne.add(kus);

  // ---- Vakitler
  const VAKIT = {
    sabah: { ad: 'Sabah', yon: [.86, .34, -.2], g: 0xffd2a0, gs: 3.1, ust: 0x3f77b8, alt: 0xf3cfae, gr: 0xffb878, y: [0xc9dcff, 0xcdb79a, 1.25], gece: 0, bulut: .7, poz: .95 },
    ogle: { ad: 'Öğle', yon: [.3, .9, .28], g: 0xfff4e2, gs: 3.5, ust: 0x2f74c4, alt: 0xcfe0ec, gr: 0xfff0d8, y: [0xdcebff, 0xd8cfbd, 1.35], gece: 0, bulut: .55, poz: .7 },
    aksam: { ad: 'Akşam', yon: [-.9, .2, .1], g: 0xffb47c, gs: 2.5, ust: 0x3a4a86, alt: 0xf39a63, gr: 0xff8a45, y: [0xccc8dc, 0xc9ab8c, 1.3], gece: .62, bulut: 1, poz: 1 },
    gece: { ad: 'Gece', yon: [.25, .92, -.3], g: 0xfff6e6, gs: 2.3, ust: 0x04070f, alt: 0x1a2436, gr: 0x000000, y: [0xe4e6f0, 0xd8c8a8, 1.25], gece: 1, bulut: .25, poz: 1 }
  };
  const sis = sahne.fog = new T.Fog(0xffffff, 300, 3600);
  function vakit(ad, cizer) {
    const v = VAKIT[ad], u = gokM.uniforms; u.ust.value.set(v.ust); u.alt.value.set(v.alt); u.gr.value.set(v.gr); u.gunes.value.set(...v.yon).normalize(); u.yildiz.value = ad === 'gece' ? 1 : 0; u.bulut.value = v.bulut;
    gunes.color.set(v.g); gunes.intensity = v.gs; gunes.position.copy(u.gunes.value).multiplyScalar(300); yari.color.set(v.y[0]); yari.groundColor.set(v.y[1]); yari.intensity = v.y[2]; sis.color.set(v.alt);
    for (const [m, a, b] of isikli) m.emissiveIntensity = lerp(a, b, v.gece); alt.material.color.set(ad === 'gece' ? 0x8f949e : ad === 'aksam' ? 0xb79f94 : 0xd8d6cf);
    cizer.toneMappingExposure = v.poz; cizer.shadowMap.needsUpdate = true;
    const p = new T.PMREMGenerator(cizer), s = new T.Scene(), g2 = new T.Mesh(gok.geometry, gokM); s.add(g2); const e = p.fromScene(s, 0, 1, 5000); sahne.environment?.dispose(); sahne.environment = e.texture; sahne.environmentIntensity = ad === 'gece' ? .5 : .55; p.dispose();
    return { golge: ad === 'gece' ? [0, 0] : [-u.gunes.value.x / u.gunes.value.y, -u.gunes.value.z / u.gunes.value.y], ad: v.ad };
  }
  const kq = new T.Quaternion(), ks = V(1, 1, 1);
  function kare(t, dt, kamera) {
    gokM.uniforms.t.value = t; gok.position.copy(kamera.position); cizgi.material.opacity = .45 + .18 * sin(t * 2.4);
    kv.forEach(([r, y, a, w, f], i) => { const q = a - t * w, rr = r + sin(t * .3 + f) * 5; ks.set(1, 1, 1); kq.setFromAxisAngle(Y, -q + PI); M.compose(V(cos(q) * rr, y + sin(t * .7 + f) * 2, sin(q) * rr), kq, V(.8 + .35 * sin(t * 9 + f), 1, 1)); kus.setMatrixAt(i, M); }); kus.instanceMatrix.needsUpdate = true;
  }
  // Icerideyken (sa'y) dis dunya cizilmez, isik sabitlenir
  const disar = sahne.children.filter(o => !o.isLight && o !== gok && o !== gunes.target && o !== cizgi);
  function icMekan(v) { for (const o of disar) o.visible = !v; const c = gunes.shadow.camera, w = v === 'tas' ? 135 : 95; if (c.right !== w) { c.left = c.bottom = -w; c.right = c.top = w; c.updateProjectionMatrix(); } if (v === 'say') { gunes.color.set(0xfff4e0); gunes.intensity = .7; gunes.position.set(60, 280, 60); yari.color.set(0xffffff); yari.groundColor.set(0xe2d3b8); yari.intensity = 1.9; } }
  return { icMekan, vakit, kare, VAKIT, ZEMZEM, cizgi };
}
