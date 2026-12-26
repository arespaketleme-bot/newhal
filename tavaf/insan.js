// Hacilar: ihramli erkekler ve ortulu kadinlar. Yuruyus ve pozlar ekran kartinda hesaplanir.
import * as T from 'three';
import { TAU, yol, FI0, duvarR, rasgele } from './dunya.js';
import { SY, sayTur, sayKonum } from './say.js';
import { CEMRE, TS } from './tas.js';
const { PI, sin, cos, hypot, atan2, max, min, floor, abs } = Math;

// Uzuv: 0 govde, 1 sol bacak, 2 sag bacak, 3 sol kol, 4 sag kol, 5 etek. Kisim: 0 kumas, 1 ten, 2 koyu
function bedenler(tip, n) { // 0 ihramli erkek, 1 kadin, 2 entarili erkek
  const kadin = tip > 0;
  const P = [], N = [], K = [], U = [];
  const koy = (g, kisim, uzuv) => { if (g.index) g = g.toNonIndexed(); P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) { K.push(kisim); U.push(uzuv); } };
  const torna = (h, sz, kat, kisim, uzuv, ox = 0, oz = 0) => { // h: [y, r]; kat: kumas kivrimi
    const g = new T.LatheGeometry(h.map(([y, r]) => new T.Vector2(r, y)), n), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = atan2(x, z), y = p.getY(i), k = 1 + kat * (sin(a * 5 + 1) + .5 * sin(a * 9)) * max(0, 1.05 - y); p.setX(i, x * k + ox); p.setZ(i, z * k * sz + oz); }
    g.computeVertexNormals(); koy(g, kisim, uzuv);
  };
  const kure = (r, sx, sy, sz, x, y, z, kisim, uzuv = 0) => koy(new T.SphereGeometry(r, n, max(4, n >> 1)).scale(sx, sy, sz).translate(x, y, z), kisim, uzuv);
  const kol = (s, u, kis) => { const m = max(4, n >> 1); koy(new T.CapsuleGeometry(.054, .25, n > 8 ? 3 : 1, m).translate(s * .222, 1.27, 0), kis, u); koy(new T.CylinderGeometry(kadin ? .058 : .046, kadin ? .066 : .032, .3, m).translate(s * .238, .98, .012), kis === 0 && kadin ? 0 : 1, u); kure(.045, .8, 1.35, .7, s * .247, .8, .02, 1, u); };
  if (tip === 3) { // gorevli: uniforma, kemer, sapka
    for (const s of [-1, 1]) koy(new T.CylinderGeometry(.095, .066, .84, max(5, n >> 1)).translate(s * .088, .48, 0), 0, s > 0 ? 1 : 2);
    torna([[.84, .175], [.95, .185], [1.18, .2], [1.36, .215], [1.44, .15], [1.5, .07]], .66, 0, 0, 0); torna([[.93, .192], [1.0, .194]], .67, 0, 2, 0);
    koy(new T.CylinderGeometry(.052, .06, .1, max(5, n >> 1)).translate(0, 1.49, 0), 1, 0); kure(.108, .88, 1.18, 1, 0, 1.612, .008, 1); kure(.111, .9, .9, 1.0, 0, 1.65, -.022, 2);
    koy(new T.CylinderGeometry(.128, .114, .075, n).translate(0, 1.725, -.005), 0, 0); koy(new T.CylinderGeometry(.1, .1, .014, n).scale(1, 1, .8).translate(0, 1.69, .07), 2, 0);
    if (n > 8) { kure(.024, .8, 1, 1, 0, 1.6, .115, 1); for (const s of [-1, 1]) { kure(.026, .5, 1.1, .8, s * .096, 1.605, 0, 1); kure(.011, 1, .7, .5, s * .036, 1.632, .103, 2); } }
    kol(-1, 4, 0); kol(1, 3, 0);
  } else if (tip === 2) {
    torna([[.1, .245], [.4, .235], [.75, .21], [1.0, .195]], .8, .03, 0, 5); torna([[.96, .197], [1.18, .195], [1.36, .208], [1.44, .15], [1.5, .06]], .68, 0, 0, 0);
    koy(new T.CylinderGeometry(.052, .06, .1, max(5, n >> 1)).translate(0, 1.49, 0), 1, 0); kure(.108, .88, 1.18, 1, 0, 1.612, .008, 1); kure(.111, .9, 1.02, 1.0, 0, 1.655, -.018, 2);
    if (n > 8) { kure(.024, .8, 1, 1, 0, 1.6, .115, 1); for (const s of [-1, 1]) { kure(.026, .5, 1.1, .8, s * .096, 1.605, 0, 1); kure(.011, 1, .7, .5, s * .036, 1.632, .103, 2); } }
    kol(-1, 4, 0); kol(1, 3, 0);
  } else if (kadin) {
    torna([[.04, .3], [.3, .275], [.7, .225], [.98, .195]], .82, .05, 0, 5);
    torna([[.94, .2], [1.15, .19], [1.34, .2], [1.43, .15], [1.49, .07]], .74, 0, 0, 0);
    torna([[1.17, .235], [1.32, .215], [1.44, .15], [1.5, .1], [1.55, .1]], .84, .1, 0, 0); // basortusu pelerini
    kure(.128, .93, 1.16, 1.02, 0, 1.6, -.012, 0); kure(.09, .84, 1.16, .7, 0, 1.592, .066, 1);
    kol(-1, 4, 0); kol(1, 3, 0);
  } else {
    torna([[.26, .235], [.55, .225], [.85, .19], [1.02, .18]], .8, .05, 0, 5); // izar
    torna([[.98, .18], [1.18, .19], [1.36, .205], [1.44, .15], [1.48, .06]], .66, 0, 1, 0);
    // rida: sol omuzdan sag koltuk altina
    { const g = new T.LatheGeometry([[.96, .195], [1.12, .2], [1.3, .218], [1.42, .185], [1.49, .085]].map(([y, r]) => new T.Vector2(r, y)), max(n, 8)), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const u = min(1, max(0, (y - 1.17) / .27)), k = x < -.02 ? min(1, (-.02 - x) / .12) * u : 0; p.setXYZ(i, x * (1 - k * .2), y - k * .21, p.getZ(i) * .74 * (1 + .03 * sin(y * 30 + x * 14))); } g.computeVertexNormals(); koy(g, 0, 0); }
    koy(new T.CylinderGeometry(.052, .06, .1, max(5, n >> 1)).translate(0, 1.49, 0), 1, 0);
    kure(.108, .88, 1.18, 1, 0, 1.612, .008, 1); kure(.111, .9, 1.02, 1.0, 0, 1.655, -.018, 2);
    if (n > 8) { kure(.024, .8, 1, 1, 0, 1.6, .115, 1); for (const s of [-1, 1]) { kure(.026, .5, 1.1, .8, s * .096, 1.605, 0, 1); kure(.011, 1, .7, .5, s * .036, 1.632, .103, 2); } }
    kol(-1, 4, 1); kol(1, 3, 0);
    for (const s of [-1, 1]) koy(new T.CylinderGeometry(.052, .042, .34, max(4, n >> 1)).translate(s * .085, .2, 0), 1, s > 0 ? 1 : 2);
  }
  if (tip === 1 && n > 8) for (const s of [-1, 1]) kure(.01, 1, .7, .5, s * .032, 1.615, .126, 2);
  if (n > 20) { kure(.19, 1, .85, .82, 0, .96, 0, 0, 5); kure(.185, 1, .9, .74, 0, 1.0, 0, 0, 0); } // namaz pozunda bel boslugu kalmasin
  for (const s of [-1, 1]) koy(new T.BoxGeometry(.09, .055, .24).translate(s * .085, .03, .045), kadin ? 2 : 1, s > 0 ? 1 : 2);
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('kis', new T.Float32BufferAttribute(K, 1)); g.setAttribute('uz', new T.Float32BufferAttribute(U, 1));
  return g;
}
const DON = 'vec2 don(vec2 yz,float a){float c=cos(a),s=sin(a);return vec2(c*yz.x-s*yz.y,s*yz.x+c*yz.y);}';
export function malzeme() {
  const m = new T.MeshLambertMaterial({ side: T.DoubleSide }); m.poz = { eg: { value: 0 }, diz: { value: 0 }, kol: { value: 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.poz);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute float kis,uz;attribute vec4 yer,har;attribute vec3 kumas,ten;varying vec3 vRenk;uniform float eg,diz,kol;${DON}`)
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal=normal;vec3 q=position;float f=sin(har.x)*har.y;
if(uz==1.||uz==2.){float a=(uz==1.?1.:-1.)*f*(kis>1.5?.2:.36);q.yz=don(q.yz-vec2(.9,0.),a)+vec2(.9,0.);q.y+=max(0.,cos(har.x)*(uz==1.?-1.:1.))*har.y*.07;}
if(uz==5.){float h=clamp(1.-q.y/.98,0.,1.);q.z+=f*sign(q.x)*min(1.,abs(q.x)*8.)*.17*h;}
if(uz==3.||uz==4.){float a=(uz==3.?-1.:1.)*f*.42-kol-(uz==4.?har.w*2.45:0.);q.yz=don(q.yz-vec2(1.41,0.),a)+vec2(1.41,0.);objectNormal.yz=don(objectNormal.yz,a);}
if(uz==0.||uz==3.||uz==4.){if(eg>0.){q.yz=don(q.yz-vec2(.96,0.),eg)+vec2(.96,0.);objectNormal.yz=don(objectNormal.yz,eg);}q.y-=diz*.56;}else{q.y*=1.-diz*.585;q.z=q.z*(1.+diz*.7)-diz*.05;}
q.y+=abs(cos(har.x))*har.y*.03;
float hc=cos(yer.w),hs=sin(yer.w);objectNormal=vec3(objectNormal.x*hc+objectNormal.z*hs,objectNormal.y,-objectNormal.x*hs+objectNormal.z*hc);
q*=har.z;q=vec3(q.x*hc+q.z*hs,q.y,-q.x*hs+q.z*hc)+yer.xyz;
vRenk=kis<.5?kumas:(kis<1.5?ten:vec3(.035,.028,.024));`)
      .replace('#include <begin_vertex>', 'vec3 transformed=q;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRenk;').replace('#include <color_fragment>', 'diffuseColor.rgb*=vRenk;');
  };
  m.customProgramCacheKey = () => 'insan'; return m;
}
class Yigin { // tek cizimde cok kisi
  constructor(sahne, kadin, n, kap, m) {
    this.g = bedenler(kadin, n); this.n = 0; this.d = {}; for (const [a, b] of [['yer', 4], ['har', 4], ['kumas', 3], ['ten', 3]]) { const q = new T.InstancedBufferAttribute(new Float32Array(kap * b), b); q.setUsage(T.DynamicDrawUsage); this.g.setAttribute(a, q); this.d[a] = q; }
    this.kap = kap; this.m = new T.Mesh(this.g, m); this.m.frustumCulled = false; this.m.receiveShadow = true; sahne.add(this.m);
  }
  ekle(x, y, z, h, f, a, o, el, k, t) { const i = this.n; if (i >= this.kap) return; this.n++; this.d.yer.array.set([x, y, z, h], i * 4); this.d.har.array.set([f, a, o, el], i * 4); this.d.kumas.array.set(k, i * 3); this.d.ten.array.set(t, i * 3); }
  bitir() { this.g.instanceCount = this.n; this.m.visible = this.n > 0; for (const k in this.d) { const q = this.d[k]; q.clearUpdateRanges(); q.addUpdateRange(0, this.n * q.itemSize); q.needsUpdate = true; } this.n = 0; }
}
const renk = h => { const c = new T.Color(h); return [c.r, c.g, c.b]; };
const TEN = ['#e2b48f', '#c98f66', '#a86f47', '#7a4b30', '#53321f', '#d9a57c', '#b98058'].map(renk);
const KADIN = ['#17161a', '#1b1b22', '#141316', '#ece8df', '#f2efe8', '#2a3550', '#5b4a52', '#a99a86', '#6d7f86', '#7a5c57', '#c7bba7', '#33433c'].map(renk), IHRAM = ['#f4f2ec', '#ebe8e0', '#f7f6f2', '#e6e2d8'].map(renk);
export const OYUNCU = { erkek: [IHRAM[2], TEN[0]], kadin: [renk('#f0ece2'), TEN[0]], entari: [renk('#e9e4d6'), TEN[0]] };
const ENTARI = ['#f1ede2', '#e4ddcc', '#c9c3b4', '#8d9aa6', '#5c6a78', '#7a6c58', '#a7a08c', '#48525c', '#d9d2c0'].map(renk);

// Kabe cevresindeki gorevliler: GK uzerinde durur, en yakindaki oyuncunun onune kayar
export const GOREVLI = { n: 16, GK: 1.15, SINIR: 2.25, UYARI: 3.3 };
export class Kalabalik {
  constructor(sahne) {
    this.m = malzeme(); this.y = [[new Yigin(sahne, 0, 14, 500, this.m), new Yigin(sahne, 0, 5, 3000, this.m)], [new Yigin(sahne, 1, 14, 500, this.m), new Yigin(sahne, 1, 5, 3000, this.m)], [new Yigin(sahne, 2, 14, 500, this.m), new Yigin(sahne, 2, 5, 3000, this.m)], [new Yigin(sahne, 3, 16, 40, this.m), new Yigin(sahne, 3, 6, 40, this.m)]];
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), a = g.createRadialGradient(32, 32, 3, 32, 32, 32); a.addColorStop(0, 'rgba(0,0,0,.75)'); a.addColorStop(.55, 'rgba(0,0,0,.4)'); a.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = a; g.fillRect(0, 0, 64, 64);
    this.golge = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, opacity: .8, color: 0x15161c }), 4000); this.golge.frustumCulled = false; this.golge.renderOrder = 4; sahne.add(this.golge); this.gy = [0, 0]; this.kisi = []; this.mat = new T.Matrix4();
  }
  kur(yogun, say) { // .35 sakin, 1 normal, 2.1 yogun; say: Safa ile Merve arasi
    this.yogun = yogun; this.yakinlik = say === 'tas' ? 80 : 130; const r = rasgele(41), l = this.kisi = [], kisi = (o) => { const k = r() < .42 ? 1 : 0; l.push({ kad: k, kumas: (k ? KADIN : IHRAM)[floor(r() * (k ? KADIN.length : IHRAM.length))], ten: TEN[floor(r() * TEN.length)], o: (k ? .93 : 1) + (r() - .5) * .12, f: r() * TAU, y: 0, el: r(), ...o }); };
    if (say === 'tas') { // akan kalabalik ve cemrelerin cevresinde tas atanlar
      for (let x = 7.2, j = 0; x < 23.4; x += .9, j++) for (const s of [-1, 1]) { const n = 230, v = 1 + r() * .35; for (let i = 0; i < n; i++) if (r() < min(.8, yogun * .17 * (x < 12 ? .5 : 1))) kisi({ akan: 1, x0: s * (x + (r() - .5) * .25), q: i / n * 300 + r() * .3, v }); }
      for (const c of CEMRE) for (let k = 0; k < 4; k++) { const a = TS.a + .95 + k * .95, b = TS.b + .95 + k * .95, n = floor(PI * (a + b) / .82); for (let i = 0; i < n; i++) if (r() < min(.92, yogun * [.62, .5, .3, .14][k])) { const u = (i + (r() - .5) * .3) / n * TAU, x = cos(u) * a, y = sin(u) * b, hy = max(-TS.db * .9, min(TS.db * .9, y)); kisi({ at: 1, x, yk: c.y + y, hx: 0, hy: c.y + hy, h: atan2(-x, -(hy - y)), ch: c.h, sur: 2.6 + r() * 2.4 }); } }
      for (const p of l) if (!p.kad) { p.kad = 2; p.kumas = ENTARI[floor(r() * ENTARI.length)]; }
      return;
    }
    if (say) {
      for (let c = 1.5, j = 0; c < 10.2; c += .85, j++) { const kos = j % 3 !== 1, tur = kos ? sayTur(c) : 4 * SY.boy + TAU * c, n = floor(tur / 1.25), v = 1.1 + r() * .25; for (let i = 0; i < n; i++) if (r() < min(.8, yogun * .27)) kisi({ say: 1, c: c + (r() - .5) * .2, kos, tur, q: (i + (r() - .5) * .25) / n * tur, v, ...(kos ? { erk: 1 } : {}) }); }
      for (const p of l) if (p.erk && p.kad) { p.kad = 0; p.kumas = IHRAM[floor(r() * IHRAM.length)]; }
      for (let i = 0; i < 44 * min(1.4, yogun + .3); i++) { const y = i % 2 ? 1 : -1; kisi({ dur: 1, x: -10.4 + r() * 20.8, z: -y * (110.6 + r() * 1.2), h: y > 0 ? -.36 : -PI + .93 }); }
      return;
    }
    for (let i = 0; i < GOREVLI.n; i++) l.push({ gor: 1, a0: (i + .5) / GOREVLI.n * TAU, sa: 0, kad: 3, kumas: renk('#8a7a54'), ten: TEN[[1, 2, 0, 5, 6][i % 5]], o: 1.02 + (i % 3) * .02, f: 0, y: 0, el: 0, uy: 0 });
    for (let k = 2.5; k < 32; k += .8) { const n = floor(TAU * (10 + k) / .95), w = (1.02 + r() * .3 - .006 * k) / (12 + k), d = min(.86, yogun * .5 * Math.exp(-k / 13)); for (let i = 0; i < n; i++) if (r() < d) kisi({ k: k + (r() - .5) * .26, a: (i + (r() - .5) * .25) / n * TAU, w }); }
    for (let i = 0; i < 130 * min(1.4, yogun + .3); i++) { const a = floor(r() * 110) / 110 * TAU, q = 51 + floor(r() * 7) * 1.5; const x = cos(a) * q, y = sin(a) * q; if (hypot(x - 26, y - 47) < 7 || abs(((a - FI0 + PI * 3) % TAU) - PI) < .06) continue; kisi({ dur: 1, x, z: -y, h: atan2(-x, y) }); }
    for (let i = 0; i < 170; i++) { const a = r() * TAU, q = duvarR(a) + 1.5 + r() * .4; kisi({ dur: 1, x: cos(a) * q, z: -sin(a) * q, y: r() < .5 ? 7.4 : 14.4, h: atan2(-cos(a), sin(a)) }); }
  }
  kare(dt, kam, bak, engel) { // engel: [x, y(kuzey), r0, r1]
    let gi = 0; this.yakin = 0; const S = this.s ||= {}; this.ucan = []; this.za = (this.za || 0) + dt;
    const golge = (x, z) => { this.gi = gi++; this.oyuncuGolge(x, z); };
    for (const p of this.kisi) {
      let x, z, h, am = 0, el = 0;
      if (p.gor) {
        const o = this.oyuncu; let hs = 0, uy = 0, da = 9; if (o) { da = atan2(sin(o.a - p.a0), cos(o.a - p.a0)); if (o.k < GOREVLI.UYARI + 1.5 && abs(da) < PI / GOREVLI.n * 1.02) { hs = da; uy = o.uyar ? 1 : 0; } }
        const e = p.sa, adim = 1.9 / 10 * dt; p.sa += max(-adim, min(adim, hs - p.sa)); const kay = abs(p.sa - e) / max(dt, .001) * 10; p.uy += (uy - p.uy) * min(1, dt * 7); p.am = (p.am || 0) + (min(1, kay * .4) - (p.am || 0)) * min(1, dt * 8); p.f += kay * dt * 4.2;
        const a = p.a0 + p.sa, q = yol(a, GOREVLI.GK); x = cos(a) * q; z = -sin(a) * q; const bx = hs && o ? o.x - x : x, bz = hs && o ? -o.y - z : z; h = atan2(bx, bz); am = p.am; el = p.uy * .62;
      }
      else if (p.dur) { x = p.x; z = p.z; h = p.h; }
      else if (p.akan || p.at) {
        let y; if (p.akan) { p.q = (p.q + p.v * dt) % 300; y = p.q - 150; x = p.x0; h = PI; p.f += p.v * dt * 4.2; am = min(1, p.v * .62); } else { x = p.x; y = p.yk; h = p.h; }
        for (const e of engel) { const ex = x - e[0], ey = y - e[1], d = hypot(ex, ey); if (d < e[3]) { const t = (e[2] + d * (e[3] - e[2]) / e[3]) / (d || 1); x = e[0] + ex * t; y = e[1] + ey * t; if (e[4]) this.yakin++; } } z = -y;
        if (p.at) { const u = (this.za + p.f * 9) % p.sur; el = u < .7 ? u / .7 : u < .9 ? 1 - (u - .7) / .2 * .8 : max(0, .2 - (u - .9) * .4); const w = (u - .8) / .62; if (w > 0 && w < 1) { const bx = x * .16, zh = 1.8 + (1.6 + p.o) * w * (1 - w) * 2.2 + w * .9; this.ucan.push([x + (bx - x) * w, y + (p.hy - y) * w, zh, .045]); } else if (w >= 1 && w < 1.6) { const k = w - 1; this.ucan.push([x * (.16 + k * .5), p.hy, 2.7 - k * k * 6.2, .045]); } }
      }
      else if (p.say) {
        p.q = (p.q + p.v * dt) % p.tur; sayKonum(p.q, p.c, p.kos, S); const hz = p.v * S.hz; x = S.x; h = S.h; let y = S.y; p.f += hz * dt * 4.2; am = min(1, hz * .62);
        for (const e of engel) { const ex = x - e[0], ey = y - e[1], d = hypot(ex, ey); if (d < e[3]) { const t = (e[2] + d * (e[3] - e[2]) / e[3]) / (d || 1); x = e[0] + ex * t; y = e[1] + ey * t; if (e[4]) this.yakin++; } } z = -y;
      }
      else {
        p.a = (p.a + p.w * dt) % TAU; const q = yol(p.a, p.k), b = p.a + .03, q2 = yol(b, p.k); x = cos(p.a) * q; let y = sin(p.a) * q; const dx = cos(b) * q2 - x, dy = sin(b) * q2 - y; h = atan2(dx, -dy); const hz = hypot(dx, dy) / .03 * p.w; p.f += hz * dt * 4.6; am = min(1, hz * .72);
        for (const e of engel) { const ex = x - e[0], ey = y - e[1], d = hypot(ex, ey); if (d < e[3]) { const t = (e[2] + d * (e[3] - e[2]) / e[3]) / (d || 1); x = e[0] + ex * t; y = e[1] + ey * t; if (e[4]) this.yakin++; } }
        z = -y; let da = p.a - FI0; da = ((da + PI) % TAU + TAU) % TAU - PI; const g = da * q; if (p.el < .75 && g > -2.6 && g < 2.2) { el = min(1, (g + 2.6) / .8, (2.2 - g) / .8); h += el * .75; }
      }
      const ux = x - kam.x, uz = z - kam.z, uy = p.y - kam.y, d2 = ux * ux + uz * uz + uy * uy; if (d2 < 2.2) continue; if (d2 > 30 && ux * bak.x + uz * bak.z + uy * bak.y < .25 * Math.sqrt(d2)) continue;
      if (!p.y) golge(x, z);
      this.y[p.kad][d2 < this.yakinlik ? 0 : 1].ekle(x, p.y, z, h, p.f, am, p.o, el, p.kumas, p.ten);
    }
    for (const a of this.y) for (const b of a) b.bitir(); this.gi = gi;
  }
  golgeBitir() { this.golge.count = this.gi; this.golge.instanceMatrix.needsUpdate = true; }
  oyuncuGolge(x, z) { const g = this.gi; this.gi++; const G = this.golge.instanceMatrix.array, gu = min(3, hypot(...this.gy)), ga = atan2(this.gy[0], this.gy[1]), u = .75 + gu * .9, s = sin(ga), c = cos(ga); G.set([.72 * c, 0, -.72 * s, 0, 0, 1, 0, 0, u * s, 0, u * c, 0, x + s * gu * .42, .035, z + c * gu * .42, 1], g * 16); }
}
export class Oyuncu {
  constructor(sahne, n = 26) { this.m = malzeme(); this.y = [0, 1, 2].map(i => new Yigin(sahne, i, n, 1, this.m)); this.kad = 0; this.entari = false; }
  ciz(x, z, h, f, a, el, gor = true, ten) { for (const i of [0, 1, 2]) { if (gor && i === (this.kad ? 1 : this.entari ? 2 : 0)) this.y[i].ekle(x, 0, z, h, f, a, i === 1 ? .95 : 1.02, el, OYUNCU[['erkek', 'kadin', 'entari'][i]][0], ten || OYUNCU.erkek[1]); this.y[i].bitir(); } }
}
// Online kişiler: yürüyenler tek çizimde, eğilen ya da secde edenler (poz kişiye özel) ayrı çizilir
export class Kisiler {
  constructor(sahne, kap) { this.sahne = sahne; this.m = malzeme(); this.y = [0, 1, 2].map(i => new Yigin(sahne, i, 18, kap, this.m)); this.poz = []; }
  bos() { for (const y of this.y) y.bitir(); for (const o of this.poz) o.ciz(0, 0, 0, 0, 0, 0, false); }
  ciz(l, golge) {
    let n = 0;
    for (const k of l) {
      const i = k.kad ? 1 : k.d.b === 2 ? 2 : 0, ad = ['erkek', 'kadin', 'entari'][i], ten = TEN[k.id % TEN.length]; golge(k.cx, -k.cy);
      if (k.eg > .03 || k.diz > .03 || k.kol > .03) { if (n < 8) { const o = this.poz[n] ||= new Oyuncu(this.sahne, 18); n++; o.kad = k.kad; o.entari = i === 2; o.m.poz.eg.value = k.eg; o.m.poz.diz.value = k.diz; o.m.poz.kol.value = k.kol; o.ciz(k.cx, -k.cy, k.h, k.f, k.am, k.el, true, ten); continue; } }
      this.y[i].ekle(k.cx, 0, -k.cy, k.h, k.f, k.am, i === 1 ? .95 : 1.02, k.el, OYUNCU[ad][0], ten);
    }
    for (const y of this.y) y.bitir(); for (; n < this.poz.length; n++) this.poz[n].ciz(0, 0, 0, 0, 0, 0, false);
  }
}
