// Klibi sunucuda üretir: ayrı, düşük öncelikli bir süreçte çalışır ki site yavaşlamasın. music-klip-isler.js başlatır.
// İş bilgisi mesajla gelir: { ses, kapak, cikti, yazilar, ad, alt, hareketli }. Kareler çizilip ffmpeg'e akıtılır.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ffmpeg = require('ffmpeg-static');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');

const EN = 720, BOY = 1280, SURE = 30, SAHNE = 5, FPS = 24, HZ = 22050, FFT = 128;
// Sunucuda hazır yazı tipi olmayabilir; Türkçe harfler "ext" dosyalarında
const tip = (d) => path.join(path.dirname(require.resolve('@fontsource/inter/package.json')), 'files', d);
for (const k of [500, 800]) { GlobalFonts.registerFromPath(tip(`inter-latin-${k}-normal.woff2`), `Klip${k}`); GlobalFonts.registerFromPath(tip(`inter-latin-ext-${k}-normal.woff2`), `KlipEk${k}`); }
const font = (kalin, p) => `${kalin} ${p}px Klip${kalin}, KlipEk${kalin}`;
const sade = (s) => String(s || '').normalize('NFC').replace(/[^\p{L}\p{N}\p{P}\p{Sc}+=<>|~ ]/gu, ' ').replace(/\s+/g, ' ').trim(); // emoji yazı tipinde yok
const bekle = (ms) => new Promise((ok) => setTimeout(ok, ms));

function cikti(argumanlar) {
  return new Promise((ok, red) => {
    const p = spawn(ffmpeg, argumanlar, { stdio: ['ignore', 'pipe', 'ignore'] }), parcalar = [];
    p.stdout.on('data', (b) => parcalar.push(b)); p.on('error', red);
    p.on('close', (k) => (k === 0 ? ok(Buffer.concat(parcalar)) : red(new Error('Şarkı dosyası okunamadı'))));
  });
}

function hareketliYer(pcm) {
  const n = Math.floor(pcm.length / HZ), enerji = [];
  for (let s = 0; s < n; s++) { let t = 0; for (let i = s * HZ; i < (s + 1) * HZ; i += 25) t += pcm[i] * pcm[i]; enerji.push(t); }
  let bas = 0, eniyi = -1;
  for (let b = 0; b + SURE <= n; b++) { let t = 0; for (let i = b; i < b + SURE; i++) t += enerji[i]; if (t > eniyi) { eniyi = t; bas = b; } }
  return bas;
}

// Müziğin o andaki ses seviyeleri (0-255), kalından inceye 64 bant
function olcer(pcm, bas) {
  const pencere = Array.from({ length: FFT }, (_, i) => 0.42 - 0.5 * Math.cos(2 * Math.PI * i / FFT) + 0.08 * Math.cos(4 * Math.PI * i / FFT));
  const cos = Array.from({ length: FFT }, (_, i) => Math.cos(2 * Math.PI * i / FFT)), sin = cos.map((_, i) => Math.sin(2 * Math.PI * i / FFT));
  const yumusak = new Float64Array(FFT / 2), sonuc = new Uint8Array(FFT / 2);
  return (t) => {
    const o = Math.floor((bas + t) * HZ);
    for (let k = 0; k < FFT / 2; k++) {
      let a = 0, b = 0;
      for (let i = 0; i < FFT; i++) { const x = (pcm[o + i] || 0) / 32768 * pencere[i], j = (k * i) % FFT; a += x * cos[j]; b += x * sin[j]; }
      yumusak[k] = 0.7 * yumusak[k] + 0.3 * Math.hypot(a, b) / FFT;
      sonuc[k] = Math.max(0, Math.min(255, (20 * Math.log10(yumusak[k] + 1e-9) + 100) / 70 * 255));
    }
    return sonuc;
  };
}

function satirla(c, yazi, en) {
  const satirlar = []; let s = '';
  for (const k of yazi.split(/\s+/)) { const d = s ? s + ' ' + k : k; if (s && c.measureText(d).width > en) { satirlar.push(s); s = k; } else s = d; }
  return s ? [...satirlar, s] : satirlar;
}

// Her karede değişmeyen ağır parçalar baştan bir kez çizilir
function cizici(tuval, resim, yazilar, ad, alt) {
  const c = tuval.getContext('2d');
  const katman = (w, h, f) => { const t = createCanvas(w, h), x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; f(x); return t; };
  const kucuk = katman(18, 32, (k) => {
    if (resim) k.drawImage(resim, resim.width * 0.22, 0, resim.width * 0.56, resim.height, 0, 0, 18, 32);
    else { const g = k.createLinearGradient(0, 0, 18, 32); g.addColorStop(0, '#ff3d8b'); g.addColorStop(1, '#3a1fa8'); k.fillStyle = g; k.fillRect(0, 0, 18, 32); }
  });
  const golge = (x, w, h, orta) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(8,5,16,.45)'); g.addColorStop(0.4, `rgba(8,5,16,${orta})`); g.addColorStop(1, 'rgba(8,5,16,.9)'); x.fillStyle = g; x.fillRect(0, 0, w, h); };
  const arka = katman(360, 640, (x) => { x.drawImage(kucuk, 0, 0, 360, 640); golge(x, 360, 640, 0.35); });
  const perde = katman(EN, BOY, (x) => golge(x, EN, BOY, 0.1));
  const o0 = resim && Math.max(EN / resim.width, BOY / resim.height) * 1.2;
  const buyuk = resim && katman(Math.ceil(resim.width * o0), Math.ceil(resim.height * o0), (x) => x.drawImage(resim, 0, 0, resim.width * o0, resim.height * o0));
  const K = 440, KK = 640; // kapak kartı ve çevresindeki ışık
  const kart = resim && katman(K, K, (x) => { x.beginPath(); x.roundRect(0, 0, K, K, 36); x.clip(); const o = Math.max(K / resim.width, K / resim.height); x.drawImage(resim, (K - resim.width * o) / 2, (K - resim.height * o) / 2, resim.width * o, resim.height * o); });
  const isik = katman(KK, KK, (x) => { x.shadowColor = 'rgba(255,61,139,.9)'; x.shadowBlur = 80; x.fillStyle = '#181425'; x.beginPath(); x.roundRect((KK - K) / 2, (KK - K) / 2, K, K, 36); x.fill(); });
  const YH = 400;
  const yaziKatmani = yazilar.map((yazi, no) => yazi && katman(EN, YH, (x) => {
    let punto = no === 0 || no === 5 ? 80 : 70, satirlar;
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    for (;; punto -= 6) { x.font = font(800, punto); satirlar = satirla(x, yazi, EN - 110); if (punto <= 34 || (satirlar.length <= 3 && satirlar.every((s) => x.measureText(s).width <= EN - 80))) break; }
    satirlar.forEach((s, i) => {
      const y = YH / 2 + (i - (satirlar.length - 1) / 2) * punto * 1.18;
      x.lineWidth = punto * 0.2; x.strokeStyle = 'rgba(8,5,16,.85)'; x.strokeText(s, EN / 2, y, EN - 40);
      x.fillStyle = i === satirlar.length - 1 ? '#ffd84d' : '#fff'; x.fillText(s, EN / 2, y, EN - 40);
    });
  }));
  const taban = alt ? 1005 : 1075; // Instagram hikayede alt kısmı örter, yazılar yukarıda durur
  const altYazi = katman(EN, 140, (x) => {
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.globalAlpha = 0.95;
    const sigdir = (yazi, y, kalin, renk, p) => { do { x.font = font(kalin, p); } while (x.measureText(yazi).width > EN - 90 && --p > 16); x.fillStyle = renk; x.fillText(yazi, EN / 2, y, EN - 60); };
    sigdir(ad.length > 32 ? ad.slice(0, 31) + '…' : ad, 25, 800, '#fff', 32);
    if (alt) { sigdir(alt.aciklama, 65, 500, '#fff', 30); sigdir(alt.etiketler, 103, 800, '#ffd84d', 30); }
  });
  const toz = Array.from({ length: 40 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 4, v: 0.02 + Math.random() * 0.06 }));
  let vurus = 0;
  return (t, bantlar) => {
    const no = Math.min(Math.floor(t / SAHNE), 5), sn = t - no * SAHNE, ic = sn / SAHNE;
    let bas = 0; for (let i = 0; i < 6; i++) bas += bantlar[i]; bas /= 6 * 255;
    vurus = Math.max(bas, vurus * 0.85);
    const tam = resim && no % 2 === 1; // sahneler sırayla: kapak kartı, tam ekran kapak
    c.globalAlpha = 1;
    if (tam) {
      const b = (1.08 + ic * 0.16 + vurus * 0.03) / 1.2, w = buyuk.width * b, h = buyuk.height * b, yon = no % 4 === 1 ? 1 : -1;
      c.drawImage(buyuk, (EN - w) / 2 + yon * (ic * 1.2 - 0.6) * (w - EN) / 2, (BOY - h) / 2, w, h); c.drawImage(perde, 0, 0);
    } else { const b = 1.1 + 0.05 * Math.sin(t / 2); c.drawImage(arka, EN * (1 - b) / 2, BOY * (1 - b) / 2, EN * b, BOY * b); }
    c.fillStyle = '#fff'; c.globalAlpha = Math.min(0.12 + vurus * 0.35, 1);
    for (const p of toz) { const y = (((p.y - t * p.v) % 1) + 1) % 1; c.beginPath(); c.arc(p.x * EN, y * BOY, p.r * (1 + vurus), 0, 7); c.fill(); }
    c.globalAlpha = 1;
    if (resim && !tam) {
      const b = 1 + vurus * 0.07;
      c.save(); c.translate(EN / 2, 400); c.rotate(Math.sin(t * 0.8) * 0.025); c.scale(b, b);
      c.globalAlpha = Math.min(0.4 + vurus * 0.6, 1); c.drawImage(isik, -KK / 2, -KK / 2);
      c.globalAlpha = 1; c.drawImage(kart, -K / 2, -K / 2); c.restore();
    }
    if (yaziKatmani[no]) {
      const gir = Math.min(sn / 0.35, 1), cik = Math.min(Math.max((SAHNE - sn) / 0.25, 0), 1);
      const yay = Math.max(1 + 2.2 * Math.pow(gir - 1, 3) + 1.2 * Math.pow(gir - 1, 2), 0.01), w = EN * yay, h = YH * yay;
      c.globalAlpha = Math.min(gir * 1.5, 1) * cik; c.drawImage(yaziKatmani[no], (EN - w) / 2, (alt ? 795 : tam ? 820 : 835) - h / 2, w, h); c.globalAlpha = 1;
    }
    for (let i = 0; i < 32; i++) { // müzikle oynayan çubuklar
      const h = 8 + Math.pow(bantlar[Math.min(2 + i * 2, 63)] / 255, 1.6) * (alt ? 60 : 110), x = (EN - 32 * 19) / 2 + i * 19;
      c.fillStyle = `hsl(${Math.round(330 - i * 2.4)},100%,${Math.round(62 + vurus * 12)}%)`; c.beginPath(); c.roundRect(x, taban - h, 14, h, 6); c.fill();
    }
    c.drawImage(altYazi, 0, taban + 15);
    if (t > SURE - 0.5) { c.fillStyle = `rgba(0,0,0,${Math.min((t - SURE + 0.5) * 2, 1)})`; c.fillRect(0, 0, EN, BOY); }
  };
}

// Sunucunun işlemci payının en çok %70'i kullanılır, gerisi siteye kalır. Pay bilgisi yoksa (yerel bilgisayar) frene gerek yok.
function fren() {
  const kullanim = () => Number(/usage_usec (\d+)/.exec(fs.readFileSync('/sys/fs/cgroup/cpu.stat', 'utf8'))[1]) / 1000;
  let pay;
  try { const [kota, donem] = fs.readFileSync('/sys/fs/cgroup/cpu.max', 'utf8').trim().split(' '); kullanim(); pay = kota === 'max' ? (process.env.RENDER ? 0.15 : 0) : kota / donem; } catch { pay = 0; }
  if (!pay) return async () => {};
  let k0 = kullanim(), t0 = Date.now();
  return async () => {
    const fazla = (kullanim() - k0) / (pay * 0.7) - (Date.now() - t0);
    if (fazla > 5) await bekle(Math.min(fazla, 3000)); // site çok meşgulse bile iş ilerler
    if (Date.now() - t0 > 15000) { k0 = kullanim(); t0 = Date.now(); }
  };
}

async function yap(is, ilerle) {
  const ham = await cikti(['-v', 'error', '-i', is.ses, '-ac', '1', '-ar', String(HZ), '-f', 's16le', 'pipe:1']);
  const pcm = new Int16Array(ham.buffer.slice(ham.byteOffset, ham.byteOffset + (ham.length & ~1)));
  if (pcm.length / HZ < SURE) throw new Error('Şarkı 30 saniyeden kısa, klip yapılamıyor.');
  const bas = is.hareketli ? hareketliYer(pcm) : 0;
  const resim = is.kapak ? await loadImage(is.kapak).catch(() => null) : null; // kapaksız da klip olur
  const tuval = createCanvas(EN, BOY), alt = is.alt && { aciklama: sade(is.alt.aciklama), etiketler: sade(is.alt.etiketler) };
  const ciz = cizici(tuval, resim, Array.from({ length: 6 }, (_, i) => sade(is.yazilar[i])), sade(is.ad), alt), olc = olcer(pcm, bas), yavasla = fren();
  const p = spawn(ffmpeg, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${EN}x${BOY}`, '-r', String(FPS), '-i', 'pipe:0', '-ss', String(bas), '-t', String(SURE), '-i', is.ses,
    '-map', '0:v', '-map', '1:a', '-af', `afade=t=out:st=${SURE - 1.2}:d=1.2`, '-c:v', 'libx264', '-preset', 'veryfast', '-threads', '1', '-x264-params', 'rc-lookahead=8:sync-lookahead=0:ref=1', '-filter_threads', '1', '-crf', '24', '-maxrate', '2500k', '-bufsize', '5000k', '-pix_fmt', 'yuv420p', '-g', '48',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-t', String(SURE), '-movflags', '+faststart', is.cikti], { stdio: ['pipe', 'ignore', 'pipe'] });
  let hata = ''; p.stderr.on('data', (b) => { hata = (hata + b).slice(-400); });
  let kapandi = false; const bitti = new Promise((ok) => { p.on('close', (k) => { kapandi = true; ok(k); }); p.on('error', () => { kapandi = true; ok(-1); }); });
  p.stdin.on('error', () => {});
  process.once('disconnect', () => { p.kill('SIGKILL'); process.exit(1); }); // site yeniden başlarsa arkada iş kalmasın
  for (let i = 0; i < SURE * FPS && !kapandi; i++) {
    ciz(i / FPS, olc(i / FPS));
    if (!p.stdin.write(Buffer.from(tuval.data()))) await Promise.race([new Promise((ok) => p.stdin.once('drain', ok)), bitti]);
    if (i % 12 === 0) { global.gc?.(); ilerle(i / (SURE * FPS)); } // kare kopyaları birikmesin, sunucunun belleği az
    await yavasla();
  }
  p.stdin.end();
  if ((await bitti) !== 0) { console.error('Klip ffmpeg:', hata); throw new Error('Video dosyası oluşturulamadı.'); }
}

if (require.main === module) {
  try { os.setPriority(19); } catch {}
  process.once('message', async (is) => {
    let son;
    try { await yap(is, (x) => process.send({ ilerleme: x })); son = { tamam: true }; } catch (e) { son = { hata: e.message }; }
    process.send(son, () => process.exit(0));
  });
}
