// Mersin manzaraları ve karakterler. Hepsi kodla çizilir, dışarıdan model yüklenmez.
import * as T from 'three';
const { N, KARO, merkez } = window.Fizik;

export const MEYVELER = [
  { ad: 'Portakal', renk: '#ff8a1f', o: [1, 1, 1] },
  { ad: 'Yaban mersini', renk: '#3f62d8', o: [1.04, .95, 1.04] },
  { ad: 'Limon', renk: '#ffe03b', o: [.92, 1.14, .92] },
  { ad: 'Çilek', renk: '#ea2f45', o: [.96, 1.08, .96] },
  { ad: 'Erik', renk: '#78c93c', o: [1, .97, 1] },
  { ad: 'Üzüm', renk: '#8d48c9', o: [.93, 1.1, .93] },
  { ad: 'Şeftali', renk: '#ff9fae', o: [1.05, .96, 1.05] },
  { ad: 'Zeytin', renk: '#46592f', o: [.88, 1.15, .88] },
];
const mat = (c, ek) => new T.MeshLambertMaterial({ color: c, ...ek });
const kutu = new T.BoxGeometry(1, 1, 1), kure = new T.SphereGeometry(1, 20, 14);
function parca(geo, m, x, y, z, sx = 1, sy = 1, sz = 1) {
  const k = new T.Mesh(geo, m); k.position.set(x, y, z); k.scale.set(sx, sy, sz); return k;
}

export function karakter(no) {
  const m = MEYVELER[no % MEYVELER.length], g = new T.Group(), ic = new T.Group(); g.add(ic);
  const govdeM = new T.MeshPhongMaterial({ color: m.renk, shininess: 45, specular: 0x333333 });
  const govde = parca(kure, govdeM, 0, .72, 0, .55 * m.o[0], .55 * m.o[1], .55 * m.o[2]); govde.castShadow = true; ic.add(govde);
  const beyaz = mat('#fff'), siyah = mat('#1b1b22'), yaprak = mat('#2f8f3e');
  for (const s of [-1, 1]) {
    ic.add(parca(kure, beyaz, s * .19, .86, .43, .14, .17, .09), parca(kure, siyah, s * .18, .86, .51, .065, .09, .04));
  }
  const elM = govdeM.clone(); elM.color.multiplyScalar(.82);
  const eller = [-1, 1].map((s) => { const e = parca(kure, elM, s * .58, .62, .1, .15, .15, .15); ic.add(e); return e; });
  const ayaklar = [-1, 1].map((s) => { const e = parca(kure, elM, s * .22, .12, .05, .17, .12, .23); e.castShadow = true; ic.add(e); return e; });
  const y1 = parca(kure, yaprak, .17, 1.33, 0, .24, .05, .12); y1.rotation.z = .5; ic.add(y1);
  ic.add(parca(kutu, mat('#6b4a26'), 0, 1.3, 0, .06, .18, .06));
  const kalkan = parca(kure, new T.MeshBasicMaterial({ color: '#ffd58f', transparent: true, opacity: .3, depthWrite: false }), 0, .72, 0, .95, .95, .95);
  kalkan.visible = false; g.add(kalkan);
  return { g, ic, eller, ayaklar, kalkan, itme: 0, yuru: 0 };
}

export function gucModeli(tur) {
  const g = new T.Group();
  if (tur === 0) { // tantuni dürümü
    const d = parca(new T.CylinderGeometry(.24, .24, 1.2, 12), mat('#f0d5a0'), 0, 0, 0); d.rotation.z = 1.1;
    const i = parca(new T.CylinderGeometry(.2, .2, 1.26, 10), mat('#a8391f'), 0, 0, 0); i.rotation.z = 1.1;
    const k = parca(new T.CylinderGeometry(.255, .255, .6, 12), mat('#fff'), -.25, -.13, 0); k.rotation.z = 1.1; g.add(d, i, k);
  } else if (tur === 1) { // şalgam bardağı
    g.add(parca(new T.CylinderGeometry(.34, .26, .95, 14), new T.MeshPhongMaterial({ color: '#8d1f4f', shininess: 90 }), 0, 0, 0),
      parca(new T.CylinderGeometry(.36, .35, .1, 14), mat('#f3e6ee'), 0, .5, 0), parca(new T.CylinderGeometry(.07, .05, .9, 8), mat('#ff7a1a'), .12, .45, 0));
  } else { // cezerye
    const c = mat('#c2561a'), t = mat('#f4e8cf');
    g.add(parca(kutu, c, 0, 0, 0, .75, .5, .75));
    for (let i = 0; i < 12; i++) g.add(parca(kutu, t, Math.sin(i * 5) * .32, .26, Math.cos(i * 7) * .32, .1, .05, .06));
  }
  g.add(parca(new T.RingGeometry(.65, .8, 28).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .8 }), 0, -.75, 0));
  g.children.forEach((c) => { c.castShadow = true; });
  return g;
}

// ── Karolar ──
const KARO_RENK = [['#e6c98f', '#d9b777'], ['#f2ede0', '#3f9fb8'], ['#a9683c', '#6fae45']];
export class Karolar {
  constructor(sahne) {
    this.ag = new T.InstancedMesh(kutu, mat('#fff'), N * N);
    this.alt = new T.InstancedMesh(new T.CylinderGeometry(.9, .55, 1.2, 6), mat('#8b7355'), N * N);
    this.ag.castShadow = this.ag.receiveShadow = true; this.ag.frustumCulled = this.alt.frustumCulled = false;
    sahne.add(this.ag, this.alt);
    this.d = new Uint8Array(N * N).fill(2); this.y = new Float32Array(N * N).fill(-30); this.h = new Float32Array(N * N);
    this.m = new T.Matrix4(); this.r = new T.Color(); this.harita = 0;
  }
  ayarla(dizi, sifirla) {
    for (let i = 0; i < dizi.length; i++) {
      const v = +dizi[i];
      if (sifirla) { this.y[i] = v === 2 ? -30 : 0; this.h[i] = 0; }
      this.d[i] = v;
    }
  }
  ciz(t, dt) {
    for (let i = 0; i < N * N; i++) {
      if (this.d[i] === 2 && this.y[i] > -30) { this.h[i] += 22 * dt; this.y[i] = Math.max(-30, this.y[i] - this.h[i] * dt); }
      const c = merkez(i), uyari = this.d[i] === 1, tt = uyari ? Math.sin(t * 45 + i) * .06 : 0;
      const s = this.y[i] <= -30 ? 0 : 1;
      this.m.makeScale(1.94 * s, .6 * s, 1.94 * s).setPosition(c.x + tt, this.y[i] - .3, c.z - tt); this.ag.setMatrixAt(i, this.m);
      this.m.makeScale(s, s, s).setPosition(c.x + tt, this.y[i] - 1.15, c.z - tt); this.alt.setMatrixAt(i, this.m);
      const x = i % N, z = Math.floor(i / N);
      this.r.set(uyari ? (Math.sin(t * 16) > 0 ? '#ff3b30' : '#ff8078') : KARO_RENK[this.harita][this.harita === 2 ? +(x % 3 === 1) : (x + z) % 2]);
      this.ag.setColorAt(i, this.r);
    }
    this.ag.instanceMatrix.needsUpdate = this.alt.instanceMatrix.needsUpdate = true; this.ag.instanceColor.needsUpdate = true;
  }
}

// ── Manzara ──
function dag(g, x, z, r, h, c) { const d = parca(new T.ConeGeometry(1, 1, 7, 1), mat(c, { flatShading: true }), x, h / 2 - 3, z, r, h, r); d.rotation.y = x; g.add(d); }
function toroslar(g, z, kar) {
  for (let i = -7; i <= 7; i++) { const h = 22 + Math.abs(Math.sin(i * 2.3)) * 16; dag(g, i * 20, z, 21, h, i % 2 ? '#5f8f82' : '#739f8c'); if (kar && h > 31) dag(g, i * 20, z, 21 * .24, h * .24, '#fff'), g.children.at(-1).position.y = h * .88 - 3; }
}
function kiyi(g, z, renk) { g.add(parca(kutu, mat(renk), 0, -2.6, z - 22, 320, 2.2, 44)); }
function burc(g, m, x, z, r, h, yuvarlak) {
  const b = parca(yuvarlak ? new T.CylinderGeometry(1, 1.08, 1, 14) : kutu, m, x, h / 2 - 4, z, yuvarlak ? r : r * 2, h, yuvarlak ? r : r * 2); b.castShadow = true; g.add(b);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.add(parca(kutu, m, x + Math.sin(a) * r * .9, h - 3.6, z + Math.cos(a) * r * .9, .75, .9, .75)); }
  g.add(parca(kutu, mat('#54412c'), x, h * .62 - 4, z + r * 1.02, .35, 1.3, .2));
}
function sur(g, m, x1, z1, x2, z2, h) {
  const u = Math.hypot(x2 - x1, z2 - z1), a = Math.atan2(z1 - z2, x2 - x1), s = new T.Group();
  s.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2); s.rotation.y = a;
  s.add(parca(kutu, m, 0, h / 2 - 4, 0, u, h, 1.4));
  for (let x = -u / 2 + .7; x < u / 2; x += 1.7) s.add(parca(kutu, m, x, h - 3.6, 0, .8, .85, 1.4));
  g.add(s);
}
function palmiye(g, x, z, h) {
  g.add(parca(new T.CylinderGeometry(.16, .28, 1, 7), mat('#8a6a43'), x, h / 2 - 1.5, z, 1, h, 1));
  const y = mat('#3b8f45');
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, p = parca(kure, y, x + Math.sin(a) * 1.15, h - 1.6, z + Math.cos(a) * 1.15, .3, .1, 1.35); p.rotation.set(.45, a, 0, 'YXZ'); g.add(p); }
}
function muz(g, x, z, h) {
  g.add(parca(new T.CylinderGeometry(.2, .3, 1, 7), mat('#8aa04b'), x, h / 2 - 1.5, z, 1, h, 1));
  const y = mat('#4faa3e');
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + x, p = parca(kure, y, x + Math.sin(a) * 1, h - 1.2, z + Math.cos(a) * 1, .48, .07, 1.35); p.rotation.set(-.35, a, 0, 'YXZ'); g.add(p); }
  const s = mat('#ffd52e');
  for (let i = 0; i < 6; i++) g.add(parca(kure, s, x + Math.sin(i) * .3, h - 2.1 - (i % 3) * .26, z + .45 + Math.cos(i) * .14, .1, .24, .1));
}
function tekne(g, x, z, c, a) {
  const t = new T.Group(); t.position.set(x, -3.2, z); t.rotation.y = a;
  t.add(parca(kutu, mat(c), 0, 0, 0, 4.4, 1, 1.7), parca(kutu, mat('#fff'), -.4, .9, 0, 2, .9, 1.2), parca(kutu, mat('#6b4a26'), .9, 2.2, 0, .12, 3.6, .12));
  t.userData.sal = x; g.add(t);
}
function bina(g, x, z, en, boy, c) {
  g.add(parca(kutu, mat(c), x, boy / 2 - 1.5, z, en, boy, en));
  const p = mat('#6fb3c4');
  for (let y = 1.2; y < boy - 1; y += 1.7) g.add(parca(kutu, p, x, y - 1.5, z + en / 2, en * .82, .65, .1));
}
const MANZARA = [
  (g) => { // Kızkalesi: denizin ortasındaki kale, karşıda sahil ve Toroslar
    const m = mat('#d3b27c', { flatShading: true }), k = mat('#c19d66', { flatShading: true });
    sur(g, m, -18, -17, 18, -17, 6); sur(g, k, -18, -17, -18, 4, 5); sur(g, k, 18, 4, 18, -17, 5);
    burc(g, m, -18, -17, 3, 13, true); burc(g, m, 18, -17, 3, 12, true); burc(g, m, 0, -18, 2.4, 14, false);
    burc(g, k, -18, 5, 2.3, 9.5, false); burc(g, k, 18, 5, 2.3, 10, true); burc(g, m, -9, -18, 1.8, 10.5, true); burc(g, m, 9, -18, 1.8, 11, true);
    // Kara kalesi (Korykos) karşı kıyıda
    kiyi(g, -62, '#ead9a7'); sur(g, k, 18, -66, 42, -66, 8); burc(g, k, 18, -66, 3, 12, false); burc(g, k, 42, -66, 3, 11, false);
    for (let i = 0; i < 9; i++) bina(g, -62 + i * 8.5, -76, 5, 6 + (i * 7) % 9, ['#f4efe2', '#f0d7bd', '#dfe9ea'][i % 3]);
    toroslar(g, -118, true); tekne(g, -27, -4, '#d8432f', .5); tekne(g, 28, 12, '#2670b8', 2.4); tekne(g, -25, 17, '#f0b429', -.4);
  },
  (g) => { // Mersin sahili: palmiyeler, gökdelen, fener, liman vinçleri
    kiyi(g, -23, '#79b35a'); g.add(parca(kutu, mat('#efe6d2'), 0, -1.45, -26, 320, .2, 5));
    for (let i = -9; i <= 9; i++) palmiye(g, i * 5.2, -25.5, 6.5 + (i & 1));
    for (let i = -9; i <= 9; i++) if (Math.abs(i + 2) > 1) bina(g, i * 8.5, -42 - (i & 1) * 7, 6, 11 + Math.abs(Math.sin(i * 3)) * 15, ['#f6efe0', '#eec9a6', '#cfe2e6', '#f3dca0'][Math.abs(i) % 4]);
    // Mersin'in simge gökdeleni
    const t = mat('#e9edf0'), c = mat('#3f7f96'); g.add(parca(new T.CylinderGeometry(1, 1, 1, 20), c, -17, 20, -44, 4.4, 44, 4.4), parca(new T.CylinderGeometry(1, 1, 1, 20), t, -17, 43.5, -44, 3.2, 4, 3.2), parca(new T.CylinderGeometry(.1, .3, 8, 8), t, -17, 49, -44));
    for (let y = 1; y < 42; y += 2.4) g.add(parca(new T.CylinderGeometry(1, 1, 1, 20), t, -17, y, -44, 4.55, .5, 4.55));
    // Fener
    g.add(parca(new T.CylinderGeometry(1, 1.4, 1, 8), mat('#fff'), 21, 3, -15, 1.4, 13, 1.4), parca(new T.CylinderGeometry(1.2, 1.2, 2, 8), mat('#d8432f'), 21, 5, -15, 1.12, 1, 1.12), parca(new T.CylinderGeometry(1, 1, 1.6, 8), mat('#ffe58a', { emissive: '#ffcf4a' }), 21, 10.2, -15), parca(new T.ConeGeometry(1.7, 1.5, 8), mat('#d8432f'), 21, 11.7, -15), parca(new T.CylinderGeometry(3.6, 4.6, 3, 9), mat('#8c8779', { flatShading: true }), 21, -4, -15));
    for (const x of [48, 60, 72]) { const v = mat('#e0632b'); g.add(parca(kutu, v, x - 2, 6, -30, .8, 18, .8), parca(kutu, v, x + 2, 6, -30, .8, 18, .8), parca(kutu, v, x - 3, 15, -28, .9, 1, 20), parca(kutu, v, x, 11, -30, 5, .8, .8)); }
    toroslar(g, -125, false); tekne(g, -22, -9, '#2670b8', .3); tekne(g, -25, 8, '#fff', 1); tekne(g, 26, 10, '#d8432f', 2);
  },
  (g) => { // Anamur: muz bahçeleri, seralar, Mamure Kalesi
    kiyi(g, -20, '#5f9f46');
    for (let i = 0; i < 26; i++) muz(g, -34 + i * 2.75, -21.5 - (i % 3) * 3.2, 4.5 + (i * 5 % 4) * .6);
    for (const s of [-1, 1]) { g.add(parca(new T.CylinderGeometry(3.4, 4.6, 4, 9), mat('#7a5636', { flatShading: true }), s * 19.5, -3.7, -6)); muz(g, s * 19.5, -7, 5.5); muz(g, s * 20.5, -4.5, 4.6); muz(g, s * 18, -5, 4.2); }
    const sera = new T.MeshPhongMaterial({ color: '#e6f6f4', transparent: true, opacity: .75, shininess: 80 });
    for (let i = -4; i <= 2; i++) { const s = parca(new T.CylinderGeometry(1, 1, 1, 16, 1, false, 0, Math.PI), sera, i * 9.5, -1.5, -40, 4.3, 16, 4.3); s.rotation.set(-Math.PI / 2, 0, Math.PI / 2, 'YXZ'); s.rotation.set(Math.PI / 2, -Math.PI / 2, 0, 'XYZ'); g.add(s); }
    const m = mat('#c4a270', { flatShading: true }); sur(g, m, 30, -38, 62, -38, 12); burc(g, m, 30, -38, 3.4, 18, true); burc(g, m, 46, -39, 3, 20, false); burc(g, m, 62, -38, 3.4, 17, true);
    toroslar(g, -92, false); tekne(g, 26, 14, '#f0b429', 2.6); tekne(g, -27, 10, '#d8432f', .7);
  },
];
const HAVA = [{ gok: '#8fd6e8', deniz: '#1399ad', gunes: '#fff1d0' }, { gok: '#ffc79a', deniz: '#2488a8', gunes: '#ffd3a0' }, { gok: '#a5dcec', deniz: '#22a5a0', gunes: '#fff6d8' }];

export class Dunya {
  constructor(sahne) {
    this.s = sahne; this.no = -1;
    sahne.fog = new T.Fog('#8fd6e8', 60, 210);
    this.yari = new T.HemisphereLight('#e8f7ff', '#8a7a58', 1.7); sahne.add(this.yari);
    this.gun = new T.DirectionalLight('#fff', 2.3); this.gun.position.set(-14, 30, 16); this.gun.castShadow = true;
    const c = this.gun.shadow.camera; c.left = c.bottom = -20; c.right = c.top = 20; c.near = 5; c.far = 70; this.gun.shadow.mapSize.set(1024, 1024); this.gun.shadow.bias = -.0015; sahne.add(this.gun);
    const g = new T.PlaneGeometry(110, 110, 44, 44).rotateX(-Math.PI / 2);
    this.deniz = new T.Mesh(g, new T.MeshPhongMaterial({ color: '#1399ad', flatShading: true, shininess: 60, specular: 0x446666 })); this.deniz.position.y = -4; sahne.add(this.deniz);
    this.uzak = parca(new T.CircleGeometry(260, 40).rotateX(-Math.PI / 2), mat('#1399ad'), 0, -4.7, 0); sahne.add(this.uzak);
  }
  kur(no) {
    if (no === this.no) return; this.no = no;
    if (this.g) { this.s.remove(this.g); this.g.traverse((o) => { if (o.geometry && o.geometry !== kutu && o.geometry !== kure) o.geometry.dispose(); o.material?.dispose(); }); }
    this.g = new T.Group(); MANZARA[no](this.g); this.s.add(this.g);
    const h = HAVA[no]; this.s.background = new T.Color(h.gok); this.s.fog.color.set(h.gok); this.gun.color.set(h.gunes); this.deniz.material.color.set(h.deniz); this.uzak.material.color.set(h.deniz);
    this.tekneler = this.g.children.filter((o) => o.userData.sal);
  }
  ciz(t) {
    const p = this.deniz.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * .45 + t * 1.3) * .22 + Math.cos(p.getZ(i) * .6 + t) * .2);
    p.needsUpdate = true;
    for (const o of this.tekneler || []) { o.position.y = -3.2 + Math.sin(t * 1.2 + o.userData.sal) * .18; o.rotation.z = Math.sin(t + o.userData.sal) * .05; }
  }
}
