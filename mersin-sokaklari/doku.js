// Bütün yüzey görüntüleri burada kodla çizilir: cephe, dükkan, asfalt, kaldırım, çim, yaprak.
import * as T from 'three';
export const rasgele = (t) => () => { t |= 0; t = t + 0x6D2B79F5 | 0; let r = Math.imul(t ^ t >>> 15, 1 | t); r = r + Math.imul(r ^ r >>> 7, 61 | r) ^ r; return ((r ^ r >>> 14) >>> 0) / 4294967296; };
const tuval = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
function doku(c, renk = true, tekrar = true) {
  const t = new T.CanvasTexture(c); if (renk) t.colorSpace = T.SRGBColorSpace; if (tekrar) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
}
function kabartma(c, guc) { // yükseklik görüntüsünden yüzey pürüzü
  const w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data, [d, x] = tuval(w, h), o = x.createImageData(w, h), q = o.data;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = (i + 1) % w, b = (i + w - 1) % w, e = (j + 1) % h, f = (j + h - 1) % h;
    let nx = (s[(j * w + b) * 4] - s[(j * w + a) * 4]) * guc / 255, ny = (s[(e * w + i) * 4] - s[(f * w + i) * 4]) * guc / 255; const l = Math.hypot(nx, ny, 1), k = (j * w + i) * 4;
    q[k] = (nx / l * .5 + .5) * 255; q[k + 1] = (ny / l * .5 + .5) * 255; q[k + 2] = (1 / l * .5 + .5) * 255; q[k + 3] = 255;
  }
  x.putImageData(o, 0, 0); return doku(d, false);
}
function gren(x, w, h, m, r) { const g = x.getImageData(0, 0, w, h), d = g.data; for (let i = 0; i < d.length; i += 4) { const n = (r() - .5) * m; d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(g, 0, 0); }
function leke(x, w, h, n, renkler, r, b0, b1) { for (let i = 0; i < n; i++) { const a = r() * w, b = r() * h, q = b0 + r() * (b1 - b0); for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { if (a + dx + q < 0 || a + dx - q > w || b + dy + q < 0 || b + dy - q > h) continue; const g = x.createRadialGradient(a + dx, b + dy, 0, a + dx, b + dy, q); const c = renkler[Math.floor(i % renkler.length)]; g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(a + dx - q, b + dy - q, q * 2, q * 2); } } }

// ── Cepheler: 4 pencere x 4 kat ──
function cepheKur(ciz, tohum, zemin = '#eee', w = 1024, h = 1024) {
  const r = rasgele(tohum), k = [tuval(w, h), tuval(w, h), tuval(w, h), tuval(w, h)], [m, y, e, p] = k.map((a) => a[1]);
  m.fillStyle = zemin; m.fillRect(0, 0, w, h); leke(m, w, h, 40, ['rgba(90,75,55,.10)', 'rgba(255,255,255,.12)', 'rgba(60,60,60,.07)'], r, 40, 200);
  y.fillStyle = '#808080'; y.fillRect(0, 0, w, h); e.fillStyle = '#000'; e.fillRect(0, 0, w, h); p.fillStyle = 'rgb(0,225,0)'; p.fillRect(0, 0, w, h);
  const A = { r, m, y, e, p,
    kutu(x, z, a, b, renk, yuk, puruz) { m.fillStyle = renk; m.fillRect(x, z, a, b); if (yuk != null) { y.fillStyle = `rgb(${yuk},${yuk},${yuk})`; y.fillRect(x, z, a, b); } if (puruz != null) { p.fillStyle = `rgb(0,${puruz},0)`; p.fillRect(x, z, a, b); } },
    cam(x, z, a, b, cerceve = '#e9e9e6', bol = 2, isik = .34) {
      A.kutu(x - 5, z - 5, a + 10, b + 10, cerceve, 100, 120);
      const g = m.createLinearGradient(x, z, x + a * .6, z + b); g.addColorStop(0, '#5d7480'); g.addColorStop(.5, '#26343c'); g.addColorStop(1, '#3a4a52'); m.fillStyle = g; m.fillRect(x, z, a, b);
      y.fillStyle = '#404040'; y.fillRect(x, z, a, b); p.fillStyle = 'rgb(0,28,0)'; p.fillRect(x, z, a, b);
      const t = r(); if (t < .55) { m.fillStyle = `rgba(235,228,212,${.35 + r() * .35})`; const u = r() < .5; m.fillRect(x + (u ? 0 : a * .62), z, a * .38, b); if (r() < .5) m.fillRect(x + (u ? a * .7 : 0), z, a * .3, b); } else if (t < .7) { A.kutu(x, z, a, b * (.3 + r() * .6), '#d9d6cc', 90, 170); }
      if (r() < isik) { e.fillStyle = ['#ffcf86', '#ffe1ae', '#ffd79a', '#dfe8ff'][Math.floor(r() * 4)]; e.globalAlpha = .55 + r() * .45; e.fillRect(x, z, a, b); e.globalAlpha = 1; }
      for (let i = 1; i < bol; i++) A.kutu(x + a * i / bol - 3, z, 6, b, cerceve, 110, 120);
    } };
  ciz(A, w, h); gren(m, w, h, 14, r);
  return { map: doku(k[0][0]), normalMap: kabartma(k[1][0], 2.2), emissiveMap: doku(k[2][0]), roughnessMap: doku(k[3][0], false) };
}
const klima = (A, x, z) => { A.kutu(x, z, 58, 40, '#e8e8e4', 200, 150); A.m.strokeStyle = '#8c8c88'; A.m.lineWidth = 3; A.m.beginPath(); A.m.arc(x + 36, z + 20, 14, 0, 7); A.m.stroke(); };
const golge = (A, x, z, w, h) => { const g = A.m.createLinearGradient(0, z, 0, z + h); g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); A.m.fillStyle = g; A.m.fillRect(x, z, w, h); };
const her = (f) => (A) => { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) f(A, i * 256, j * 256, i, j); };
export const cepheler = () => [
  // 0: balkonlu apartman (balkonun kendisi ayrıca üç boyutlu)
  cepheKur(her((A, x, z, i, j) => { A.kutu(x, z, 256, 14, '#d5d0c4', 150); if (i % 2 === 0) { A.cam(x + 34, z + 62, 188, 186, '#f0efe9', 3); golge(A, x + 30, z + 58, 196, 50); } else { A.cam(x + 62, z + 72, 132, 116); golge(A, x + 57, z + 67, 142, 26); A.kutu(x + 52, z + 194, 152, 10, '#cfcabd', 190); if (A.r() < .5) klima(A, x + 100, z + 208); } }), 11),
  // 1: düz pencereli eski apartman
  cepheKur(her((A, x, z, i, j) => { if (i === 3) A.kutu(x + 236, z, 10, 256, '#bdb8ab', 160); A.cam(x + 58, z + 66, 126, 126, i & 1 ? '#e9e9e6' : '#7a5a40'); golge(A, x + 53, z + 61, 136, 24); A.kutu(x + 46, z + 197, 150, 11, '#d9d4c7', 195); if (A.r() < .42) klima(A, x + 60 + A.r() * 70, z + 211); if (A.r() < .25) { A.m.fillStyle = 'rgba(80,60,40,.18)'; A.m.fillRect(x + 70 + A.r() * 90, z + 208, 8, 48); } }), 23),
  // 2: yeni yapı, yatay bantlar
  cepheKur(her((A, x, z, i, j) => { A.kutu(x, z, 256, 60, '#8d8579', 170, 190); A.cam(x + 10, z + 66, 236, 150, '#3b3f42', 3, .3); golge(A, x, z + 60, 256, 40); A.kutu(x, z + 224, 256, 8, '#c9c4b8', 185); }), 37),
  // 3: taş bina
  cepheKur((A) => { const { m, y, r } = A; for (let s = 0; s < 32; s++) for (let q = 0; q < 12; q++) { const a = (q * 88 + (s & 1) * 44) % 1056 - 16, t = 205 + r() * 40; m.fillStyle = `rgb(${t},${t * .92},${t * .76})`; m.fillRect(a + 1, s * 32 + 1, 85, 30); y.fillStyle = '#929292'; y.fillRect(a + 2, s * 32 + 2, 83, 28); y.fillStyle = '#6c6c6c'; y.fillRect(a, s * 32, 88, 2); } her((B, x, z) => { B.kutu(x + 70, z + 34, 116, 196, '#e9dfc4', 190); B.cam(x + 86, z + 52, 84, 164, '#6b4a30', 2); golge(B, x + 81, z + 47, 94, 30); B.kutu(x + 62, z + 230, 132, 12, '#e4d9bb', 210); })(A); }, 41),
  // 4: cam kule
  cepheKur(her((A, x, z) => { for (let k = 0; k < 2; k++) A.cam(x + 6 + k * 128, z + 6, 116, 196, '#2e3a42', 1, .3); A.kutu(x, z + 212, 256, 40, '#4d626c', 120, 60); }), 53),
  // 5: depo
  cepheKur((A, w, h) => { for (let i = 0; i < w; i += 16) { A.kutu(i, 0, 8, h, 'rgba(0,0,0,.10)', 100); A.kutu(i + 8, 0, 8, h, 'rgba(255,255,255,.12)', 170); } }, 61, '#cfd3d2'),
];
const ISIM = ['TANTUNİ', 'MANAV', 'FIRIN', 'KASAP', 'BERBER', 'KIRTASİYE', 'TERZİ', 'BAKKAL', 'KÜNEFE', 'ÇİÇEKÇİ', 'KURU YEMİŞ', 'ŞALGAM', 'TUHAFİYE', 'NALBUR', 'SİMİT', 'ÇAY OCAĞI'];
export function dukkanlar() { // üst yarı dükkan, alt yarı apartman girişi
  return cepheKur((A) => {
    const { m, e, r } = A;
    for (let k = 0; k < 16; k++) {
      const x = (k % 8) * 256, z = k < 8 ? 0 : 256, renk = ['#b3261e', '#1d5b8f', '#1f6b3a', '#f1c232', '#3a2a22', '#7a1f4c', '#e8e4da', '#d8691f'][Math.floor(r() * 8)], acik = renk === '#f1c232' || renk === '#e8e4da';
      A.kutu(x, z, 256, 256, '#cfc9bc', 128); A.kutu(x + 8, z + 14, 240, 50, renk, 215, 110); e.fillStyle = renk; e.globalAlpha = .55; e.fillRect(x + 8, z + 14, 240, 50); e.globalAlpha = 1;
      for (const c of [m, e]) { c.fillStyle = acik ? '#222' : '#fff'; c.font = '700 36px "Barlow Condensed", Arial Narrow, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ISIM[k], x + 128, z + 41, 220); }
      if (r() < .2) { A.kutu(x + 14, z + 78, 228, 172, '#9a9d9e', 120, 120); for (let s = 0; s < 14; s++) A.kutu(x + 14, z + 78 + s * 12, 228, 4, '#6f7374', 90); }
      else {
        A.cam(x + 14, z + 78, 150, 150, '#45484a', 2, 0); A.cam(x + 176, z + 78, 66, 172, '#45484a', 1, 0); const g = m.createLinearGradient(0, z + 90, 0, z + 226); g.addColorStop(0, 'rgba(255,214,150,.35)'); g.addColorStop(1, 'rgba(255,214,150,.05)'); m.fillStyle = g; m.fillRect(x + 14, z + 78, 228, 150);
        for (let s = 0; s < 14; s++) { m.fillStyle = `hsl(${r() * 60},${40 + r() * 40}%,${35 + r() * 25}%)`; const u = 14 + r() * 20; m.fillRect(x + 18 + s * 10, z + 226 - u, 9, u); } const q = e.createLinearGradient(0, z + 78, 0, z + 250); q.addColorStop(0, '#d9a860'); q.addColorStop(.35, '#a87a42'); q.addColorStop(1, '#3a2814'); e.fillStyle = q; e.fillRect(x + 14, z + 78, 148, 148); e.fillRect(x + 178, z + 78, 62, 170); for (let s = 0; s < 34; s++) { e.fillStyle = `rgba(${40 + r() * 60},${25 + r() * 30},10,.6)`; const u = 8 + r() * 20; e.fillRect(x + 18 + (s % 17) * 8.4, z + (s < 17 ? 226 : 176) - u, 7, u); } e.fillStyle = '#ffe9c0'; for (let s = 0; s < 3; s++) e.fillRect(x + 36 + s * 46, z + 84, 22, 5);
      }
    }
    for (let k = 0; k < 8; k++) { const x = k * 256, z = 512; A.kutu(x, z, 256, 256, '#d8d2c5', 128); A.kutu(x, z + 206, 256, 50, '#8f897d', 160); if (k % 4 === 1) { A.kutu(x + 70, z + 60, 116, 196, '#5b5e60', 90, 90); A.cam(x + 80, z + 70, 96, 180, '#5b5e60', 2, .7); A.kutu(x + 54, z + 44, 148, 14, '#b9b3a6', 220); } else { A.cam(x + 62, z + 76, 128, 104); A.m.strokeStyle = '#4b4b4b'; A.m.lineWidth = 4; for (let s = 0; s < 8; s++) { A.m.beginPath(); A.m.moveTo(x + 66 + s * 17, z + 74); A.m.lineTo(x + 66 + s * 17, z + 182); A.m.stroke(); } } }
  }, 71, '#d8d2c5', 2048, 1024);
}
// ── Zeminler ──
function zemin(boy, taban, f, kab, tohum) { const r = rasgele(tohum), [c, x] = tuval(boy), [d, y] = tuval(boy); x.fillStyle = taban; x.fillRect(0, 0, boy, boy); y.fillStyle = '#808080'; y.fillRect(0, 0, boy, boy); f(x, y, r, boy); return { map: doku(c), normalMap: kabartma(d, kab) }; }
export const zeminler = () => ({
  asfalt: zemin(1024, '#77777a', (x, y, r, b) => { leke(x, b, b, 60, ['rgba(30,30,32,.18)', 'rgba(150,148,142,.13)', 'rgba(30,28,26,.18)'], r, 40, 230); x.strokeStyle = 'rgba(22,22,24,.7)'; for (let i = 0; i < 7; i++) { x.lineWidth = 1 + r() * 2; x.beginPath(); let a = r() * b, c = r() * b; x.moveTo(a, c); for (let k = 0; k < 14; k++) { a += (r() - .5) * 90; c += (r() - .3) * 60; x.lineTo(a, c); } x.stroke(); } x.fillStyle = 'rgba(38,38,40,.55)'; x.fillRect(b * .2, b * .6, 170, 90); gren(x, b, b, 46, r); gren(y, b, b, 130, r); }, 1.4, 5),
  tas: zemin(1024, '#a49c8f', (x, y, r, b) => { const n = 16, s = b / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (i % 8 === 0 || j % 8 === 0), t = 150 + r() * 26; x.fillStyle = k ? `rgb(${t * .95},${t * .62},${t * .52})` : `rgb(${t},${t * .97},${t * .9})`; x.fillRect(i * s, j * s, s, s); y.fillStyle = `rgb(${150 + r() * 20 | 0},0,0)`; y.fillRect(i * s, j * s, s, s); for (const c of [x, y]) { c.fillStyle = c === x ? 'rgba(60,55,48,.75)' : '#404040'; c.fillRect(i * s, j * s, s, 3); c.fillRect(i * s, j * s, 3, s); } } leke(x, b, b, 40, ['rgba(40,35,30,.16)', 'rgba(255,250,235,.10)'], r, 30, 190); gren(x, b, b, 22, r); }, 2, 6),
  toprak: zemin(1024, '#9b9180', (x, y, r, b) => { leke(x, b, b, 90, ['rgba(110,120,70,.22)', 'rgba(70,62,52,.2)', 'rgba(200,190,170,.18)'], r, 30, 200); gren(x, b, b, 40, r); gren(y, b, b, 90, r); }, 1.4, 7),
  cim: zemin(1024, '#5d7a38', (x, y, r, b) => { leke(x, b, b, 80, ['rgba(50,80,25,.35)', 'rgba(150,150,70,.20)', 'rgba(90,120,50,.3)'], r, 30, 160); for (let i = 0; i < 26000; i++) { const a = r() * b, c = r() * b; x.strokeStyle = `hsla(${72 + r() * 34},${32 + r() * 24}%,${20 + r() * 26}%,.6)`; x.beginPath(); x.moveTo(a, c); x.lineTo(a + (r() - .5) * 7, c - 4 - r() * 8); x.stroke(); } gren(y, b, b, 160, r); }, 2, 8),
  kum: zemin(512, '#d9c294', (x, y, r, b) => { leke(x, b, b, 40, ['rgba(150,120,70,.2)', 'rgba(255,245,215,.25)'], r, 20, 120); gren(x, b, b, 30, r); gren(y, b, b, 120, r); }, 1.5, 9),
  beton: zemin(1024, '#a9a69e', (x, y, r, b) => { leke(x, b, b, 60, ['rgba(60,58,54,.2)', 'rgba(230,225,215,.18)', 'rgba(110,80,50,.1)'], r, 40, 240); for (let i = 0; i < 4; i++) for (const c of [x, y]) { c.fillStyle = c === x ? 'rgba(50,48,45,.6)' : '#404040'; c.fillRect(i * 256, 0, 4, b); c.fillRect(0, i * 256, b, 4); } gren(x, b, b, 24, r); gren(y, b, b, 50, r); }, 1.5, 10),
});
export function dalga() { const [c, x] = tuval(512), g = x.createImageData(512, 512), r = rasgele(3), W = Array.from({ length: 34 }, () => { const k = 1 + r() * r() * 22, a = -.6 + (r() - .5) * 2.4; return [Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), r() * 6.28, 1 / (k + 2)]; }); for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) { let v = 0; for (const [a, b, f, s] of W) v += Math.sin((a * i + b * j) / 512 * 6.2832 + f) * s; const k = (j * 512 + i) * 4, q = 128 + v * 62; g.data[k] = g.data[k + 1] = g.data[k + 2] = q; g.data[k + 3] = 255; } x.putImageData(g, 0, 0); return kabartma(c, 9); }
export function yaprak() { const [c, x] = tuval(512), r = rasgele(77); for (let i = 0; i < 900; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 205, px = 256 + Math.cos(a) * d, py = 256 + Math.sin(a) * d; x.fillStyle = `hsl(${78 + r() * 34},${34 + r() * 22}%,${15 + r() * 24}%)`; x.save(); x.translate(px, py); x.rotate(r() * 6.28); x.beginPath(); x.ellipse(0, 0, 21, 9, 0, 0, 7); x.fill(); x.restore(); } return doku(c, true, false); }
export function palmiyeYaprak() { const [c, x] = tuval(256, 1024), r = rasgele(78); x.lineCap = 'round'; for (let i = 0; i < 88; i++) for (const s of [-1, 1]) { const y = 1000 - i * 11, u = Math.sin(Math.min(1, (i + 6) / 60) * 1.57) * (i > 62 ? (92 - i) / 30 : 1) * 118; x.strokeStyle = `hsl(${76 + r() * 24},${36 + r() * 18}%,${19 + r() * 18}%)`; x.lineWidth = 9; x.beginPath(); x.moveTo(128, y); x.quadraticCurveTo(128 + s * u * .6, y - 34, 128 + s * u, y - 26 + r() * 16); x.stroke(); } x.strokeStyle = '#a39a5a'; x.lineWidth = 8; x.beginPath(); x.moveTo(128, 1024); x.lineTo(128, 30); x.stroke(); return doku(c, true, false); }
export function isikHavuzu() { const [c, x] = tuval(128), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,196,120,1)'); g.addColorStop(.4, 'rgba(255,180,95,.42)'); g.addColorStop(1, 'rgba(255,170,80,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return doku(c, true, false); }
export function plaka(yazi) { const [c, x] = tuval(256, 56); x.fillStyle = '#f7f7f4'; x.fillRect(0, 0, 256, 56); x.fillStyle = '#1b3f9c'; x.fillRect(0, 0, 26, 56); x.fillStyle = '#fff'; x.font = '700 16px sans-serif'; x.fillText('TR', 2, 48); x.fillStyle = '#111'; x.font = '700 48px "Barlow Condensed", Arial Narrow'; x.textAlign = 'center'; x.fillText(yazi, 140, 45); return doku(c, true, false); }
