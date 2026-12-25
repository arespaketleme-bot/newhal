// Fon: bu oyun icin yazilmis agir ney ezgisi, altinda sicak dem sesi. Tarayicida uretilir, hazir kayit yok.
// Nota: [yarim ses uzakligi (karar = re), vurus]; null = nefes. Her bolum 8 olcu, olcu 4 vurus.
const A = [[7, 3], [8, .5], [7, .5], [5, 1.5], [3, .5], [5, 2], [5, 1], [7, 1], [5, 1], [2, 1], [3, 3], [null, 1], [7, 1.5], [10, .5], [12, 2], [10, 1], [7, 1], [5, 2], [8, 1.5], [7, .5], [5, 1], [3, 1], [2, 1], [0, 2.5], [null, .5]];
const B = [[12, 3], [14, .5], [12, .5], [10, 2], [7, 2], [8, 1], [12, 1], [15, 1.5], [14, .5], [12, 3], [null, 1], [15, 1], [14, 1], [12, 1], [10, 1], [10, 1.5], [8, .5], [7, 2], [5, 1], [7, .5], [5, .5], [2, 2], [0, 3], [null, 1]];
const Dm = [0, 3, 7], Do = [-2, 2, 5], Fa = [3, 7, 10], Gm = [5, 8, 12], Sb = [-4, 0, 3], Am = [-5, -2, 2];
const UA = [Dm, Dm, Do, Fa, Dm, Do, Gm, Dm], UYUM = [...UA, Dm, Fa, Sb, Dm, Sb, Fa, Am, Dm, ...UA], VURUS = .94, OLCU = VURUS * 4, RE = 293.66, HIZ = 24000;
const { PI, sin, exp, min, max, floor, random } = Math, hz = y => RE * 2 ** (y / 12), rms = d => { let q = 0; for (let i = 0; i < d.length; i += 7) q += d[i] * d[i]; return max(.001, Math.sqrt(q * 7 / d.length)); };
async function neyUret() {
  const nota = [...A, ...B, ...A], x = new Float32Array(floor((OLCU * UYUM.length + 1) * HIZ)); let t = 0, faz = 0, gen = 0, f = 0, u = 0, w = 0, k = 0, say = 0;
  for (const [y, s] of nota) { const m = floor(s * VURUS * HIZ), b = floor(t * HIZ), hf = y === null ? f : hz(y), suslu = y !== null && s >= 1.5; if (!f) f = hf;
    for (let i = 0; i < m && b + i < x.length; i++) { const z = i / HIZ, kal = m / HIZ - z, he = suslu && z > .05 && z < .13 ? hf * 1.1225 : hf; f += (he - f) * min(1, (z < .2 ? 34 : 60) / HIZ); const h = y === null ? 0 : (.62 + .38 * min(1, z / .7)) * (s >= 2 ? min(1, .55 + kal * .6) : 1); gen += (h - gen) * min(1, (h > gen ? 9 : 5) / HIZ);
      const vb = min(1, max(0, z - .45) * 1.4), sl = 2 * PI * 4.6 * (t + z), g = gen * (1 + .1 * vb * sin(sl + 1)); faz += 2 * PI * f * (1 + .006 * vb * sin(sl)) / HIZ; u += ((random() * 2 - 1) - u) * .3; w += (u - w) * .1; const q = sin(faz) + (.2 + .16 * g) * sin(faz * 2 + .4) + .13 * g * sin(faz * 3 + 1) + .03 * sin(faz * 4) + (u - w) * (.16 + .3 * exp(-z * 10)); k += (q - k) * .62; x[b + i] = g * k; }
    t += s * VURUS; if (++say % 3 === 0) await new Promise(r => setTimeout(r)); } // uzun hesap oyunu dondurmasin
  return x;
}
export async function fonYukle() {
  const ney = await neyUret();
  const sure = OLCU * UYUM.length + 5, Ofis = window.OfflineAudioContext || window.webkitOfflineAudioContext, c = new Ofis(2, Math.ceil(sure * HIZ), HIZ), cik = c.createGain(); cik.connect(c.destination);
  const yan = c.createConvolver(), yl = floor(HIZ * 4), yb = c.createBuffer(2, yl, HIZ); for (let k = 0; k < 2; k++) { const d = yb.getChannelData(k); let u = 0; for (let i = 0; i < yl; i++) { const t = i / HIZ; u += (random() * 2 - 1 - u) * max(.08, .42 - .1 * t); d[i] = u * exp(-1.5 * t) * min(1, t / .03); } } yan.buffer = yb; yan.connect(cik);
  const yol = (s, kuru, yas) => { const a = c.createGain(), y = c.createGain(); a.gain.value = kuru; y.gain.value = yas; s.connect(a).connect(cik); s.connect(y).connect(yan); };
  { const b = c.createBuffer(1, ney.length, HIZ), s = c.createBufferSource(), v = .085 / rms(ney); b.copyToChannel(ney, 0); s.buffer = b; yol(s, v * .7, v * .35); s.start(.3); }
  const dem = c.createBiquadFilter(), dal = c.createPeriodicWave(new Float32Array(8), Float32Array.from([0, 1, .42, .26, .13, .1, .05, .04])); dem.type = 'lowpass'; dem.frequency.value = 800; yol(dem, .5, .15); // neyin altinda sicak dem
  UYUM.forEach((a, j) => { const t = .3 + j * OLCU; for (const [y, s] of [[a[0] - 24, .1], [a[0] - 12, .06], [a[1] - 12, .04], [a[2] - 12, .045]]) for (const cs of [-5, 5]) { const o = c.createOscillator(), g = c.createGain(); o.setPeriodicWave(dal); o.frequency.value = hz(y); o.detune.value = cs; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(s, t + 1.5); g.gain.setValueAtTime(s, t + OLCU - .5); g.gain.linearRampToValueAtTime(0, t + OLCU + 1.4); o.connect(g).connect(dem); o.start(t); o.stop(t + OLCU + 1.5); } });
  const r = await c.startRendering(); r.kazanc = .6; return r;
}
