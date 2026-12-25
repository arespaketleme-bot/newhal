// Fon ezgisi: hicaz dizisinde, bu oyun için yazılmış ağır bir keman ezgisi. Hazır kayıt yok, tarayıcıda üretilir.
// Her nota [yarım ses uzaklığı (karar = re), vuruş]; null = nefes.
const EZGI = [
  [7, 3], [8, 1], [7, 2], [5, 1], [4, 1], [5, 3], [4, 1], [1, 2], [0, 2], [null, 2],
  [0, 1], [1, 1], [4, 2], [5, 1], [7, 3], [8, 1], [7, 1], [5, 1], [4, 3], [null, 1],
  [5, 1], [7, 1], [10, 2], [12, 4], [10, 1], [8, 1], [7, 3], [null, 1],
  [12, 2], [13, 1], [12, 1], [10, 2], [8, 1], [7, 1], [8, 1], [7, 1], [5, 2], [4, 3], [null, 1],
  [7, 2], [5, 1], [4, 1], [5, 1], [4, 1], [1, 2], [4, 1], [1, 1], [0, 5], [null, 3]];
const VURUS = 1.02, KARAR = 293.66;
export async function kemanUret(hiz) {
  const sure = EZGI.reduce((a, n) => a + n[1], 0) * VURUS + 3, Ofis = window.OfflineAudioContext || window.webkitOfflineAudioContext, c = new Ofis(2, Math.ceil(sure * hiz), hiz);
  const cik = c.createGain(), kuru = c.createGain(), yas = c.createGain(), yan = c.createConvolver(), n = Math.floor(hiz * 3), b = c.createBuffer(2, n, hiz);
  for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let u = 0; for (let i = 0; i < n; i++) { const t = i / hiz; u += (Math.random() * 2 - 1 - u) * (.55 - .13 * t); d[i] = u * Math.exp(-2.1 * t) * Math.min(1, t / .02); } }
  yan.buffer = b; kuru.gain.value = .6; yas.gain.value = .75; cik.connect(kuru).connect(c.destination); cik.connect(yan).connect(yas).connect(c.destination);
  // keman gövdesinin tınısı
  const govde = c.createGain(); let son = govde; for (const [t, f, q, g] of [['highpass', 190, .7, 0], ['peaking', 285, 2.2, 5], ['peaking', 470, 2, 5], ['peaking', 850, 1.6, -5], ['peaking', 1250, 1.8, 3], ['peaking', 2700, 1.3, 5], ['lowpass', 5200, .6, 0]]) { const y = c.createBiquadFilter(); y.type = t; y.frequency.value = f; y.Q.value = q; y.gain.value = g; son.connect(y); son = y; } son.connect(cik);
  const re = new Float32Array(32), im = new Float32Array(32); for (let h = 1; h < 32; h++) im[h] = (1 / Math.pow(h, 1.12)) * (h % 2 ? 1 : .86) * (h === 1 ? .8 : 1); const dalga = c.createPeriodicWave(re, im);
  const ses = (kat, seviye, sapma, pan, gec) => {
    const o = c.createOscillator(), g = c.createGain(), v = c.createOscillator(), vg = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(), l = c.createBiquadFilter(); if (p.pan) p.pan.value = pan;
    o.setPeriodicWave(dalga); o.detune.value = sapma; v.frequency.value = 5.1 + Math.random() * .5; vg.gain.value = 0; v.connect(vg).connect(o.detune); l.type = 'lowpass'; l.frequency.value = 1500; o.connect(l).connect(g).connect(p).connect(govde); g.gain.value = 0;
    let t = .4 + gec, once = false; for (const [y, u] of EZGI) { const s = u * VURUS; if (y === null) { g.gain.setTargetAtTime(0, t - .12, .16); vg.gain.setTargetAtTime(0, t, .1); once = false; t += s; continue; }
      const f = KARAR * kat * Math.pow(2, y / 12); if (once) o.frequency.setTargetAtTime(f, t - .04, .035); else o.frequency.setValueAtTime(f, t - .05); // kayarak geçiş
      g.gain.setTargetAtTime(seviye * .62, t - .05, once ? .05 : .13); g.gain.setTargetAtTime(seviye, t + .12, s * .28); g.gain.setTargetAtTime(seviye * .7, t + s * .7, s * .2);
      l.frequency.setTargetAtTime(1500, t - .05, .08); l.frequency.setTargetAtTime(3600, t + .12, s * .3); vg.gain.setTargetAtTime(3, t, .04); if (s > 1.2) vg.gain.setTargetAtTime(17, t + .35, .3); once = true; t += s; }
    o.start(); v.start(); };
  ses(1, .17, 0, -.1, 0); ses(1, .07, 6, .35, .025); ses(1, .06, -7, -.45, .04); ses(.5, .05, 3, .2, .03);
  // alttan dem sesi: karar ve beşlisi
  for (const [f, s, pa] of [[KARAR / 4, .05, 0], [KARAR / 2, .035, -.3], [KARAR * .749, .018, .3]]) { const o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(), w = c.createOscillator(), wg = c.createGain(); o.setPeriodicWave(dalga); o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = 700; w.frequency.value = .11 + Math.random() * .05; wg.gain.value = s * .35; w.connect(wg).connect(g.gain); g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(s, 4); g.gain.setValueAtTime(s, sure - 7); g.gain.linearRampToValueAtTime(0, sure - 2.5); wg.gain.setValueAtTime(s * .35, sure - 7); wg.gain.linearRampToValueAtTime(0, sure - 2.5); wg.gain.setValueAtTime(0, 0); wg.gain.linearRampToValueAtTime(s * .35, 4); o.connect(l).connect(g).connect(cik); o.start(); w.start(); }
  const r = await c.startRendering(); let q = 0; const d = r.getChannelData(0); for (let i = 0; i < d.length; i += 7) q += d[i] * d[i]; r.kazanc = .06 / Math.max(.001, Math.sqrt(q * 7 / d.length)); return r;
}
