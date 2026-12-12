// newhal.com/anime: videoyu Kie AI (Seedance 2) ile anime tarzına çevirir. Sadece sahibi, şifreyle.
// Kaynak proje: ANTIGRAVITY/Projeler/Viral_Anime_Donusturucu. Sayfa anime/ klasöründe.
// Gerekenler: KIE_API_KEY, şifre için ANIME_SIFRE (yoksa ADMIN_PASSWORD).
const express = require('express');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { execFile } = require('child_process');
const ffmpeg = require('ffmpeg-static');

const KLASOR = path.join(__dirname, 'anime');
const GECMIS = 'anime-gecmis.json';
const KREDI_SANIYE = { '480p': 11.5, '720p': 25 }; // referans videolu: (giriş + çıkış) saniye
const STILLER = {
  klasik: 'Japanese anime style, cel-shaded, clean line art, vibrant colors, hand-drawn look',
  sevimli: 'cute chibi anime style, soft pastel colors, big expressive eyes, round shapes',
  karanlik: 'dark seinen anime style, dramatic shadows, muted colors, sharp line art',
  doksanlar: '1990s retro anime style, VHS film grain, hand-painted cels, warm colors',
  yumusak: 'soft painterly anime film style, watercolor backgrounds, gentle warm lighting',
};

module.exports = function anime(app, { db }) {
  const router = express.Router();
  const anahtar = () => process.env.KIE_API_KEY || '';
  const sifre = () => process.env.ANIME_SIFRE || process.env.ADMIN_PASSWORD || '';
  const H = () => ({ Authorization: `Bearer ${anahtar()}` });

  const yeniDurum = () => ({ calisiyor: false, hata: null, sonuc: null, baslangic: null, harcanan: null,
    asamalar: { kirp: {}, yukle: {}, uret: {}, kaydet: {} }, kayit: [] });
  let DURUM = yeniDurum();
  const asama = (ad, durum, bilgi) => {
    DURUM.asamalar[ad] = { durum, bilgi };
    DURUM.kayit.push({ zaman: new Date().toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul' }), asama: ad, bilgi });
  };

  function izin(req, res, next) {
    const s = sifre(), g = String(req.get('x-sifre') || '');
    const ok = s && g.length === s.length && crypto.timingSafeEqual(Buffer.from(g), Buffer.from(s));
    if (!ok) return res.status(401).json({ hata: 'Şifre yanlış' });
    next();
  }

  async function bakiye() {
    try { const r = await fetch('https://api.kie.ai/api/v1/chat/credit', { headers: H() }); return (await r.json()).data ?? null; }
    catch { return null; }
  }
  async function gecmisOku() { return (await db.getPrivateJson(GECMIS)) || []; }

  const kirp = (girdi, cikti, bas, sure) => new Promise((ok, red) => execFile(ffmpeg,
    ['-y', '-ss', String(bas), '-i', girdi, '-t', String(sure), '-vf', "scale='min(1280,iw)':-2",
      '-c:v', 'libx264', '-preset', 'veryfast', '-c:a', 'aac', cikti],
    { timeout: 180000 }, (e) => (e ? red(new Error('Video kısaltılamadı')) : ok())));

  async function yukle(dosya) {
    const fd = new FormData();
    fd.append('file', new Blob([fs.readFileSync(dosya)], { type: 'video/mp4' }), path.basename(dosya));
    fd.append('uploadPath', 'videos/anime');
    fd.append('fileName', path.basename(dosya));
    const d = await (await fetch('https://kieai.redpandaai.co/api/file-stream-upload', { method: 'POST', headers: H(), body: fd })).json();
    const url = d.data?.downloadUrl || d.data?.fileUrl;
    if (!url) throw new Error('Kie AI yükleme başarısız: ' + (d.msg || ''));
    return url;
  }

  async function uret(url, stil, sure, oran, kalite) {
    const prompt = `Recreate @Video1 as an anime. Keep the exact same scene, people, actions, timing and camera movement, but redraw everything in ${stil}.`;
    const r = await (await fetch('https://api.kie.ai/api/v1/jobs/createTask', {
      method: 'POST', headers: { ...H(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'bytedance/seedance-2', input: { prompt, reference_video_urls: [url], resolution: kalite, aspect_ratio: oran, duration: sure, generate_audio: true } }),
    })).json();
    if (r.code !== 200) throw new Error('Görev başlamadı: ' + (r.msg || ''));
    const tid = r.data.taskId;
    for (let i = 0; i < 120; i++) {
      await new Promise((ok) => setTimeout(ok, 15000));
      const info = (await (await fetch(`https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${tid}`, { headers: H() })).json()).data || {};
      asama('uret', 'calisiyor', `Kie AI durumu: ${info.state}`);
      if (info.state === 'success') return JSON.parse(info.resultJson).resultUrls[0];
      if (info.state === 'fail') throw new Error('Üretim başarısız: ' + (info.failMsg || ''));
    }
    throw new Error('Zaman aşımı');
  }

  async function calistir(girdi, p) {
    const gecici = path.join(os.tmpdir(), `anime_${Date.now()}_kisa.mp4`);
    try {
      const once = await bakiye();
      asama('kirp', 'calisiyor', `${p.bas}. saniyeden ${p.sure} saniye kesiliyor`);
      await kirp(girdi, gecici, p.bas, p.sure); asama('kirp', 'bitti', 'Kısaltıldı');
      asama('yukle', 'calisiyor', "Kie AI'ye gönderiliyor");
      const orijinal = await yukle(gecici); asama('yukle', 'bitti', 'Yüklendi');
      asama('uret', 'calisiyor', 'Anime çizimi başladı');
      const sonuc = await uret(orijinal, STILLER[p.stil] || STILLER.klasik, p.sure, p.dikey ? '9:16' : '16:9', p.kalite);
      asama('uret', 'bitti', 'Üretildi');
      asama('kaydet', 'calisiyor', 'Geçmişe yazılıyor');
      const sonra = await bakiye();
      const kredi = once != null && sonra != null ? Math.round((once - sonra) * 10) / 10 : Math.round(KREDI_SANIYE[p.kalite] * p.sure * 2);
      const g = await gecmisOku();
      g.push({ video: sonuc, orijinal, link: p.link || null, kredi, ayar: `${p.sure} sn ${p.kalite}`, stil: p.stil,
        tarih: new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short' }) });
      await db.savePrivateJson(GECMIS, g);
      DURUM.sonuc = sonuc; DURUM.harcanan = kredi; DURUM.sonra = sonra;
      asama('kaydet', 'bitti', 'Kaydedildi');
    } catch (e) {
      for (const v of Object.values(DURUM.asamalar)) if (v.durum === 'calisiyor') v.durum = 'hata';
      DURUM.hata = e.message; DURUM.kayit.push({ zaman: '', asama: 'hata', bilgi: e.message });
    } finally {
      DURUM.calisiyor = false;
      fs.rm(girdi, () => {}); fs.rm(gecici, () => {});
    }
  }

  router.get('/', (req, res) => res.sendFile(path.join(KLASOR, 'index.html')));
  router.post('/api/giris', express.json(), izin, (req, res) => res.json({ tamam: true }));
  router.get('/api/durum', izin, (req, res) => res.json(DURUM));
  router.get('/api/bakiye', izin, async (req, res) => res.json({ kredi: await bakiye() }));
  router.get('/api/gecmis', izin, async (req, res) => {
    try { res.json(await gecmisOku()); } catch (e) { res.status(500).json({ hata: e.message }); }
  });
  router.post('/api/baslat', izin, express.raw({ type: () => true, limit: '200mb' }), async (req, res) => {
    if (!anahtar()) return res.status(500).json({ hata: 'Sunucuda Kie AI anahtarı yok' });
    if (DURUM.calisiyor) return res.status(409).json({ hata: 'Zaten bir iş çalışıyor' });
    if (!req.body?.length) return res.status(400).json({ hata: 'Video gelmedi' });
    const q = req.query;
    const p = { sure: Math.max(4, Math.min(15, parseInt(q.sure) || 4)), kalite: q.kalite === '720p' ? '720p' : '480p',
      dikey: q.dikey === '1', bas: Math.max(0, parseFloat(q.bas) || 0), stil: q.stil in STILLER ? q.stil : 'klasik',
      link: /^https?:\/\//.test(q.link || '') ? String(q.link).slice(0, 500) : null };
    const girdi = path.join(os.tmpdir(), `anime_${Date.now()}_girdi`);
    fs.writeFileSync(girdi, req.body);
    DURUM = yeniDurum(); DURUM.calisiyor = true; DURUM.baslangic = Date.now() / 1000;
    calistir(girdi, p);
    res.json({ tamam: true });
  });
  router.use(express.static(KLASOR));
  app.use('/anime', router);
};
