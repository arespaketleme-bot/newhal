// Haritayı üç boyutlu şehre çevirir; çarpışma ve yol bulma da burada.
import * as T from 'three';
import { cepheler, dukkanlar, zeminler, dalga, yaprak, palmiyeYaprak, isikHavuzu, rasgele } from './doku.js';
import { birlestir, yer } from './modeller.js';
const PARCA = 200, DENIZ = -1.3;
const nokta = (a) => { const r = []; for (let i = 0; i < a.length; i += 2) r.push([a[i] / 10, a[i + 1] / 10]); return r; };
const alanI = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
export const icinde = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (a[1] > z !== b[1] > z && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
export class Yigin {
  constructor(renkli) { this.p = []; this.n = []; this.u = []; this.i = []; this.c = renkli ? [] : null; }
  nokta(x, y, z, nx, ny, nz, u, v, c) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); if (this.c) this.c.push(c.r, c.g, c.b); return this.p.length / 3 - 1; }
  duvar(a, b, y0, y1, u0, u1, v0, v1, c) { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, k = this.nokta(a[0], y0, a[1], nx, 0, nz, u0, v0, c); this.nokta(b[0], y0, b[1], nx, 0, nz, u1, v0, c); this.nokta(b[0], y1, b[1], nx, 0, nz, u1, v1, c); this.nokta(a[0], y1, a[1], nx, 0, nz, u0, v1, c); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  yatay(halkalar, y, olcek, c) { const v = halkalar.map((h) => h.map((q) => new T.Vector2(q[0], q[1]))), t = T.ShapeUtils.triangulateShape(v[0], v.slice(1)), h = halkalar.flat(), k = this.p.length / 3; for (const q of h) this.nokta(q[0], y, q[1], 0, 1, 0, q[0] / olcek, q[1] / olcek, c); for (const [a, b, d] of t) { const A = h[a], B = h[b], D = h[d]; ((B[1] - A[1]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[1] - A[1]) > 0) ? this.i.push(k + a, k + b, k + d) : this.i.push(k + a, k + d, k + b); } }
  serit(p, en, olcek, c) { const h = en / 2; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .01) continue; const x = -(b[1] - a[1]) / l * h, z = (b[0] - a[0]) / l * h; this.yatay([[[a[0] + x, a[1] + z], [b[0] + x, b[1] + z], [b[0] - x, b[1] - z], [a[0] - x, a[1] - z]]], 0, olcek, c); } if (en > 1) for (const q of p) this.yatay([Array.from({ length: 10 }, (_, i) => [q[0] + Math.cos(i * .6283) * h, q[1] + Math.sin(i * .6283) * h])], 0, olcek, c); }
  ag(m) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); if (this.c) g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return new T.Mesh(g, m); }
}
const BOYA = ['#e9e1cf', '#dccdb2', '#f1ece0', '#d9b99a', '#cfc7ba', '#e6cfa8', '#c9d0cc', '#e8d5c8', '#bfae98', '#d3c0a0', '#efe3c4', '#c4b7a9'].map((c) => new T.Color(c));

export class Sehir {
  constructor(sahne, v) { this.s = sahne; this.v = v; this.r = rasgele(2026); this.izgara = new Map(); this.gece = []; this.parcalar = []; }
  async kur(ilerleme) {
    const adim = async (n, f) => { ilerleme(n); await new Promise((r) => setTimeout(r, 0)); f(); };
    await adim(.1, () => this.malzeme()); await adim(.35, () => this.zemin()); await adim(.5, () => this.binalar()); await adim(.75, () => this.bitkiler()); await adim(.85, () => this.cevre()); await adim(.92, () => this.cizge()); ilerleme(1);
  }
  malzeme() {
    const z = zeminler(), M = this.M = {};
    for (const [k, t] of Object.entries(z)) M[k] = new T.MeshStandardMaterial({ ...t, roughness: k === 'asfalt' ? .88 : .93, normalScale: new T.Vector2(.7, .7) });
    M.cephe = cepheler().map((t, i) => new T.MeshStandardMaterial({ ...t, vertexColors: true, roughness: 1, metalness: i === 4 ? .35 : 0, emissive: '#fff', emissiveIntensity: 0, envMapIntensity: 1 }));
    M.dukkan = new T.MeshStandardMaterial({ ...dukkanlar(), vertexColors: true, roughness: 1, emissive: '#fff', emissiveIntensity: 0 });
    this.gece.push(...M.cephe, M.dukkan);
    M.cati = new T.MeshStandardMaterial({ map: z.beton.map, normalMap: z.beton.normalMap, vertexColors: true, roughness: .95 });
    M.beyaz = new T.MeshStandardMaterial({ color: '#e9e6de', roughness: .75 }); M.kursun = new T.MeshStandardMaterial({ color: '#7d8890', roughness: .45, metalness: .55 }); M.metal = new T.MeshStandardMaterial({ color: '#5a6064', roughness: .5, metalness: .7 });
  }
  zemin() {
    const v = this.v, M = this.M; this.kara = v.kara.map((g) => g.map(nokta));
    // Zemin katmanları üst üste boyanır: derinlik çakışması olmaz.
    const kat = (y, m, sira) => { if (!y.i.length) return; const a = y.ag(m.clone()); a.material.depthTest = a.material.depthWrite = false; a.renderOrder = sira; a.receiveShadow = true; a.frustumCulled = false; this.s.add(a); return a; };
    const yig = (gs, o) => { const y = new Yigin(); for (const g of gs) y.yatay(g.map(nokta), 0, o); return y; };
    kat(yig(v.kara, 14), new T.MeshStandardMaterial({ map: M.beton.map, normalMap: M.beton.normalMap, color: '#d3cabb', roughness: .95 }), -40);
    kat(yig(v.sert.filter((s) => s[0] !== 'pitch').map((s) => s.slice(1)), 12), M.beton, -39);
    this.yol = v.yol.map(([t, en, ad, tek, p, d]) => ({ tur: v.yolTur[t], en: en / 10, ad, tek, p: nokta(p), d })); const arac = this.arac = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service']);
    const kal = new Yigin(), bor = new Yigin(), asf = new Yigin(), yaya = new Yigin(), ciz = new Yigin();
    // Binaların altı ve çevresi de kaldırım taşı olsun
    for (const b of v.bina) { const p = nokta(b[4]), m = p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]); kal.yatay([p.map((q) => { const l = Math.hypot(q[0] - m[0], q[1] - m[1]) || 1, k = 1 + 2.2 / l; return [m[0] + (q[0] - m[0]) * k, m[1] + (q[1] - m[1]) * k]; })], 0, 4.4); }
    for (const y of this.yol) { if (arac.has(y.tur)) { kal.serit(y.p, y.en + (y.tur === 'service' ? 1 : 5), 4.4); bor.serit(y.p, y.en + .36, 3); asf.serit(y.p, y.en, 11); } else yaya.serit(y.p, y.en, 4.4); }
    kat(kal, M.tas, -35); kat(yig(v.yesil, 7), M.cim, -36); kat(yig(v.kum, 6), M.kum, -36); kat(yaya, new T.MeshStandardMaterial({ map: M.tas.map, normalMap: M.tas.normalMap, color: '#d9cfc0', roughness: .9 }), -34);
    kat(bor, new T.MeshStandardMaterial({ color: '#b9b5ab', roughness: .9 }), -33); kat(asf, M.asfalt, -32);
    kat(yig(v.sert.filter((s) => s[0] === 'pitch').map((s) => s.slice(1)), 7), new T.MeshStandardMaterial({ color: '#3f7d46', roughness: .95 }), -31);
    // Yol çizgileri
    for (const y of this.yol) {
      if (!arac.has(y.tur) || y.en < 8) continue; const u = this.uzunluk(y.p), serit = y.tek ? Math.max(2, Math.round(y.en / 3.3)) : 2;
      for (let k = 1; k < serit; k++) { const o = -y.en / 2 + y.en * k / serit; for (let s = 9; s < u - 11; s += 9) { const a = this.boyunca(y.p, s), b = this.boyunca(y.p, s + 3.4); ciz.serit([[a.x - a.dz * o, a.z + a.dx * o], [b.x - b.dz * o, b.z + b.dx * o]], .14, 1); } }
      if (y.tek) for (const w of [-1, 1]) { const o = w * (y.en / 2 - .45), p = []; for (let s = 4; s < u - 4; s += 8) { const a = this.boyunca(y.p, s); p.push([a.x - a.dz * o, a.z + a.dx * o]); } if (p.length > 1) ciz.serit(p, .12, 1); }
      for (const s of [5.5, u - 5.5]) if (u > 40 && y.d[s < 9 ? 0 : y.d.length - 1]) { const a = this.boyunca(y.p, s); for (let o = -y.en / 2 + .6; o < y.en / 2 - .3; o += 1.05) ciz.serit([[a.x - a.dz * o - a.dx * 1.6, a.z + a.dx * o - a.dz * 1.6], [a.x - a.dz * o + a.dx * 1.6, a.z + a.dx * o + a.dz * 1.6]], .52, 1); }
    }
    this.cizgi = kat(ciz, new T.MeshStandardMaterial({ color: '#d5d3cb', roughness: .75, transparent: true, opacity: .82 }), -30); if (this.cizgi) this.cizgi.renderOrder = -30, this.cizgi.material.transparent = false;
    // Rıhtım duvarı ve kıyı çarpışması
    const duv = new Yigin(true), bej = new T.Color('#8f8a80');
    for (const g of this.kara) for (const h0 of g) { const dis = h0 === g[0], h = (alanI(h0) < 0) === dis ? h0 : [...h0].reverse(); for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (Math.max(Math.abs(a[0]), Math.abs(b[0]), Math.abs(a[1]), Math.abs(b[1])) > 2390) continue; duv.duvar(a, b, DENIZ, 0, 0, l / 5, 0, .3, bej); this.engel({ p: [a, b], cizgi: true }); } }
    this.s.add(duv.ag(this.M.cati));
    // Deniz
    const nm = dalga(); nm.repeat.set(700, 700); this.dalga = nm;
    const deniz = new T.Mesh(new T.PlaneGeometry(12000, 12000).rotateX(-Math.PI / 2), this.denizM = new T.MeshStandardMaterial({ color: '#0b4653', roughness: .13, metalness: .05, normalMap: nm, normalScale: new T.Vector2(.42, .42), depthWrite: false })); deniz.position.y = DENIZ; deniz.renderOrder = -50; this.s.add(deniz);
    const su = yig(v.su, 10); if (su.i.length) kat(su, new T.MeshStandardMaterial({ color: '#2a7f8c', roughness: .08 }), -29);
  }
  uzunluk(p) { let u = 0; for (let i = 1; i < p.length; i++) u += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return u; }
  boyunca(p, s) { for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s <= l || i === p.length - 1) { const t = l ? s / l : 0; return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / (l || 1), dz: (b[1] - a[1]) / (l || 1) }; } s -= l; } }
  // ── Çarpışma ──
  engel(e) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of e.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } for (let a = Math.floor((x0 - 2) / 25); a <= Math.floor((x1 + 2) / 25); a++) for (let b = Math.floor((z0 - 2) / 25); b <= Math.floor((z1 + 2) / 25); b++) { const k = a * 10007 + b; let l = this.izgara.get(k); if (!l) this.izgara.set(k, l = []); l.push(e); } }
  yakin(x, z) { return this.izgara.get(Math.floor(x / 25) * 10007 + Math.floor(z / 25)) || []; }
  it(q, r) { // q {x,z} duvar dışına itilir; çarptıysa yüzey yönü döner
    let son = null;
    for (let t = 0; t < 2; t++) for (const e of this.yakin(q.x, q.z)) {
      if (e.r) { const dx = q.x - e.p[0][0], dz = q.z - e.p[0][1], d = Math.hypot(dx, dz); if (d < e.r + r && d > 0) { const k = (e.r + r - d) / d; q.x += dx * k; q.z += dz * k; son = [dx / d, dz / d]; } continue; }
      let en = 1e9, ex, ez; const p = e.p, n = e.cizgi ? 1 : p.length;
      for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((q.x - a[0]) * dx + (q.z - a[1]) * dz) / (dx * dx + dz * dz || 1))), x = a[0] + dx * u, z = a[1] + dz * u, d = Math.hypot(q.x - x, q.z - z); if (d < en) { en = d; ex = x; ez = z; } }
      const ic = !e.cizgi && icinde(p, q.x, q.z); if (!ic && en >= r) continue; let nx = (q.x - ex) / (en || 1), nz = (q.z - ez) / (en || 1); if (ic) { nx = -nx; nz = -nz; } const k = ic ? en + r : r - en; q.x += nx * k; q.z += nz * k; son = [nx, nz];
    } return son;
  }
  doluMu(x, z, y = 0) { return this.yakin(x, z).some((e) => !e.cizgi && !e.r && e.h > y && icinde(e.p, x, z)); }
  karada(x, z) { return this.kara.some((g) => icinde(g[0], x, z)); }
  // ── Binalar ──
  parca(x, z) { const k = Math.floor(x / PARCA) + ',' + Math.floor(z / PARCA); return (this.pc ||= {})[k] ||= { x: (Math.floor(x / PARCA) + .5) * PARCA, z: (Math.floor(z / PARCA) + .5) * PARCA, y: {}, or: {} }; }
  binalar() {
    const r = this.r, M = this.M; this.bina = [];
    const yk = (c, k) => (c.y[k] ||= new Yigin(true)), koy = (c, k, m) => (c.or[k] ||= []).push(m);
    for (const [h10, ad, tur, uyd, hp] of this.v.bina) {
      let p = nokta(hp), h = h10 / 10; if (alanI(p) > 0) p = p.reverse(); const alan = Math.abs(alanI(p)), mx = p.reduce((a, q) => a + q[0], 0) / p.length, mz = p.reduce((a, q) => a + q[1], 0) / p.length;
      const b = { p, h, ad, tur, x: mx, z: mz }; this.bina.push(b); this.engel(b); const c = this.parca(mx, mz), renk = BOYA[Math.floor(r() * BOYA.length)];
      let f = tur === 'kule' || (h > 40 && !uyd) ? 4 : tur === 'konteyner' ? 5 : tur ? 3 : /Taş Bina|Evi|Müze|Gar|Banka|Halk K|Konsolos|Opera|Hal|Çarşı|Hamam/.test(ad) || (h < 8.5 && r() < .5) ? 3 : h > 24 ? (r() < .5 ? 2 : 0) : [0, 0, 1, 1, 2][Math.floor(r() * 5)];
      const zk = f === 5 || tur ? 0 : 4, kat = Math.max(1, Math.round((h - zk) / 3.1)), dv = Math.floor(r() * 4), w = f === 3 || f === 5 ? new T.Color('#fff').lerp(renk, .25) : renk; const magaza = r() < .62;
      for (let i = 0; i < p.length; i++) {
        const a = p[i], q = p[(i + 1) % p.length], l = Math.hypot(q[0] - a[0], q[1] - a[1]); if (l < .05) continue; const g = l < 2.3 ? 0 : Math.max(1, Math.round(l / (f === 4 ? 3.2 : 3.6))), u0 = Math.floor(r() * 4) / 4;
        if (h > 4.5 || !zk) yk(c, 'c' + f).duvar(a, q, zk, h, u0 + (g ? 0 : .001), u0 + (g ? g / 4 : .004), dv / 4, (dv + kat) / 4, w);
        if (zk) { const s = magaza && g, d = Math.floor(r() * 8) / 8, sat = r() < .5 ? .75 : .5; yk(c, 'd').duvar(a, q, 0, Math.min(h, zk), d + (g ? 0 : .001), d + (g ? g / 8 : .003), s ? sat : .252, s ? sat + .25 : .5, s ? BOYA[2] : renk); }
        yk(c, 'cati').duvar(a, q, h, h + .85, 0, l / 6, 0, .1, w); yk(c, 'cati').duvar(q, a, h, h + .85, 0, l / 6, 0, .1, w); // korkuluk iki yüzlü
        if (f === 0 && g >= 2) { const dx = (q[0] - a[0]) / l, dz = (q[1] - a[1]) / l, bo = l / g, y0 = Math.atan2(-dz, dx), nx = -dz, nz = dx; for (let k = 0; k < g; k++) if (((u0 * 4 + k) % 4) % 2 === 0) for (let t = 0; t < kat; t++) { const s = (k + .5) * bo, m = yer(a[0] + dx * s + nx * .6, zk + t * (h - zk) / kat, a[1] + dz * s + nz * .6, 0, y0, 0, Math.min(bo, 3.6) / 3.6, 1, 1); koy(c, 'balkon', m); } }
      }
      const cr = new T.Color(['#b9b2a6', '#a59c8e', '#9d6f58', '#c4bfb5', '#8f8c86'][Math.floor(r() * 5)]); yk(c, 'cati').yatay([p], h, 8, cr);
      if (!tur && h > 6 && h < 45) for (let k = 0; k < Math.min(7, alan / 45); k++) { const t = r() * 6.28, d = Math.sqrt(r()) * Math.sqrt(alan) * .42, x = mx + Math.cos(t) * d, z = mz + Math.sin(t) * d; if (!icinde(p, x, z) || this.kenar(p, x, z) < 1.3) continue; koy(c, r() < .72 ? 'gunes' : r() < .5 ? 'depo' : 'canak', yer(x, h, z, 0, .1 * r(), 0)); }
      if (tur === 'cami') this.cami(b, alan); if (tur === 'kilise') { const g = birlestir([[new T.CylinderGeometry(1.7, 1.7, 7, 4), yer(mx, h + 3.5, mz, 0, .78, 0)], [new T.ConeGeometry(2, 3.4, 4), yer(mx, h + 8.6, mz, 0, .78, 0)]]); const m = new T.Mesh(g, M.beyaz); m.castShadow = true; this.s.add(m); }
      if (tur === 'kule') { const m = new T.Mesh(birlestir([[new T.CylinderGeometry(7, 9, 9, 20), yer(mx, h + 4.5, mz)], [new T.CylinderGeometry(.2, .5, 22, 8), yer(mx, h + 20, mz)]]), M.beyaz); m.castShadow = true; this.s.add(m); }
    }
    const demir = [];
    for (let i = -5; i <= 5; i++) demir.push([new T.BoxGeometry(.03, .9, .03), yer(i * .3, .6, .6)]);
    const ek = {
      balkon: [[birlestir([[new T.BoxGeometry(3.4, .16, 1.25), yer(0, .06, 0)], [new T.BoxGeometry(3.4, .5, .07), yer(0, .36, .6)], [new T.BoxGeometry(.07, .5, 1.2), yer(1.67, .36, 0)], [new T.BoxGeometry(.07, .5, 1.2), yer(-1.67, .36, 0)]]), M.beyaz], [birlestir([...demir, [new T.BoxGeometry(3.4, .05, .06), yer(0, 1.04, .6)], [new T.BoxGeometry(.06, .05, 1.2), yer(1.67, 1.04, 0)], [new T.BoxGeometry(.06, .05, 1.2), yer(-1.67, 1.04, 0)]]), M.metal]],
      gunes: [[birlestir([[new T.CylinderGeometry(.3, .3, 2.1, 12), yer(0, 1.75, -.75, 0, 0, 1.571)], [new T.BoxGeometry(2, .05, 1.7), yer(0, .92, .1, .75, 0, 0)]]), M.beyaz], [birlestir([[new T.PlaneGeometry(1.86, 1.58), yer(0, .96, .13, -.82, 0, 0)], [new T.BoxGeometry(.05, 1.6, .05), yer(.8, .8, -.75)], [new T.BoxGeometry(.05, 1.6, .05), yer(-.8, .8, -.75)]]), new T.MeshStandardMaterial({ color: '#101a2c', roughness: .12, metalness: .5 })]],
      depo: [[birlestir([[new T.CylinderGeometry(.7, .7, 1.5, 16), yer(0, 1.1, 0)], [new T.BoxGeometry(1.5, .3, 1.5), yer(0, .2, 0)]]), M.beyaz]], canak: [[birlestir([[new T.SphereGeometry(.5, 14, 6, 0, 6.283, 0, .75), yer(0, 1, 0, 2.2, 0, 0)], [new T.CylinderGeometry(.03, .03, 1, 6), yer(0, .5, 0)]]), new T.MeshStandardMaterial({ color: '#cfd1d0', side: T.DoubleSide, roughness: .6 })]],
    };
    for (const c of Object.values(this.pc)) {
      const g = new T.Group(), yk2 = new T.Group(), yk3 = new T.Group();
      for (const [k, y] of Object.entries(c.y)) { const m = y.ag(k === 'cati' ? M.cati : k === 'd' ? M.dukkan : M.cephe[+k[1]]); m.castShadow = m.receiveShadow = true; g.add(m); }
      for (const [k, l] of Object.entries(c.or)) for (const [geo, mat] of ek[k]) { const m = new T.InstancedMesh(geo, mat, l.length); l.forEach((a, i) => m.setMatrixAt(i, a)); m.castShadow = k === 'balkon'; m.receiveShadow = true; m.computeBoundingSphere(); (mat === M.metal ? yk3 : yk2).add(m); }
      this.s.add(g, yk2, yk3); this.parcalar.push({ x: c.x, z: c.z, yakin: yk2, m: 330, golge: [g, yk2] }, { x: c.x, z: c.z, yakin: yk3, m: 190 });
    }
  }
  kenar(p, x, z) { let e = 1e9; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); e = Math.min(e, Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u)); } return e; }
  cami(b, alan) {
    let en = 0, x = b.x, z = b.z; for (let i = 0; i < 60; i++) { const a = b.x + (this.r() - .5) * Math.sqrt(alan), c = b.z + (this.r() - .5) * Math.sqrt(alan); if (icinde(b.p, a, c)) { const k = this.kenar(b.p, a, c); if (k > en) { en = k; x = a; z = c; } } }
    const R = Math.min(9, Math.max(2, en * .85)), y = b.h, dk = [[new T.CylinderGeometry(R, R * 1.04, R * .5, 20), yer(x, y + R * .25, z)]], ks = [[new T.SphereGeometry(R, 26, 12, 0, 6.283, 0, 1.571), yer(x, y + R * .5, z, 0, 0, 0, 1, .82, 1)], [new T.CylinderGeometry(.06, .1, 1.8, 6), yer(x, y + R * 1.32 + .8, z)]];
    const kose = [...b.p].sort((p, q) => Math.hypot(q[0] - x, q[1] - z) - Math.hypot(p[0] - x, p[1] - z)), say = /Ulu/.test(b.ad) ? 2 : 1;
    for (let i = 0; i < say; i++) { const k = i && kose.find((q) => Math.hypot(q[0] - kose[0][0], q[1] - kose[0][1]) > 9) || kose[0], mx = k[0], mz = k[1], H = Math.max(24, R * 3.6 + 12); dk.push([new T.CylinderGeometry(1.35, 1.6, y + 1, 12), yer(mx, (y + 1) / 2, mz)], [new T.CylinderGeometry(.85, 1.05, H - y, 14), yer(mx, y + (H - y) / 2, mz)], [new T.CylinderGeometry(1.65, .95, 1.1, 14), yer(mx, H * .74, mz)], [new T.CylinderGeometry(1.65, 1.65, .8, 14, 1, true), yer(mx, H * .74 + .9, mz)]); ks.push([new T.ConeGeometry(1.05, 5.4, 14), yer(mx, H + 2.7, mz)]); this.engel({ p: [[mx, mz]], r: 1.6 }); }
    for (const [g, m] of [[dk, this.M.beyaz], [ks, this.M.kursun]]) { const a = new T.Mesh(birlestir(g), m); a.castShadow = a.receiveShadow = true; this.s.add(a); }
  }
  // ── Ağaç, lamba ──
  bitkiler() {
    const r = this.r, M = this.M, L = {}, koy = (k, x, z, m) => { const p = Math.floor(x / PARCA) + ',' + Math.floor(z / PARCA); ((L[p] ||= {})[k] ||= []).push(m); };
    const kiyiya = (x, z) => { let e = 1e9; for (const h of this.kara[0]) for (let i = 0; i < h.length; i += 2) e = Math.min(e, Math.hypot(h[i][0] - x, h[i][1] - z)); return e; };
    const dik = (x, z, palmiye) => { if (this.doluMu(x, z) || this.yakin(x, z).some((e) => !e.cizgi && !e.r && this.kenar(e.p, x, z) < 1.4)) return; const b = .8 + r() * .5, k = palmiye ? 'palmiye' : 'agac'; koy(k, x, z, yer(x, 0, z, 0, r() * 6.28, 0, b, b * (.9 + r() * .3), b)); this.engel({ p: [[x, z]], r: .28 }); };
    const a = this.v.agac; for (let i = 0; i < a.length; i += 2) { const x = a[i] / 10, z = a[i + 1] / 10; if (Math.abs(x) < 1400 && Math.abs(z) < 1100) dik(x, z, r() < (kiyiya(x, z) < 230 ? .62 : .12)); }
    this.lamba = [];
    for (const y of this.yol) { if (!this.arac.has(y.tur) || y.tur === 'service') continue; const buyuk = y.en >= 8, u = this.uzunluk(y.p); for (let s = 12, i = 0; s < u - 9; s += buyuk ? 13 : 30, i++) for (const w of buyuk ? [-1, 1] : [i & 1 ? 1 : -1]) { const q = this.boyunca(y.p, s), o = w * (y.en / 2 + .9), x = q.x - q.dz * o, z = q.z + q.dx * o; if (Math.abs(x) > 1330 || Math.abs(z) > 1000 || this.yolda(x, z, .3) || !this.karada(x, z) || this.doluMu(x, z)) continue; if (!buyuk || i % 3 === 0) { this.lamba.push([x, z]); koy('lamba', x, z, yer(x, 0, z, 0, Math.atan2(q.dz * w, -q.dx * w), 0)); this.engel({ p: [[x, z]], r: .14 }); } else if (r() < .72) dik(x, z, kiyiya(x, z) < 260); } }
    const kart = (n, R, y0) => { const P = new Yigin(); for (let i = 0; i < n; i++) { const t = i * 2.4, f = Math.acos(1 - 1.7 * (i + .5) / n), cx = Math.sin(f) * Math.cos(t) * R * .56, cy = Math.cos(f) * R * .5, cz = Math.sin(f) * Math.sin(t) * R * .56, m = yer(cx, y0 + cy, cz, r() * 3, t, r() * 3), s = R * .66; const k = P.p.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const q = new T.Vector3((u - .5) * 2 * s, (v - .5) * 2 * s, 0).applyMatrix4(m), n2 = new T.Vector3(q.x, (q.y - y0) + R * .35, q.z).normalize(); P.nokta(q.x, q.y, q.z, n2.x, n2.y, n2.z, u, v); } P.i.push(k, k + 1, k + 2, k, k + 2, k + 3); } return P.ag().geometry; };
    const taç = () => { const P = new Yigin(); for (let i = 0; i < 20; i++) { const a = i * 2.4, e = .75 - (i / 20) * 1.35, L2 = 3; let x = 0, y = 7.1, k0 = null; for (let s = 0; s <= 6; s++) { const eg = e - s * .19, g = .5, c = Math.cos(a), d = Math.sin(a), k = P.p.length / 3; for (const w of [-1, 0, 1]) P.nokta(c * x - d * w * g, y - Math.abs(w) * .16, d * x + c * w * g, c * .3 - d * w * .3, .85, d * .3 + c * w * .3, w / 2 + .5, s / 6); if (k0 !== null) for (const j of [0, 1]) P.i.push(k0 + j, k + j, k + j + 1, k0 + j, k + j + 1, k0 + j + 1); k0 = k; x += Math.cos(eg) * L2 / 6; y += Math.sin(eg) * L2 / 6; } } return P.ag().geometry; };
    const yM = (map, c) => { const m = new T.MeshStandardMaterial({ map, color: c, alphaTest: .42, side: T.DoubleSide, roughness: .8 }); return m; }, kabuk = new T.MeshStandardMaterial({ color: '#6b5a48', roughness: 1, normalMap: M.beton.normalMap }), lm = this.lambaM = new T.MeshStandardMaterial({ color: '#f5ead2', emissive: '#ffcf8a', emissiveIntensity: 0 });
    const G = { agac: [[birlestir([[new T.CylinderGeometry(.13, .2, 2.9, 8), yer(0, 1.4, 0)], [new T.CylinderGeometry(.06, .11, 1.7, 6), yer(.35, 3.2, 0, 0, 0, -.5)], [new T.CylinderGeometry(.06, .11, 1.7, 6), yer(-.25, 3.2, .25, .4, 0, .4)]]), kabuk], [kart(26, 2.3, 4.2), yM(yaprak(), '#e4ecd2')]], palmiye: [[birlestir([[new T.CylinderGeometry(.17, .27, 7.1, 9), yer(0, 3.5, 0)], [new T.SphereGeometry(.36, 10, 8), yer(0, 7, 0)]]), kabuk], [taç(), yM(palmiyeYaprak(), '#f0f2dc')]], lamba: [[birlestir([[new T.CylinderGeometry(.05, .09, 7, 8), yer(0, 3.5, 0)], [new T.CylinderGeometry(.035, .035, 1.7, 6), yer(0, 7, .8, 1.571, 0, 0)]]), M.metal], [birlestir([[new T.BoxGeometry(.24, .08, .6), yer(0, 6.96, 1.6)]]), lm]] };
    for (const [k, t] of Object.entries(L)) { const [a1, b1] = k.split(',').map(Number), g = new T.Group(); for (const [ad, l] of Object.entries(t)) for (const [geo, mat] of G[ad]) { const m = new T.InstancedMesh(geo, mat, l.length); l.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = ad !== 'lamba'; m.receiveShadow = true; m.computeBoundingSphere(); g.add(m); } this.s.add(g); this.parcalar.push({ x: (a1 + .5) * PARCA, z: (b1 + .5) * PARCA, yakin: g, m: 620, golge: [g] }); }
    const h = this.havuz = new T.InstancedMesh(new T.PlaneGeometry(17, 17).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: isikHavuzu(), transparent: true, opacity: .5, blending: T.AdditiveBlending, depthWrite: false, depthTest: true, fog: false }), this.lamba.length); this.lamba.forEach(([x, z], i) => h.setMatrixAt(i, yer(x, .05, z))); h.frustumCulled = false; h.visible = false; this.s.add(h);
  }
  // ── Uzak çevre: Toroslar, şehrin devamı, liman ──
  cevre() {
    const r = this.r, P = new Yigin(true), g = (x) => Math.sin(x * 1.7) * .5 + Math.sin(x * 4.1 + 1) * .27 + Math.sin(x * 9.7 + 2) * .14 + Math.sin(x * 23 + 4) * .07; const n = 180;
    for (const [R, H, c] of [[5200, 620, '#7f8d94'], [3900, 300, '#74806f'], [3000, 120, '#7c8464']]) { const k = P.p.length / 3, a = new T.Color(c), kar = new T.Color('#e7edf2'); for (let i = 0; i <= n; i++) { const t = Math.PI * (1.0 + i / n) , y = H * (.62 + .5 * g(t * 3 + R)), x = Math.cos(t) * R, z = Math.sin(t) * R, k2 = Math.sin((i / n) * Math.PI) ** .35; P.nokta(x, -10, z, -Math.cos(t), .5, -Math.sin(t), i, 0, a); P.nokta(x * 1.12, y * k2 * .62, z * 1.12, -Math.cos(t), .8 + g(t * 40) * .4, -Math.sin(t), i, .6, a); P.nokta(x * 1.25, y * k2, z * 1.25, -Math.cos(t), .9 + g(t * 55) * .5, -Math.sin(t), i, 1, R > 5000 && y > 560 ? kar : a); } for (let i = 0; i < n; i++) for (const j of [0, 1]) { const q = k + i * 3 + j; P.i.push(q, q + 3, q + 4, q, q + 4, q + 1); } }
    const dag = P.ag(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: T.DoubleSide })); dag.frustumCulled = false; this.s.add(dag);
    const uz = []; for (let i = 0; i < 2600 && uz.length < 1000; i++) { const x = (r() - .5) * 4600, z = -1020 - r() * 1400; if (this.karada(x, z)) uz.push([x, z, 11 + r() * 24, 10 + r() * 9]); } for (let i = 0; i < 1200 && uz.length < 1250; i++) { const x = (r() < .5 ? -1 : 1) * (1370 + r() * 950), z = -1000 + r() * 1900; if (this.karada(x, z) && this.karada(x, z + 60)) uz.push([x, z, 11 + r() * 26, 11 + r() * 8]); }
    const y = new Yigin(true); for (const [x, z, h, b] of uz) { const p = [[x - b, z - b * .8], [x - b, z + b * .8], [x + b, z + b * .8], [x + b, z - b * .8]], c = BOYA[Math.floor(r() * 12)]; for (let i = 0; i < 4; i++) y.duvar(p[i], p[(i + 1) % 4], 0, h, 0, 1.25, 0, Math.round(h / 3.1) / 4, c); y.yatay([p], h, 8, BOYA[4]); } this.s.add(y.ag(this.M.cephe[1]));
    // Liman vinçleri: konteyner bölgesinin kıyısında
    const v = [], liman = this.v.bina.find((b) => /Yolcu Salonu|International Port/.test(b[1])); if (liman) { const [lx, lz] = nokta(liman[4])[0]; for (let i = 0; i < 5; i++) { const x = lx + 130 + i * 62, z = lz + 60; if (!this.karada(x, z)) continue; for (const a of [-7, 7]) for (const b of [-9, 9]) v.push([new T.BoxGeometry(1.1, 38, 1.1), yer(x + a, 19, z + b)]); v.push([new T.BoxGeometry(3, 2.4, 78), yer(x, 38, z + 18)], [new T.BoxGeometry(15, 1.2, 1.2), yer(x, 14, z + 9)], [new T.BoxGeometry(15, 1.2, 1.2), yer(x, 14, z - 9)], [new T.BoxGeometry(1, 22, 1), yer(x, 49, z - 6)]); } if (v.length) { const m = new T.Mesh(birlestir(v), new T.MeshStandardMaterial({ color: '#2f5f8f', roughness: .6 })); m.castShadow = true; this.s.add(m); } }
    // Kıyıdaki tekneler
    const tek = [], kab = []; let say = 0; for (const h of this.kara[0]) for (let i = 0; i < h.length && say < 46; i += 3) { const a = h[i], b = h[(i + 1) % h.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 8 || Math.abs(a[0]) > 1200 || Math.abs(a[1]) > 1100) continue; for (const s of [-1, 1]) { const x = (a[0] + b[0]) / 2 - (b[1] - a[1]) / l * 5 * s, z = (a[1] + b[1]) / 2 + (b[0] - a[0]) / l * 5 * s; if (this.karada(x, z)) continue; const d = Math.atan2(b[0] - a[0], b[1] - a[1]); say++; tek.push([new T.SphereGeometry(1, 14, 8, 0, 6.283, 1.571, 1.571), yer(x, -.35, z, 0, d, 0, 1.25, 1.15, 4)]); kab.push([new T.CylinderGeometry(1.2, 1.2, .1, 14), yer(x, -.36, z, 0, d, 0, 1, 1, 3.25)], [new T.BoxGeometry(1.5, 1.4, 1.9), yer(x, .3, z, 0, d, 0)]); break; } }
    if (tek.length) this.s.add(new T.Mesh(birlestir(tek), new T.MeshStandardMaterial({ color: '#1f4f86', roughness: .4 })), new T.Mesh(birlestir(kab), this.M.beyaz));
  }
  // ── Yol bulma ──
  cizge() {
    const D = this.dugum = new Map(), kid = (y, i) => y.d[i] || `${Math.round(y.p[i][0])}_${Math.round(y.p[i][1])}`; this.kenarlar = [];
    for (const y of this.yol) { if (!this.arac.has(y.tur)) continue; for (let i = 0; i < y.p.length; i++) { const k = kid(y, i); if (!D.has(k)) D.set(k, { p: y.p[i], c: [] }); if (i) { const j = kid(y, i - 1), l = Math.hypot(y.p[i][0] - y.p[i - 1][0], y.p[i][1] - y.p[i - 1][1]); if (l < .1) continue; const e = { a: j, b: k, l, y }; this.kenarlar.push(e); D.get(j).c.push({ n: k, l, y, ileri: true }); D.get(k).c.push({ n: j, l, y, ileri: false }); } } }
    // En büyük bağlı parça
    let en = null; const g = new Set(); for (const k of D.keys()) { if (g.has(k)) continue; const s = new Set([k]), q = [k]; while (q.length) for (const c of D.get(q.pop()).c) if (!s.has(c.n)) { s.add(c.n); q.push(c.n); } for (const a of s) g.add(a); if (!en || s.size > en.size) en = s; } this.ana = en;
  }
  yolda(x, z, pay = 0) { if (!this.yi) { this.yi = new Map(); for (const y of this.yol) for (let i = 1; i < y.p.length; i++) { const a = y.p[i - 1], b = y.p[i], h = y.en / 2 + 3; for (let u = Math.floor((Math.min(a[0], b[0]) - h) / 30); u <= Math.floor((Math.max(a[0], b[0]) + h) / 30); u++) for (let w = Math.floor((Math.min(a[1], b[1]) - h) / 30); w <= Math.floor((Math.max(a[1], b[1]) + h) / 30); w++) { const k = u * 10007 + w; let l = this.yi.get(k); if (!l) this.yi.set(k, l = []); l.push([a, b, y]); } } } let en = null, ed = 1e9; for (const [a, b, y] of this.yi.get(Math.floor(x / 30) * 10007 + Math.floor(z / 30)) || []) { if (!this.arac.has(y.tur)) continue; const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u) - y.en / 2; if (d < ed) { ed = d; en = y; } } this.enYakinYol = ed < 12 ? en : null; return ed < pay ? en : null; }
  dugumBul(x, z) { let e = 1e9, k = null; for (const a of this.ana) { const p = this.dugum.get(a).p, d = Math.hypot(p[0] - x, p[1] - z); if (d < e) { e = d; k = a; } } return k; }
  rota(x0, z0, x1, z1) {
    const a = this.dugumBul(x0, z0), b = this.dugumBul(x1, z1), u = new Map([[a, 0]]), g = new Map(), bt = new Set(), q = [[0, a]]; const son = this.dugum.get(b).p;
    while (q.length) { let m = 0; for (let i = 1; i < q.length; i++) if (q[i][0] < q[m][0]) m = i; const [, k] = q.splice(m, 1)[0]; if (k === b) break; if (bt.has(k)) continue; bt.add(k); for (const c of this.dugum.get(k).c) { const d = u.get(k) + c.l * (c.y.tek && !c.ileri ? 1.8 : 1); if (d < (u.get(c.n) ?? 1e9)) { u.set(c.n, d); g.set(c.n, k); const p = this.dugum.get(c.n).p; q.push([d + Math.hypot(p[0] - son[0], p[1] - son[1]), c.n]); } } }
    const r = []; for (let k = b; k; k = g.get(k)) { r.push(this.dugum.get(k).p); if (k === a) break; } r.reverse(); return { p: [[x0, z0], ...r, [x1, z1]], uz: u.get(b) ?? Math.hypot(x1 - x0, z1 - z0) * 1.4 };
  }
  guncelle(x, z, t) { for (const p of this.parcalar) { const d = Math.hypot(p.x - x, p.z - z); p.yakin.visible = d < p.m * (this.az || 1); if (p.golge) { const y = d < PARCA * .72 + 95; if (y !== p.gy) { p.gy = y; for (const g of p.golge) g.traverse((m) => { if (m.isMesh) { m.userData.golge ??= m.castShadow; m.castShadow = y && m.userData.golge; } }); } } } this.dalga.offset.set(t * .011, t * .017); }
  geceYap(g) { for (const m of this.gece) m.emissiveIntensity = g * 1.35; this.lambaM.emissiveIntensity = g * 5; this.havuz.visible = g > .3; this.havuz.material.opacity = g * .42; }
}
