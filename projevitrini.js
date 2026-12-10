// newhal.com/projevitrini: projeleri görüntülenmeye göre büyüyen toplar olarak gösteren vitrin.
// Kaynak proje: ANTIGRAVITY/Projeler/Proje_Vitrini. Sayfalar projevitrini/ klasöründe.
// Veriler (sayaç, başvuru, onay) herkese kapalı depoda tek dosyada tutulur.
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const KLASOR = path.join(__dirname, 'projevitrini');
const DOSYA = 'projevitrini.json';
const TEKRAR_SAYMA_MS = 30 * 60 * 1000; // aynı kişi aynı projeyi 30 dk içinde bir kez sayılır
const BASVURU_SINIRI = 5; // bir kişi saatte en fazla 5 başvuru
const LOGO_DOSYA = 'projevitrini-logolar.json';
const HESAP_DOSYA = 'projevitrini-kullanicilar.json'; // { gizli, kullanicilar: { ad: { tuz, ozet, tarih } } }
const OTURUM_SURESI = 30 * 24 * 3600e3;
const LOGO_SINIRI = 150 * 1024; // küçültülmüş logo en fazla 150 KB
// Doping paketleri: Telegram Yıldızı (XTR) ile ödenir. kat: topun büyüme oranı
const DOPING_PAKETLERI = {
  mini: { ad: 'Mini Doping', ikon: '🔥', yildiz: 50, gun: 1, seviye: 1 },
  super: { ad: 'Süper Doping', ikon: '🚀', yildiz: 150, gun: 3, seviye: 2 },
  mega: { ad: 'Mega Doping', ikon: '👑', yildiz: 350, gun: 7, seviye: 3 },
};
const ODEME_DOSYA = 'projevitrini-odeme.json'; // { token, botAdi, gizli }
const RENKLER = ['#ff6b4a', '#4a9dff', '#c86bff', '#2fd08a', '#ffc53d', '#ff4f8b', '#3dd6d0', '#ff9f43', '#8a7dff', '#9be15d'];

module.exports = function projeVitrini(app, { db, webpush, vapidAnahtari }) {
  const router = express.Router();
  const yoneticiSifresi = () => process.env.VITRIN_ADMIN_SIFRE || process.env.ADMIN_PASSWORD || '';

  // ---- Ziyaretçilere tarayıcı bildirimi ----
  // Newhal'in bildirim anahtarları kullanılır; vitrin abonelikleri ayrı dosyada durur.
  const ABONE_DOSYA = 'projevitrini-abonelikler.json';
  const ABONE_SINIRI = 20000;
  let abonelikler = null;
  let aboneYukleniyor = null;
  async function aboneHazirla() {
    if (abonelikler) return abonelikler;
    if (!aboneYukleniyor) {
      aboneYukleniyor = db.getPrivateJson(ABONE_DOSYA)
        .then((v) => (abonelikler = Array.isArray(v) ? v : []))
        .finally(() => { aboneYukleniyor = null; });
    }
    return aboneYukleniyor;
  }
  let aboneZamanlayici = null;
  function aboneKaydet() {
    clearTimeout(aboneZamanlayici);
    aboneZamanlayici = setTimeout(() => {
      db.savePrivateJson(ABONE_DOSYA, abonelikler).catch((e) => console.error('Vitrin abonelikleri kaydedilemedi:', e.message));
    }, 1000);
  }
  function aboneDogrula(s) {
    if (!s || typeof s !== 'object') return null;
    const endpoint = String(s.endpoint || '');
    const keys = s.keys || {};
    if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000) return null;
    if (typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string' || keys.p256dh.length > 200 || keys.auth.length > 100) return null;
    return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
  }
  async function herkeseBildir(icerik) {
    try {
      if (!webpush || !vapidAnahtari || !(await vapidAnahtari())) return;
      const liste = await aboneHazirla();
      const gidecek = liste.slice();
      const olu = new Set();
      for (let i = 0; i < gidecek.length; i += 25) {
        await Promise.all(gidecek.slice(i, i + 25).map(async (s) => {
          try {
            await webpush.sendNotification(s, JSON.stringify(icerik), { TTL: 24 * 3600 });
          } catch (e) {
            if (e.statusCode === 404 || e.statusCode === 410) olu.add(s.endpoint);
          }
        }));
      }
      if (olu.size) {
        abonelikler = abonelikler.filter((s) => !olu.has(s.endpoint));
        aboneKaydet();
      }
      console.log(`Vitrin bildirimi: ${gidecek.length - olu.size} kişiye gitti, ${olu.size} eski abonelik silindi.`);
    } catch (e) {
      console.error('Vitrin bildirimi gönderilemedi:', e.message);
    }
  }

  // ---- Durum: depodan bir kez yüklenir, değişince kısa gecikmeyle geri yazılır ----
  let durum = null;
  let yukleniyor = null;
  // Logolar ayrı dosyada: kimlik -> "data:image/...;base64,..." (sayaç dosyası şişmesin)
  let logolar = {};
  const logoBilgi = new Map(); // kimlik -> { tur, veri, surum }
  async function hazirla() {
    if (durum) return durum;
    if (!yukleniyor) {
      yukleniyor = Promise.all([db.getPrivateJson(DOSYA), db.getPrivateJson(LOGO_DOSYA), db.getPrivateJson(HESAP_DOSYA)]).then(([v, l, h]) => {
        hesaplar = { gizli: '', kullanicilar: {}, ...(h || {}) };
        if (!hesaplar.gizli) { hesaplar.gizli = crypto.randomBytes(32).toString('hex'); hesapKaydet(); }
        logolar = l && typeof l === 'object' ? l : {};
        logoBilgi.clear();
        for (const [id, d] of Object.entries(logolar)) { const b = logoCoz(d); if (b) logoBilgi.set(id, b); }
        durum = { sayaclar: {}, basvurular: [], onaylananlar: [], gizlenenler: [], duzenlemeler: {}, dopingler: {}, odemeler: [], yatirimlar: {}, bekleyenYildiz: {}, ...(v || {}) };
        if (!durum.bekleyenYildiz || typeof durum.bekleyenYildiz !== 'object') durum.bekleyenYildiz = {};
        if (!durum.yatirimlar || typeof durum.yatirimlar !== 'object') durum.yatirimlar = {};
        if (!durum.dopingler || typeof durum.dopingler !== 'object') durum.dopingler = {};
        if (!Array.isArray(durum.odemeler)) durum.odemeler = [];
        return durum;
      }).finally(() => { yukleniyor = null; });
    }
    return yukleniyor; // depo okunamazsa hata fırlatır; boş sanıp üzerine yazmayız
  }
  // Yalnız png, jpeg ve webp kabul edilir; dosyanın ilk baytları türüyle uyuşmalı
  function logoCoz(d) {
    const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(d || ''));
    if (!m) return null;
    const veri = Buffer.from(m[2], 'base64');
    if (!veri.length || veri.length > LOGO_SINIRI) return null;
    const imza = { png: [0x89, 0x50, 0x4e, 0x47], jpeg: [0xff, 0xd8, 0xff], webp: [0x52, 0x49, 0x46, 0x46] }[m[1]];
    if (!imza.every((b, i) => veri[i] === b)) return null;
    if (m[1] === 'webp' && veri.toString('ascii', 8, 12) !== 'WEBP') return null;
    return { tur: 'image/' + m[1], veri, surum: crypto.createHash('sha1').update(veri).digest('hex').slice(0, 10) };
  }
  let logoZamanlayici = null;
  function logoKaydet() {
    clearTimeout(logoZamanlayici);
    logoZamanlayici = setTimeout(() => {
      db.savePrivateJson(LOGO_DOSYA, logolar).catch((e) => console.error('Vitrin logoları kaydedilemedi:', e.message));
    }, 1000);
  }
  function logoKoy(id, d) {
    const b = logoCoz(d);
    if (!b) return false;
    logolar[id] = d; logoBilgi.set(id, b); logoKaydet();
    return true;
  }
  function logoSil(id) {
    if (!(id in logolar)) return;
    delete logolar[id]; logoBilgi.delete(id); logoKaydet();
  }
  // ---- Proje sahibi hesapları ----
  let hesaplar = { gizli: '', kullanicilar: {} };
  let hesapZamanlayici = null;
  function hesapKaydet() {
    clearTimeout(hesapZamanlayici);
    hesapZamanlayici = setTimeout(() => {
      db.savePrivateJson(HESAP_DOSYA, hesaplar).catch((e) => console.error('Vitrin hesapları kaydedilemedi:', e.message));
    }, 500);
  }
  const kullaniciAdiTemizle = (v) => String(v || '').trim().toLocaleLowerCase('tr-TR').replace(/^@/, '');
  const kullaniciAdiGecerli = (k) => /^[a-z0-9_.]{3,24}$/.test(k);
  const sifreOzeti = (sifre, tuz) => new Promise((coz, reddet) =>
    crypto.scrypt(String(sifre), tuz, 32, (h, o) => (h ? reddet(h) : coz(o.toString('hex')))));
  async function sifreDogru(kayit, sifre) {
    const a = Buffer.from(await sifreOzeti(sifre, kayit.tuz), 'hex');
    const b = Buffer.from(kayit.ozet, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  async function hesapAc(k, sifre) {
    const tuz = crypto.randomBytes(16).toString('hex');
    hesaplar.kullanicilar[k] = { tuz, ozet: await sifreOzeti(sifre, tuz), tarih: new Date().toISOString() };
    hesapKaydet();
  }
  const imzala = (metin) => crypto.createHmac('sha256', hesaplar.gizli).update(metin).digest('base64url');
  function oturumUret(k) {
    // sürüm: şifre değişince eski oturumlar kapansın diye
    const govde = Buffer.from(`${k}|${Date.now() + OTURUM_SURESI}|${hesaplar.kullanicilar[k].os || 0}`).toString('base64url');
    return govde + '.' + imzala(govde);
  }
  function oturumCoz(req) {
    const [govde, imza] = String(req.headers['x-oturum'] || '').split('.');
    if (!govde || !imza || !hesaplar.gizli) return '';
    const a = Buffer.from(imza), b = Buffer.from(imzala(govde));
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return '';
    const [k, bitis, surum = '0'] = Buffer.from(govde, 'base64url').toString().split('|');
    const kayit = Object.hasOwn(hesaplar.kullanicilar, k) ? hesaplar.kullanicilar[k] : null;
    return Number(bitis) > Date.now() && kayit && String(kayit.os || 0) === surum ? k : '';
  }
  // Şifre denemesi: bir kişi 15 dakikada en fazla 10 kez yanlış girebilir
  const yanlisGirisler = new Map();
  const girisKilitli = (ip) => (yanlisGirisler.get(ip) || []).filter((t) => Date.now() - t < 15 * 60e3).length >= 10;
  const yanlisGirisYaz = (ip) => yanlisGirisler.set(ip, [...(yanlisGirisler.get(ip) || []).filter((t) => Date.now() - t < 15 * 60e3), Date.now()]);
  // Başvuruda yazılan kullanıcı adı ve şifre: yeni ise hesap açılır, varsa şifresi doğru olmalı
  async function basvuruHesabi(req, govde) {
    const oturum = oturumCoz(req);
    if (oturum) return { kullanici: oturum };
    if (!govde.kullanici && !govde.sifre) return {};
    const k = kullaniciAdiTemizle(govde.kullanici);
    const sifre = String(govde.sifre || '');
    if (!kullaniciAdiGecerli(k)) return { hata: 'Kullanıcı adı 3 ile 24 karakter olmalı. Harf, rakam, nokta ve alt çizgi kullanılabilir.' };
    if (sifre.length < 6 || sifre.length > 100) return { hata: 'Şifre en az 6 karakter olmalı.' };
    const ip = istemciIp(req);
    if (girisKilitli(ip)) return { hata: 'Çok fazla yanlış deneme oldu. 15 dakika sonra tekrar dene.', kod: 429 };
    const kayit = Object.hasOwn(hesaplar.kullanicilar, k) ? hesaplar.kullanicilar[k] : null;
    if (kayit) {
      if (!(await sifreDogru(kayit, sifre))) {
        yanlisGirisYaz(ip);
        return { hata: 'Bu kullanıcı adı alınmış. Senin hesabınsa şifreni doğru yaz, değilse başka bir ad seç.' };
      }
      return { kullanici: k };
    }
    await hesapAc(k, sifre);
    return { kullanici: k, yeni: true };
  }
  // Bir kullanıcının projeleri: onay bekleyen, vitrinde ve kaldırılan
  function sahipProjeleri(k) {
    const gizli = new Set(durum.gizlenenler);
    const yayinda = new Map(projeListesi().map((p) => [p.id, p]));
    const bekleyen = durum.basvurular.filter((b) => b.sahip === k).map((b) => ({
      id: b.id, ad: b.ad, aciklama: b.aciklama, etiketler: b.etiketler || [], link: b.link, renk: b.renk,
      logo: logoAdresi(b.id), durum: 'bekliyor', goruntulenme: 0,
    }));
    const onayli = durum.onaylananlar.filter((o) => o.sahip === k).map((o) => (gizli.has(o.id) || !yayinda.has(o.id)
      ? { id: o.id, ad: o.ad, aciklama: o.aciklama, etiketler: o.etiketler || [], link: o.link, renk: o.renk, logo: logoAdresi(o.id), durum: 'kaldirildi', goruntulenme: 0 }
      : { ...yayinda.get(o.id), durum: 'yayinda' }));
    return [...bekleyen, ...onayli];
  }
  const logoAdresi = (id) => (logoBilgi.has(id) ? `api/logo/${encodeURIComponent(id)}?v=${logoBilgi.get(id).surum}` : '');
  let kayitZamanlayici = null;
  function kaydet() {
    clearTimeout(kayitZamanlayici);
    kayitZamanlayici = setTimeout(() => {
      db.savePrivateJson(DOSYA, durum).catch((e) => console.error('Proje vitrini kaydedilemedi:', e.message));
    }, 1500);
  }

  // ---- Telegram bildirimleri ----
  // Bot bilgisi yönetim sayfasından girilir, herkese kapalı depoda ayrı dosyada durur, sayfaya hiç gönderilmez.
  const TG_DOSYA = 'projevitrini-telegram.json';
  const SITE = (process.env.SITE_URL || 'https://newhal.com').replace(/\/$/, '');
  let tg = null; // { token, sohbet, sohbetAdi, botAdi, ziyaret: true, proje: true }
  let tgYuklendi = false;
  async function tgHazirla() {
    if (tgYuklendi) return tg;
    const v = await db.getPrivateJson(TG_DOSYA);
    tg = v && v.token ? v : null;
    if (!tg && process.env.VITRIN_TELEGRAM_TOKEN && process.env.VITRIN_TELEGRAM_SOHBET) {
      tg = { token: process.env.VITRIN_TELEGRAM_TOKEN, sohbet: process.env.VITRIN_TELEGRAM_SOHBET, ziyaret: true, proje: true };
    }
    tgYuklendi = true;
    return tg;
  }
  const tgKacir = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  async function tgCagir(token, yontem, govde) {
    const r = await fetch(`https://api.telegram.org/bot${token}/${yontem}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(govde || {}),
      signal: AbortSignal.timeout(10000),
    });
    const v = await r.json().catch(() => ({}));
    if (!v.ok) throw new Error(v.description || 'Telegram cevap vermedi');
    return v.result;
  }
  // Saatte en fazla 40 mesaj: kalabalık bir günde telefonun susmazsa diye
  let tgSaat = { bas: 0, adet: 0, uyarildi: false };
  async function tgGonder(tur, metin) {
    try {
      const ayar = await tgHazirla();
      if (!ayar || ayar[tur] === false) return;
      const simdi = Date.now();
      if (simdi - tgSaat.bas > 3600e3) tgSaat = { bas: simdi, adet: 0, uyarildi: false };
      if (tgSaat.adet >= 40) {
        if (tgSaat.uyarildi) return;
        tgSaat.uyarildi = true;
        metin = 'Bu saat çok hareketli. Bildirimler bir saatliğine durduruldu.';
      }
      tgSaat.adet++;
      await tgCagir(ayar.token, 'sendMessage', { chat_id: ayar.sohbet, text: metin, parse_mode: 'HTML', disable_web_page_preview: true });
    } catch (e) {
      console.error('Vitrin Telegram bildirimi gitmedi:', e.message);
    }
  }
  const saat = () => new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short' });
  function cihaz(ua) {
    ua = String(ua || '');
    const tur = /iPad|Tablet/i.test(ua) ? 'Tablet' : /Mobi|Android|iPhone/i.test(ua) ? 'Telefon' : 'Bilgisayar';
    const sistem = /iPhone|iPad|Mac OS/i.test(ua) ? 'Apple' : /Android/i.test(ua) ? 'Android' : /Windows/i.test(ua) ? 'Windows' : /Linux/i.test(ua) ? 'Linux' : '';
    return sistem ? `${tur} (${sistem})` : tur;
  }
  function nereden(ref) {
    try {
      const h = new URL(ref).hostname.replace(/^www\./, '');
      return h && !/newhal\.com$/.test(h) ? h : '';
    } catch { return ''; }
  }

  const hazirProjeler = () => JSON.parse(fs.readFileSync(path.join(KLASOR, 'projeler.json'), 'utf8'));
  function projeListesi() {
    const gizli = new Set(durum.gizlenenler);
    return [...hazirProjeler(), ...durum.onaylananlar]
      .filter((p) => !gizli.has(p.id))
      .map((p) => ({ ...p, ...(durum.duzenlemeler[p.id] || {}) }))
      .map((p) => ({
        id: p.id, ad: p.ad, aciklama: p.aciklama, etiketler: p.etiketler || [], link: p.link || '#', renk: p.renk,
        logo: logoAdresi(p.id),
        goruntulenme: (p.baslangicGoruntulenme || 0) + (durum.sayaclar[p.id] || 0),
        ...(dopingDurumu(p.id) ? { doping: dopingDurumu(p.id) } : {}),
        ...(yatirimOzeti(p.id) ? { yatirim: yatirimOzeti(p.id) } : {}),
      }));
  }
  // ---- Yatırım sözleri: para alınmaz, yalnız isim ve miktar kaydedilir ----
  const yatirimListesi = (id) => (Object.hasOwn(durum.yatirimlar, id) && Array.isArray(durum.yatirimlar[id]) ? durum.yatirimlar[id] : []);
  // Yıldızla yapılanlar sıralamada yaklaşık TL değeriyle karşılaştırılır (50 yıldız ≈ 50 TL)
  const YILDIZ_TL = 1;
  const yatirimDegeri = (y) => (y.yildiz ? y.yildiz * YILDIZ_TL : y.miktar || 0);
  const yatirimToplami = (l) => ({ toplam: l.reduce((t, y) => t + (y.miktar || 0), 0), yildiz: l.reduce((t, y) => t + (y.yildiz || 0), 0) });
  function yatirimOzeti(id) {
    const l = yatirimListesi(id);
    return l.length ? { ...yatirimToplami(l), sayi: l.length } : null;
  }
  // Herkese açık hali: iletişim bilgisi gösterilmez, büyük miktar üstte
  const yatirimGenel = (y) => ({ kimlik: y.kimlik, ad: y.gizli ? 'İsimsiz yatırımcı' : y.ad, ...(y.yildiz ? { yildiz: y.yildiz } : { miktar: y.miktar }), not: y.not || '', tarih: y.tarih });
  const yatirimSirala = (l) => l.slice().sort((a, b) => yatirimDegeri(b) - yatirimDegeri(a) || String(a.tarih).localeCompare(String(b.tarih)));
  const yatirimCevabi = (id) => { const l = yatirimListesi(id); return { ...yatirimToplami(l), liste: yatirimSirala(l).map(yatirimGenel) }; };
  function yatirimEkle(id, y) {
    if (!Object.hasOwn(durum.yatirimlar, id) || !Array.isArray(durum.yatirimlar[id])) durum.yatirimlar[id] = [];
    durum.yatirimlar[id].push(y);
  }
  function yatirimDogrula(g) {
    const ad = temizMetin(g.ad, 40);
    const miktar = Number(String(g.miktar == null ? '' : g.miktar).replace(/[^\d]/g, '').slice(0, 12));
    const iletisim = temizMetin(g.iletisim, 100);
    const not = temizMetin(g.not, 200);
    if (ad.length < 2) return { hata: 'Adını yaz.' };
    if (!Number.isSafeInteger(miktar) || miktar < 100) return { hata: 'Miktar en az 100 TL olmalı.' };
    if (miktar > 1e9) return { hata: 'Miktar çok yüksek görünüyor.' };
    if (iletisim.length < 5) return { hata: 'Proje sahibinin sana ulaşması için telefon ya da e-posta yaz.' };
    return { veri: { ad, miktar, iletisim, not, gizli: g.gizli === true } };
  }
  // Süresi dolmamış doping: { seviye, bitis }
  function dopingDurumu(id) {
    const d = Object.hasOwn(durum.dopingler, id) ? durum.dopingler[id] : null;
    return d && d.bitis > Date.now() ? { seviye: d.seviye, bitis: new Date(d.bitis).toISOString() } : null;
  }

  // ---- Yardımcılar ----
  const istemciIp = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  function yoneticiMi(req) {
    const dogru = yoneticiSifresi();
    if (!dogru) return false;
    const a = Buffer.from(String(req.headers['x-admin-sifre'] || ''));
    const b = Buffer.from(dogru);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const temizMetin = (v, en) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, en);
  function basvuruDogrula(g) {
    const ad = temizMetin(g.ad, 40);
    const aciklama = temizMetin(g.aciklama, 280);
    const iletisim = temizMetin(g.iletisim, 100);
    let link = temizMetin(g.link, 300);
    const etiketler = (Array.isArray(g.etiketler) ? g.etiketler : String(g.etiketler || '').split(','))
      .map((e) => temizMetin(e, 20)).filter(Boolean).slice(0, 4);
    if (ad.length < 2) return { hata: 'Proje adı en az 2 harf olmalı.' };
    if (aciklama.length < 10) return { hata: 'Açıklama en az 10 harf olmalı.' };
    if (link) {
      if (!/^https?:\/\//i.test(link)) link = 'https://' + link;
      try {
        const u = new URL(link);
        if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) throw 0;
        link = u.toString();
      } catch {
        return { hata: 'Link geçerli bir site adresi değil.' };
      }
    }
    const renk = /^#[0-9a-f]{6}$/i.test(g.renk) ? g.renk.toLowerCase() : RENKLER[Math.floor(Math.random() * RENKLER.length)];
    return { veri: { ad, aciklama, etiketler, link: link || '#', renk, iletisim } };
  }
  function kimlikUret(ad) {
    const harf = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };
    const kok = ad.toLocaleLowerCase('tr-TR').replace(/[çğıöşü]/g, (h) => harf[h])
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'proje';
    return kok + '-' + crypto.randomBytes(3).toString('hex');
  }

  const sonGorulme = new Map();
  const basvuruGecmisi = new Map();
  setInterval(() => {
    const simdi = Date.now();
    for (const [k, t] of sonGorulme) if (simdi - t > TEKRAR_SAYMA_MS) sonGorulme.delete(k);
    for (const [k, z] of basvuruGecmisi) {
      const kalan = z.filter((t) => simdi - t < 3600e3);
      kalan.length ? basvuruGecmisi.set(k, kalan) : basvuruGecmisi.delete(k);
    }
  }, 10 * 60 * 1000).unref();

  // ---- Sayfalar ----
  const sayfa = (ad) => (req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(KLASOR, ad));
  router.get('/', (req, res, next) => {
    // Göreli adresler doğru çalışsın diye sonda eğik çizgi şart
    if (!req.originalUrl.split('?')[0].endsWith('/')) {
      const q = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
      return res.redirect(301, '/projevitrini/' + q);
    }
    sayfa('index.html')(req, res, next);
  });
  // Bildirim yardımcısı (yalnız /projevitrini/ altındaki sayfaları yönetir)
  router.get('/sw.js', (req, res) => {
    res.set({ 'Cache-Control': 'no-cache', 'Content-Type': 'text/javascript; charset=utf-8' });
    res.sendFile(path.join(KLASOR, 'sw.js'));
  });
  // Ana ekrana ekleme bilgisi (iPhone'da bildirim için gerekli)
  router.get('/manifest.webmanifest', (req, res) => {
    res.set({ 'Cache-Control': 'no-cache', 'Content-Type': 'application/manifest+json; charset=utf-8' });
    res.sendFile(path.join(KLASOR, 'manifest.webmanifest'));
  });
  // Vitrin logosu
  router.get('/logo.svg', (req, res) => {
    res.set({ 'Cache-Control': 'public, max-age=86400', 'Content-Type': 'image/svg+xml' });
    res.sendFile(path.join(KLASOR, 'logo.svg'));
  });
  router.get('/tanitim.svg', (req, res) => {
    res.set({ 'Cache-Control': 'public, max-age=3600', 'Content-Type': 'image/svg+xml' });
    res.sendFile(path.join(KLASOR, 'tanitim.svg'));
  });
  router.get('/yonetim', (req, res, next) => {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    sayfa('yonetim.html')(req, res, next);
  });

  // ---- Herkese açık ----
  // Logo taşıyan istekler için daha geniş gövde sınırı (sitenin genel sınırı bu adreste atlanır)
  router.use('/api', express.json({ limit: '300kb' }));
  router.use('/api', async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    try {
      await hazirla();
      next();
    } catch {
      res.status(503).json({ hata: 'Vitrin şu an açılamıyor, biraz sonra tekrar dene.' });
    }
  });

  router.get('/api/projeler', (req, res) => res.json(projeListesi()));
  router.get('/api/ayarlar', async (req, res) => {
    const ayar = await odemeHazirla().catch(() => null);
    res.json({ whatsapp: durum.whatsapp || '', doping: ayar ? { bot: ayar.botAdi, paketler: paketListesi() } : null });
  });

  router.get('/api/logo/:id', (req, res) => {
    const b = logoBilgi.get(req.params.id);
    if (!b) return res.status(404).json({ hata: 'logo yok' });
    res.set({ 'Content-Type': b.tur, 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Security-Policy': "default-src 'none'" });
    res.send(b.veri);
  });

  router.post('/api/projeler/:id/goruntule', (req, res) => {
    const id = req.params.id;
    const proje = projeListesi().find((p) => p.id === id);
    if (!proje) return res.status(404).json({ hata: 'proje yok' });
    const anahtar = istemciIp(req) + '|' + id;
    const simdi = Date.now();
    let sayildi = false;
    if (!sonGorulme.has(anahtar) || simdi - sonGorulme.get(anahtar) > TEKRAR_SAYMA_MS) {
      sonGorulme.set(anahtar, simdi);
      durum.sayaclar[id] = (durum.sayaclar[id] || 0) + 1;
      kaydet();
      sayildi = true;
    }
    res.json({ id, goruntulenme: proje.goruntulenme + (sayildi ? 1 : 0), sayildi });
  });

  router.get('/api/projeler/:id/yatirimlar', (req, res) => {
    if (!projeListesi().some((p) => p.id === req.params.id)) return res.status(404).json({ hata: 'Proje bulunamadı.' });
    res.json(yatirimCevabi(req.params.id));
  });
  const yatirimGecmisi = new Map();
  router.post('/api/projeler/:id/yatirim', (req, res) => {
    const proje = projeListesi().find((p) => p.id === req.params.id);
    if (!proje) return res.status(404).json({ hata: 'Proje bulunamadı.' });
    const ip = istemciIp(req);
    const son = (yatirimGecmisi.get(ip) || []).filter((t) => Date.now() - t < 3600e3);
    if (son.length >= 5) return res.status(429).json({ hata: 'Çok fazla deneme oldu. Biraz sonra tekrar dene.' });
    const govde = req.body || {};
    if (govde.web_sitesi) return res.json({ tamam: true }); // bot tuzağı
    const { hata, veri } = yatirimDogrula(govde);
    if (hata) return res.status(400).json({ hata });
    if (yatirimListesi(proje.id).length >= 500) return res.status(400).json({ hata: 'Bu projeye çok fazla teklif geldi.' });
    yatirimGecmisi.set(ip, [...son, Date.now()]);
    const y = { kimlik: crypto.randomBytes(6).toString('hex'), ...veri, tarih: new Date().toISOString() };
    yatirimEkle(proje.id, y);
    kaydet();
    res.json({ tamam: true, kimlik: y.kimlik, ...yatirimCevabi(proje.id) });
    tgGonder('proje', [
      '💰 <b>Yeni yatırım teklifi</b>', '',
      `<b>${tgKacir(proje.ad)}</b>`,
      `👤 ${tgKacir(veri.ad)}${veri.gizli ? ' (isimsiz görünsün istedi)' : ''}`,
      `💵 ${veri.miktar.toLocaleString('tr-TR')} TL`,
      `✉️ ${tgKacir(veri.iletisim)}`,
      veri.not ? `📝 ${tgKacir(veri.not)}` : null,
    ].filter((x) => x !== null).join('\n'));
  });

  router.post('/api/basvuru', async (req, res) => {
    const ip = istemciIp(req);
    const gecmis = (basvuruGecmisi.get(ip) || []).filter((t) => Date.now() - t < 3600e3);
    if (gecmis.length >= BASVURU_SINIRI) return res.status(429).json({ hata: 'Çok fazla başvuru yaptın. Biraz sonra tekrar dene.' });
    const govde = req.body || {};
    if (govde.web_sitesi) return res.json({ tamam: true }); // bot tuzağı: sessizce yut
    const { hata, veri } = basvuruDogrula(govde);
    if (hata) return res.status(400).json({ hata });
    if (govde.logo && !logoCoz(govde.logo)) return res.status(400).json({ hata: 'Logo okunamadı. PNG ya da JPG bir resim seç.' });
    let hesap;
    try { hesap = await basvuruHesabi(req, govde); } catch { return res.status(500).json({ hata: 'Hesap açılamadı, tekrar dene.' }); }
    if (hesap.hata) return res.status(hesap.kod || 400).json({ hata: hesap.hata });
    gecmis.push(Date.now());
    basvuruGecmisi.set(ip, gecmis);
    const yeniId = kimlikUret(veri.ad);
    if (govde.logo) logoKoy(yeniId, govde.logo);
    const basvuru = { id: yeniId, ...veri, ...(hesap.kullanici ? { sahip: hesap.kullanici } : {}), tarih: new Date().toISOString() };
    const otomatik = durum.otomatikOnay === true;
    if (otomatik) vitrineAl(basvuru); else durum.basvurular.push(basvuru);
    kaydet();
    res.json({ tamam: true, otomatik, id: yeniId, ...(hesap.kullanici ? { kullanici: hesap.kullanici, oturum: oturumUret(hesap.kullanici) } : {}) });
    if (otomatik) yeniProjeyiDuyur(basvuru);
    tgGonder('proje', [
      otomatik ? '✅ <b>Vitrine yeni proje eklendi (otomatik onay)</b>' : '🆕 <b>Vitrine yeni proje geldi</b>',
      '',
      `<b>${tgKacir(veri.ad)}</b>`,
      tgKacir(veri.aciklama),
      veri.etiketler.length ? `🏷 ${tgKacir(veri.etiketler.join(', '))}` : null,
      veri.link !== '#' ? `🔗 ${tgKacir(veri.link)}` : '🔗 link yok',
      veri.iletisim ? `✉️ ${tgKacir(veri.iletisim)}` : null,
      govde.logo ? '🖼 logo eklenmiş' : null,
      hesap.kullanici ? `👤 hesap: ${tgKacir(hesap.kullanici)}${hesap.yeni ? ' (yeni)' : ''}` : null,
      '',
      otomatik ? `Gerekirse kaldırmak için: ${SITE}/projevitrini/yonetim` : `Onaylamak için: ${SITE}/projevitrini/yonetim`,
    ].filter((s) => s !== null).join('\n'));
  });

  // ---- Proje sahibi girişi ve kendi projesini düzenleme ----
  router.post('/api/giris', async (req, res) => {
    const ip = istemciIp(req);
    if (girisKilitli(ip)) return res.status(429).json({ hata: 'Çok fazla yanlış deneme oldu. 15 dakika sonra tekrar dene.' });
    const k = kullaniciAdiTemizle((req.body || {}).kullanici);
    const sifre = String((req.body || {}).sifre || '');
    const kayit = Object.hasOwn(hesaplar.kullanicilar, k) ? hesaplar.kullanicilar[k] : null;
    try {
      if (!kayit || !sifre || !(await sifreDogru(kayit, sifre))) {
        yanlisGirisYaz(ip);
        return res.status(401).json({ hata: 'Kullanıcı adı ya da şifre yanlış.' });
      }
    } catch { return res.status(500).json({ hata: 'Giriş yapılamadı, tekrar dene.' }); }
    yanlisGirisler.delete(ip);
    res.json({ kullanici: k, oturum: oturumUret(k) });
  });
  router.get('/api/hesap', (req, res) => {
    const k = oturumCoz(req);
    if (!k) return res.status(401).json({ hata: 'Oturumun kapanmış. Tekrar giriş yap.' });
    const projeler = sahipProjeleri(k);
    const yatirimlar = {};
    for (const p of projeler) { const l = yatirimListesi(p.id); if (l.length) yatirimlar[p.id] = yatirimSirala(l).map((y) => ({ ...yatirimGenel(y), gercekAd: y.ad, iletisim: y.iletisim })); }
    res.json({ kullanici: k, projeler, yatirimlar });
  });
  router.post('/api/hesap/yatirim/:id/:kimlik/sil', (req, res) => {
    const k = oturumCoz(req);
    if (!k) return res.status(401).json({ hata: 'Oturumun kapanmış. Tekrar giriş yap.' });
    if (!sahipProjeleri(k).some((p) => p.id === req.params.id)) return res.status(404).json({ hata: 'Bu proje senin hesabında değil.' });
    const l = yatirimListesi(req.params.id);
    const i = l.findIndex((y) => y.kimlik === req.params.kimlik);
    if (i < 0) return res.status(404).json({ hata: 'Teklif bulunamadı.' });
    l.splice(i, 1);
    kaydet();
    res.json({ tamam: true });
  });
  router.post('/api/hesap/proje/:id/duzenle', (req, res) => {
    const k = oturumCoz(req);
    if (!k) return res.status(401).json({ hata: 'Oturumun kapanmış. Tekrar giriş yap.' });
    const id = req.params.id;
    const proje = sahipProjeleri(k).find((p) => p.id === id);
    if (!proje) return res.status(404).json({ hata: 'Bu proje senin hesabında değil.' });
    if (proje.durum === 'kaldirildi') return res.status(400).json({ hata: 'Bu proje vitrinden kaldırıldı, düzenlenemez.' });
    const govde = req.body || {};
    const { hata, veri } = basvuruDogrula(govde);
    if (hata) return res.status(400).json({ hata });
    if (govde.logo && !logoCoz(govde.logo)) return res.status(400).json({ hata: 'Logo okunamadı. PNG ya da JPG bir resim seç.' });
    const { iletisim, ...yeni } = veri;
    if (proje.durum === 'bekliyor') Object.assign(durum.basvurular.find((b) => b.id === id), yeni);
    else durum.duzenlemeler[id] = yeni;
    if (govde.logo === '') logoSil(id);
    else if (govde.logo) logoKoy(id, govde.logo);
    kaydet();
    res.json({ tamam: true });
    if (proje.durum === 'yayinda') {
      tgGonder('proje', [
        '✏️ <b>Vitrindeki bir proje güncellendi</b>',
        '',
        `<b>${tgKacir(yeni.ad)}</b>${proje.ad !== yeni.ad ? ` (önceki adı: ${tgKacir(proje.ad)})` : ''}`,
        tgKacir(yeni.aciklama),
        yeni.link !== '#' ? `🔗 ${tgKacir(yeni.link)}` : '🔗 link yok',
        `👤 ${tgKacir(k)}`,
        '',
        `Gerekirse düzeltmek için: ${SITE}/projevitrini/yonetim`,
      ].join('\n'));
    }
  });

  // Sayfa açılınca tarayıcı bildirir; aynı kişi 24 saatte bir kez sayılır
  const ziyaretciler = new Map();
  let gunluk = { gun: '', adet: 0 };
  router.post('/api/ziyaret', (req, res) => {
    res.json({ tamam: true });
    const ua = String(req.headers['user-agent'] || '');
    if (!ua || /bot|crawl|spider|preview|headless|lighthouse/i.test(ua)) return;
    const ip = istemciIp(req);
    const simdi = Date.now();
    if (ziyaretciler.has(ip) && simdi - ziyaretciler.get(ip) < 24 * 3600e3) return;
    ziyaretciler.set(ip, simdi);
    const gun = new Date().toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });
    if (gunluk.gun !== gun) gunluk = { gun, adet: 0 };
    gunluk.adet++;
    const kaynak = nereden((req.body || {}).nereden);
    tgGonder('ziyaret', [
      '👀 <b>Proje Vitrini\'ne yeni ziyaretçi</b>',
      `${cihaz(ua)} · ${saat()}`,
      kaynak ? `Nereden: ${tgKacir(kaynak)}` : '',
      `Bugünün ${gunluk.adet}. ziyaretçisi`,
    ].filter(Boolean).join('\n'));
  });
  // Tarayıcı bildirimi aboneliği
  router.get('/api/bildirim/anahtar', async (req, res) => {
    const anahtar = webpush && vapidAnahtari ? await vapidAnahtari().catch(() => '') : '';
    if (!anahtar) return res.status(503).json({ hata: 'Bildirimler şu an kullanılamıyor.' });
    res.json({ publicKey: anahtar });
  });
  router.post('/api/bildirim/abone', async (req, res) => {
    const s = aboneDogrula((req.body || {}).abonelik);
    if (!s) return res.status(400).json({ hata: 'Abonelik bilgisi geçersiz.' });
    try {
      const liste = await aboneHazirla();
      const i = liste.findIndex((x) => x.endpoint === s.endpoint);
      if (i >= 0) liste[i] = s;
      else {
        if (liste.length >= ABONE_SINIRI) return res.status(503).json({ hata: 'Abone listesi dolu.' });
        liste.push(s);
      }
      aboneKaydet();
      res.json({ tamam: true });
    } catch {
      res.status(503).json({ hata: 'Şu an kaydedilemedi.' });
    }
  });
  router.post('/api/bildirim/iptal', async (req, res) => {
    const endpoint = String((req.body || {}).endpoint || '');
    try {
      await aboneHazirla();
      const once = abonelikler.length;
      abonelikler = abonelikler.filter((x) => x.endpoint !== endpoint);
      if (abonelikler.length !== once) aboneKaydet();
      res.json({ tamam: true });
    } catch {
      res.status(503).json({ hata: 'Şu an kaydedilemedi.' });
    }
  });

  setInterval(() => {
    const simdi = Date.now();
    for (const [k, t] of ziyaretciler) if (simdi - t > 24 * 3600e3) ziyaretciler.delete(k);
    for (const [k, z] of yanlisGirisler) if (!z.some((t) => simdi - t < 15 * 60e3)) yanlisGirisler.delete(k);
  }, 3600e3).unref();

  // ---- Yönetici ----
  router.use('/api/admin', (req, res, next) => {
    if (!yoneticiSifresi()) return res.status(503).json({ hata: 'Yönetici şifresi ayarlanmamış.' });
    if (!yoneticiMi(req)) return res.status(401).json({ hata: 'Şifre yanlış.' });
    next();
  });

  router.get('/api/admin/durum', async (req, res) => {
    const aboneler = await aboneHazirla().catch(() => null);
    res.json({
      bekleyenler: durum.basvurular.map((b) => ({ ...b, logo: logoAdresi(b.id) })),
      aboneSayisi: aboneler ? aboneler.length : null,
      otomatikOnay: durum.otomatikOnay === true,
      whatsapp: durum.whatsapp || '',
      yayindakiler: projeListesi().map((p) => {
        const o = durum.onaylananlar.find((x) => x.id === p.id);
        return { ...p, kaynak: o ? 'basvuru' : 'hazir', sahip: o?.sahip || '' };
      }),
    });
  });

  // WhatsApp numarası: rakamlara indirilir, Türkiye numarası 90 ile başlatılır. "" = kapalı, null = geçersiz
  function whatsappTemizle(s) {
    let r = String(s == null ? "" : s).replace(/\D/g, "");
    if (!r) return String(s == null ? "" : s).trim() ? null : "";
    if (r.startsWith("00")) r = r.slice(2);
    else if (r.startsWith("0")) r = "90" + r.slice(1);
    else if (r.length === 10 && r.startsWith("5")) r = "90" + r;
    return /^[1-9]\d{9,14}$/.test(r) ? r : null;
  }

  function vitrineAl(b) {
    durum.onaylananlar.push({
      id: b.id, ad: b.ad, aciklama: b.aciklama, etiketler: b.etiketler, link: b.link, renk: b.renk,
      iletisim: b.iletisim, ...(b.sahip ? { sahip: b.sahip } : {}), baslangicGoruntulenme: 0, onayTarihi: new Date().toISOString(),
    });
  }
  function yeniProjeyiDuyur(b) {
    herkeseBildir({
      title: `Vitrine yeni proje: ${b.ad}`,
      body: b.aciklama,
      url: `/projevitrini/?proje=${encodeURIComponent(b.id)}`,
      tag: 'vitrin-' + b.id,
      icon: logoBilgi.has(b.id) ? `${SITE}/projevitrini/${logoAdresi(b.id)}` : undefined,
    });
  }
  router.post('/api/admin/basvuru/:id/:islem(onayla|reddet)', (req, res) => {
    const i = durum.basvurular.findIndex((b) => b.id === req.params.id);
    if (i < 0) return res.status(404).json({ hata: 'Başvuru bulunamadı.' });
    const [b] = durum.basvurular.splice(i, 1);
    if (req.params.islem === 'reddet') logoSil(b.id);
    if (req.params.islem === 'onayla') vitrineAl(b);
    kaydet();
    res.json({ tamam: true });
    if (req.params.islem === 'onayla') yeniProjeyiDuyur(b);
  });
  // Otomatik onay: açıkken yeni gelen projeler beklemeden vitrine girer
  router.post('/api/admin/ayar', (req, res) => {
    const b = req.body || {};
    const oto = b.otomatikOnay, wa = b.whatsapp;
    if (oto === undefined && wa === undefined) return res.status(400).json({ hata: 'Geçersiz ayar.' });
    if (oto !== undefined && typeof oto !== 'boolean') return res.status(400).json({ hata: 'Geçersiz ayar.' });
    let waTemiz;
    if (wa !== undefined) {
      waTemiz = typeof wa === 'string' && wa.length <= 40 ? whatsappTemizle(wa) : null;
      if (waTemiz === null) return res.status(400).json({ hata: 'Numara geçersiz. Örnek: 0532 123 45 67' });
    }
    if (oto !== undefined) durum.otomatikOnay = oto;
    if (waTemiz !== undefined) durum.whatsapp = waTemiz;
    kaydet();
    res.json({ otomatikOnay: durum.otomatikOnay === true, whatsapp: durum.whatsapp || '' });
  });

  // Yöneticinin kendi cihazına deneme bildirimi (cihaz abone listesine de eklenir)
  router.post('/api/admin/bildirim/dene', async (req, res) => {
    const s = aboneDogrula((req.body || {}).abonelik);
    if (!s) return res.status(400).json({ hata: 'Bu cihazın bildirim bilgisi alınamadı.' });
    if (!webpush || !vapidAnahtari || !(await vapidAnahtari().catch(() => ''))) {
      return res.status(503).json({ hata: 'Bildirim altyapısı şu an kapalı.' });
    }
    try {
      const liste = await aboneHazirla();
      const i = liste.findIndex((x) => x.endpoint === s.endpoint);
      if (i >= 0) liste[i] = s; else liste.push(s);
      aboneKaydet();
      await webpush.sendNotification(s, JSON.stringify({
        title: 'Deneme bildirimi 🔔',
        body: 'Proje Vitrini bildirimleri bu cihazda çalışıyor.',
        url: '/projevitrini/',
        tag: 'vitrin-deneme',
      }), { TTL: 600 });
      res.json({ tamam: true, aboneSayisi: abonelikler.length });
    } catch (e) {
      const kod = e.statusCode;
      res.status(502).json({ hata: kod === 404 || kod === 410 ? 'Bu cihazın aboneliği geçersiz olmuş. Sayfayı yenileyip tekrar dene.' : 'Bildirim gönderilemedi' + (kod ? ` (kod ${kod})` : '') + '.' });
    }
  });

  // Proje sahibi hesapları: liste, kullanıcı adı ve şifre değiştirme
  router.get('/api/admin/hesaplar', (req, res) => {
    const sayi = {};
    for (const p of [...durum.basvurular, ...durum.onaylananlar]) if (p.sahip) sayi[p.sahip] = (sayi[p.sahip] || 0) + 1;
    res.json(Object.entries(hesaplar.kullanicilar)
      .map(([k, h]) => ({ kullanici: k, tarih: h.tarih, projeSayisi: sayi[k] || 0 }))
      .sort((a, b) => String(b.tarih).localeCompare(String(a.tarih))));
  });
  router.post('/api/admin/hesap/:ad/duzenle', async (req, res) => {
    const eski = req.params.ad;
    if (!Object.hasOwn(hesaplar.kullanicilar, eski)) return res.status(404).json({ hata: 'Hesap bulunamadı.' });
    const govde = req.body || {};
    const yeniAd = govde.kullanici == null ? eski : kullaniciAdiTemizle(govde.kullanici);
    const yeniSifre = String(govde.sifre || '');
    if (!kullaniciAdiGecerli(yeniAd)) return res.status(400).json({ hata: 'Kullanıcı adı 3 ile 24 karakter olmalı. Harf, rakam, nokta ve alt çizgi kullanılabilir.' });
    if (yeniAd !== eski && Object.hasOwn(hesaplar.kullanicilar, yeniAd)) return res.status(400).json({ hata: 'Bu kullanıcı adı başka bir hesapta var.' });
    if (yeniSifre && (yeniSifre.length < 6 || yeniSifre.length > 100)) return res.status(400).json({ hata: 'Şifre en az 6 karakter olmalı.' });
    const kayit = hesaplar.kullanicilar[eski];
    if (yeniSifre) {
      kayit.tuz = crypto.randomBytes(16).toString('hex');
      kayit.ozet = await sifreOzeti(yeniSifre, kayit.tuz);
      kayit.os = (kayit.os || 0) + 1; // eski oturumlar kapanır
    }
    if (yeniAd !== eski) {
      delete hesaplar.kullanicilar[eski];
      hesaplar.kullanicilar[yeniAd] = kayit;
      for (const p of [...durum.basvurular, ...durum.onaylananlar]) if (p.sahip === eski) p.sahip = yeniAd;
      kaydet();
    }
    hesapKaydet();
    res.json({ tamam: true, kullanici: yeniAd });
  });

  router.post('/api/admin/proje/:id/duzenle', (req, res) => {
    if (!projeListesi().some((p) => p.id === req.params.id)) return res.status(404).json({ hata: 'Proje bulunamadı.' });
    const govde = req.body || {};
    const { hata, veri } = basvuruDogrula(govde);
    if (hata) return res.status(400).json({ hata });
    if (govde.logo && !logoCoz(govde.logo)) return res.status(400).json({ hata: 'Logo okunamadı. PNG ya da JPG bir resim seç.' });
    const { iletisim, ...yeni } = veri;
    durum.duzenlemeler[req.params.id] = yeni;
    if (govde.logo === '') logoSil(req.params.id); // boş: logoyu kaldır
    else if (govde.logo) logoKoy(req.params.id, govde.logo); // yok: olduğu gibi kalsın
    kaydet();
    res.json({ tamam: true });
  });

  // Telegram bağlantısı: durum, bağla, ayar, deneme, kaldır
  const tgOzet = (t) => (t ? { bagli: true, botAdi: t.botAdi || '', sohbetAdi: t.sohbetAdi || '', ziyaret: t.ziyaret !== false, proje: t.proje !== false } : { bagli: false });
  router.get('/api/admin/telegram', async (req, res) => {
    try { res.json(tgOzet(await tgHazirla())); } catch { res.status(503).json({ hata: 'Ayar okunamadı.' }); }
  });
  router.post('/api/admin/telegram/bagla', async (req, res) => {
    const token = String((req.body || {}).token || '').trim();
    if (!/^\d{5,}:[\w-]{20,}$/.test(token)) return res.status(400).json({ hata: 'Bu bir bot anahtarına benzemiyor. BotFather\'ın verdiği uzun kodu olduğu gibi yapıştır.' });
    try {
      const bot = await tgCagir(token, 'getMe');
      const gelenler = await tgCagir(token, 'getUpdates', { limit: 100, timeout: 0 });
      const son = gelenler.map((g) => g.message || g.my_chat_member || g.channel_post).filter((m) => m && m.chat).pop();
      if (!son) return res.status(400).json({ hata: `Bot bulundu ama sana ulaşamıyor. Telegram'da @${bot.username} botunu aç, "Başlat"a bas, sonra burada tekrar "Bağla"ya bas.` });
      const c = son.chat;
      const yeni = {
        token, sohbet: c.id, botAdi: bot.username,
        sohbetAdi: c.title || [c.first_name, c.last_name].filter(Boolean).join(' ') || c.username || String(c.id),
        ziyaret: tg ? tg.ziyaret !== false : true, proje: tg ? tg.proje !== false : true,
      };
      await tgCagir(token, 'sendMessage', { chat_id: c.id, text: '✅ Proje Vitrini bildirimleri bu sohbete bağlandı. Yeni ziyaretçi ve yeni proje gelince buraya yazacağım.' });
      if (!(await db.savePrivateJson(TG_DOSYA, yeni))) return res.status(500).json({ hata: 'Ayar kaydedilemedi, tekrar dene.' });
      tg = yeni; tgYuklendi = true;
      res.json(tgOzet(tg));
    } catch (e) {
      res.status(400).json({ hata: /Unauthorized|Not Found/i.test(e.message) ? 'Bot anahtarı geçersiz. BotFather\'dan doğru kodu kopyaladığına bak.' : 'Telegram\'a ulaşılamadı: ' + e.message });
    }
  });
  router.post('/api/admin/telegram/ayar', async (req, res) => {
    const ayar = await tgHazirla().catch(() => null);
    if (!ayar) return res.status(400).json({ hata: 'Önce Telegram\'ı bağla.' });
    const b = req.body || {};
    if (typeof b.ziyaret === 'boolean') ayar.ziyaret = b.ziyaret;
    if (typeof b.proje === 'boolean') ayar.proje = b.proje;
    if (!(await db.savePrivateJson(TG_DOSYA, ayar))) return res.status(500).json({ hata: 'Kaydedilemedi.' });
    res.json(tgOzet(ayar));
  });
  router.post('/api/admin/telegram/dene', async (req, res) => {
    const ayar = await tgHazirla().catch(() => null);
    if (!ayar) return res.status(400).json({ hata: 'Önce Telegram\'ı bağla.' });
    try {
      await tgCagir(ayar.token, 'sendMessage', { chat_id: ayar.sohbet, text: '🔔 Deneme: Proje Vitrini bildirimleri çalışıyor.' });
      res.json({ tamam: true });
    } catch (e) {
      res.status(400).json({ hata: 'Mesaj gitmedi: ' + e.message });
    }
  });
  router.post('/api/admin/telegram/kaldir', async (req, res) => {
    if (!(await db.deletePrivateJson(TG_DOSYA))) return res.status(500).json({ hata: 'Kaldırılamadı.' });
    tg = null; tgYuklendi = !(process.env.VITRIN_TELEGRAM_TOKEN && process.env.VITRIN_TELEGRAM_SOHBET);
    res.json({ bagli: false });
  });

  // ---- Doping: Telegram Yıldızı ile projeyi öne çıkarma ----
  // Ayrı bir ödeme botu kullanılır. Bot Telegram'dan gelenleri bu adrese iletir (webhook).
  const VITRIN_ADRES = (process.env.VITRIN_ADRES || 'https://www.projevitrini.com.tr').replace(/\/$/, '');
  const ODEME_ADRESI = SITE + '/projevitrini/api/telegram/odeme';
  let odeme = null;
  let odemeYuklendi = false;
  async function odemeHazirla() {
    if (odemeYuklendi) return odeme;
    const v = await db.getPrivateJson(ODEME_DOSYA);
    odeme = v && v.token && v.gizli ? v : null;
    odemeYuklendi = true;
    return odeme;
  }
  const paketListesi = () => Object.entries(DOPING_PAKETLERI).map(([id, p]) => ({ id, ad: p.ad, ikon: p.ikon, yildiz: p.yildiz, gun: p.gun, seviye: p.seviye }));
  function dopingUygula(id, paket) {
    const simdi = Date.now();
    const eski = Object.hasOwn(durum.dopingler, id) ? durum.dopingler[id] : null;
    const aktif = eski && eski.bitis > simdi;
    durum.dopingler[id] = {
      bitis: (aktif ? eski.bitis : simdi) + paket.gun * 864e5, // üst üste alınırsa süre eklenir
      seviye: Math.max(paket.seviye, aktif ? eski.seviye : 0),
    };
  }
  // Fatura içeriği: "dop:<proje>:<paket>"
  function faturaCoz(yuk) {
    const m = /^dop:([\w-]{1,60}):(\w+)$/.exec(String(yuk || ''));
    if (!m || !Object.hasOwn(DOPING_PAKETLERI, m[2])) return null;
    const proje = projeListesi().find((x) => x.id === m[1]);
    return proje ? { proje, paketId: m[2], paket: DOPING_PAKETLERI[m[2]] } : null;
  }
  // Ziyaretçi başına saatte en fazla 20 ödeme bağlantısı
  const faturaIstekleri = new Map();
  // ---- Yıldızla yatırım: ödeme gelene kadar teklif bekler, gelince listeye girer ----
  const YILDIZ_EN_AZ = 50, YILDIZ_EN_COK = 10000;
  function bekleyenTemizle() {
    const sinir = Date.now() - 2 * 864e5;
    for (const [k, b] of Object.entries(durum.bekleyenYildiz)) if (!b || b.zaman < sinir) delete durum.bekleyenYildiz[k];
  }
  function yildizFaturaCoz(yuk) {
    const m = /^yat:([a-f0-9]{12})$/.exec(String(yuk || ''));
    const b = m && Object.hasOwn(durum.bekleyenYildiz, m[1]) ? durum.bekleyenYildiz[m[1]] : null;
    const proje = b ? projeListesi().find((x) => x.id === b.proje) : null;
    return proje ? { kimlik: m[1], b, proje } : null;
  }
  router.post('/api/projeler/:id/yatirim-yildiz', async (req, res) => {
    const ayar = await odemeHazirla().catch(() => null);
    if (!ayar) return res.status(503).json({ hata: 'Yıldızla ödeme şu an kapalı.' });
    const proje = projeListesi().find((p) => p.id === req.params.id);
    if (!proje) return res.status(404).json({ hata: 'Proje bulunamadı.' });
    const g = req.body || {};
    if (g.web_sitesi) return res.json({ tamam: true });
    const ad = temizMetin(g.ad, 40), not = temizMetin(g.not, 200), iletisim = temizMetin(g.iletisim, 100);
    const yildiz = Number(g.yildiz);
    if (ad.length < 2) return res.status(400).json({ hata: 'Adını yaz.' });
    if (!Number.isSafeInteger(yildiz) || yildiz < YILDIZ_EN_AZ || yildiz > YILDIZ_EN_COK) return res.status(400).json({ hata: `Yıldız miktarı ${YILDIZ_EN_AZ} ile ${YILDIZ_EN_COK.toLocaleString('tr-TR')} arasında olmalı.` });
    const ip = istemciIp(req);
    const son = (faturaIstekleri.get(ip) || []).filter((t) => Date.now() - t < 3600e3);
    if (son.length >= 20) return res.status(429).json({ hata: 'Çok fazla deneme oldu. Biraz sonra tekrar dene.' });
    faturaIstekleri.set(ip, [...son, Date.now()]);
    bekleyenTemizle();
    if (Object.keys(durum.bekleyenYildiz).length >= 500) return res.status(503).json({ hata: 'Şu an çok yoğun, biraz sonra tekrar dene.' });
    const kimlik = crypto.randomBytes(6).toString('hex');
    try {
      const link = await tgCagir(ayar.token, 'createInvoiceLink', {
        title: `💰 ${proje.ad} yatırımı`.slice(0, 32),
        description: `"${proje.ad}" projesine ${yildiz} yıldız yatırım. Adın projenin yatırımcı listesinde görünür. Yıldızlar Proje Vitrini yönetimi aracılığıyla proje sahibine iletilir.`.slice(0, 255),
        payload: `yat:${kimlik}`,
        provider_token: '',
        currency: 'XTR',
        prices: [{ label: 'Yatırım', amount: yildiz }],
      });
      durum.bekleyenYildiz[kimlik] = { proje: proje.id, ad, yildiz, not, iletisim, gizli: g.gizli === true, zaman: Date.now() };
      kaydet();
      res.json({ link, bot: ayar.botAdi, kimlik });
    } catch (e) {
      console.error('Yatırım faturası açılamadı:', e.message);
      res.status(502).json({ hata: 'Ödeme sayfası açılamadı, biraz sonra tekrar dene.' });
    }
  });
  router.post('/api/doping/:id/:paket', async (req, res) => {
    const ayar = await odemeHazirla().catch(() => null);
    if (!ayar) return res.status(503).json({ hata: 'Doping şu an kapalı.' });
    const f = faturaCoz(`dop:${req.params.id}:${req.params.paket}`);
    if (!f) return res.status(404).json({ hata: 'Proje ya da paket bulunamadı.' });
    const ip = istemciIp(req);
    const son = (faturaIstekleri.get(ip) || []).filter((t) => Date.now() - t < 3600e3);
    if (son.length >= 20) return res.status(429).json({ hata: 'Çok fazla deneme oldu. Biraz sonra tekrar dene.' });
    faturaIstekleri.set(ip, [...son, Date.now()]);
    try {
      const link = await tgCagir(ayar.token, 'createInvoiceLink', {
        title: `${f.paket.ikon} ${f.paket.ad}`.slice(0, 32),
        description: `"${f.proje.ad}" ${f.paket.gun} gün boyunca Proje Vitrini'nde en üst sıraya çıkar, topu büyür ve parlar.`.slice(0, 255),
        payload: `dop:${f.proje.id}:${f.paketId}`,
        provider_token: '',
        currency: 'XTR',
        prices: [{ label: f.paket.ad, amount: f.paket.yildiz }],
      });
      res.json({ link, bot: ayar.botAdi });
    } catch (e) {
      console.error('Doping faturası açılamadı:', e.message);
      res.status(502).json({ hata: 'Ödeme sayfası açılamadı, biraz sonra tekrar dene.' });
    }
  });

  // Telegram'dan gelenler: ödeme onayı, tamamlanan ödeme ve bot komutları
  router.post('/api/telegram/odeme', async (req, res) => {
    const ayar = await odemeHazirla().catch(() => null);
    const a = Buffer.from(String(req.headers['x-telegram-bot-api-secret-token'] || ''));
    const b = Buffer.from(ayar ? ayar.gizli : '');
    if (!ayar || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).end();
    const g = req.body || {};

    // 1) Ödemeden hemen önce: proje ve tutar hala geçerli mi? (10 saniye içinde cevap gerekir)
    if (g.pre_checkout_query) {
      const q = g.pre_checkout_query;
      if (String(q.invoice_payload || '').startsWith('yat:')) {
        const y = yildizFaturaCoz(q.invoice_payload);
        const iyi = !!y && q.currency === 'XTR' && q.total_amount === y.b.yildiz;
        return res.json({
          method: 'answerPreCheckoutQuery', pre_checkout_query_id: q.id, ok: iyi,
          ...(iyi ? {} : { error_message: 'Bu teklifin süresi dolmuş ya da proje artık vitrinde değil. Ücret alınmadı.' }),
        });
      }
      const f = faturaCoz(q.invoice_payload);
      const tamam = !!f && q.currency === 'XTR' && q.total_amount === f.paket.yildiz;
      return res.json({
        method: 'answerPreCheckoutQuery', pre_checkout_query_id: q.id, ok: tamam,
        ...(tamam ? {} : { error_message: 'Bu proje artık vitrinde değil ya da paket değişti. Ücret alınmadı.' }),
      });
    }

    const m = g.message;
    if (!m || !m.chat) return res.json({});
    const yaz = (metin) => res.json({ method: 'sendMessage', chat_id: m.chat.id, text: metin, parse_mode: 'HTML', disable_web_page_preview: true });

    // 2) Ödeme tamamlandı: dopingi başlat
    if (m.successful_payment) {
      const sp = m.successful_payment;
      const kimlik = String(sp.telegram_payment_charge_id || '');
      if (kimlik && durum.odemeler.some((o) => o.kimlik === kimlik)) return res.json({}); // aynı ödeme iki kez gelirse
      const kim = m.from ? (m.from.username ? '@' + m.from.username : [m.from.first_name, m.from.last_name].filter(Boolean).join(' ')) : '';
      if (String(sp.invoice_payload || '').startsWith('yat:')) {
        const y = yildizFaturaCoz(sp.invoice_payload);
        if (!y || sp.currency !== 'XTR' || sp.total_amount !== y.b.yildiz) {
          console.error('Yatırım ödemesi eşleşmedi:', sp.invoice_payload, sp.total_amount);
          tgGonder('proje', `⚠️ <b>Yıldızla yatırım eşleşmedi</b>\n${tgKacir(sp.invoice_payload)} · ${sp.total_amount} ⭐ · ${tgKacir(kim)}\nGerekirse iade et.`);
          return yaz('Ödemen alındı ama teklif bulunamadı. Yöneticiye haber verdik, en kısa sürede dönüş yapılacak.');
        }
        delete durum.bekleyenYildiz[y.kimlik];
        const iletisim = y.b.iletisim || (kim ? `Telegram: ${kim}` : '');
        yatirimEkle(y.proje.id, { kimlik: y.kimlik, ad: y.b.ad, yildiz: sp.total_amount, iletisim, not: y.b.not, gizli: y.b.gizli, tarih: new Date().toISOString(), tg: kim });
        durum.odemeler.push({ kimlik, tarih: new Date().toISOString(), proje: y.proje.id, projeAdi: y.proje.ad, paket: 'yatirim', yildiz: sp.total_amount, kim, tgKullanici: m.from ? m.from.id : null });
        if (durum.odemeler.length > 1000) durum.odemeler = durum.odemeler.slice(-1000);
        kaydet();
        tgGonder('proje', [
          `💰 <b>Yıldızla yatırım geldi: ${sp.total_amount} ⭐</b>`,
          `<b>${tgKacir(y.proje.ad)}</b>`,
          `👤 ${tgKacir(y.b.ad)}${y.b.gizli ? ' (isimsiz görünsün istedi)' : ''}${kim ? ' · ' + tgKacir(kim) : ''}`,
          y.b.iletisim ? `✉️ ${tgKacir(y.b.iletisim)}` : null,
          y.b.not ? `📝 ${tgKacir(y.b.not)}` : null,
          '', 'Bu yıldızları proje sahibine iletmeyi unutma.',
        ].filter((x) => x !== null).join('\n'));
        return yaz([
          `✅ <b>Yatırımın alındı, teşekkürler!</b>`,
          ``,
          `💰 <b>${tgKacir(y.proje.ad)}</b> projesine ${sp.total_amount} ⭐ yatırdın. Adın yatırımcı listesinde.`,
          `Yıldızlar Proje Vitrini yönetimi aracılığıyla proje sahibine iletilir.`,
          ``,
          `👉 ${VITRIN_ADRES}/?proje=${encodeURIComponent(y.proje.id)}`,
        ].join('\n'));
      }
      const f = faturaCoz(sp.invoice_payload);
      if (!f || sp.currency !== 'XTR' || sp.total_amount !== f.paket.yildiz) {
        console.error('Doping ödemesi eşleşmedi:', sp.invoice_payload, sp.total_amount);
        tgGonder('proje', `⚠️ <b>Doping ödemesi eşleşmedi</b>\n${tgKacir(sp.invoice_payload)} · ${sp.total_amount} ⭐ · ${tgKacir(kim)}\nGerekirse iade et.`);
        return yaz('Ödemen alındı ama proje bulunamadı. Yöneticiye haber verdik, en kısa sürede dönüş yapılacak.');
      }
      dopingUygula(f.proje.id, f.paket);
      durum.odemeler.push({ kimlik, tarih: new Date().toISOString(), proje: f.proje.id, projeAdi: f.proje.ad, paket: f.paketId, yildiz: sp.total_amount, kim, tgKullanici: m.from ? m.from.id : null });
      if (durum.odemeler.length > 1000) durum.odemeler = durum.odemeler.slice(-1000);
      kaydet();
      const bitis = new Date(durum.dopingler[f.proje.id].bitis).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'long', timeStyle: 'short' });
      tgGonder('proje', [
        `💰 <b>Doping satıldı: ${sp.total_amount} ⭐</b>`,
        `${f.paket.ikon} ${tgKacir(f.paket.ad)} · ${tgKacir(f.proje.ad)}`,
        kim ? `Alan: ${tgKacir(kim)}` : '',
        `Bitiş: ${bitis}`,
      ].filter(Boolean).join('\n'));
      return yaz([
        `✅ <b>Doping başladı!</b>`,
        ``,
        `${f.paket.ikon} <b>${tgKacir(f.proje.ad)}</b> şimdi vitrinin en üstünde, topu büyüdü ve parlıyor.`,
        `⏳ Bitiş: ${bitis}`,
        ``,
        `👉 ${VITRIN_ADRES}/?proje=${encodeURIComponent(f.proje.id)}`,
      ].join('\n'));
    }

    // 3) Komutlar
    const komut = String(m.text || '').trim().split(/[\s@]/)[0].toLowerCase();
    if (komut === '/paysupport') {
      return yaz('💬 Ödemeyle ilgili bir sorun mu var? Bu sohbete yaz, ödeme tarihini ve proje adını ekle. Yönetici en kısa sürede dönüş yapar. Hatalı ödemelerde yıldızlar iade edilir.');
    }
    if (komut === '/terms') {
      return yaz('📄 <b>Doping koşulları</b>\n\nDoping, seçtiğin projeyi Proje Vitrini\'nde paket süresi boyunca en üst sıraya çıkarır ve topunu büyütür. Süre ödeme anında başlar. Üst üste alınan paketlerin süreleri toplanır. Proje kurallara aykırı olduğu için vitrinden kaldırılırsa kalan süre için iade yapılmaz.\n\n<b>Yıldızla yatırım</b>\n\nYatırım yaptığın yıldızlar Proje Vitrini yönetimi aracılığıyla proje sahibine iletilir. Adın projenin yatırımcı listesinde görünür. Yatırım bir ortaklık ya da hisse sözleşmesi değildir; ayrıntıları proje sahibiyle kendiniz konuşursunuz.');
    }
    if (komut === '/start') {
      return yaz([
        '👋 <b>Proje Vitrini doping botu</b>',
        '',
        'Vitrinde bir projeye dokun, "Dopingle" düğmesine bas ve paketini seç. Ödeme ekranı burada açılır.',
        'Bir projeye yıldızla yatırım yapmak için kartındaki "Yatırım yap" düğmesini kullan.',
        '',
        ...paketListesi().map((p) => `${p.ikon} ${p.ad}: ${p.gun} gün, ${p.yildiz} ⭐`),
        '',
        `👉 ${VITRIN_ADRES}`,
      ].join('\n'));
    }
    if (m.chat.type === 'private' && m.text) {
      // Kullanıcının yazdığı mesaj yöneticiye iletilir (destek için)
      tgGonder('proje', `💬 <b>Doping botuna mesaj</b>\n${tgKacir(m.from && (m.from.username ? '@' + m.from.username : m.from.first_name))}: ${tgKacir(String(m.text).slice(0, 500))}`);
      return yaz('Mesajın yöneticiye iletildi. Teşekkürler!');
    }
    res.json({});
  });

  // Yönetim: ödeme botunu bağla, durumunu gör, kaldır
  function odemeOzeti(ayar) {
    const satislar = durum.odemeler.slice(-20).reverse().map(({ tarih, projeAdi, paket, yildiz, kim }) => ({ tarih, projeAdi, paket, yildiz, kim }));
    return {
      bagli: !!ayar, botAdi: ayar ? ayar.botAdi : '',
      toplamYildiz: durum.odemeler.reduce((t, o) => t + (o.yildiz || 0), 0),
      satisSayisi: durum.odemeler.length,
      satislar, paketler: paketListesi(),
      aktifler: projeListesi().filter((p) => p.doping).map((p) => ({ id: p.id, ad: p.ad, ...p.doping })),
    };
  }
  router.get('/api/admin/odeme', async (req, res) => {
    try { res.json(odemeOzeti(await odemeHazirla())); } catch { res.status(503).json({ hata: 'Ayar okunamadı.' }); }
  });
  router.post('/api/admin/odeme/bagla', async (req, res) => {
    const token = String((req.body || {}).token || '').trim();
    if (!/^\d{5,}:[\w-]{20,}$/.test(token)) return res.status(400).json({ hata: 'Bu bir bot anahtarına benzemiyor. BotFather\'ın verdiği uzun kodu olduğu gibi yapıştır.' });
    try {
      const bot = await tgCagir(token, 'getMe');
      const gizli = crypto.randomBytes(24).toString('hex');
      await tgCagir(token, 'setWebhook', { url: ODEME_ADRESI, secret_token: gizli, allowed_updates: ['message', 'pre_checkout_query'] });
      await tgCagir(token, 'setMyCommands', { commands: [
        { command: 'start', description: 'Doping paketleri' },
        { command: 'paysupport', description: 'Ödeme desteği' },
        { command: 'terms', description: 'Koşullar' },
      ] }).catch(() => {});
      const yeni = { token, botAdi: bot.username, gizli };
      if (!(await db.savePrivateJson(ODEME_DOSYA, yeni))) return res.status(500).json({ hata: 'Ayar kaydedilemedi, tekrar dene.' });
      odeme = yeni; odemeYuklendi = true;
      res.json(odemeOzeti(odeme));
    } catch (e) {
      res.status(400).json({ hata: /Unauthorized|Not Found/i.test(e.message) ? 'Bot anahtarı geçersiz. BotFather\'dan doğru kodu kopyaladığına bak.' : 'Telegram\'a ulaşılamadı: ' + e.message });
    }
  });
  router.post('/api/admin/odeme/kaldir', async (req, res) => {
    const ayar = await odemeHazirla().catch(() => null);
    if (ayar) await tgCagir(ayar.token, 'deleteWebhook', {}).catch(() => {});
    if (!(await db.deletePrivateJson(ODEME_DOSYA))) return res.status(500).json({ hata: 'Kaldırılamadı.' });
    odeme = null; odemeYuklendi = true;
    res.json(odemeOzeti(null));
  });

  router.get('/api/admin/yatirimlar', (req, res) => {
    const adlar = new Map([...hazirProjeler(), ...durum.onaylananlar].map((p) => [p.id, (durum.duzenlemeler[p.id] || {}).ad || p.ad]));
    const liste = [];
    for (const [id, l] of Object.entries(durum.yatirimlar)) {
      if (!Array.isArray(l)) continue;
      for (const y of l) liste.push({ ...y, proje: id, projeAdi: adlar.get(id) || id });
    }
    liste.sort((a, b) => String(b.tarih).localeCompare(String(a.tarih)));
    res.json({ ...yatirimToplami(liste), liste: liste.slice(0, 300) });
  });
  router.post('/api/admin/yatirim/:id/:kimlik/sil', (req, res) => {
    const l = yatirimListesi(req.params.id);
    const i = l.findIndex((y) => y.kimlik === req.params.kimlik);
    if (i < 0) return res.status(404).json({ hata: 'Teklif bulunamadı.' });
    l.splice(i, 1);
    kaydet();
    res.json({ tamam: true });
  });

  router.post('/api/admin/proje/:id/kaldir', (req, res) => {
    if (!projeListesi().some((p) => p.id === req.params.id)) return res.status(404).json({ hata: 'Proje bulunamadı.' });
    durum.gizlenenler.push(req.params.id);
    kaydet();
    res.json({ tamam: true });
  });

  app.use('/projevitrini', router);
};
