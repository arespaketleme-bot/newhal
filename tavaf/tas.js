// Mina'da cemreler. x yana, y yuruyus yonu (Mekke'ye dogru, ayni zamanda kible). Aralar gercekten kisadir.
import * as T from 'three';
import { C as cevir } from './dil.js';
import { mermer, tuval, yaz, birlestir, rasgele, TAU } from './dunya.js';
const { PI, sin, cos, max, min, abs, hypot, sqrt } = Math;
export const CEMRE = [{ ad: 'Küçük Cemre', ar: 'الجمرة الصغرى', y: -45, h: 6 }, { ad: 'Orta Cemre', ar: 'الجمرة الوسطى', y: 18, h: 6.8 }, { ad: 'Büyük Cemre', ar: 'جمرة العقبة', y: 86, h: 7.6 }];
export const TS = { yan: 24, son: 126, a: 5, b: 15.5, da: 1.15, db: 11.5 }; // a, b: havuz; da, db: duvar yari olculeri
export const YIGIN = [[-7, -106], [0, -99], [7, -106]];
export function carpisTas(p, r = .45) {
  p.x = max(-TS.yan + r, min(TS.yan - r, p.x)); p.y = max(-TS.son + r, min(TS.son - r, p.y));
  for (const c of CEMRE) { const a = TS.a + .25 + r, b = TS.b + .25 + r, x = p.x / a, y = (p.y - c.y) / b, f = hypot(x, y); if (f < 1) { if (f < .01) { p.x = a; continue; } p.x = x / f * a; p.y = c.y + y / f * b; } }
}
export const havuzda = (x, y, c) => hypot(x / TS.a, (y - c.y) / TS.b) < 1;
const duvarda = (x, y, z, c) => z < c.h && hypot(x / TS.da, (y - c.y) / TS.db) < 1;
// Tas adimi: true = bitti. t.sonuc: 'isabet' ya da 'kacti'
export function tasAdim(t, dt) {
  const x0 = t.x, y0 = t.y; t.vz -= 9.8 * dt; t.x += t.vx * dt; t.y += t.vy * dt; t.z += t.vz * dt;
  for (const c of CEMRE) {
    if (duvarda(t.x, t.y, t.z, c) && !duvarda(x0, y0, t.z, c)) { const nx = x0 / (TS.da * TS.da), ny = (y0 - c.y) / (TS.db * TS.db), n = hypot(nx, ny) || 1, v = (t.vx * nx + t.vy * ny) / n; t.vx = (t.vx - 1.3 * v * nx / n) * .35; t.vy = (t.vy - 1.3 * v * ny / n) * .35; t.x = x0; t.y = y0; t.degdi = true; }
    if (t.z < .5 && havuzda(t.x, t.y, c)) { t.z = .5; t.sonuc = 'isabet'; t.c = c; return true; }
  }
  if (t.z < .04) { t.z = .04; t.sonuc = 'kacti'; return true; } return false;
}
export function tasKur(sahne) {
  const g = new T.Group(); g.visible = false; sahne.add(g); const r = rasgele(77);
  const std = o => new T.MeshStandardMaterial({ roughness: .7, ...o }), ekle = (q, m, gol = 1) => { const e = new T.Mesh(q, m); e.castShadow = !!gol; e.receiveShadow = true; g.add(e); return e; }, kutu = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);
  const L = 320, zt = mermer(74, 'rgba(90,88,84,.6)', .08, 4, 51); zt.repeat.set(52 / 9, L / 9); ekle(new T.PlaneGeometry(52, L).rotateX(-PI / 2), std({ map: zt, roughness: .85 }), 0);
  // korkuluk
  const k = []; for (const s of [-1, 1]) { k.push([kutu(.35, .5, L, s * 25, .25, 0), '#d9d3c6'], [kutu(.12, .1, L, s * 25, 1.35, 0), '#8f959a']); for (let z = -L / 2; z <= L / 2; z += 2.5) k.push([kutu(.08, .9, .08, s * 25, .9, z), '#8f959a']); } ekle(birlestir(k), std({ vertexColors: true }));
  // cemreler: elips havuz, sivrilen tas duvar, golgelik
  const td = tuval(512, 256, (c, w, h) => { const q = rasgele(5); c.fillStyle = '#8d8272'; c.fillRect(0, 0, w, h); for (let j = 0; j < 8; j++) for (let i = -1; i < 9; i++) { c.fillStyle = `hsl(${32 + q() * 8} ${12 + q() * 9}% ${50 + q() * 15}%)`; c.fillRect(i * 64 + (j % 2) * 32 + 2, j * 32 + 2, 60, 28); } }, true); td.repeat.set(5, 2);
  const elips = (a, b, n = 64) => Array.from({ length: n }, (_, i) => new T.Vector2(cos(i / n * TAU) * a, sin(i / n * TAU) * b));
  const havuzT = tuval(256, 256, (c, w) => { const q = rasgele(9); c.fillStyle = '#7d7566'; c.fillRect(0, 0, w, w); for (let i = 0; i < 2600; i++) { c.fillStyle = `hsl(35 ${8 + q() * 10}% ${30 + q() * 45}%)`; c.beginPath(); c.arc(q() * w, q() * w, 1 + q() * 2.6, 0, TAU); c.fill(); } }, true); havuzT.repeat.set(.4, .4);
  const bez = std({ color: 0xfbf8f0, side: T.DoubleSide, roughness: .9, emissive: 0xfff4dc, emissiveIntensity: .12 }), celik = std({ color: 0xd4d8da, metalness: .5, roughness: .4 });
  CEMRE.forEach((c, i) => {
    const z = -c.y, s = new T.Shape(elips(TS.a + .25, TS.b + .25)); s.holes.push(new T.Path(elips(TS.a - .15, TS.b - .15)));
    ekle(new T.ExtrudeGeometry(s, { depth: 1.05, bevelEnabled: false }).rotateX(-PI / 2).translate(0, 0, z), std({ color: 0xcfc6b4 }));
    ekle(new T.ShapeGeometry(new T.Shape(elips(TS.a, TS.b))).rotateX(-PI / 2).translate(0, .45, z), std({ map: havuzT, roughness: 1 }), 0);
    const d = new T.CylinderGeometry(.72, 1, c.h, 48, 1); d.scale(TS.da, 1, TS.db).translate(0, c.h / 2, z); ekle(d, std({ map: td, roughness: .95 }));
    const t = tuval(1024, 200, (q, w, h) => { q.fillStyle = '#17553c'; q.fillRect(0, 0, w, h); q.strokeStyle = '#e0b257'; q.lineWidth = 8; q.strokeRect(8, 8, w - 16, h - 16); q.fillStyle = '#fff'; yaz(q, c.ar, 760, 100, 440, 130); q.font = '84px Georgia,serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(cevir(c.ad), 280, 104); });
    for (const y of [-1, 1]) { const q = ekle(new T.PlaneGeometry(8.2, 1.6), new T.MeshBasicMaterial({ map: t }), 0); q.position.set(0, 9.4, z + y * 19.2); if (y < 0) q.rotation.y = PI; const o = ekle(birlestir([[kutu(.14, 9.6, .14, -4.3, 4.8, 0), '#fff'], [kutu(.14, 9.6, .14, 4.3, 4.8, 0), '#fff']]), celik); o.position.set(0, 0, z + y * 19.3 - y * .2); }
    // cadir golgelik: dort diregin tasidigi gergin bez
    const n = 24, b = new T.PlaneGeometry(2, 2, n, n), p = b.attributes.position; for (let j = 0; j < p.count; j++) { const u = p.getX(j), v = p.getY(j), m = max(abs(u), abs(v)), e = 1 - .16 * (1 - (abs(u) > abs(v) ? v * v : u * u)) * m; p.setXYZ(j, u * 19 * e, 12.5 + 7.5 * Math.pow(1 - min(1, hypot(u, v) / 1.42), 1.8) - .6 * (1 - m), z + v * 22 * e); } b.computeVertexNormals(); ekle(b, bez);
    const m = []; for (const x of [-1, 1]) for (const y of [-1, 1]) m.push([new T.CylinderGeometry(.2, .28, 12.6, 10).translate(x * 19, 6.3, z + y * 22), '#fff']); ekle(birlestir(m), celik);
  });
  // toplanacak taslar
  const tasG = new T.IcosahedronGeometry(1, 0), yg = new T.InstancedMesh(tasG, std({ color: 0xffffff, flatShading: true }), 540), M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color();
  for (let i = 0; i < 540; i++) { const [x, y] = YIGIN[i % 3], a = r() * TAU, q = sqrt(r()) * 1.7, b = .025 + r() * .05; M.compose(V.set(x + cos(a) * q, b * .6, -y + sin(a) * q), Q.setFromEuler(E.set(r() * 6, r() * 6, 0)), S.set(b, b * .75, b)); yg.setMatrixAt(i, M); const l = .3 + r() * .35; yg.setColorAt(i, C.setRGB(l, l * .92, l * .8)); } yg.frustumCulled = false; g.add(yg);
  // Mina cadirlari ve daglar
  const cg = birlestir([[kutu(8, 3, 8, 0, 1.5, 0), '#efeadd'], [new T.ConeGeometry(6.1, 3.4, 4).rotateY(PI / 4).translate(0, 4.7, 0), '#ffffff']]), kon = [];
  const dag = (x, z) => { const u = max(0, abs(x) - 210) / 260; return -9 + u * 150 * (.7 + .3 * sin(z * .011 + (x > 0 ? 2 : 0)) + .16 * sin(z * .037) + .1 * sin(x * .05 + z * .02)); };
  for (let i = -22; i <= 22; i++) for (let j = -40; j <= 40; j++) { const x = i * 10, z = j * 10; if (abs(x) < 40 || i % 5 === 0 || j % 6 === 0) continue; kon.push([x, z]); } const cad = new T.InstancedMesh(cg, std({ vertexColors: true, roughness: .9, emissive: 0xffe9c4, emissiveIntensity: .1 }), kon.length); kon.forEach(([x, z], i) => { M.makeTranslation(x, dag(x, z), z); cad.setMatrixAt(i, M); }); cad.frustumCulled = false; g.add(cad);
  const dg = new T.PlaneGeometry(1300, 1700, 60, 60).rotateX(-PI / 2), dp = dg.attributes.position; for (let i = 0; i < dp.count; i++) { const x = dp.getX(i), z = dp.getZ(i); dp.setY(i, dag(x, z) + max(0, abs(z) - 480) * .3 * (.8 + .4 * sin(x * .02)) - .1); } dg.computeVertexNormals(); ekle(dg, std({ color: 0x8f7a60, roughness: 1, flatShading: true }), 0).receiveShadow = false;
  const ay = [kutu(52, 8.6, L, 0, -4.7, 0)]; ekle(ay[0], std({ color: 0xb9b2a4 }), 0);
  // ucan taslar ve nisan noktalari
  const ucan = new T.InstancedMesh(tasG, new T.MeshLambertMaterial({ color: 0x5d5344 }), 400); ucan.frustumCulled = false; ucan.count = 0; g.add(ucan);
  const nisan = new T.InstancedMesh(new T.SphereGeometry(.045, 6, 5), new T.MeshBasicMaterial({ color: 0xe0b257, transparent: true, opacity: .9 }), 24); nisan.frustumCulled = false; nisan.count = 0; g.add(nisan);
  return { g, bez, cad,
    taslar(l) { let n = 0; for (const t of l) { if (n >= 400) break; M.makeScale(t[3], t[3], t[3]); M.setPosition(t[0], t[2], -t[1]); ucan.setMatrixAt(n++, M); } ucan.count = n; ucan.instanceMatrix.needsUpdate = true; },
    nisanla(t) { let n = 0; if (t) { t = { ...t }; for (let i = 0; i < 200 && n < 24; i++) { const b = tasAdim(t, .016); if (i % 5 === 4 && i > 9) { M.makeTranslation(t.x, t.z, -t.y); nisan.setMatrixAt(n++, M); } if (b || t.degdi) break; } nisan.material.color.set(t.degdi || t.sonuc === 'isabet' ? 0x4be39a : 0xe0b257); } nisan.count = n; nisan.instanceMatrix.needsUpdate = true; } };
}
