// newhal.com/music: Kie AI (Suno) ile kısa, akılda kalan "viral" şarkı üretir. Sadece sahibi, şifreyle.
// Sayfa music/ klasöründe. Gerekenler: KIE_API_KEY, şifre için MUSIC_SIFRE (yoksa ADMIN_PASSWORD).
const express = require('express');
const path = require('path');
const crypto = require('crypto');

const KLASOR = path.join(__dirname, 'music');
const GECMIS = 'music-gecmis.json';
const TARZLAR = {
  tiktok: 'catchy upbeat viral TikTok pop, punchy drums, earworm hook',
  rap: 'modern Turkish rap, hard 808 trap beat, confident flow, chantable hook',
  arabesk: 'arabesk trap fusion, emotional melody, deep 808 bass, oriental strings',
  dans: 'energetic dance pop, four-on-the-floor, festival drop, sing-along chorus',
  akustik: 'warm acoustic pop, guitar and claps, heartfelt, singable chorus',
  komik: 'funny novelty song, playful bouncy beat, silly memorable chorus',
};

module.exports = function music(app, { db }) {
  const router = express.Router();
  const anahtar = () => process.env.KIE_API_KEY || '';
  const sifre = () => process.env.MUSIC_SIFRE || process.env.ADMIN_PASSWORD || '';
  const H = () => ({ Authorization: `Bearer ${anahtar()}` });
  let DURUM = { calisiyor: false, hata: null, durum: null, sonuc: null };

  function izin(req, res, next) {
    const s = sifre(), g = String(req.get('x-sifre') || '');
    const ok = s && g.length === s.length && crypto.timingSafeEqual(Buffer.from(g), Buffer.from(s));
    if (!ok) return res.status(401).json({ hata: 'Şifre yanlış' });
    next();
  }
  async function bakiye() {
    try { return (await (await fetch('https://api.kie.ai/api/v1/chat/credit', { headers: H() })).json()).data ?? null; }
    catch { return null; }
  }
  const KREDI_TAHMIN = 12, KREDI_DOLAR = 0.005;
  let kur = { tl: 43, zaman: 0 };
  async function dolarKuru() {
    if (Date.now() - kur.zaman < 6 * 3600e3) return kur.tl;
    try { const d = await (await fetch('https://open.er-api.com/v6/latest/USD')).json(); if (d.rates?.TRY) kur = { tl: d.rates.TRY, zaman: Date.now() }; } catch {}
    return kur.tl;
  }
  const maliyet = async (kredi) => { const tl = await dolarKuru(); const dolar = kredi * KREDI_DOLAR;
    return { kredi, dolar: Math.round(dolar * 1000) / 1000, tl: Math.round(dolar * tl * 100) / 100, kur: Math.round(tl * 100) / 100 }; };
  const gecmisOku = async () => (await db.getPrivateJson(GECMIS)) || [];

  async function calistir(p) {
    try {
      const once = await bakiye();
      const dil = p.dil === 'en' ? 'English lyrics' : 'Turkish lyrics';
      const prompt = p.enstrumantal
        ? `${TARZLAR[p.tarz]}, instrumental, short viral track about: ${p.konu}. Strong hook in the first 5 seconds.`
        : `${TARZLAR[p.tarz]}, ${dil}, short viral song about: ${p.konu}. Start with the hook in the first 5 seconds, repeat a simple catchy chorus line people can lip-sync.`;
      const r = await (await fetch('https://api.kie.ai/api/v1/generate', {
        method: 'POST', headers: { ...H(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.slice(0, 490), customMode: false, instrumental: !!p.enstrumantal, model: 'V4_5',
          callBackUrl: 'https://www.newhal.com/music/api/geri' }),
      })).json();
      if (r.code !== 200) throw new Error('Üretim başlamadı: ' + (r.msg || ''));
      const tid = r.data.taskId;
      for (let i = 0; i < 80; i++) {
        await new Promise((ok) => setTimeout(ok, 10000));
        const d = (await (await fetch(`https://api.kie.ai/api/v1/generate/record-info?taskId=${tid}`, { headers: H() })).json()).data || {};
        DURUM.durum = d.status;
        if (d.status === 'SUCCESS') {
          const parcalar = (d.response?.sunoData || []).map((s) => ({ baslik: s.title, ses: s.audioUrl, kapak: s.imageUrl, sure: Math.round(s.duration || 0) }));
          const sonra = await bakiye();
          const fark = once != null && sonra != null ? Math.round((once - sonra) * 10) / 10 : null;
          const m = await maliyet(fark != null && fark > 0 ? fark : KREDI_TAHMIN);
          m.kesin = fark != null && fark > 0;
          const g = await gecmisOku();
          g.push({ konu: p.konu, tarz: p.tarz, parcalar, maliyet: m, tarih: new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short' }) });
          await db.savePrivateJson(GECMIS, g.slice(-100));
          DURUM.sonuc = parcalar; DURUM.maliyet = m;
          return;
        }
        if (/FAIL|ERROR/.test(d.status || '')) throw new Error('Üretim başarısız: ' + (d.errorMessage || d.status));
      }
      throw new Error('Zaman aşımı');
    } catch (e) { DURUM.hata = e.message; }
    finally { DURUM.calisiyor = false; }
  }

  router.get('/', (req, res) => res.sendFile(path.join(KLASOR, 'index.html')));
  router.post('/api/geri', (req, res) => res.json({ ok: true }));
  router.post('/api/giris', izin, (req, res) => res.json({ tamam: true }));
  router.get('/api/durum', izin, (req, res) => res.json(DURUM));
  router.get('/api/bakiye', izin, async (req, res) => res.json({ kredi: await bakiye() }));
  router.get('/api/tahmin', izin, async (req, res) => res.json(await maliyet(KREDI_TAHMIN)));
  router.get('/api/gecmis', izin, async (req, res) => res.json((await gecmisOku()).slice().reverse()));
  router.post('/api/baslat', izin, express.json(), (req, res) => {
    if (DURUM.calisiyor) return res.status(409).json({ hata: 'Şu an bir şarkı üretiliyor' });
    if (!anahtar()) return res.status(500).json({ hata: 'Kie AI anahtarı yok' });
    const konu = String(req.body?.konu || '').trim().slice(0, 300);
    if (!konu) return res.status(400).json({ hata: 'Konu yaz' });
    const tarz = TARZLAR[req.body?.tarz] ? req.body.tarz : 'tiktok';
    DURUM = { calisiyor: true, hata: null, durum: 'BASLADI', sonuc: null };
    calistir({ konu, tarz, dil: req.body?.dil, enstrumantal: !!req.body?.enstrumantal });
    res.json({ tamam: true });
  });
  router.use(express.static(KLASOR));
  app.use('/music', router);
};
