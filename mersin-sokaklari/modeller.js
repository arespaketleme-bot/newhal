// Araçlar ve insanlar. Çok sayıda çizilebilsin diye aynı parça tek seferde çizilir.
import * as T from 'three';
import { plaka } from './doku.js';
export function birlestir(gs) { // [geometri, matris?] listesi → tek geometri
  const P = [], N = [], U = [], I = []; let o = 0;
  for (let [g, m] of gs) { g = g.clone(); if (m) g.applyMatrix4(m); const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); } if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + o); else for (let i = 0; i < p.count; i++) I.push(i + o); o += p.count; }
  const r = new T.BufferGeometry(); r.setAttribute('position', new T.Float32BufferAttribute(P, 3)); r.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); r.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); r.setIndex(I); return r;
}
export const yer = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
const kutu = (a, b, c) => new T.BoxGeometry(a, b, c);

// Araç ön yüzü +z. Profil: [z, y] noktaları.
function profil(n, en, pah) { const s = new T.Shape(); n.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y))); const g = new T.ExtrudeGeometry(s, { depth: en - pah * 2, bevelEnabled: true, bevelThickness: pah, bevelSize: pah * .7, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -(en - pah * 2) / 2); g.rotateY(-Math.PI / 2); return g; }
function yay(cz, r) { const a = []; for (let i = 0; i <= 8; i++) { const t = Math.PI * (1 - i / 8); a.push([cz + Math.cos(t) * r, .3 + Math.sin(t) * r]); } return a; }
function aracGeo(t) {
  const { b, on, ar, en, govde, cam, tavan } = t, y1 = yay(ar, .4), y2 = yay(on, .4);
  const boya = [[profil([[-b, .32], ...y1, ...y2, [b, .32], ...govde], en, .1)], [profil(tavan, en - .34, .06)]];
  // direkler
  const siyah = [[kutu(en - .2, .16, b * 2 - .1), yer(0, .3, 0)], [kutu(en - .62, .17, .06), yer(0, .56, b + .07)], [kutu(en - .16, .17, .1), yer(0, .42, b + .05)], [kutu(en - .16, .2, .1), yer(0, .43, -b - .05)], [kutu(.62, .15, .02), yer(0, .68, -b - .075)], [kutu(en - .1, .02, .02), yer(0, t.far + .2, -b - .065)], [kutu(.03, .1, b * 1.1), yer(en / 2 + .004, .5, -.02)], [kutu(.03, .1, b * 1.1), yer(-en / 2 - .004, .5, -.02)], [kutu(.05, .34, .05), yer(en / 2 - .17, 1.18, t.kapi, -.06, 0, .12)], [kutu(.05, .34, .05), yer(-en / 2 + .17, 1.18, t.kapi, -.06, 0, -.12)]], krom = [], isik = [], arka = [];
  const teker = []; const lastik = new T.TorusGeometry(.235, .095, 10, 22).rotateY(Math.PI / 2), jant = new T.CylinderGeometry(.2, .2, .16, 10).rotateZ(Math.PI / 2);
  for (const z of [on, ar]) for (const s of [-1, 1]) { teker.push([lastik, yer(s * (en / 2 - .1), .33, z, 0, 0, 0, 1.25, 1, 1)]); krom.push([jant, yer(s * (en / 2 - .1), .33, z)]); siyah.push([kutu(.22, .5, .72), yer(s * (en / 2 - .3), .42, z)]); }
  for (const s of [-1, 1]) { const zy = t.far; isik.push([kutu(.4, .14, .12), yer(s * (en / 2 - .27), zy, b + .005, -.12)]); arka.push([kutu(.27, .2, .12), yer(s * (en / 2 - .19), zy + .07, -b - .03)], [kutu(.05, .16, .22), yer(s * (en / 2 - .018), zy + .07, -b + .07)]); boya.push([kutu(.2, .13, .1), yer(s * (en / 2 + .06), t.ayna[1], t.ayna[0])]); siyah.push([kutu(.012, .5, .02), yer(s * (en / 2 + .001), .68, t.kapi)], [kutu(.03, .03, .16), yer(s * (en / 2 + .005), .86, t.kapi + .18)]); }
  return { boya: birlestir(boya), cam: birlestir([[profil(cam, en - .3, .05)]]), siyah: birlestir([...siyah, ...teker]), krom: birlestir(krom), isik: birlestir(isik), arka: birlestir(arka) };
}
const TIP = {
  sedan: { b: 2.15, on: 1.32, ar: -1.3, en: 1.78, far: .68, kapi: -.05, ayna: [.72, .98], govde: [[2.17, .55], [2.08, .78], [1.0, .93], [-1.35, .97], [-2.1, .93], [-2.17, .6]], cam: [[1.02, .9], [.28, 1.38], [-.85, 1.4], [-1.62, .94]], tavan: [[.3, 1.37], [.12, 1.44], [-.75, 1.45], [-.95, 1.38]] },
  hatch: { b: 1.95, on: 1.22, ar: -1.22, en: 1.74, far: .72, kapi: -.02, ayna: [.78, 1.02], govde: [[1.97, .58], [1.86, .82], [1.05, .97], [-1.75, 1.02], [-1.96, .9], [-1.97, .55]], cam: [[1.06, .94], [.36, 1.46], [-1.35, 1.46], [-1.78, 1.0]], tavan: [[.38, 1.45], [.2, 1.52], [-1.3, 1.52], [-1.5, 1.42]] },
  dolmus: { b: 2.75, on: 1.8, ar: -1.6, en: 1.98, far: .82, kapi: .9, ayna: [1.75, 1.5], govde: [[2.77, .7], [2.6, 1.08], [2.2, 1.2], [-2.7, 1.24], [-2.76, .6]], cam: [[2.24, 1.16], [1.72, 2.02], [-2.62, 2.04], [-2.7, 1.2]], tavan: [[1.76, 2.0], [1.5, 2.36], [-2.55, 2.38], [-2.68, 2.0]] },
};
let GEO, MAT;
export function aracMalzeme() {
  return MAT ||= { boya: new T.MeshStandardMaterial({ roughness: .2, metalness: .3 }), cam: new T.MeshStandardMaterial({ color: '#3a4a52', roughness: .04, metalness: .85 }), siyah: new T.MeshStandardMaterial({ color: '#17181a', roughness: .8 }), krom: new T.MeshStandardMaterial({ color: '#b9bdc0', roughness: .28, metalness: .9 }), isik: new T.MeshStandardMaterial({ color: '#f4f6f4', roughness: .1, emissive: '#fff3d8', emissiveIntensity: .15 }), arka: new T.MeshStandardMaterial({ color: '#8d0f12', roughness: .2, emissive: '#ff1a10', emissiveIntensity: .12 }) };
}
const geo = () => (GEO ||= Object.fromEntries(Object.entries(TIP).map(([k, v]) => [k, aracGeo(v)])));
export class AracSurusu {
  constructor(sahne, tip, n) { this.n = n; this.p = Object.entries(geo()[tip]).map(([k, g]) => { const m = new T.InstancedMesh(g, aracMalzeme()[k], n); m.castShadow = k === 'boya' || k === 'cam' || k === 'siyah'; m.receiveShadow = k === 'boya'; m.frustumCulled = false; m.count = 0; m.boya = k === 'boya'; if (m.boya) m.setColorAt(0, new T.Color()); sahne.add(m); return m; }); this.m = new T.Matrix4(); this.r = new T.Color(); }
  basla() { this.i = 0; }
  ekle(x, z, yon, renk, y = 0) { if (this.i >= this.n) return; this.m.makeRotationY(yon).setPosition(x, y, z); for (const p of this.p) { p.setMatrixAt(this.i, this.m); if (p.boya) p.setColorAt(this.i, this.r.set(renk)); } this.i++; }
  bitir() { for (const p of this.p) { p.count = this.i; p.instanceMatrix.needsUpdate = true; if (p.boya) p.instanceColor.needsUpdate = true; } }
}
export function plakaliTabela(yazi) { return new T.Mesh(new T.PlaneGeometry(.5, .11), new T.MeshStandardMaterial({ map: plaka(yazi), roughness: .5 })); }

// ── İnsan ── oransal, parçalı gövde. Renk sınıfı: 0 ten, 1 saç, 2 üst, 3 alt, 4 ayakkabı, 5 göz
const kapsul = (r1, r2, h) => { const p = []; for (let i = 0; i <= 3; i++) { const a = Math.PI / 2 * (i / 3) - Math.PI / 2; p.push(new T.Vector2(Math.cos(a) * r2, -h + Math.sin(a) * r2)); } for (let i = 0; i <= 3; i++) { const a = Math.PI / 2 * (i / 3); p.push(new T.Vector2(Math.cos(a) * r1, Math.sin(a) * r1)); } return new T.LatheGeometry(p, 9); };
export class Kalabalik {
  constructor(sahne, n) {
    this.n = n; const S = this.S = {}, kok = this.kok = new T.Object3D(); this.parca = [];
    const kemik = (ad, ust, x, y, z) => { const o = new T.Object3D(); o.position.set(x, y, z); (ust ? S[ust] : kok).add(o); return (S[ad] = o); };
    const et = (k, sinif, ...gs) => { const m = new T.InstancedMesh(birlestir(gs), new T.MeshStandardMaterial({ roughness: [.62, .85, .92, .95, .6, .2][sinif] }), n); m.castShadow = true; m.frustumCulled = false; m.count = 0; m.setColorAt(0, new T.Color()); sahne.add(m); this.parca.push({ m, k: S[k], sinif }); };
    const kure = new T.SphereGeometry(1, 8, 6), kafa = new T.SphereGeometry(1, 16, 12);
    kemik('kalca', null, 0, .93, 0); kemik('govde', 'kalca', 0, .06, 0); kemik('bas', 'govde', 0, .56, .01);
    const g = new T.LatheGeometry([[0, -.1], [.172, -.09], [.166, -.02], [.152, .07], [.14, .16], [.165, .32], [.185, .43], [.15, .51], [.065, .55], [0, .56]].map((a) => new T.Vector2(...a)), 18);
    et('govde', 2, [g, yer(0, 0, 0, 0, 0, 0, 1.12, 1, .74)]);
    et('kalca', 3, [kafa, yer(0, .0, 0, 0, 0, 0, .165, .13, .118)]);
    et('bas', 0, [new T.CylinderGeometry(.046, .054, .12, 12), yer(0, .02, 0)], [kafa, yer(0, .165, .008, 0, 0, 0, .083, .118, .1)], [kure, yer(0, .09, .035, 0, 0, 0, .055, .045, .055)], [kure, yer(0, .155, .108, 0, 0, 0, .013, .024, .016)], [kure, yer(.084, .155, 0, 0, 0, 0, .012, .028, .018)], [kure, yer(-.084, .155, 0, 0, 0, 0, .012, .028, .018)]);
    et('bas', 1, [new T.SphereGeometry(1, 18, 10, 0, 6.283, 0, 1.75), yer(0, .178, -.014, -.42, 0, 0, .091, .112, .108)], [kure, yer(.03, .195, .095, 0, 0, -.1, .019, .005, .008)], [kure, yer(-.03, .195, .095, 0, 0, .1, .019, .005, .008)]);
    et('bas', 5, [kure, yer(.03, .173, .092, 0, 0, 0, .0095, .008, .008)], [kure, yer(-.03, .173, .092, 0, 0, 0, .0095, .008, .008)]);
    for (const [s, h] of [[1, 'L'], [-1, 'R']]) {
      kemik('kol' + h, 'govde', s * .185, .445, 0); kemik('dirsek' + h, 'kol' + h, 0, -.27, 0); kemik('uyluk' + h, 'kalca', s * .088, -.02, 0); kemik('diz' + h, 'uyluk' + h, 0, -.42, 0); kemik('ayak' + h, 'diz' + h, 0, -.42, 0);
      et('kol' + h, 2, [kapsul(.054, .046, .25)]); et('dirsek' + h, 0, [kapsul(.041, .03, .22)], [kure, yer(0, -.28, .01, 0, 0, 0, .026, .055, .038)]);
      et('uyluk' + h, 3, [kapsul(.088, .06, .41)]); et('diz' + h, 3, [kapsul(.06, .046, .38)]); et('ayak' + h, 4, [kure, yer(0, -.025, .055, 0, 0, 0, .045, .045, .125)], [kutu(.085, .025, .24), yer(0, -.058, .05)]);
    }
    this.M = new T.Matrix4(); this.r = new T.Color();
  }
  basla() { this.i = 0; }
  ekle(q) { // q: x,y,z,yon,faz,hiz,renk[6],boy,zip
    if (this.i >= this.n) return; const S = this.S, k = Math.min(1, q.hiz / 1.2), kos = T.MathUtils.clamp((q.hiz - 2.6) / 3, 0, 1), f = q.faz;
    this.kok.position.set(q.x, q.y + Math.abs(Math.sin(f)) * .035 * k * (1 + kos) - .012, q.z); this.kok.rotation.y = q.yon; this.kok.scale.setScalar(q.boy || 1);
    S.kalca.rotation.y = Math.sin(f) * .08 * k; S.govde.rotation.set(.03 + kos * .2, -Math.sin(f) * .16 * k, 0); S.bas.rotation.set(-kos * .12, Math.sin(f) * .06 * k, 0);
    for (const [s, h] of [[1, 'L'], [-1, 'R']]) { const a = Math.sin(f) * s, b = Math.cos(f) * s; S['uyluk' + h].rotation.x = q.zip ? (s > 0 ? -.8 : .15) : -a * (.46 + kos * .38) * k; S['diz' + h].rotation.x = q.zip ? .9 : (.06 + Math.max(0, b) * (.85 + kos * .75)) * k; S['ayak' + h].rotation.x = q.zip ? .4 : a * .16 * k; S['kol' + h].rotation.set(a * (.42 + kos * .5) * k, 0, s * (.09 + kos * .06)); S['dirsek' + h].rotation.x = -.16 - kos * 1.25 - Math.max(0, -a) * .22 * k; }
    this.kok.updateMatrixWorld(true);
    for (const p of this.parca) { p.m.setMatrixAt(this.i, p.k.matrixWorld); p.m.setColorAt(this.i, this.r.set(q.renk[p.sinif])); } this.i++;
  }
  bitir() { for (const p of this.parca) { p.m.count = this.i; p.m.instanceMatrix.needsUpdate = true; p.m.instanceColor.needsUpdate = true; } }
}
const TEN = ['#c98d68', '#b87a55', '#d9a27c', '#a36a48', '#e0b08c'], SAC = ['#17110d', '#2a1a10', '#3d2616', '#0e0c0b', '#6b6058'], UST = ['#26364d', '#8a2f2a', '#dfdcd2', '#3f5a43', '#1d1e21', '#6e7f8f', '#c49a4a', '#58415f', '#2f6f7a'], ALT = ['#232a38', '#3a3f45', '#5c5040', '#1c1d20', '#4b5d78'];
export const kiyafet = (r) => { const s = (a) => a[Math.floor(r() * a.length)]; return [s(TEN), s(SAC), s(UST), s(ALT), s(['#1c1a19', '#e7e5df', '#4a3324']), '#120d0a']; };
