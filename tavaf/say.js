// Safa ile Merve arasi (mes'a). x dogu, y kuzey; Safa guneyde (-), Merve kuzeyde (+). Yol gercegin yarisi kadardir (200 m).
import * as T from 'three';
import { C as cevir } from './dil.js';
import { mermer, tuval, yaz, birlestir, rasgele } from './dunya.js';
const { PI, sin, cos, max, min, abs } = Math;
export const SY = { boy: 100, yan: 11.2, son: 112, tepe: 101, ya: -62, yb: -28 };
export function carpisSay(p, r = .45) {
  p.x = max(-SY.yan + r, min(SY.yan - r, p.x)); p.y = max(-SY.son + r, min(SY.son - r, p.y));
  const g = .45 + r, u = SY.boy + g - abs(p.y); // orta bolme
  if (abs(p.x) < g && u > 0) { if (u < g - abs(p.x)) p.y = Math.sign(p.y) * (SY.boy + g); else p.x = (p.x < 0 ? -1 : 1) * g; }
}
export const sayTur = c => { const y = SY.yb - SY.ya; return 4 * SY.boy + 2 * PI * c - y; }; // kosulu serit icin sure uzunlugu (yesil bolge 2 kat hizli)
export function sayKonum(q, c, kos, o) { // q: sure uzunlugu; o: {x, y, h, hz}
  const B = SY.boy, yes = SY.yb - SY.ya, a = SY.ya + B, d = kos ? 2 : 1, duz = 2 * B - (kos ? yes / 2 : 0); o.hz = 1;
  const ilerle = (v, bas) => { if (!kos || v < bas) return v; if (v < bas + yes / d) { o.hz = d; return bas + (v - bas) * d; } return v + yes / 2; };
  if (q < duz) { o.x = c; o.y = -B + ilerle(q, a); o.h = PI; return; } q -= duz;
  if (q < PI * c) { const t = q / c; o.x = c * cos(t); o.y = B + c * sin(t); o.h = PI + t; return; } q -= PI * c;
  if (q < duz) { o.x = -c; o.y = B - ilerle(q, 2 * B - a - yes); o.h = 0; return; } q -= duz;
  const t = q / c; o.x = -c * cos(t); o.y = -B - c * sin(t); o.h = t;
}
export function sayKur(sahne) {
  const g = new T.Group(); g.visible = false; sahne.add(g);
  const std = o => new T.MeshStandardMaterial({ roughness: .6, ...o }), ekle = (q, m) => { const e = new T.Mesh(q, m); g.add(e); return e; }, kutu = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);
  const L = 260, zt = mermer(88, 'rgba(120,118,115,.5)', .1, 6, 33); zt.repeat.set(26 / 7, L / 7);
  ekle(new T.PlaneGeometry(26, L).rotateX(-PI / 2), std({ map: zt, roughness: .18, envMapIntensity: .8 }));
  // tavan: kirisler arasinda isikli paneller
  const td = tuval(256, 256, (c, w) => { c.fillStyle = '#d8d0bf'; c.fillRect(0, 0, w, w); c.strokeStyle = '#b99b5a'; c.lineWidth = 5; c.strokeRect(16, 16, w - 32, w - 32); c.fillStyle = '#fffaf0'; c.fillRect(66, 66, 124, 124); c.strokeStyle = '#a8894a'; c.strokeRect(66, 66, 124, 124); }, true); td.repeat.set(26 / 5, L / 5);
  ekle(new T.PlaneGeometry(26, L).rotateX(PI / 2).translate(0, 8, 0), std({ map: td, emissiveMap: td, emissive: 0xffffff, emissiveIntensity: .55 }));
  // yan kemerler ve arkalarindaki aydinlik duvar
  const s = new T.Shape(); s.moveTo(-2.5, 0); s.lineTo(-2.5, 8); s.lineTo(2.5, 8); s.lineTo(2.5, 0); s.lineTo(1.9, 0); s.lineTo(1.9, 4); s.bezierCurveTo(1.9, 5.6, .8, 6.2, 0, 6.8); s.bezierCurveTo(-.8, 6.2, -1.9, 5.6, -1.9, 4); s.lineTo(-1.9, 0);
  const n = L / 5, kemer = new T.InstancedMesh(new T.ExtrudeGeometry(s, { depth: .7, bevelEnabled: false, curveSegments: 8 }), std({ color: 0xe6e0d3 }), n * 2), M = new T.Matrix4();
  for (let i = 0; i < n; i++) for (const y of [0, 1]) { M.makeRotationY(y ? PI / 2 : -PI / 2); M.setPosition(y ? 11.6 : -11.6, 0, -L / 2 + 2.5 + i * 5); kemer.setMatrixAt(i * 2 + y, M); } kemer.frustumCulled = false; g.add(kemer);
  const dd = tuval(128, 256, (c, w, h) => { const a = c.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#fff1d2'); a.addColorStop(1, '#c7a878'); c.fillStyle = a; c.fillRect(0, 0, w, h); c.strokeStyle = '#a98a5c'; c.lineWidth = 3; for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) c.strokeRect(i * 32 + 4, j * 32 + 4, 24, 24); }, true); dd.repeat.set(L / 5, 1);
  const dm = std({ map: dd, emissiveMap: dd, emissive: 0xffe2b0, emissiveIntensity: .45, side: T.DoubleSide }); for (const x of [-13, 13]) ekle(new T.PlaneGeometry(L, 8).rotateY(PI / 2).translate(x, 4, 0), dm); for (const z of [-L / 2, L / 2]) ekle(new T.PlaneGeometry(26, 8).translate(0, 4, z), dm);
  // orta bolme ve sutunlar
  const o = [[kutu(.55, .85, 2 * SY.boy, 0, .42, 0), '#ece8de'], [kutu(.7, .08, 2 * SY.boy, 0, .89, 0), '#c9a862']];
  for (let z = -100; z <= 100; z += 10) o.push([new T.CylinderGeometry(.42, .42, 7, 14).translate(0, 4.2, z), '#e8e3d7'], [new T.CylinderGeometry(.85, .45, .7, 14).translate(0, 7.6, z), '#c9a862']);
  ekle(birlestir(o), std({ vertexColors: true, roughness: .4 }));
  // yesil isikli bolge (hervele)
  const ys = [], uz = SY.yb - SY.ya, oz = -(SY.ya + SY.yb) / 2; for (const x of [-11, -5.6, 5.6, 11]) ys.push([kutu(.22, .1, uz, x, 7.85, oz), '#fff']); for (const z of [SY.ya, SY.yb]) { ys.push([kutu(22, .14, .3, 0, 7.8, -z), '#fff']); for (const x of [-11.1, 11.1]) ys.push([kutu(.2, 7.8, .3, x, 3.9, -z), '#fff']); }
  ekle(birlestir(ys), new T.MeshBasicMaterial({ color: 0x35ff8f, toneMapped: false }));
  const yz = ekle(new T.PlaneGeometry(22.4, uz).rotateX(-PI / 2).translate(0, .015, oz), new T.MeshBasicMaterial({ color: 0x2fce7c, transparent: true, opacity: .17, depthWrite: false })); yz.renderOrder = 2;
  // tepeler
  const r = rasgele(12), kaya = [];
  for (const y of [-1, 1]) for (let i = 0; i < 26; i++) { const b = 1.5 + r() * 2.2, q = new T.IcosahedronGeometry(b, 1), p = q.attributes.position; for (let j = 0; j < p.count; j++) { const x = p.getX(j), v = p.getY(j), z = p.getZ(j), k = 1 + .16 * sin(x * 3.1 + i) * cos(z * 2.7) + .1 * sin(v * 5 + i); p.setXYZ(j, x * k * 1.25, v * k * .8, z * k); } q.computeVertexNormals(); const t = r(); q.translate(-11 + r() * 22, t * 2.6 - .3, -y * (117.5 + t * 7)); kaya.push([q, ['#6b5a48', '#7c6a55', '#5a4c3e', '#8a7862'][i % 4]]); }
  ekle(birlestir(kaya), std({ vertexColors: true, roughness: .95, flatShading: true }));
  const cam = std({ color: 0xcfe6e2, transparent: true, opacity: .28, roughness: .05 }); for (const y of [-1, 1]) { ekle(kutu(22.4, 1.1, .08, 0, .55, y * 112.6), cam); ekle(kutu(22.4, .08, .16, 0, 1.12, y * 112.6), std({ color: 0xc9a862, metalness: .6, roughness: .35 })); }
  for (const [y, ar, ad] of [[-1, 'الصفا', 'Safa'], [1, 'المروة', 'Merve']]) { const t = tuval(1024, 256, (c, w, h) => { c.fillStyle = '#0c5a3a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#e0b257'; c.lineWidth = 10; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = '#fff'; yaz(c, ar, 740, 128, 420, 190); c.font = '120px Georgia,serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(cevir(ad), 290, 134); }); const q = ekle(new T.PlaneGeometry(9, 2.25), new T.MeshBasicMaterial({ map: t })); q.position.set(0, 6.3, -y * 113.4); if (y > 0) q.rotation.y = 0; else q.rotation.y = PI; }
  return g;
}
