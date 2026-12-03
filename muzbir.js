// newhal.com/muzbir: muz birlikleri rehberi ve üyelik.
// Üyeler herkese kapalı depoda tek dosyada tutulur; şifreler yalnızca karma (scrypt) olarak saklanır.
const express = require('express');
const path = require('path');
const crypto = require('crypto');

const DOSYA = 'muzbir-uyeler.json';
const SAATLIK_SINIR = 5; // bir kişi saatte en fazla 5 kayıt denemesi

module.exports = function muzbir(app, { db, getIp }) {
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

      const sonuc = await (kuyruk = kuyruk.then(async () => {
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
    await (kuyruk = kuyruk.then(async () => {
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
      await (kuyruk = kuyruk.then(async () => {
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
      await (fikirKuyruk = fikirKuyruk.then(async () => {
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
  // Üye düzenle / sil (yönetici)
  app.post('/muzbir/api/yonetim/uye', express.json({ limit: '4kb' }), async (req, res) => {
    if (!yoneticiMi(req)) return res.status(401).json({ hata: 'Şifre yanlış.' });
    const { id, islem } = req.body || {};
    try {
      const sonuc = await (kuyruk = kuyruk.then(async () => {
        const liste = await yukle();
        const i = liste.findIndex((u) => u.id === id);
        if (i < 0) return { kod: 404, hata: 'Üye bulunamadı.' };
        if (islem === 'sil') {
          liste.splice(i, 1);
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

  app.post('/muzbir/api/yonetim/fikir', express.json({ limit: '2kb' }), async (req, res) => {
    if (!yoneticiMi(req)) return res.status(401).json({ hata: 'Şifre yanlış.' });
    const { id, islem } = req.body || {};
    try {
      await (fikirKuyruk = fikirKuyruk.then(async () => {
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

  app.get('/muzbir', (req, res, next) => (req.originalUrl.split('?')[0] === '/muzbir' ? res.redirect(301, '/muzbir/') : next()));
  app.use('/muzbir', express.static(path.join(__dirname, 'muzbir')));
};
