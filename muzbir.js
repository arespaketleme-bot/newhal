// newhal.com/muzbir: muz birlikleri rehberi ve üyelik.
// Üyeler herkese kapalı depoda tek dosyada tutulur; şifreler yalnızca karma (scrypt) olarak saklanır.
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const DOSYA = 'muzbir-uyeler.json';
const SAATLIK_SINIR = 5; // bir kişi saatte en fazla 5 kayıt denemesi

module.exports = function muzbir(app, { db, getIp, motorlar = async () => [] }) {
  let uyeler = null;
  let kuyruk = Promise.resolve();
  async function yukle() {
    if (!uyeler) {
      const v = await db.getPrivateJson(DOSYA);
      uyeler = Array.isArray(v) ? v : [];
      // Numarası olmayan eski üyelere kayıt sırasına göre numara ver
      let enBuyuk = uyeler.reduce((m, u) => Math.max(m, Number(u.no) || 0), 0);
      [...uyeler].sort((a, b) => String(a.tarih).localeCompare(String(b.tarih))).forEach((u) => { if (!u.no) u.no = ++enBuyuk; });
    }
    return uyeler;
  }
  const yeniNo = (liste) => liste.reduce((m, u) => Math.max(m, Number(u.no) || 0), 0) + 1;

  const denemeler = new Map();
  function sinirAsildi(ip) {
    const simdi = Date.now();
    const liste = (denemeler.get(ip) || []).filter((t) => simdi - t < 3600 * 1000);
    liste.push(simdi);
    denemeler.set(ip, liste);
    return liste.length > SAATLIK_SINIR;
  }

  const temizAd = (s) => String(s || '').trim().replace(/\s+/g, ' ');
  function temizTelefon(s) {
    let t = String(s || '').replace(/[^\d]/g, '');
    if (t.startsWith('90') && t.length === 12) t = t.slice(2);
    if (t.startsWith('0') && t.length === 11) t = t.slice(1);
    return /^5\d{9}$/.test(t) ? '+90' + t : null;
  }

  app.post('/muzbir/api/uye-ol', express.json({ limit: '5kb' }), async (req, res) => {
    try {
      if (sinirAsildi(getIp(req))) return res.status(429).json({ hata: 'Çok fazla deneme yaptınız. Biraz sonra tekrar deneyin.' });
      const ad = temizAd(req.body?.ad);
      const soyad = temizAd(req.body?.soyad);
      const telefon = temizTelefon(req.body?.telefon);
      const sifre = String(req.body?.sifre || '');
      if (ad.length < 2 || ad.length > 50) return res.status(400).json({ hata: 'Lütfen adınızı yazın.' });
      if (soyad.length < 2 || soyad.length > 50) return res.status(400).json({ hata: 'Lütfen soyadınızı yazın.' });
      if (!telefon) return res.status(400).json({ hata: 'Telefon numarası 05XX XXX XX XX biçiminde olmalı.' });
      if (sifre.length < 6 || sifre.length > 100) return res.status(400).json({ hata: 'Şifre en az 6 karakter olmalı.' });

      const tuz = crypto.randomBytes(16).toString('hex');
      const karma = crypto.scryptSync(sifre, tuz, 64).toString('hex');

      const sonuc = await (kuyruk = kuyruk.catch(() => {}).then(async () => {
        const liste = await yukle();
        if (liste.some((u) => u.telefon === telefon)) return 'var';
        const davetNo = Number(req.body?.davet); const davetEden = Number.isInteger(davetNo) ? liste.find((x) => x.no === davetNo)?.id : undefined;
        liste.push({ id: crypto.randomUUID(), no: yeniNo(liste), ad, soyad, telefon, sifre: `${tuz}:${karma}`, tarih: new Date().toISOString(), davetEden });
        await db.savePrivateJson(DOSYA, liste);
        return 'tamam';
      }).catch((e) => { uyeler = null; throw e; }));

      if (sonuc === 'var') return res.status(409).json({ hata: 'Bu telefon numarasıyla zaten üye olunmuş. Giriş yapabilirsiniz.' });
      const uye = (await yukle()).find((u) => u.telefon === telefon);
      res.json({ tamam: true, ad, token: await oturumAc(uye), uye: disaAcik(uye) });
    } catch (e) {
      console.error('Muzbir üyelik hatası:', e.message);
      res.status(500).json({ hata: 'Şu an kayıt yapılamadı. Lütfen tekrar deneyin.' });
    }
  });

  // ---- Giriş, oturum, fikir, WhatsApp grubu ----
  const WHATSAPP_LINK = () => process.env.MUZBIR_WHATSAPP_LINK || 'https://chat.whatsapp.com/IqMs0xm2oj8AhHqfX18ZZ4';
  const FIKIR_DOSYA = 'muzbir-fikirler.json';
  const tokenKarma = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
  function sifreDogru(sifre, kayit) {
    const [tuz, karma] = String(kayit || '').split(':');
    if (!tuz || !karma) return false;
    const a = Buffer.from(karma, 'hex');
    const b = crypto.scryptSync(sifre, tuz, 64);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  async function oturumAc(uye) {
    const token = crypto.randomBytes(32).toString('hex');
    await (kuyruk = kuyruk.catch(() => {}).then(async () => {
      uye.oturumlar = [...(uye.oturumlar || []), tokenKarma(token)].slice(-5);
      await db.savePrivateJson(DOSYA, await yukle());
    }));
    return token;
  }
  async function uyeBul(req) {
    const t = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!t) return null;
    const k = tokenKarma(t);
    return (await yukle()).find((u) => (u.oturumlar || []).includes(k)) || null;
  }
  const disaAcik = (u) => ({ no: u.no, ad: u.ad, soyad: u.soyad, whatsapp: WHATSAPP_LINK() });

  app.post('/muzbir/api/giris', express.json({ limit: '5kb' }), async (req, res) => {
    try {
      if (sinirAsildi(getIp(req))) return res.status(429).json({ hata: 'Çok fazla deneme yaptınız. Biraz sonra tekrar deneyin.' });
      const telefon = temizTelefon(req.body?.telefon);
      const sifre = String(req.body?.sifre || '');
      const uye = telefon && (await yukle()).find((u) => u.telefon === telefon);
      if (!uye || !sifreDogru(sifre, uye.sifre)) return res.status(401).json({ hata: 'Telefon ya da şifre yanlış.' });
      res.json({ token: await oturumAc(uye), uye: disaAcik(uye) });
    } catch (e) {
      console.error('Muzbir giriş hatası:', e.message);
      res.status(500).json({ hata: 'Şu an giriş yapılamadı. Lütfen tekrar deneyin.' });
    }
  });

  app.get('/muzbir/api/ben', async (req, res) => {
    const uye = await uyeBul(req).catch(() => null);
    if (!uye) return res.status(401).json({ hata: 'Oturum bulunamadı.' });
    res.json({ uye: disaAcik(uye) });
  });

  app.post('/muzbir/api/cikis', async (req, res) => {
    const uye = await uyeBul(req).catch(() => null);
    if (uye) {
      const k = tokenKarma(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
      await (kuyruk = kuyruk.catch(() => {}).then(async () => {
        uye.oturumlar = (uye.oturumlar || []).filter((x) => x !== k);
        await db.savePrivateJson(DOSYA, await yukle());
      })).catch(() => {});
    }
    res.json({ tamam: true });
  });

  let fikirKuyruk = Promise.resolve();
  app.post('/muzbir/api/fikir', express.json({ limit: '10kb' }), async (req, res) => {
    try {
      const uye = await uyeBul(req);
      if (!uye) return res.status(401).json({ hata: 'Lütfen önce giriş yapın.' });
      const metin = String(req.body?.metin || '').trim();
      if (metin.length < 5) return res.status(400).json({ hata: 'Fikrinizi biraz daha açık yazın.' });
      if (metin.length > 2000) return res.status(400).json({ hata: 'Fikir en fazla 2000 karakter olabilir.' });
      await (fikirKuyruk = fikirKuyruk.catch(() => {}).then(async () => {
        const v = await db.getPrivateJson(FIKIR_DOSYA);
        const liste = Array.isArray(v) ? v : [];
        if (liste.filter((f) => f.uyeId === uye.id && Date.now() - Date.parse(f.tarih) < 3600 * 1000).length >= 5) throw Object.assign(new Error('sinir'), { kod: 429 });
        liste.push({ id: crypto.randomUUID(), uyeId: uye.id, ad: `${uye.ad} ${uye.soyad}`, telefon: uye.telefon, metin, tarih: new Date().toISOString() });
        await db.savePrivateJson(FIKIR_DOSYA, liste);
      }));
      res.json({ tamam: true });
    } catch (e) {
      if (e.kod === 429) return res.status(429).json({ hata: 'Bir saatte en fazla 5 fikir gönderebilirsiniz.' });
      console.error('Muzbir fikir hatası:', e.message);
      res.status(500).json({ hata: 'Fikriniz şu an gönderilemedi. Lütfen tekrar deneyin.' });
    }
  });

  // ---- Paylaşımlar (akış): herkes görür; yalnız üyeler paylaşır, beğenir, yorum yapar ----
  const AKIS_DOSYA = 'muzbir-paylasimlar.json';
  const AKIS_SINIRI = 1000;
  let akis = null;
  let akisKuyruk = Promise.resolve();
  async function akisYukle() {
    if (!akis) { const v = await db.getPrivateJson(AKIS_DOSYA).catch(() => null); akis = Array.isArray(v) ? v : []; }
    return akis;
  }
  const akisYaz = (fn) => (akisKuyruk = akisKuyruk.catch(() => {}).then(async () => {
    const liste = await akisYukle();
    const sonuc = await fn(liste);
    if ((await db.savePrivateJson(AKIS_DOSYA, liste)) === false) throw new Error('paylaşımlar kaydedilemedi');
    return sonuc;
  }).catch((e) => { akis = null; throw e; }));
  const paylasimSayac = new Map();
  function paylasimSiniri(uyeId, adet) {
    const simdi = Date.now();
    const l = (paylasimSayac.get(uyeId) || []).filter((t) => simdi - t < 3600 * 1000);
    if (l.length >= adet) return true;
    l.push(simdi); paylasimSayac.set(uyeId, l); return false;
  }
  function resimTuru(b) {
    if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' };
    if (b.length > 8 && b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', type: 'image/png' };
    if (b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return { ext: 'webp', type: 'image/webp' };
    return null;
  }
  const fotolarOf = (p) => (Array.isArray(p.fotolar) && p.fotolar.length ? p.fotolar : p.foto ? [p.foto] : []);
  function disaPaylasim(p, ben) {
    return {
      id: p.id, metin: p.metin, fotolar: fotolarOf(p), foto: fotolarOf(p)[0] || null, video: p.video || null, tarih: p.tarih, duzenlendi: p.duzenlendi || null,
      yazar: { ad: p.ad, no: p.no, yonetim: !!p.yonetim }, benim: !!ben && p.uyeId === ben.id,
      begeni: (p.begeniler || []).length, begendim: !!ben && (p.begeniler || []).includes(ben.id),
      yorumlar: (p.yorumlar || []).map((y) => ({ id: y.id, metin: y.metin, tarih: y.tarih, yazar: { ad: y.ad, no: y.no }, benim: !!ben && y.uyeId === ben.id })),
    };
  }

  app.get('/muzbir/api/akis', async (req, res) => {
    try {
      const ben = await uyeBul(req).catch(() => null);
      const liste = await akisYukle();
      const once = Date.parse(String(req.query.once || '')) || Infinity;
      const sayfa = liste.filter((p) => Date.parse(p.tarih) < once).sort((a, b) => b.tarih.localeCompare(a.tarih)).slice(0, 15);
      res.json({ paylasimlar: sayfa.map((p) => disaPaylasim(p, ben)), dahaVar: liste.filter((p) => Date.parse(p.tarih) < once).length > 15 });
    } catch (e) {
      res.status(500).json({ hata: 'Paylaşımlar yüklenemedi.' });
    }
  });

  // Tek paylaşım (WhatsApp'ta paylaşılan bağlantı için)
  app.get('/muzbir/api/akis/:id', async (req, res) => {
    const ben = await uyeBul(req).catch(() => null);
    const p = (await akisYukle()).find((x) => x.id === req.params.id);
    if (!p) return res.status(404).json({ hata: 'Bu paylaşım kaldırılmış.' });
    res.json({ paylasim: disaPaylasim(p, ben) });
  });

  // Video: tarayıcı doğrudan depoya yükler, sunucu yalnız tek kullanımlık yükleme adresi verir
  const VIDEO_TURLERI = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
  const VIDEO_SINIR = 50 * 1024 * 1024;
  app.post('/muzbir/api/video-url', express.json({ limit: '2kb' }), async (req, res) => {
    const ben = await uyeBul(req).catch(() => null);
    const yonetici = yoneticiMi(req);
    if (!ben && !yonetici) return res.status(401).json({ hata: 'Video paylaşmak için giriş yapın.' });
    const ext = VIDEO_TURLERI[req.body?.type];
    if (!ext) return res.status(400).json({ hata: 'Sadece MP4, WEBM ya da MOV video yüklenebilir.' });
    if (!(req.body.size > 0) || req.body.size > VIDEO_SINIR) return res.status(400).json({ hata: 'Video en fazla 50 MB olabilir.' });
    if (!yonetici && paylasimSiniri('v:' + ben.id, 10)) return res.status(429).json({ hata: 'Bir saatte en fazla 10 video yükleyebilirsiniz.' });
    const r = await db.createAdUploadUrl(`muzbir/${yonetici ? 'yonetim' : ben.id}/${Date.now()}-${crypto.randomUUID()}.${ext}`);
    if (!r) return res.status(500).json({ hata: 'Video yüklemesi başlatılamadı.' });
    res.json(r);
  });

  app.post('/muzbir/api/foto', express.json({ limit: '3mb' }), async (req, res) => {
    try {
      const ben = await uyeBul(req).catch(() => null);
      const yonetici = yoneticiMi(req);
      if (!ben && !yonetici) return res.status(401).json({ hata: 'Fotoğraf paylaşmak için giriş yapın.' });
      if (!yonetici && paylasimSiniri('f:' + ben.id, 60)) return res.status(429).json({ hata: 'Çok fazla fotoğraf yüklediniz, biraz sonra tekrar deneyin.' });
      const m = /^data:image\/[a-z]+;base64,(.+)$/.exec(String(req.body?.veri || ''));
      if (!m) return res.status(400).json({ hata: 'Fotoğraf okunamadı.' });
      const buf = Buffer.from(m[1], 'base64');
      if (buf.length > 2 * 1024 * 1024) return res.status(400).json({ hata: 'Fotoğraf en fazla 2 MB olabilir.' });
      const tur = resimTuru(buf);
      if (!tur) return res.status(400).json({ hata: 'Sadece JPG, PNG ya da WEBP fotoğraf yüklenebilir.' });
      const url = await db.uploadPinImage(`muzbir/${yonetici ? 'yonetim' : ben.id}/${Date.now()}-${crypto.randomUUID()}.${tur.ext}`, buf, tur.type);
      if (!url) return res.status(500).json({ hata: 'Fotoğraf yüklenemedi, tekrar deneyin.' });
      res.json({ url });
    } catch (e) {
      console.error('Muzbir fotoğraf hatası:', e.message);
      res.status(500).json({ hata: 'Fotoğraf yüklenemedi.' });
    }
  });

  // Ortak paylaşım oluşturma (üye ya da yönetim)
  async function paylasimOlustur(yazar, body) {
    const metin = String(body?.metin || '').trim();
    const fotoVeri = String(body?.foto || '');
    const onEk = db.pinImageUrlPrefix() + 'muzbir/';
    const fotoAdresleri = Array.isArray(body?.fotolar) ? body.fotolar.map(String) : [];
    if (fotoAdresleri.length > 10) return { kod: 400, hata: 'Bir paylaşıma en fazla 10 fotoğraf eklenebilir.' };
    if (fotoAdresleri.some((u) => !u.startsWith(onEk))) return { kod: 400, hata: 'Fotoğraf bulunamadı, tekrar yükleyin.' };
    const video = body?.video ? String(body.video) : null;
    if (!metin && !fotoVeri && !fotoAdresleri.length && !video) return { kod: 400, hata: 'Bir şey yazın ya da fotoğraf veya video ekleyin.' };
    if (metin.length > 3000) return { kod: 400, hata: 'Paylaşım en fazla 3000 karakter olabilir.' };
    if (video && !video.startsWith(db.adMediaUrlPrefix() + 'muzbir/')) return { kod: 400, hata: 'Video bulunamadı, tekrar yükleyin.' };
    let foto = null;
    if (fotoVeri) {
      const m = /^data:image\/[a-z]+;base64,(.+)$/.exec(fotoVeri);
      if (!m) return { kod: 400, hata: 'Fotoğraf okunamadı.' };
      const buf = Buffer.from(m[1], 'base64');
      if (buf.length > 2 * 1024 * 1024) return { kod: 400, hata: 'Fotoğraf en fazla 2 MB olabilir.' };
      const tur = resimTuru(buf);
      if (!tur) return { kod: 400, hata: 'Sadece JPG, PNG ya da WEBP fotoğraf yüklenebilir.' };
      foto = await db.uploadPinImage(`muzbir/${yazar.uyeId}/${Date.now()}-${crypto.randomUUID()}.${tur.ext}`, buf, tur.type);
      if (!foto) return { kod: 500, hata: 'Fotoğraf yüklenemedi, tekrar deneyin.' };
    }
    const p = await akisYaz((liste) => {
      const fotolar = foto ? [foto, ...fotoAdresleri] : fotoAdresleri;
      const yeni = { id: crypto.randomUUID(), ...yazar, metin, fotolar, foto: fotolar[0] || null, video, tarih: new Date().toISOString(), begeniler: [], yorumlar: [] };
      liste.push(yeni);
      if (liste.length > AKIS_SINIRI) liste.sort((a, b) => a.tarih.localeCompare(b.tarih)).splice(0, liste.length - AKIS_SINIRI);
      return yeni;
    });
    return { kod: 200, p };
  }
  function medyaSil(p) {
    const f = fotolarOf(p); if (f.length) db.deletePinImages(f).catch(() => {});
    if (p.video) db.deleteAdMedia([p.video]).catch(() => {});
  }

  app.post('/muzbir/api/paylasim', express.json({ limit: '3mb' }), async (req, res) => {
    try {
      const ben = await uyeBul(req);
      if (!ben) return res.status(401).json({ hata: 'Paylaşım yapmak için giriş yapın.' });
      if (paylasimSiniri('p:' + ben.id, 10)) return res.status(429).json({ hata: 'Bir saatte en fazla 10 paylaşım yapabilirsiniz.' });
      const r = await paylasimOlustur({ uyeId: ben.id, ad: `${ben.ad} ${ben.soyad}`, no: ben.no }, req.body);
      if (r.kod !== 200) return res.status(r.kod).json({ hata: r.hata });
      res.json({ paylasim: disaPaylasim(r.p, ben) });
    } catch (e) {
      console.error('Muzbir paylaşım hatası:', e.message);
      res.status(500).json({ hata: 'Paylaşım yapılamadı.' });
    }
  });

  // Yönetim adına paylaşım
  app.post('/muzbir/api/yonetim/paylas', express.json({ limit: '3mb' }), async (req, res) => {
    if (!yoneticiMi(req)) return res.status(401).json({ hata: 'Şifre yanlış.' });
    try {
      const r = await paylasimOlustur({ uyeId: 'yonetim', ad: 'Muzbir Yönetimi', no: null, yonetim: true }, req.body);
      if (r.kod !== 200) return res.status(r.kod).json({ hata: r.hata });
      res.json({ paylasim: disaPaylasim(r.p, null) });
    } catch (e) {
      console.error('Muzbir yönetim paylaşım hatası:', e.message);
      res.status(500).json({ hata: 'Paylaşım yapılamadı.' });
    }
  });

  app.post('/muzbir/api/paylasim/:id/:islem', express.json({ limit: '10kb' }), async (req, res) => {
    try {
      const ben = await uyeBul(req);
      if (!ben) return res.status(401).json({ hata: 'Beğenmek ve yorum yapmak için üye girişi yapın.' });
      const { id, islem } = req.params;
      if (islem === 'yorum') {
        const metin = String(req.body?.metin || '').trim();
        if (!metin) return res.status(400).json({ hata: 'Yorum boş olamaz.' });
        if (metin.length > 1000) return res.status(400).json({ hata: 'Yorum en fazla 1000 karakter olabilir.' });
        if (paylasimSiniri('y:' + ben.id, 60)) return res.status(429).json({ hata: 'Çok hızlı yorum yapıyorsunuz, biraz bekleyin.' });
      }
      const sonuc = await akisYaz((liste) => {
        const p = liste.find((x) => x.id === id);
        if (!p) return { kod: 404 };
        p.begeniler = p.begeniler || []; p.yorumlar = p.yorumlar || [];
        if (islem === 'begen') {
          const i = p.begeniler.indexOf(ben.id);
          if (i >= 0) p.begeniler.splice(i, 1); else p.begeniler.push(ben.id);
        } else if (islem === 'yorum') {
          if (p.yorumlar.length >= 300) return { kod: 400, hata: 'Bu paylaşım yorum sınırına ulaştı.' };
          p.yorumlar.push({ id: crypto.randomUUID(), uyeId: ben.id, ad: `${ben.ad} ${ben.soyad}`, no: ben.no, metin: String(req.body.metin).trim(), tarih: new Date().toISOString() });
        } else if (islem === 'yorum-sil') {
          const i = p.yorumlar.findIndex((y) => y.id === req.body?.yorumId && (y.uyeId === ben.id || p.uyeId === ben.id));
          if (i < 0) return { kod: 403, hata: 'Bu yorumu silemezsiniz.' };
          p.yorumlar.splice(i, 1);
        } else if (islem === 'sil') {
          if (p.uyeId !== ben.id) return { kod: 403, hata: 'Sadece kendi paylaşımınızı silebilirsiniz.' };
          liste.splice(liste.indexOf(p), 1);
          medyaSil(p);
          return { kod: 200, silindi: true };
        } else return { kod: 400, hata: 'Geçersiz işlem.' };
        return { kod: 200, paylasim: p };
      });
      if (sonuc.kod !== 200) return res.status(sonuc.kod).json({ hata: sonuc.hata || 'Paylaşım bulunamadı.' });
      res.json(sonuc.silindi ? { silindi: true } : { paylasim: disaPaylasim(sonuc.paylasim, ben) });
    } catch (e) {
      console.error('Muzbir akış hatası:', e.message);
      res.status(500).json({ hata: 'İşlem yapılamadı.' });
    }
  });

  // ---- Ziyaretçi ve çevrimiçi sayısı ----
  // Toplam: tarayıcı ilk kez gelince bir kez sayılır. Çevrimiçi: son 60 sn içinde nabız gönderenler.
  const SAYAC_DOSYA = 'muzbir-sayac.json';
  let sayac = null;
  let sayacZamanlayici = null;
  const cevrimici = new Map();
  async function sayacYukle() {
    if (!sayac) {
      const v = await db.getPrivateJson(SAYAC_DOSYA).catch(() => null);
      sayac = { toplam: Number(v?.toplam) || 0 };
    }
    return sayac;
  }
  app.post('/muzbir/api/nabiz', express.json({ limit: '1kb' }), async (req, res) => {
    const id = String(req.body?.id || '').slice(0, 64);
    const s = await sayacYukle();
    if (/^[a-z0-9-]{8,64}$/i.test(id)) {
      if (req.body?.yeni === true && !cevrimici.has(id)) {
        s.toplam += 1;
        clearTimeout(sayacZamanlayici);
        sayacZamanlayici = setTimeout(() => db.savePrivateJson(SAYAC_DOSYA, sayac).catch((e) => console.error('Muzbir sayaç kaydedilemedi:', e.message)), 2000);
      }
      cevrimici.set(id, Date.now());
    }
    const sinir = Date.now() - 60 * 1000;
    for (const [k, t] of cevrimici) if (t < sinir) cevrimici.delete(k);
    res.json({ toplam: s.toplam, cevrimici: Math.max(1, cevrimici.size) });
  });

  // ---- Yönetim: üyeler ve fikirler (şifreyle) ----
  const yoneticiSifresi = () => process.env.MUZBIR_ADMIN_SIFRE || process.env.ADMIN_PASSWORD || '';
  function yoneticiMi(req) {
    const beklenen = yoneticiSifresi();
    const gelen = String(req.headers['x-yonetici-sifre'] || '');
    if (!beklenen || !gelen) return false;
    const a = crypto.createHash('sha256').update(gelen).digest();
    const b = crypto.createHash('sha256').update(beklenen).digest();
    return crypto.timingSafeEqual(a, b);
  }
  app.get('/muzbir/api/yonetim', async (req, res) => {
    if (sinirAsildi('yonetim:' + getIp(req)) && !yoneticiMi(req)) return res.status(429).json({ hata: 'Çok fazla deneme. Biraz sonra tekrar deneyin.' });
    if (!yoneticiMi(req)) return res.status(401).json({ hata: 'Şifre yanlış.' });
    try {
      const hepsi = await yukle(); const uyeListe = hepsi.map((u) => ({ id: u.id, no: u.no, ad: u.ad, soyad: u.soyad, telefon: u.telefon, tarih: u.tarih, davetEden: hepsi.find((x) => x.id === u.davetEden)?.no, davetSayisi: hepsi.filter((x) => x.davetEden === u.id).length })).sort((a, b) => a.no - b.no);
      const f = await db.getPrivateJson(FIKIR_DOSYA);
      const fikirler = (Array.isArray(f) ? f : []).map(({ id, ad, telefon, metin, tarih, okundu }) => ({ id, ad, telefon, metin, tarih, okundu: !!okundu }));
      res.json({ uyeler: uyeListe.reverse(), fikirler: fikirler.reverse() });
    } catch (e) {
      console.error('Muzbir yönetim hatası:', e.message);
      res.status(500).json({ hata: 'Bilgiler okunamadı.' });
    }
  });
  // Muzbir'e Sor: yapay zekalı yardım sohbeti (muzbir-sor.js)
  const sor = require('./muzbir-sor')(app, { db, uyeBul, yoneticiMi, akisYukle, uyeleriYukle: yukle, motorlar });

  // Üye düzenle / sil (yönetici)
  app.post('/muzbir/api/yonetim/uye', express.json({ limit: '4kb' }), async (req, res) => {
    if (!yoneticiMi(req)) return res.status(401).json({ hata: 'Şifre yanlış.' });
    const { id, islem } = req.body || {};
    try {
      const sonuc = await (kuyruk = kuyruk.catch(() => {}).then(async () => {
        const liste = await yukle();
        const i = liste.findIndex((u) => u.id === id);
        if (i < 0) return { kod: 404, hata: 'Üye bulunamadı.' };
        if (islem === 'sil') {
          liste.splice(i, 1);
          sor.uyeyiUnut(id).catch(() => {});
        } else {
          const u = liste[i];
          const ad = temizAd(req.body.ad), soyad = temizAd(req.body.soyad);
          const telefon = temizTelefon(req.body.telefon);
          const no = Number(req.body.no);
          const sifre = String(req.body.sifre || '');
          if (ad.length < 2 || ad.length > 50 || soyad.length < 2 || soyad.length > 50) return { kod: 400, hata: 'Ad ve soyad 2–50 harf olmalı.' };
          if (!telefon) return { kod: 400, hata: 'Telefon 05XX XXX XX XX biçiminde olmalı.' };
          if (liste.some((x) => x.id !== id && x.telefon === telefon)) return { kod: 409, hata: 'Bu telefon başka bir üyede kayıtlı.' };
          if (!Number.isInteger(no) || no < 1 || no > 999999) return { kod: 400, hata: 'Üye numarası pozitif bir sayı olmalı.' };
          if (liste.some((x) => x.id !== id && x.no === no)) return { kod: 409, hata: `#${no} numarası başka bir üyede.` };
          if (sifre && (sifre.length < 6 || sifre.length > 100)) return { kod: 400, hata: 'Yeni şifre en az 6 karakter olmalı.' };
          Object.assign(u, { ad, soyad, telefon, no });
          if (sifre) {
            const tuz = crypto.randomBytes(16).toString('hex');
            u.sifre = `${tuz}:${crypto.scryptSync(sifre, tuz, 64).toString('hex')}`;
            u.oturumlar = [];
          }
        }
        await db.savePrivateJson(DOSYA, liste);
        return { kod: 200 };
      }).catch((e) => { uyeler = null; throw e; }));
      if (sonuc.kod !== 200) return res.status(sonuc.kod).json({ hata: sonuc.hata });
      res.json({ tamam: true });
    } catch (e) {
      console.error('Muzbir üye düzenleme hatası:', e.message);
      res.status(500).json({ hata: 'İşlem yapılamadı.' });
    }
  });

  // Paylaşımları yönet (yönetici): listele, paylaşım ya da yorum sil
  app.get('/muzbir/api/yonetim/akis', async (req, res) => {
    if (!yoneticiMi(req)) return res.status(401).json({ hata: 'Şifre yanlış.' });
    const liste = (await akisYukle()).slice().sort((a, b) => b.tarih.localeCompare(a.tarih));
    res.json({ paylasimlar: liste.map((p) => ({ ...disaPaylasim(p, null), yorumlar: (p.yorumlar || []).map((y) => ({ id: y.id, metin: y.metin, tarih: y.tarih, yazar: { ad: y.ad, no: y.no } })) })) });
  });
  // Yönetici her paylaşımın yazısını ve fotoğraflarını düzeltebilir, videosunu kaldırabilir. Duvarda düzenlendiği yazar
  app.post('/muzbir/api/yonetim/paylasim-duzenle', async (req, res) => {
    if (!yoneticiMi(req)) return res.status(401).json({ hata: 'Şifre yanlış.' });
    const { id, videoSil } = req.body || {};
    const metin = String(req.body?.metin || '').trim();
    const fotolar = [...new Set((Array.isArray(req.body?.fotolar) ? req.body.fotolar : []).map(String))];
    if (metin.length > 3000) return res.status(400).json({ hata: 'Paylaşım en fazla 3000 karakter olabilir.' });
    if (fotolar.length > 10) return res.status(400).json({ hata: 'Bir paylaşıma en fazla 10 fotoğraf eklenebilir.' });
    try {
      const onEk = db.pinImageUrlPrefix() + 'muzbir/';
      const r = await akisYaz((liste) => {
        const p = liste.find((x) => x.id === id);
        if (!p) return { kod: 404, hata: 'Paylaşım bulunamadı. Üye silmiş olabilir.' };
        const eski = fotolarOf(p);
        if (fotolar.some((u) => !u.startsWith(onEk) && !eski.includes(u))) return { kod: 400, hata: 'Fotoğraf bulunamadı, tekrar yükleyin.' };
        const video = videoSil === true ? null : p.video || null;
        if (!metin && !fotolar.length && !video) return { kod: 400, hata: 'Paylaşım boş kalamaz. Tamamen kaldırmak için silin.' };
        if (metin === (p.metin || '') && video === (p.video || null) && fotolar.join() === eski.join()) return { kod: 200, p };
        const silinen = { fotolar: eski.filter((u) => !fotolar.includes(u)), video: video ? null : p.video };
        Object.assign(p, { metin, fotolar, foto: fotolar[0] || null, video, duzenlendi: new Date().toISOString() });
        return { kod: 200, p, silinen };
      });
      if (r.kod !== 200) return res.status(r.kod).json({ hata: r.hata });
      if (r.silinen) medyaSil(r.silinen);   // dosyalar ancak değişiklik kaydedilince silinir
      res.json({ paylasim: disaPaylasim(r.p, null) });
    } catch (e) {
      console.error('Muzbir paylaşım düzenleme hatası:', e.message);
      res.status(500).json({ hata: 'Kaydedilemedi, tekrar deneyin.' });
    }
  });
  app.post('/muzbir/api/yonetim/paylasim', express.json({ limit: '2kb' }), async (req, res) => {
    if (!yoneticiMi(req)) return res.status(401).json({ hata: 'Şifre yanlış.' });
    const { id, yorumId } = req.body || {};
    try {
      const ok = await akisYaz((liste) => {
        const p = liste.find((x) => x.id === id);
        if (!p) return false;
        if (yorumId) { p.yorumlar = (p.yorumlar || []).filter((y) => y.id !== yorumId); return true; }
        liste.splice(liste.indexOf(p), 1);
        medyaSil(p);
        return true;
      });
      if (!ok) return res.status(404).json({ hata: 'Paylaşım bulunamadı.' });
      res.json({ tamam: true });
    } catch (e) {
      res.status(500).json({ hata: 'İşlem yapılamadı.' });
    }
  });

  app.post('/muzbir/api/yonetim/fikir', express.json({ limit: '2kb' }), async (req, res) => {
    if (!yoneticiMi(req)) return res.status(401).json({ hata: 'Şifre yanlış.' });
    const { id, islem } = req.body || {};
    try {
      await (fikirKuyruk = fikirKuyruk.catch(() => {}).then(async () => {
        const v = await db.getPrivateJson(FIKIR_DOSYA);
        let liste = Array.isArray(v) ? v : [];
        if (islem === 'sil') liste = liste.filter((x) => x.id !== id);
        else { const x = liste.find((y) => y.id === id); if (x) x.okundu = islem === 'okundu'; }
        await db.savePrivateJson(FIKIR_DOSYA, liste);
      }));
      res.json({ tamam: true });
    } catch (e) {
      res.status(500).json({ hata: 'İşlem yapılamadı.' });
    }
  });

  // Paylaşım bağlantısı (?p=...) WhatsApp vb. önizlemesinde o paylaşımın yazısı ve fotoğrafı görünsün
  const INDEX = path.join(__dirname, 'muzbir', 'index.html');
  const ogKac = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // muzbir.com/sor: sayfa açılınca "Muzbir'e Sor" sohbeti açılır (muzbir/sor.js), önizlemesi kendine özeldir
  app.get('/muzbir/sor', async (req, res, next) => {
    try {
      const og = [
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="Muzbir">',
        '<meta property="og:url" content="https://muzbir.com/sor">',
        `<meta property="og:title" content="${ogKac("Muzbir'e Sor: muz hakkında sorunuzu sorun")}">`,
        '<meta property="og:description" content="Sulama, gübreleme, don riski ve hava durumu. Yazarak ya da konuşarak sorun, hemen cevaplasın. Üyelik ücretsiz.">',
        '<meta property="og:image" content="https://muzbir.com/img/sor-paylas.jpg">',
        '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
        '<meta name="twitter:card" content="summary_large_image">',
      ].join('\n');
      const html = (await fs.promises.readFile(INDEX, 'utf8')).replace(/<!--og-->[\s\S]*?<!--\/og-->/, og);
      res.set('Cache-Control', 'no-cache').type('html').send(html);
    } catch (e) { next(); }
  });
  app.get(['/muzbir/', '/muzbir/index.html'], async (req, res, next) => {
    const id = String(req.query.p || '');
    if (!id) return next();
    try {
      const p = (await akisYukle()).find((x) => x.id === id);
      if (!p) return next();
      const fl = fotolarOf(p);
      const tur = p.video ? ' bir video' : fl.length > 1 ? ` ${fl.length} fotoğraf` : fl.length ? ' bir fotoğraf' : '';
      const ozet = String(p.metin || '').replace(/\s+/g, ' ').trim();
      const baslik = `${p.ad} Muzbir'de${tur} paylaştı`;
      const aciklama = ozet ? (ozet.length > 200 ? ozet.slice(0, 197) + '…' : ozet) : 'Muz üreticilerinin buluşma yeri: muzbir.com';
      const resim = fl[0] || 'https://muzbir.com/img/paylas.jpg';
      const og = [
        '<meta property="og:type" content="article">',
        '<meta property="og:site_name" content="Muzbir">',
        `<meta property="og:url" content="https://muzbir.com/?p=${ogKac(p.id)}">`,
        `<meta property="og:title" content="${ogKac(baslik)}">`,
        `<meta property="og:description" content="${ogKac(aciklama)}">`,
        `<meta property="og:image" content="${ogKac(resim)}">`,
        fl.length ? '' : '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
        p.video ? `<meta property="og:video" content="${ogKac(p.video)}">` : '',
        '<meta name="twitter:card" content="summary_large_image">',
      ].join('\n');
      const html = (await fs.promises.readFile(INDEX, 'utf8')).replace(/<!--og-->[\s\S]*?<!--\/og-->/, og);
      res.set('Cache-Control', 'no-cache').type('html').send(html);
    } catch (e) { next(); }
  });

  app.get('/muzbir', (req, res, next) => (req.originalUrl.split('?')[0] === '/muzbir' ? res.redirect(301, '/muzbir/') : next()));
  app.use('/muzbir', express.static(path.join(__dirname, 'muzbir')));
};
