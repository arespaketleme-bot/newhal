// newhal.com/music: Kie AI (Suno) ile kısa, akılda kalan "viral" şarkı üretir. Sadece sahibi, şifreyle.
// Sayfa music/ klasöründe. Gerekenler: KIE_API_KEY, şifre için MUSIC_SIFRE (yoksa ADMIN_PASSWORD).
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const oner = require('./music-oneri');
const klipPlani = require('./music-klip');
const klipIsleri = require('./music-klip-isler');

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

const MODEL = 'V6';
function parcaOku(d) {
  let y = d.response;
  if (!y) { try { y = JSON.parse(d.resultJson || '{}'); } catch { y = {}; } }
  return (y.data || []).filter((s) => s.audio_url).map((s) => ({ baslik: s.title, ses: s.audio_url, kapak: s.image_url, sure: Math.round(s.duration || 0), soz: String(s.prompt || '').slice(0, 5000) }));
}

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
      const r = await (await fetch('https://api.kie.ai/api/v1/jobs/createTask', {
        method: 'POST', headers: { ...H(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'ai-music-api/generate',
          input: { custom_mode: false, instrumental: !!p.enstrumantal, model: MODEL, prompt, style: TARZLAR[p.tarz] } }),
      })).json();
      if (r.code === 402) throw new Error(`Kie AI krediniz yetmiyor (kalan: ${once ?? 'bilinmiyor'}). Kredi yükleyip tekrar deneyin.`);
      if (r.code !== 200) throw new Error('Üretim başlamadı: ' + (r.msg || ''));
      const tid = r.data.taskId;
      for (let i = 0; i < 80; i++) {
        await new Promise((ok) => setTimeout(ok, 10000));
        let d;
        // Tek bir bağlantı kopması, parası ödenmiş üretimi düşürmesin
        try { d = (await (await fetch(`https://api.kie.ai/api/v1/jobs/recordInfo?taskId=${tid}`, { headers: H() })).json()).data || {}; }
        catch { continue; }
        DURUM.durum = d.state;
        if (d.state === 'success') {
          const parcalar = parcaOku(d);
          if (!parcalar.length) throw new Error('Şarkı bitti ama ses dosyası gelmedi');
          const kredi = Number(d.creditsConsumed);
          const m = await maliyet(kredi > 0 ? kredi : KREDI_TAHMIN);
          m.kesin = kredi > 0;
          DURUM.sonuc = parcalar; DURUM.maliyet = m;
          const g = await gecmisOku();
          g.push({ konu: p.konu, tarz: p.tarz, parcalar, maliyet: m, tarih: new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short' }) });
          await db.savePrivateJson(GECMIS, g.slice(-100));
          return;
        }
        if (d.state === 'fail') throw new Error('Üretim başarısız: ' + (d.failMsg || d.failCode || ''));
      }
      throw new Error('Zaman aşımı');
    } catch (e) { DURUM.hata = e.message; }
    finally { DURUM.calisiyor = false; }
  }

  router.get('/', (req, res) => res.sendFile(path.join(KLASOR, 'index.html')));
  router.post('/api/giris', izin, (req, res) => res.json({ tamam: true }));
  router.get('/api/durum', izin, (req, res) => res.json(DURUM));
  router.get('/api/bakiye', izin, async (req, res) => { const k = await bakiye(); res.json(k == null ? { kredi: null } : await maliyet(k)); });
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
  async function geminiAnahtari() { // Kâtibin ücretsiz anahtarı
    try { return ((await db.getPrivateJson('gemini.json')) || {}).key || ''; } catch { return ''; }
  }
  // Yalnız kendi ürettiğimiz şarkılar: gelen adres geçmişte yoksa hiçbir yere bağlanılmaz
  async function sarkiBul(ses) {
    for (const g of await gecmisOku()) for (const p of g.parcalar || []) if (p.ses === ses) return { ...p, konu: g.konu, tarz: g.tarz };
    return null;
  }
  router.post('/api/klip', izin, express.json(), async (req, res) => {
    const sarki = await sarkiBul(req.body?.ses);
    if (!sarki) return res.status(404).json({ hata: 'Şarkı bulunamadı' });
    res.json(await klipPlani({ key: await geminiAnahtari(), sarki }));
  });
  router.post('/api/dosya', izin, express.json(), async (req, res) => {
    const sarki = await sarkiBul(req.body?.ses);
    const adres = sarki && (req.body.tur === 'kapak' ? sarki.kapak : sarki.ses);
    if (!adres) return res.status(404).json({ hata: 'Dosya bulunamadı' });
    try {
      const r = await fetch(adres, { signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error(String(r.status));
      res.type(r.headers.get('content-type') || 'application/octet-stream').send(Buffer.from(await r.arrayBuffer()));
    } catch { res.status(502).json({ hata: 'Dosya alınamadı. 14 günü geçen şarkılar silinmiş olabilir.' }); }
  });
  // Klipler sunucuda yapılır ve saklanır; sayfa kapansa da sürer
  const klipler = klipIsleri({ db, hazirla: async (sarki) => {
    const key = await geminiAnahtari(), s = { ...sarki, baslik: sarki.ad };
    const [plan, a] = await Promise.all([klipPlani({ key, sarki: s }), klipPlani.aciklama({ key, sarki: s })]);
    return { yazilar: plan.sahneler.map((x) => x.yazi), paylasim: { aciklama: a.aciklama, etiketler: a.etiketler.join(' ') } };
  } });
  const guvenli = (f) => (req, res) => f(req, res).catch((e) => { console.error('Klip isteği:', e.message); if (!res.headersSent) res.status(500).json({ hata: 'Şu an olmadı, biraz sonra tekrar dene.' }); });
  const metin = (x, n) => String(x ?? '').trim().slice(0, n);
  router.get('/api/klipler', izin, guvenli(async (req, res) => res.json(await klipler.listele())));
  router.post('/api/klip-baslat', izin, express.json(), guvenli(async (req, res) => {
    const b = req.body || {}, sarki = await sarkiBul(b.ses);
    if (!sarki) return res.status(404).json({ hata: 'Şarkı geçmişte bulunamadı' });
    res.json(await klipler.baslat(sarki, { hareketli: b.hareketli, yazili: b.yazili,
      yazilar: Array.isArray(b.yazilar) ? Array.from({ length: 6 }, (_, i) => metin(b.yazilar[i], 80)) : null,
      paylasim: b.paylasim ? { aciklama: metin(b.paylasim.aciklama, 80), etiketler: metin(b.paylasim.etiketler, 160) } : null }));
  }));
  router.get('/api/klip-video/:id', izin, guvenli(async (req, res) => {
    const v = await klipler.video(req.params.id);
    if (!v) return res.status(404).json({ hata: 'Klip bulunamadı' });
    res.set('Cache-Control', 'private, no-store').type('video/mp4').send(v);
  }));
  router.post('/api/klip-sil', izin, express.json(), guvenli(async (req, res) => {
    if (!(await klipler.sil(req.body?.id))) return res.status(409).json({ hata: 'Bu klip şu an silinemiyor' });
    res.json({ tamam: true });
  }));
  router.post('/api/oneri', izin, express.json(), async (req, res) => {
    res.json(await oner({ key: await geminiAnahtari(), tarz: req.body?.tarz, ipucu: req.body?.ipucu, gorulen: req.body?.gorulen }));
  });
  router.use(express.static(KLASOR));
  app.use('/music', router);
};
