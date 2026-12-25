import * as T from 'three';
import { Sehir, Yigin } from './sehir.js';
import { rasgele } from './doku.js';
import { AracSurusu, Kalabalik, kiyafet, plakaliTabela } from './modeller.js';
const $ = (i) => document.getElementById(i), B = document.body, {sin, cos, hypot, min, max, PI} = Math, sinir = T.MathUtils.clamp;
const aci = (a) => Math.atan2(sin(a), cos(a));
if (matchMedia('(pointer:coarse)').matches) B.classList.add('dokun');
const telefon = () => B.classList.contains('dokun');

// ── Çizim ──
const cizer = new T.WebGLRenderer({ canvas: $('sahne'), antialias: true, powerPreference: 'high-performance' });
cizer.toneMapping = T.ACESFilmicToneMapping; cizer.shadowMap.enabled = true; cizer.shadowMap.autoUpdate = false; cizer.shadowMap.type = T.PCFShadowMap;
const sahne = new T.Scene(), kam = new T.PerspectiveCamera(58, 1, .15, 9000); sahne.fog = new T.FogExp2('#bcd0dc', .00034);
const ORAN = min(devicePixelRatio, telefon() ? 1.25 : 1.35); let oran = min(ORAN, 1), oranTavan = ORAN, artti = 0;
function boyut() { cizer.setPixelRatio(oran); cizer.setSize(innerWidth, innerHeight, false); kam.aspect = innerWidth / innerHeight; kam.updateProjectionMatrix(); }
addEventListener('resize', boyut); boyut();
const gunes = new T.DirectionalLight('#fff', 3); gunes.castShadow = true; gunes.shadow.mapSize.setScalar(telefon() ? 1024 : 2048); gunes.shadow.bias = -.0004; gunes.shadow.normalBias = .06;
{ const c = gunes.shadow.camera, k = 62; c.left = c.bottom = -k; c.right = c.top = k; c.near = 1; c.far = 420; } sahne.add(gunes, gunes.target);
const gokM = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false, uniforms: { g: { value: new T.Vector3(0, 1, 0) }, tepe: { value: new T.Color() }, ufuk: { value: new T.Color() }, isik: { value: new T.Color() }, bulut: { value: new T.Color() }, gece: { value: 0 }, t: { value: 0 } },
  vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
  fragmentShader: `varying vec3 d; uniform vec3 g,tepe,ufuk,isik,bulut; uniform float gece,t;
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
  void main(){ vec3 v=normalize(d); float y=max(v.y,0.); vec3 c=mix(ufuk,tepe,pow(y,.48)); float m=max(dot(v,g),0.); c+=isik*(pow(m,6.)*.13+pow(m,48.)*.35)*(1.-gece*.8);
  if(v.y>.012){ vec2 q=v.xz/(v.y+.09); float b=fb(q*.75+t*.004); float b2=fb(q*.75+g.xz*.12+t*.004); float a=smoothstep(.50,.76,b)*smoothstep(.012,.14,v.y); vec3 w=mix(bulut,bulut*.58+tepe*.10,smoothstep(.0,.16,b2-b*.82)); w+=isik*pow(m,9.)*.32; c=mix(c,w,a*.88); if(gece>.8){ vec2 s=floor(v.xz/(v.y+.35)*230.); c+=step(.9972,h(s))*h(s+3.)*(1.-a)*.8; } }
  c+=isik*smoothstep(.99965,.99985,m)*mix(9.,2.,gece); gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }` });
gokM.toneMapped = true; const gok = new T.Mesh(new T.SphereGeometry(1, 48, 32), gokM); gok.frustumCulled = false; gok.renderOrder = -100; sahne.add(gok);
const pm = new T.PMREMGenerator(cizer), gokS = new T.Scene(); let ortam;
const VAKIT = [
  { ad: 'Gündüz', yuk: 47, az: 215, dg: 1.15, dr: '#fff4e4', tepe: [.10, .235, .52], ufuk: [.62, .73, .82], isik: [1, .91, .76], bulut: [1.0, 1.0, 1.02], sis: '#b3c8d6', g: 3.7, gr: '#fff0d8', poz: .74, or: .8, gece: 0, sisk: .00026 },
  { ad: 'Gün batımı', yuk: 9, az: 262, dg: 1.1, dr: '#ffd9c0', tepe: [.10, .17, .38], ufuk: [.98, .52, .27], isik: [1.3, .62, .24], bulut: [1.0, .60, .42], sis: '#d9a07c', g: 3.4, gr: '#ffae66', poz: .82, or: .8, gece: .55, sisk: .00036 },
  { ad: 'Gece', yuk: 38, az: 200, dg: .16, dr: '#a9bbe0', tepe: [.006, .011, .03], ufuk: [.045, .05, .075], isik: [.35, .42, .55], bulut: [.05, .055, .075], sis: '#141a24', g: .32, gr: '#9db8e8', poz: 1.15, or: .75, gece: 1, sisk: .0005 }];
let vakit = 1, geceMi = 0;
function vakitKur(i) {
  vakit = i; const v = VAKIT[i], e = v.yuk * PI / 180, a = v.az * PI / 180, u = gokM.uniforms; u.g.value.set(sin(a) * cos(e), sin(e), -cos(a) * cos(e)); u.tepe.value.setRGB(...v.tepe); u.ufuk.value.setRGB(...v.ufuk); u.isik.value.setRGB(...v.isik); u.bulut.value.setRGB(...v.bulut); u.gece.value = v.gece; geceMi = v.gece;
  gunes.color.set(v.gr); gunes.intensity = v.g; dolgu.intensity = v.dg; dolgu.color.set(v.dr); sahne.fog.color.set(v.sis); sahne.fog.density = v.sisk; cizer.toneMappingExposure = v.poz; sahne.environmentIntensity = v.or; gokS.add(gok); const y = pm.fromScene(gokS, 0, .1, 100); sahne.add(gok); ortam?.dispose(); ortam = y; sahne.environment = y.texture; sehir?.geceYap(v.gece); farlar.visible = v.gece > .3; $('vakit').textContent = VAKIT[(i + 1) % 3].ad;
}
const dolgu = new T.HemisphereLight('#fff', '#a89880', 1); sahne.add(dolgu); const farlar = new T.SpotLight('#ffeccb', 260, 60, .52, .6, 1.7); sahne.add(farlar, farlar.target);

// ── Durum ──
let sehir, hazir = false, oyunda = false, ws, benId = 0, kod = '', liste = [], deneme = 0;
const ben = { x: 0, y: 0, z: 0, vy: 0, vx: 0, vz: 0, yon: 0, hiz: 0, faz: 0, zip: false }, araba = { x: 0, z: 0, yon: 0, v: 0, dir: 0 }; let binik = false, ky = 0, kp = .2, bakisSaat = 0, para = 0;
const digerleri = new Map(), yerler = [], kesif = new Set(); let gorev = null, trafik = [], yayalar = [], park = [], parkYakin = [];
let suruler, insanlar, plaka1, isin, rotaAg;
const duyur = (b, a = '', ms = 3200) => { const d = $('duyuru'); clearTimeout(duyur.s); d.textContent = b; if (a) { const s = document.createElement('span'); s.textContent = a; d.append(s); } duyur.s = setTimeout(() => { d.textContent = ''; }, ms); };

// ── Ses ──
let ac, motor, sesli = true; function sesAc() {
  if (ac) return ac.resume(); ac = new (window.AudioContext || window.webkitAudioContext)(); const ana = sesAc.ana = ac.createGain(); ana.connect(ac.destination); ana.gain.value = sesli ? 1 : 0;
  const n = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = n.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i++) { s = s * .985 + (Math.random() * 2 - 1) * .015; d[i] = s * 5; }
  const gurultu = (f, v) => { const k = ac.createBufferSource(), g = ac.createGain(), l = ac.createBiquadFilter(); k.buffer = n; k.loop = true; l.type = 'lowpass'; l.frequency.value = f; g.gain.value = v; k.connect(l).connect(g).connect(ana); k.start(); return g; }; sesAc.sehir = gurultu(420, .05); sesAc.dalga = gurultu(1300, 0); sesAc.lastik = gurultu(900, 0);
  motor = [1, 2.02, .5].map((k, i) => { const o = ac.createOscillator(), g = ac.createGain(), l = ac.createBiquadFilter(); o.type = 'sawtooth'; l.type = 'lowpass'; l.frequency.value = 380; g.gain.value = 0; o.connect(l).connect(g).connect(ana); o.start(); return { o, g, l, k, v: [.05, .02, .06][i] }; });
}
function ton(f, s = .15, v = .1, gec = 0, tur = 'triangle') { if (!ac) return; const t = ac.currentTime + gec, o = ac.createOscillator(), g = ac.createGain(); o.type = tur; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + s); o.connect(g).connect(sesAc.ana); o.start(t); o.stop(t + s); }
const korna = (v = .09) => { ton(415, .4, v, 0, 'square'); ton(523, .4, v, 0, 'square'); };
$('ses').onclick = () => { sesli = !sesli; $('ses').textContent = sesli ? 'Ses açık' : 'Ses kapalı'; if (ac) sesAc.ana.gain.value = sesli ? 1 : 0; $('ses').blur(); };
$('vakit').onclick = () => { vakitKur((vakit + 1) % 3); $('vakit').blur(); };

// ── Kumanda ──
const tus = new Set(); let zipla = false, cub = { x: 0, y: 0, id: null }, bak = null, kornaTus = 0;
addEventListener('keydown', (e) => { if (!oyunda || e.target.tagName === 'INPUT') return; if (/^(Space|Arrow)/.test(e.code)) e.preventDefault(); if (e.repeat) return; tus.add(e.code); if (e.code === 'Space') zipla = true; if (e.code === 'KeyF' || e.code === 'Enter') binIn(); if (e.code === 'KeyC') cagir(); if (e.code === 'KeyH') kornaCal(); });
addEventListener('keyup', (e) => tus.delete(e.code)); addEventListener('blur', () => { tus.clear(); cub = { x: 0, y: 0, id: null }; });
const C = $('sahne'), don = (dx, dy) => { ky -= dx * .0042; kp = sinir(kp + dy * .0032, -.35, 1.2); bakisSaat = 2.2; };
C.addEventListener('pointerdown', (e) => { if (!oyunda) return; if (e.pointerType !== 'mouse') { if (!telefon()) B.classList.add('dokun'); if (e.clientX < innerWidth * .42 && e.clientY > innerHeight * .35 && cub.id === null) cub = { x: 0, y: 0, id: e.pointerId, bx: e.clientX, by: e.clientY }; else bak = { id: e.pointerId, x: e.clientX, y: e.clientY }; } else { try { C.requestPointerLock()?.catch?.(() => {}); } catch {} bak = { id: e.pointerId, x: e.clientX, y: e.clientY }; } });
C.addEventListener('pointermove', (e) => { if (document.pointerLockElement === C) return don(e.movementX, e.movementY); if (e.pointerId === cub.id) { let x = (e.clientX - cub.bx) / 50, y = (e.clientY - cub.by) / 50; const b = hypot(x, y); if (b > 1) { x /= b; y /= b; } cub.x = x; cub.y = y; $('cubuk').firstElementChild.style.transform = `translate(${x * 40}px,${y * 40}px)`; } else if (bak?.id === e.pointerId) { don((e.clientX - bak.x) * 1.3, (e.clientY - bak.y) * 1.3); bak.x = e.clientX; bak.y = e.clientY; } });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (e.pointerId === cub.id) { cub = { x: 0, y: 0, id: null }; $('cubuk').firstElementChild.style.transform = ''; } if (bak?.id === e.pointerId) bak = null; });
let fren = false; $('bbin').onclick = () => binIn(); $('bcagir').onclick = () => cagir(); $('bfren').addEventListener('pointerdown', () => { fren = true; zipla = true; }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $('bfren').addEventListener(t, () => { fren = false; });
addEventListener('contextmenu', (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
const kornaCal = () => { if (binik) { korna(); kornaTus = .4; } };
function binIn() {
  if (binik) { if (Math.abs(araba.v) > 4) return duyur('', 'Önce yavaşla', 1200); for (const s of [1, -1]) { const q = { x: araba.x + cos(araba.yon) * 1.75 * s, z: araba.z - sin(araba.yon) * 1.75 * s }; if (!sehir.doluMu(q.x, q.z)) { ben.x = q.x; ben.z = q.z; break; } } ben.yon = araba.yon; araba.v = 0; binik = false; }
  else if (hypot(araba.x - ben.x, araba.z - ben.z) < 5) { binik = true; ky = araba.yon; bakisSaat = 0; } else duyur('', telefon() ? 'Araban uzakta. "Araba çağır"a bas.' : 'Araban uzakta. C ile çağır.', 1800);
}
function cagir() { if (binik) return; const y = sehir.yolda(ben.x, ben.z, 40), en = sehir.dugumBul(ben.x, ben.z); let q; if (y) { let e = 1e9; const u = sehir.uzunluk(y.p); for (let s = 0; s <= u; s += 2) { const b = sehir.boyunca(y.p, s), d = hypot(b.x - ben.x, b.z - ben.z); if (d > 2.4 && d < e) { e = d; q = b; } } if (e > 4.4) q = null; }
  if (!q) for (const u of [3.6, 2.8]) for (let i = 0; i < 12 && !q; i++) { const a = ky + PI / 2 + i * PI / 6, x = ben.x + sin(a) * u, z = ben.z + cos(a) * u, dx = sin(ky), dz = cos(ky); if ([-2.2, -1, 0, 1, 2.2].every((k) => !sehir.doluMu(x + dx * k + dz * .9, z + dz * k - dx * .9) && !sehir.doluMu(x + dx * k - dz * .9, z + dz * k + dx * .9)) && sehir.karada(x, z)) q = { x, z, dx, dz }; }
  if (!q) { const p = sehir.dugum.get(en).p; q = { x: p[0], z: p[1], dx: 0, dz: 1 }; } Object.assign(araba, { x: q.x, z: q.z, yon: Math.atan2(q.dx, q.dz), v: 0, dir: 0 }); sehir.it(araba, 1); duyur('', 'Araban yanında', 1300); }

// ── Hareket ──
function yuru(dt) {
  let x = (tus.has('KeyD') || tus.has('ArrowRight') ? 1 : 0) - (tus.has('KeyA') || tus.has('ArrowLeft') ? 1 : 0) + cub.x, y = (tus.has('KeyW') || tus.has('ArrowUp') ? 1 : 0) - (tus.has('KeyS') || tus.has('ArrowDown') ? 1 : 0) - cub.y; const b = hypot(x, y); if (b > 1) { x /= b; y /= b; }
  const kos = tus.has('ShiftLeft') || tus.has('ShiftRight') || hypot(cub.x, cub.y) > .92, h = kos ? 6.4 : 2.3, tx = (sin(ky) * y - cos(ky) * x) * h, tz = (cos(ky) * y + sin(ky) * x) * h, k = 1 - Math.exp(-dt * (ben.zip ? 2 : 9)); ben.vx += (tx - ben.vx) * k; ben.vz += (tz - ben.vz) * k;
  if (zipla && !ben.zip) { ben.vy = 4.6; ben.zip = true; } if (ben.zip) { ben.vy -= 11 * dt; ben.y += ben.vy * dt; if (ben.y <= 0) { ben.y = 0; ben.zip = false; ben.vy = 0; } }
  const ex = ben.x, ez = ben.z; ben.x += ben.vx * dt; ben.z += ben.vz * dt; sehir.it(ben, .32); for (const t of trafik) aracIt(ben, t, .35); if (hypot(araba.x - ben.x, araba.z - ben.z) < 5) aracIt(ben, araba, .3); sinirla(ben);
  ben.hiz = dt ? min(8, hypot(ben.x - ex, ben.z - ez) / dt) : 0; if (b > .1) ben.yon += aci(Math.atan2(ben.vx, ben.vz) - ben.yon) * min(1, dt * 11); ben.faz += ben.hiz * dt * (ben.hiz > 3 ? 2.55 : 3.9);
}
function aracIt(q, t, r) { const dx = q.x - t.x, dz = q.z - t.z, s = sin(t.yon), c = cos(t.yon), a = dx * s + dz * c, b = dx * c - dz * s, L = (t.uz || 2.1) + r, W = .9 + r; if (Math.abs(a) >= L || Math.abs(b) >= W) return false; if (L - Math.abs(a) < W - Math.abs(b)) { const k = (a < 0 ? -L : L) - a; q.x += s * k; q.z += c * k; } else { const k = (b < 0 ? -W : W) - b; q.x += c * k; q.z -= s * k; } return true; }
const sinirla = (q) => { const [a, b, c, d] = sehir.v.alan; const x = sinir(q.x, a / 10 + 8, c / 10 - 8), z = sinir(q.z, b / 10 + 8, d / 10 + 200); const v = x !== q.x || z !== q.z; q.x = x; q.z = z; return v; };
function sur(dt) {
  const a = araba, gaz = (tus.has('KeyW') || tus.has('ArrowUp') ? 1 : 0) - (tus.has('KeyS') || tus.has('ArrowDown') ? 1 : 0) - (Math.abs(cub.y) > .12 ? cub.y : 0), d = (tus.has('KeyA') || tus.has('ArrowLeft') ? 1 : 0) - (tus.has('KeyD') || tus.has('ArrowRight') ? 1 : 0) - cub.x, el = tus.has('Space') || fren;
  if (el) a.v -= Math.sign(a.v) * min(Math.abs(a.v), 15 * dt); else if (gaz * a.v < -.1) a.v += gaz * 13 * dt; else a.v += gaz * (gaz > 0 ? 7.2 * (1 - max(0, a.v) / 34) : 4 * (1 + min(0, a.v) / 8)) * dt; a.v -= a.v * (.10 + Math.abs(a.v) * .004) * dt; if (!gaz && Math.abs(a.v) < .15) a.v = 0;
  a.dir += (d * .6 / (1 + Math.abs(a.v) * .085) - a.dir) * min(1, dt * 7); a.yon += a.v / 2.6 * Math.tan(a.dir) * dt; a.x += sin(a.yon) * a.v * dt; a.z += cos(a.yon) * a.v * dt;
  let vur = false; for (const s of [1.25, 0, -1.25]) { const q = { x: a.x + sin(a.yon) * s, z: a.z + cos(a.yon) * s }, x = q.x, z = q.z, n = sehir.it(q, .92); let c = n; for (const t of trafik) if (hypot(t.x - x, t.z - z) < 6 && aracIt(q, t, .7)) { c = true; t.dur = 2.5; } if (c) { const ox = q.x - x, oz = q.z - z, l = hypot(ox, oz); if (l > .0001) { a.x += ox; a.z += oz; a.yon += aci(Math.atan2(ox, oz) - a.yon + (s < 0 ? PI : 0)) * min(.05, l * .1) * (s ? 1 : 0); const kafa = Math.abs((ox * sin(a.yon) + oz * cos(a.yon)) / l); if (kafa * Math.abs(a.v) > 4) vur = true; a.v *= 1 - kafa * .72 - .02; } } }
  if (vur && sur.s < performance.now()) { sur.s = performance.now() + 400; ton(70, .25, .3, 0, 'square'); } if (sinirla(a)) { a.v *= .5; if (sinirla.s < performance.now()) { sinirla.s = performance.now() + 4000; duyur('', 'Haritanın sonu burası', 1500); } }
  Object.assign(ben, { x: a.x, z: a.z, y: 0, yon: a.yon, hiz: 0, vx: 0, vz: 0, zip: false, vy: 0 });
} sur.s = 0; sinirla.s = 0;

// ── Trafik ve yayalar (her oyuncunun kendi ekranında) ──
const R = Math.random, ARAC_RENK = ['#d8dadb', '#f4f4f2', '#1b1d20', '#5b6168', '#8b1a1e', '#1f3f73', '#a7abad', '#3b2e28', '#c9c3b4'];
function yeniKenar(t, uzak) { for (let i = 0; i < 40; i++) { const e = sehir.kenarlar[Math.floor(R() * sehir.kenarlar.length)], m = sehir.dugum.get(e.a).p, d = hypot(m[0] - ben.x, m[1] - ben.z); if (d < (t.arac ? (uzak ? 120 : 22) : (uzak ? 60 : 10)) || d > (t.arac ? 240 : 115) || e.l < 7 || (t.arac && e.y.tur === 'service')) continue; const c = sehir.dugum.get(e.a).c.find((q) => q.n === e.b && q.y === e.y); if (!c) continue; t.a = e.a; t.k = c; t.s = R() * e.l; return konum(t, true); } }
function konum(t, isinla) { const a = sehir.dugum.get(t.a).p, b = sehir.dugum.get(t.k.n).p, l = t.k.l, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, en = t.k.y.en, o = t.arac ? (t.k.y.tek ? (t.sr - .5) * en * .5 : en < 7.5 ? 1.1 : en * .24) : (en / 2 + 1.5) * t.yan; const x = a[0] + dx * t.s - dz * o, z = a[1] + dz * t.s + dx * o, y = Math.atan2(dx, dz); if (isinla) { t.x = x; t.z = z; t.yon = y; } t.hx = x; t.hz = z; t.hy = y; return true; }
function ilerle(t, dt) {
  if (!t.k || hypot(t.x - ben.x, t.z - ben.z) > (t.arac ? 270 : 135)) { if (!yeniKenar(t, !!t.k)) return; }
  let h = t.arac ? min(t.hizi, t.k.y.en > 9 ? 13 : 8) : t.hizi; if (t.dur > 0) { t.dur -= dt; h = 0; }
  if (t.arac) { const f = (q, m) => { const dx = q.x - t.x, dz = q.z - t.z, a = dx * sin(t.yon) + dz * cos(t.yon), b = Math.abs(dx * cos(t.yon) - dz * sin(t.yon)); return a > 0 && a < m && b < 1.7; }; for (const o of trafik) if (o !== t && Math.abs(aci(o.yon - t.yon)) < 1 && f(o, 8)) h = 0; if (f(ben, binik ? 9 : 6)) { h = 0; t.bek = (t.bek || 0) + dt; if (t.bek > 3) { t.bek = -4; if (ac) korna(.03); } } if (t.k.l - t.s < 9) h = min(h, 5.5); }
  t.v = (t.v || 0) + (h - (t.v || 0)) * min(1, dt * (h ? 1.4 : 5)); t.s += t.v * dt;
  if (t.s > t.k.l) { const c = sehir.dugum.get(t.k.n).c.filter((q) => (!t.arac || ((!q.y.tek || q.ileri) && q.y.tur !== 'service'))), g = c.filter((q) => q.n !== t.a), s = g.length ? g : []; if (!s.length) { t.k = null; return; } t.s -= t.k.l; t.a = t.k.n; t.k = s[Math.floor(R() * s.length)]; }
  konum(t); const k = min(1, dt * (t.arac ? 4.5 : 3)); if (hypot(t.hx - t.x, t.hz - t.z) > 14) { t.x = t.hx; t.z = t.hz; } t.x += (t.hx - t.x) * k; t.z += (t.hz - t.z) * k; t.yon += aci(t.hy - t.yon) * k; if (!t.arac) { sehir.it(t, .25); t.faz += t.v * dt * 3.9; }
}

// ── Görev: tantuni kuryesi ──
function hedefKur(x, z) { isin.position.set(x, 0, z); gorev.hx = x; gorev.hz = z; const r = sehir.rota(ben.x, ben.z, x, z), p = r.p; { // zaten üzerinde olduğun yolun başına geri gönderme
    let e = 9, k = 0, n; for (let i = 2; i < min(p.length, 6); i++) { const a = p[i - 1], b = p[i], dx = b[0] - a[0], dz = b[1] - a[1], u = sinir(((ben.x - a[0]) * dx + (ben.z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), q = [a[0] + dx * u, a[1] + dz * u], d = hypot(q[0] - ben.x, q[1] - ben.z); if (d < e) { e = d; k = i; n = q; } } if (k) p.splice(1, k - 1, n); } gorev.rota = p; gorev.uz = r.uz; rotaCiz(); }
function rotaCiz() { if (rotaAg) { sahne.remove(rotaAg); rotaAg.geometry.dispose(); } const y = new Yigin(); y.serit(gorev.rota, .4, 1); rotaAg = y.ag(rotaM); rotaAg.renderOrder = -27; rotaAg.frustumCulled = false; sahne.add(rotaAg); }
const rotaM = new T.MeshBasicMaterial({ color: '#2f8fff', depthTest: false, depthWrite: false });
function yeniGorev() { gorev = { asama: 'al' }; const a = [...sehir.ana]; let p; for (let i = 0; i < 300; i++) { p = sehir.dugum.get(a[Math.floor(R() * a.length)]).p; const d = hypot(p[0] - ben.x, p[1] - ben.z); if (d > 110 && d < 330 && Math.abs(p[0]) < 1200 && Math.abs(p[1]) < 900) break; } hedefKur(...p); $('gbaslik').textContent = 'Tantuniyi al'; }
function gorevIlerle(dt) {
  if (!gorev) return; const d = hypot(gorev.hx - ben.x, gorev.hz - ben.z); if (gorev.asama === 'gotur') { gorev.sure -= dt; if (gorev.sure <= 0) { duyur('Tantuni soğudu', 'Yeni sipariş geliyor'); ton(200, .5, .15, 0, 'sawtooth'); return yeniGorev(); } }
  gorevIlerle.t = (gorevIlerle.t || 0) + dt; if (gorevIlerle.t > 2.5) { gorevIlerle.t = 0; if (d > 25) hedefKur(gorev.hx, gorev.hz); }
  $('gdetay').textContent = gorev.asama === 'al' ? `${Math.round(d)} m uzakta` : `${Math.ceil(gorev.sure)} sn kaldı, ${Math.round(d)} m, ${gorev.odul} TL`;
  if (d < 5.5 && (!binik || Math.abs(araba.v) < 9)) {
    if (gorev.asama === 'al') { const ad = yerler.filter((y) => { const q = hypot(y.x - ben.x, y.z - ben.z); return q > 250 && q < 1300; }), y = ad[Math.floor(R() * ad.length)] || yerler[0], p = sehir.dugum.get(sehir.dugumBul(y.x, y.z)).p; gorev = { asama: 'gotur', ad: y.ad }; hedefKur(...p); gorev.sure = Math.round(gorev.uz / 8.5 + 28); gorev.odul = min(480, Math.round(gorev.uz * .16 / 5) * 5 + 40); $('gbaslik').textContent = `Götür: ${y.ad}`; duyur('Tantuni hazır', `${y.ad}, ${gorev.sure} saniyen var`); [523, 659].forEach((f, i) => ton(f, .15, .12, i * .1)); }
    else { para += gorev.odul; ws?.readyState === 1 && ws.send(JSON.stringify({ t: 'para', n: gorev.odul })); duyur(`+${gorev.odul} TL`, 'Sıcak sıcak yetişti'); [523, 659, 784, 1047].forEach((f, i) => ton(f, .2, .12, i * .1)); yeniGorev(); }
  }
}

// ── Küçük harita ──
let hc; const HO = .9; function haritaCiz() { const v = sehir.v; hc = document.createElement('canvas'); hc.width = 2700 * HO; hc.height = 2300 * HO; const x = hc.getContext('2d'); x.fillStyle = '#5fa8bd'; x.fillRect(0, 0, 9999, 9999); x.scale(HO, HO); x.translate(1350, 1050); const cz = (h, r) => { x.fillStyle = r; x.beginPath(); for (let i = 0; i < h.length; i += 2) x.lineTo(h[i] / 10, h[i + 1] / 10); x.fill(); }; for (const g of v.kara) cz(g[0], '#ece7dc'); for (const g of v.yesil) cz(g[0], '#a9cf90'); for (const b of v.bina) cz(b[4], b[2] === 'cami' ? '#7fa3b8' : '#cfc6b6'); x.lineCap = x.lineJoin = 'round'; for (const [k, r] of [[1.5, '#b3aa9b'], [0, '#fff']]) for (const y of sehir.yol) { if (!sehir.arac.has(y.tur)) continue; x.strokeStyle = r; x.lineWidth = y.en + k * 2; x.beginPath(); for (const p of y.p) x.lineTo(...p); x.stroke(); } }
function haritaKare() { const c = $('harita'), x = c.getContext('2d'), o = binik ? .9 : 1.25; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#5fa8bd'; x.fillRect(0, 0, 380, 380); x.translate(190, 190); x.rotate(ky + PI); x.scale(o, o); x.translate(-ben.x, -ben.z); x.drawImage(hc, -1350, -1050, 2700, 2300); if (gorev?.rota) { x.strokeStyle = '#1f7fff'; x.lineWidth = 6; x.lineJoin = 'round'; x.beginPath(); for (const p of gorev.rota) x.lineTo(...p); x.stroke(); }
  const nk = (a, b, r, s) => { x.fillStyle = r; x.strokeStyle = '#111'; x.lineWidth = 1.5; x.beginPath(); x.arc(a, b, s / o, 0, 7); x.fill(); x.stroke(); }; for (const y of yerler) nk(y.x, y.z, kesif.has(y.ad) ? '#3aa05a' : '#fff', 5); if (!binik) nk(araba.x, araba.z, '#ff8a2a', 7); for (const d of digerleri.values()) nk(d.x, d.z, '#e0427a', 8);
  if (gorev) { let dx = gorev.hx - ben.x, dz = gorev.hz - ben.z; const l = hypot(dx, dz), m = 172 / o; if (l > m) { dx *= m / l; dz *= m / l; } nk(ben.x + dx, ben.z + dz, '#ffc93c', 11); }
  x.setTransform(1, 0, 0, 1, 190, 190); x.rotate(ky + PI - ben.yon - PI); x.fillStyle = '#d81f2a'; x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -17); x.lineTo(11, 12); x.lineTo(0, 6); x.lineTo(-11, 12); x.closePath(); x.fill(); x.stroke(); }

// ── Bağlantı ──
function baglan(k) {
  const u = new URL('ws', location.href); u.protocol = u.protocol.replace('http', 'ws'); u.search = u.hash = ''; const w = ws = new WebSocket(u); let hata = ''; w.onopen = () => w.send(JSON.stringify({ t: 'katil', kod: k, ad: $('ad').value.trim() }));
  w.onmessage = (e) => { const m = JSON.parse(e.data);
    if (m.t === 'hata') hata = m.h; else if (m.t === 'hosgeldin') { benId = m.id; kod = m.kod; deneme = 0; ben.renk = kiyafet(rasgele(m.tohum)); history.replaceState(null, '', '?oda=' + kod); digerleri.clear(); $('adlar').textContent = ''; if (para) { w.send(JSON.stringify({ t: 'para', n: min(500, para) })); } if (!oyunda) basla(); }
    else if (m.t === 'liste') { liste = m.o; for (const p of liste) if (p.id !== benId && !digerleri.has(p.id)) { const et = document.createElement('span'); et.textContent = p.ad; $('adlar').append(et); digerleri.set(p.id, { ad: p.ad, renk: kiyafet(rasgele(p.tohum)), arac: ARAC_RENK[p.tohum % 9], et, x: 1e5, z: 0, y: 0, yon: 0, hiz: 0, faz: 0 }); if (oyunda && liste.length > 1) duyur('', `${p.ad} Mersin'e geldi`, 2200); } for (const [id, d] of digerleri) if (!liste.some((p) => p.id === id)) { d.et.remove(); digerleri.delete(id); } const o = $('kisiler'); o.textContent = ''; for (const p of [...liste].sort((a, b) => b.para - a.para)) { const l = document.createElement('li'), b = document.createElement('b'); b.textContent = p.para + ' TL'; l.append(p.ad, b); o.append(l); } }
    else if (m.t === 'd') for (const [id, x, y, z, yon, hiz, mod] of m.o) { const d = digerleri.get(id); if (!d) continue; if (mod & 2 && !(d.mod & 2)) korna(max(0, .08 - hypot(x - ben.x, z - ben.z) * .0008)); if (hypot(d.x - x, d.z - z) > 40) Object.assign(d, { x, y, z, yon }); Object.assign(d, { hx: x, hy: y, hz: z, hyon: yon, hiz, mod, var: true }); } };
  w.onclose = () => { if (w !== ws) return; if (!hata && oyunda && deneme < 8) { deneme++; setTimeout(() => baglan(kod), 1500 * deneme); return; } if (oyunda) { if (hata) { kod = ''; duyur('', 'Oda kapanmış. Yeni oda açılıyor.', 2500); setTimeout(() => baglan(''), 1500); } else duyur('', 'Bağlantı yok. Tek başına oynuyorsun.', 5000); return; } $('hata').textContent = hata || 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.'; $('basla').disabled = $('gir').disabled = false; if (hata && davet) { davet = ''; $('davet').hidden = true; $('kodla').hidden = false; $('basla').textContent = 'Gezmeye başla'; } };
}
let gonder = 0; function yolla(dt) { gonder += dt; if (gonder < .1 || ws?.readyState !== 1) return; gonder = 0; const r = (n) => Math.round(n * 100) / 100; ws.send(JSON.stringify({ t: 'd', d: [r(ben.x), r(ben.y), r(ben.z), r(aci(ben.yon)), r(binik ? araba.v : ben.hiz), (binik ? 1 : 0) | (kornaTus > 0 ? 2 : 0) | (ben.zip ? 4 : 0)] })); }

// ── Başlangıç ──
let davet = (new URLSearchParams(location.search).get('oda') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); if (davet) { $('davet').hidden = false; $('davet').textContent = `${davet} odasına davetlisin.`; $('kodla').hidden = true; }
try { $('ad').value = localStorage.mersinAd || ''; } catch {}
const katil = (k) => { if (!hazir) return; sesAc(); try { localStorage.mersinAd = $('ad').value.trim(); } catch {} $('hata').textContent = ''; $('basla').disabled = $('gir').disabled = true; baglan(k); };
$('form').onsubmit = (e) => { e.preventDefault(); katil(document.activeElement === $('kod') ? $('kod').value.trim() : davet); }; $('gir').onclick = () => { const k = $('kod').value.trim(); k.length === 4 ? katil(k) : ($('hata').textContent = 'Oda kodu 4 harf olmalı.'); };
$('davetet').onclick = async () => { const u = location.origin + location.pathname + '?oda=' + kod; $('davetet').blur(); try { if (navigator.share && telefon()) await navigator.share({ title: 'Mersin Sokakları', text: 'Mersin\'de geziyorum, gel!', url: u }); else { await navigator.clipboard.writeText(u); duyur('Link kopyalandı', `Arkadaşına gönder. Oda kodu: ${kod}`); } } catch (e) { if (e.name !== 'AbortError') prompt('Bu linki arkadaşına gönder:', u); } };
function basla() { oyunda = true; $('giris').hidden = true; $('oyun').hidden = false; const u = sehir.bina.find((b) => b.ad === 'Ulu Camii') || sehir.bina[0], p = sehir.dugum.get(sehir.dugumBul(u.x, u.z)).p; ben.x = p[0] + (benId % 4) * 1.4; ben.z = p[1] + 1; sehir.it(ben, .4); ky = Math.atan2(u.x - ben.x, u.z - ben.z); ben.yon = ky; cagir(); trafik.forEach((t) => { t.k = null; }); yayalar.forEach((t) => { t.k = null; }); yeniGorev(); duyur('Mersin\'e hoş geldin', 'Mavi çizgiyi takip et, tantuniyi yetiştir', 4500); }
async function yukle() {
  const v = await (await fetch('harita.json')).json(); await document.fonts.load('700 36px Levha').catch(() => {}); sehir = new Sehir(sahne, v); sehir.az = telefon() ? .5 : 1; await sehir.kur((n) => { $('basla').textContent = `Şehir kuruluyor %${Math.round(n * 100)}`; });
  suruler = { sedan: new AracSurusu(sahne, 'sedan', 110), hatch: new AracSurusu(sahne, 'hatch', 110), dolmus: new AracSurusu(sahne, 'dolmus', 24) }; insanlar = new Kalabalik(sahne, 46);
  const son = (a) => a.slice(1).reduce((t, b) => t || sehir.bina.find((q) => q.ad === b), null); for (const l of [['Metropol Gökdeleni', 'Gökdelen'], ['Ulu Cami', 'Ulu Camii'], ['Eski Cami', 'Eski Camii'], ['Mersin Garı', 'Mersin Gar'], ['Latin Katolik Kilisesi', 'Latin İtalyan Katolik Kilisesi'], ['Ortodoks Kilisesi', 'Aziz Mihail ve Cebrail Ortodoks Kilisesi'], ['Atatürk Evi', 'Mersin Atatürk Evi'], ['Taş Bina', 'Taş Bina'], ['Ulu Çarşı', 'Ulu Çarşı'], ['Kongre ve Sergi Sarayı', 'Mersin Kongre ve Sergi Sarayı'], ['Büyükşehir Belediyesi', 'Mersin Büyükşehir Belediyesi'], ['Balıkçı Barınağı', 'Çamlıbel Balıkçı Barınağı'], ['Opera ve Bale', 'Mersin Devlet Opera ve Balesi Müdürlüğü'], ['Halk Kütüphanesi', 'Mersin İl Halk Kütüphanesi Binası']]) { const b = son(l); if (b) yerler.push({ ad: l[0], x: b.x, z: b.z, b }); } for (const y of v.yer) if (!yerler.some((q) => q.ad === y[0]) && !/Kışla/.test(y[0])) yerler.push({ ad: y[0], x: y[2] / 10, z: y[3] / 10 });
  // Park etmiş arabalar
  const r = rasgele(99); for (const y of sehir.yol) if (y.tur === 'residential' || y.tur === 'tertiary') { const u = sehir.uzunluk(y.p); for (let s = 14; s < u - 14; s += 6.4) { if (r() > .36) continue; const q = sehir.boyunca(y.p, s), o = -(y.en / 2 - .55), x = q.x - q.dz * o, z = q.z + q.dx * o; if (Math.abs(x) > 1320 || Math.abs(z) > 990 || sehir.doluMu(x, z)) continue; const yon = Math.atan2(q.dx, q.dz), d = (a, b) => [x + sin(yon) * a + cos(yon) * b, z + cos(yon) * a - sin(yon) * b]; park.push({ x, z, yon, tip: r() < .55 ? 'sedan' : 'hatch', renk: ARAC_RENK[Math.floor(r() * 9)] }); sehir.engel({ p: [d(2.1, .85), d(2.1, -.85), d(-2.1, -.85), d(-2.1, .85)], h: 1.3 }); } }
  for (let i = 0; i < (telefon() ? 20 : 34); i++) { const k = R(); trafik.push({ arac: 1, tip: k < .16 ? 'dolmus' : k < .58 ? 'sedan' : 'hatch', renk: k < .16 ? '#e9ecec' : k < .28 ? '#f2b705' : ARAC_RENK[Math.floor(R() * 9)], uz: k < .16 ? 2.75 : 2.1, sr: R(), hizi: 8 + R() * 5, x: 1e5, z: 0, yon: 0 }); } for (let i = 0; i < (telefon() ? 16 : 34); i++) yayalar.push({ yan: R() < .5 ? -1 : 1, hizi: 1 + R() * .6, x: 1e5, z: 0, y: 0, yon: 0, faz: R() * 6, renk: kiyafet(R), boy: .93 + R() * .12 });
  plaka1 = [plakaliTabela('33 MRS 33'), plakaliTabela('33 MRS 33')]; sahne.add(...plaka1); isin = new T.Mesh(new T.CylinderGeometry(3.4, 3.4, 46, 28, 1, true).translate(0, 23, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: 'varying float y; void main(){ y=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float y; void main(){ gl_FragColor=vec4(1.,.72,.12,pow(1.-y,2.4)*.62); }' })); sahne.add(isin); haritaCiz();
  const g = sehir.bina.find((b) => b.ad === 'Gökdelen'); ben.x = g?.x || 0; ben.z = g?.z || 0; vakitKur(1); hazir = true; $('basla').disabled = $('gir').disabled = false; $('basla').textContent = davet ? 'Odaya katıl' : 'Gezmeye başla';
}

// ── Döngü ──
let son = performance.now(), kare = 0, yavas = 0, kesS = 0; const kv = new T.Vector3(), hedef = new T.Vector3(), kpos = new T.Vector3();
function dongu(s) {
  requestAnimationFrame(dongu); const hamdt = (s - son) / 1000, dt = min(.12, hamdt); son = s; if (!hazir) return; const t = s / 1000; kare++;
  if (oyunda) { for (let n = Math.ceil(dt / .034), i = 0; i < n; i++) { if (binik) sur(dt / n); else yuru(dt / n); } zipla = false; kornaTus = max(0, kornaTus - dt); gorevIlerle(dt); yolla(dt); }
  for (const a of trafik) ilerle(a, dt); for (const a of yayalar) ilerle(a, dt);
  if (kare % 20 === 1) { parkYakin = park.map((p) => [hypot(p.x - ben.x, p.z - ben.z), p]).filter((a) => a[0] < 230).sort((a, b) => a[0] - b[0]).slice(0, 120).map((a) => a[1]); }
  for (const k in suruler) suruler[k].basla(); insanlar.basla(); if (oyunda) suruler.hatch.ekle(araba.x, araba.z, araba.yon, '#c8481c'); for (const a of trafik) if (a.k) suruler[a.tip].ekle(a.x, a.z, a.yon, a.renk);
  if (oyunda && !binik) insanlar.ekle(ben);
  for (const d of digerleri.values()) { if (!d.var) { d.et.style.display = 'none'; continue; } const k = min(1, dt * 9); d.x += (d.hx - d.x) * k; d.y += (d.hy - d.y) * k; d.z += (d.hz - d.z) * k; d.yon += aci(d.hyon - d.yon) * k; d.zip = !!(d.mod & 4); if (d.mod & 1) suruler.hatch.ekle(d.x, d.z, d.yon, d.arac); else { d.faz += Math.abs(d.hiz) * dt * (d.hiz > 3 ? 2.55 : 3.9); insanlar.ekle(d); } }
  for (const p of parkYakin) suruler[p.tip].ekle(p.x, p.z, p.yon, p.renk); for (const a of yayalar) if (a.k && ((a.x - ben.x) * sin(ky) + (a.z - ben.z) * cos(ky) > -14)) { a.hiz = a.v; insanlar.ekle(a); } for (const k in suruler) suruler[k].bitir(); insanlar.bitir();
  plaka1.forEach((p, i) => { p.visible = oyunda; const u = i ? -2.045 : 2.09; p.position.set(araba.x + sin(araba.yon) * u, i ? .68 : .44, araba.z + cos(araba.yon) * u); p.rotation.y = araba.yon + (i ? PI : 0); });
  // Kamera
  if (!oyunda) { const a = t * .035; kpos.set(ben.x + sin(a) * 330, 120, ben.z + cos(a) * 330); kam.position.copy(kpos); kam.lookAt(ben.x, 45, ben.z); const k = innerWidth > 760 ? 215 : 0; kam.setViewOffset(innerWidth, innerHeight, -k, 0, innerWidth, innerHeight); }
  else {
    if (kam.view) kam.clearViewOffset(); bakisSaat = max(0, bakisSaat - dt); if (binik && !bakisSaat && Math.abs(araba.v) > 1) { ky += aci(araba.yon - ky) * min(1, dt * 3); kp += (.2 - kp) * min(1, dt * 2); }
    const u0 = (binik ? 6.6 + Math.abs(araba.v) * .05 : 3.5) * (kam.aspect < 1 ? 1.3 : 1), yy = binik ? 1.5 : 1.62 + ben.y; hedef.set(ben.x - (binik ? 0 : cos(ky) * .38), yy, ben.z + (binik ? 0 : sin(ky) * .38)); const cp = cos(kp), dx = -sin(ky) * cp, dz = -cos(ky) * cp, dy = sin(kp); let u = .5; for (; u < u0; u += .22) if (sehir.doluMu(hedef.x + dx * (u + .3), hedef.z + dz * (u + .3), hedef.y + dy * u)) break; dongu.u = u < (dongu.u ?? u) ? u : dongu.u + (u - (dongu.u ?? u)) * min(1, dt * 5); u = dongu.u ?? u; dongu.u = u; kam.position.set(hedef.x + dx * u, max(.25, hedef.y + dy * u), hedef.z + dz * u); kam.lookAt(hedef); const f = 58 + (binik ? min(14, Math.abs(araba.v) * .55) : 0); if (Math.abs(kam.fov - f) > .1) { kam.fov = f; kam.updateProjectionMatrix(); }
    farlar.visible = geceMi > .3 && binik; if (binik) { farlar.position.set(ben.x + sin(ben.yon) * 2.1, .8, ben.z + cos(ben.yon) * 2.1); farlar.target.position.set(ben.x + sin(ben.yon) * 16, 0, ben.z + cos(ben.yon) * 16); }
    for (const d of digerleri.values()) { kv.set(d.x, d.y + (d.mod & 1 ? 2.1 : 2.05), d.z); const m = kv.distanceTo(kam.position); kv.project(kam); const g = d.var && kv.z < 1 && m < 400; d.et.style.display = g ? '' : 'none'; if (g) { d.et.style.transform = `translate(${(kv.x + 1) / 2 * innerWidth}px,${(1 - kv.y) / 2 * innerHeight}px) translate(-50%,-100%)`; d.et.style.opacity = m > 200 ? .6 : 1; } }
  }
  const g = gokM.uniforms.g.value; { const mk = 124 / gunes.shadow.mapSize.x, x = Math.round((ben.x + (oyunda ? sin(ky) * 26 : 0)) / 4) * 4, z = Math.round((ben.z + (oyunda ? cos(ky) * 26 : 0)) / 4) * 4; gunes.target.position.set(x, 0, z); gunes.position.set(x + g.x * 210, g.y * 210, z + g.z * 210); }
  gokM.uniforms.t.value = t; sehir.guncelle(oyunda ? kam.position.x : ben.x, oyunda ? kam.position.z : ben.z, t); isin.visible = oyunda && !!gorev;
  if (kare % 2 || !oyunda) cizer.shadowMap.needsUpdate = true;
  cizer.render(sahne, kam);
  if (oyunda) {
    if (kare % 3 === 0) haritaKare(); if (kare % 12 === 0) arayuz();
    if (ac && motor) { const v = Math.abs(araba.v), dv = 26 + (v % 9) * 7 + v * 1.6, n = ac.currentTime; for (const m of motor) { m.o.frequency.setTargetAtTime(dv * m.k * 1.6, n, .08); m.l.frequency.setTargetAtTime(280 + v * 42, n, .1); m.g.gain.setTargetAtTime(binik ? m.v * (.7 + v * .02) : 0, n, .1); } sesAc.lastik.gain.setTargetAtTime(binik ? min(.22, v * .009) : 0, n, .1); }
  }
  // Cihaz zorlanıyorsa çözünürlüğü düşür
  if (hamdt < .5) { yavas = yavas * .97 + hamdt * .03; if (kare > 90 && kare % 45 === 0 && !document.hidden) { if (yavas > .026 && oran > .5) { if (s - artti < 6000) oranTavan = oran * .93; oran = max(.5, oran * (yavas > .045 ? .75 : .88)); boyut(); } else if (yavas < .0178 && oran < oranTavan) { oran = min(oran * 1.08, oranTavan); artti = s; boyut(); } } }
}
function arayuz() {
  sehir.yolda(ben.x, ben.z); const y = sehir.enYakinYol; const sa = y?.ad || 'Ara sokak'; if (y?.ad || !$('sokak').textContent) { arayuz.b = 0; $('sokak').textContent = sa; } else if (++arayuz.b > 8) $('sokak').textContent = sa; $('semt').textContent = 'Mersin'; $('hiz').hidden = !binik; $('hiz').firstElementChild.textContent = Math.round(Math.abs(araba.v) * 3.6);
  const yak = !binik && hypot(araba.x - ben.x, araba.z - ben.z) < 5; $('bbin').textContent = binik ? 'İn' : 'Bin'; $('bbin').hidden = !binik && !yak; $('bfren').textContent = binik ? 'Fren' : 'Zıpla'; $('bcagir').hidden = binik || yak;
  const ip = binik ? '<kbd>W A S D</kbd> sür  <kbd>Boşluk</kbd> fren  <kbd>H</kbd> korna  <kbd>F</kbd> in' : yak ? '<kbd>F</kbd> arabaya bin' : '<kbd>W A S D</kbd> yürü  <kbd>Shift</kbd> koş  <kbd>C</kbd> araba çağır'; if (arayuz.ip !== ip) $('ipucu').innerHTML = arayuz.ip = ip;
  for (const q of yerler) if (!kesif.has(q.ad) && (q.b ? hypot(q.x - ben.x, q.z - ben.z) < 90 && sehir.kenar(q.b.p, ben.x, ben.z) < 20 : hypot(q.x - ben.x, q.z - ben.z) < 35)) { kesif.add(q.ad); if (kesif.size > 1 || t0 > 0) { duyur(q.ad, `Keşfettin: ${kesif.size}/${yerler.length}`, 2600); ton(880, .3, .08); } } t0++; $('kesif').textContent = `Keşfedilen yer: ${kesif.size}/${yerler.length}`;
} let t0 = -20; arayuz.b = 0;
dongu.u = 2;
if (location.hostname === 'localhost') window.__oyun = { ben, araba, trafik, yayalar, sahne, digerleri, get gorev() { return gorev; }, get sehir() { return sehir; }, cizer, vakitKur, yerler, isinla(x, z, a = 0, p = .15) { binik = false; ben.x = x; ben.z = z; ky = a; kp = p; ben.yon = a; }, bilgi: () => ({ ms: yavas * 1000, oran, ...cizer.info.render, geo: cizer.info.memory.geometries }) };
yukle().catch((e) => { console.error(e); $('basla').textContent = 'Şehir yüklenemedi'; $('hata').textContent = 'Sayfayı yenileyip tekrar dene.'; }); requestAnimationFrame(dongu);
