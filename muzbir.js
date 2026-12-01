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
    }
    return uyeler;
  }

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
        liste.push({ id: crypto.randomUUID(), ad, soyad, telefon, sifre: `${tuz}:${karma}`, tarih: new Date().toISOString() });
        await db.savePrivateJson(DOSYA, liste);
        return 'tamam';
      }).catch((e) => { uyeler = null; throw e; }));

      if (sonuc === 'var') return res.status(409).json({ hata: 'Bu telefon numarasıyla zaten üye olunmuş.' });
      res.json({ tamam: true, ad });
    } catch (e) {
      console.error('Muzbir üyelik hatası:', e.message);
      res.status(500).json({ hata: 'Şu an kayıt yapılamadı. Lütfen tekrar deneyin.' });
    }
  });

  app.get('/muzbir', (req, res, next) => (req.originalUrl.split('?')[0] === '/muzbir' ? res.redirect(301, '/muzbir/') : next()));
  app.use('/muzbir', express.static(path.join(__dirname, 'muzbir')));
};
