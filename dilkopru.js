// newhal.com/dilkopru: yurt dışındaki öğretmenlerle Türkiye'deki öğrencileri buluşturan birebir dil dersi platformu.
// Kaynak proje: ANTIGRAVITY/Projeler/Dil_Koprusu (yerelde SQLite). Burada veriler kapalı depoda tek dosyada tutulur.
// Sayfalar dilkopru/ klasöründe; iki kopyada da aynı sayfa dosyaları çalışır (adresler göreli).
const express = require('express');
const path = require('path');
const crypto = require('crypto');

const KLASOR = path.join(__dirname, 'dilkopru');
const DOSYA = 'dilkopru.json';
// Ders paketleri: öğrenci paket alır, her ders 1 hak düşer. Fiyatlar rakiplerin biraz altında tutuldu.
const PAKETLER = [
  { id: 'tanisma', ad: 'Tanışma Paketi', ders: 4, toplam: 39.9, ay: 0, gun: 7 },
  { id: 'p24', ad: '24 Ders', ders: 24, birim: 399, liste: 690, ay: 6 },
  { id: 'p48', ad: '48 Ders', ders: 48, birim: 349, liste: 590, ay: 6 },
  { id: 'p72', ad: '72 Ders', ders: 72, birim: 319, liste: 540, ay: 6, populer: true },
  { id: 'p96', ad: '96 Ders', ders: 96, birim: 299, liste: 510, ay: 12 },
  { id: 'p144', ad: '144 Ders', ders: 144, birim: 279, liste: 480, ay: 12 },
];
const PESIN_INDIRIM = 0.1; // tek seferde ödeyene ek indirim
const HEDEFLER = ['Konuşma', 'İş', 'Sınav', 'Çocuk', 'Başlangıç'];
const ZAMANLAR = { sabah: [7, 12], ogle: [12, 17], aksam: [17, 24] }; // Türkiye saati
const trSaat = iso => (new Date(iso).getUTCHours() + 3) % 24;
const OGRETMEN_UCRETI = Number(process.env.DILKOPRU_OGRETMEN_UCRETI || 200); // öğretmene ders başı ödenen
const IPTAL_SAAT = 12; // dersten en geç kaç saat önce iptal edilip hak geri alınabilir
const paketFiyat = (p, plan) => {
  const toplam = p.toplam ?? p.birim * p.ders;
  const pesin = plan === 'pesin' && p.ay ? Math.round(toplam * (1 - PESIN_INDIRIM)) : toplam;
  return { toplam: pesin, aylik: p.ay ? Math.round(toplam / p.ay) : null };
};
const COOKIE = 'dk_sid';

const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const verify = (pw, stored) => {
  const [salt, h] = stored.split(':');
  const a = Buffer.from(h, 'hex'), b = crypto.scryptSync(pw, salt, 32);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const bosVeri = () => ({ seq: 1, users: [], teachers: {}, slots: [], bookings: [], sessions: {} });

// Eski örnek öğretmenleri, saatlerini ve onlarla ayrılmış dersleri siler; harcanan ders hakları geri verilir.
function ornekleriTemizle(S) {
  const demo = new Set(S.users.filter(u => u.demo).map(u => u.id));
  if (!demo.size) return false;
  const demoSlot = new Set(S.slots.filter(s => demo.has(s.teacher_id)).map(s => s.id));
  for (const b of S.bookings.filter(b => demoSlot.has(b.slot_id))) {
    const u = S.users.find(x => x.id === b.student_id);
    if (u && b.status === 'paid') u.credits = (u.credits || 0) + 1;
  }
  S.bookings = S.bookings.filter(b => !demoSlot.has(b.slot_id));
  S.slots = S.slots.filter(s => !demoSlot.has(s.id));
  S.users = S.users.filter(u => !demo.has(u.id));
  for (const id of demo) delete S.teachers[id];
  for (const [t, uid] of Object.entries(S.sessions)) if (demo.has(uid)) delete S.sessions[t];
  return true;
}

module.exports = function dilKopru(app, { db }) {
  let S = null, yukleniyor = null, zaman = null;
  const hazirla = async () => {
    if (S) return S;
    if (!yukleniyor) yukleniyor = db.getPrivateJson(DOSYA).then(v => { S = v && v.users ? v : bosVeri(); if (ornekleriTemizle(S)) kaydet(); return S; }).finally(() => { yukleniyor = null; });
    return yukleniyor;
  };
  const kaydet = () => { clearTimeout(zaman); zaman = setTimeout(() => db.savePrivateJson(DOSYA, S).catch(e => console.error('DilKöprü kaydedilemedi:', e.message)), 800); };

  // geçmişte kalmış ve kimsenin almadığı saatleri temizle
  const ornekSaatler = () => {
    const booked = new Set(S.bookings.map(b => b.slot_id)), now = Date.now();
    S.slots = S.slots.filter(s => booked.has(s.id) || new Date(s.starts_at).getTime() > now);
  };

  const me = req => {
    const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]+)`).exec(req.headers.cookie || '');
    const uid = m && S.sessions[m[1]];
    const u = uid && S.users.find(x => x.id === uid);
    return u ? { id: u.id, role: u.role, name: u.name, email: u.email, credits: u.credits || 0 } : null;
  };
  const login = (res, uid) => {
    const t = crypto.randomBytes(24).toString('hex');
    S.sessions[t] = uid;
    res.setHeader('Set-Cookie', `${COOKIE}=${t}; HttpOnly; Secure; Path=/dilkopru; SameSite=Lax; Max-Age=2592000`);
  };
  const slotBooking = id => S.bookings.find(b => b.slot_id === id);
  const teacherRow = id => {
    const u = S.users.find(x => x.id === id && x.role === 'teacher'); if (!u) return null;
    const t = S.teachers[id];
    const mine = S.bookings.filter(b => S.slots.find(s => s.id === b.slot_id)?.teacher_id === id);
    const rated = mine.filter(b => b.rating);
    const { price, ...rest } = t;
    return { id, name: u.name, demo: !!u.demo, ...rest,
      rating: rated.length ? Math.round(rated.reduce((a, b) => a + b.rating, 0) / rated.length * 10) / 10 : null,
      lessons: mine.filter(b => b.status !== 'pending_payment').length };
  };
  const nowIso = () => new Date().toISOString();

  const router = express.Router();
  router.use('/api', express.json({ limit: '50kb' }), async (req, res, next) => { await hazirla(); req.me = me(req); next(); });
  const err = (res, code, error) => res.status(code).json({ error });

  router.post('/api/register', (req, res) => {
    const { role, name, email, password } = req.body || {};
    if (!['student', 'teacher'].includes(role) || !String(name || '').trim() || !/^\S+@\S+\.\S+$/.test(email || '') || String(password || '').length < 6)
      return err(res, 400, 'Bilgiler eksik. Şifre en az 6 karakter olmalı.');
    const e = String(email).toLowerCase().slice(0, 120);
    if (S.users.some(u => u.email === e)) return err(res, 409, 'Bu e-posta zaten kayıtlı.');
    if (S.users.length > 20000) return err(res, 503, 'Kayıt şu an kapalı.');
    const id = S.seq++;
    S.users.push({ id, role, name: String(name).trim().slice(0, 80), email: e, pass: hash(String(password)), created_at: nowIso() });
    if (role === 'teacher') S.teachers[id] = { country: '', languages: '', bio: '', price: 500, photo: '' };
    login(res, id); kaydet(); res.json({ ok: true });
  });
  router.post('/api/login', (req, res) => {
    const { email, password } = req.body || {};
    const u = S.users.find(x => x.email === String(email || '').toLowerCase());
    if (!u || !verify(String(password || ''), u.pass)) return err(res, 401, 'E-posta ya da şifre yanlış.');
    login(res, u.id); kaydet(); res.json({ ok: true });
  });
  router.post('/api/logout', (req, res) => {
    const m = new RegExp(`${COOKIE}=([a-f0-9]+)`).exec(req.headers.cookie || '');
    if (m) { delete S.sessions[m[1]]; kaydet(); }
    res.setHeader('Set-Cookie', `${COOKIE}=; Path=/dilkopru; Max-Age=0`); res.json({ ok: true });
  });
  router.get('/api/me', (req, res) => res.json({ user: req.me, profile: req.me?.role === 'teacher' ? teacherRow(req.me.id) : null, teacherPay: OGRETMEN_UCRETI, cancelHours: IPTAL_SAAT }));

  router.get('/api/packages', (req, res) => res.json({ pesinIndirim: PESIN_INDIRIM, paketler: PAKETLER.map(p => ({ ...p, pesin: paketFiyat(p, 'pesin'), aylik: paketFiyat(p, 'aylik') })) }));
  // Şimdilik deneme ödemesi: para çekilmez, haklar hemen eklenir. Gerçek ödeme bağlanınca burası değişecek.
  router.post('/api/buy', (req, res) => {
    if (req.me?.role !== 'student') return err(res, 403, 'Paket almak için öğrenci olarak giriş yapın.');
    const p = PAKETLER.find(x => x.id === req.body?.pkg); if (!p) return err(res, 400, 'Paket bulunamadı.');
    const u = S.users.find(x => x.id === req.me.id);
    if (p.id === 'tanisma' && (u.purchases || []).some(x => x.pkg === 'tanisma')) return err(res, 400, 'Tanışma paketi bir kez alınabilir.');
    const plan = req.body?.plan === 'aylik' ? 'aylik' : 'pesin';
    u.purchases = [...(u.purchases || []), { pkg: p.id, plan, tutar: paketFiyat(p, plan).toplam, ders: p.ders, tarih: nowIso() }];
    u.credits = (u.credits || 0) + p.ders;
    kaydet(); res.json({ credits: u.credits });
  });
  // Akıllı eşleştirme: dil, hedef ve uygun saate göre öğretmenleri puanlar
  router.get('/api/match', (req, res) => {
    ornekSaatler();
    const lang = String(req.query.lang || '').toLocaleLowerCase('tr'), goal = String(req.query.goal || ''), zaman = ZAMANLAR[req.query.time];
    const now = nowIso();
    const list = S.users.filter(u => u.role === 'teacher' && S.teachers[u.id]?.languages).map(u => {
      const t = teacherRow(u.id);
      const bos = S.slots.filter(s => s.teacher_id === u.id && !slotBooking(s.id) && s.starts_at > now);
      const uygun = zaman ? bos.filter(s => { const h = trSaat(s.starts_at); return h >= zaman[0] && h < zaman[1]; }) : bos;
      let puan = 0;
      if (!lang || t.languages.toLocaleLowerCase('tr').includes(lang)) puan += 45; else return null;
      if (!goal || (t.goals || []).includes(goal)) puan += 25;
      puan += Math.min(15, uygun.length * 3);
      puan += Math.min(10, (t.experience || 0));
      if (t.rating) puan += t.rating;
      return { ...t, nextSlot: (uygun[0] || bos[0])?.starts_at || null, match: Math.min(99, Math.round(puan)) };
    }).filter(Boolean).sort((a, b) => b.match - a.match);
    res.json(list.slice(0, 12));
  });
  // Bilgi alma formu: ad, e-posta, telefon. Sadece izin verenler kaydedilir.
  router.post('/api/lead', (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').trim().slice(0, 80), email = String(b.email || '').trim().slice(0, 120), phone = String(b.phone || '').replace(/[^\d+ ]/g, '').slice(0, 20);
    if (!name || (!/^\S+@\S+\.\S+$/.test(email) && phone.replace(/\D/g, '').length < 10)) return err(res, 400, 'Adını ve e-posta ya da telefonunu yaz.');
    if (!b.consent) return err(res, 400, 'Devam etmek için onay kutusunu işaretle.');
    S.leads = S.leads || [];
    if (S.leads.length > 50000) return err(res, 503, 'Şu an alınamıyor.');
    S.leads.push({ name, email, phone, segment: String(b.segment || '').slice(0, 20), marketing: !!b.marketing, tarih: nowIso() });
    kaydet(); res.json({ ok: true });
  });
  router.get('/api/leads', (req, res) => {
    const sifre = process.env.DILKOPRU_ADMIN_SIFRE || process.env.ADMIN_PASSWORD || '';
    const g = String(req.headers['x-sifre'] || '');
    if (!sifre || g.length !== sifre.length || !crypto.timingSafeEqual(Buffer.from(g), Buffer.from(sifre))) return err(res, 401, 'Şifre yanlış.');
    res.json({ leads: (S.leads || []).slice().reverse(), ogrenci: S.users.filter(u => u.role === 'student').length, ogretmen: S.users.filter(u => u.role === 'teacher').length, ders: S.bookings.length });
  });
  router.get('/api/teachers', (req, res) => {
    ornekSaatler();
    const lang = String(req.query.lang || '').trim().toLocaleLowerCase('tr');
    const now = nowIso();
    let list = S.users.filter(u => u.role === 'teacher' && S.teachers[u.id]?.languages).map(u => teacherRow(u.id));
    if (lang) list = list.filter(t => t.languages.toLocaleLowerCase('tr').includes(lang));
    for (const t of list) t.nextSlot = S.slots.filter(s => s.teacher_id === t.id && !slotBooking(s.id) && s.starts_at > now).map(s => s.starts_at).sort()[0] || null;
    list.sort((a, b) => a.demo - b.demo);
    res.json(list);
  });
  router.get('/api/teacher', (req, res) => {
    ornekSaatler();
    const id = Number(req.query.id), t = teacherRow(id);
    if (!t) return err(res, 404, 'Öğretmen bulunamadı.');
    const now = nowIso();
    t.slots = S.slots.filter(s => s.teacher_id === id && !slotBooking(s.id) && s.starts_at > now).sort((a, b) => a.starts_at < b.starts_at ? -1 : 1).slice(0, 60);
    res.json(t);
  });

  const teacherOnly = (req, res, next) => req.me?.role === 'teacher' ? next() : err(res, 403, 'Sadece öğretmenler.');
  router.post('/api/profile', teacherOnly, (req, res) => {
    const b = req.body || {};
    S.teachers[req.me.id] = {
      country: String(b.country || '').slice(0, 60), languages: String(b.languages || '').slice(0, 120), bio: String(b.bio || '').slice(0, 1500),
      experience: Math.max(0, Math.min(50, Math.round(Number(b.experience) || 0))), accent: String(b.accent || '').slice(0, 40),
      certificate: String(b.certificate || '').slice(0, 60), video: /^https:\/\//.test(b.video || '') ? String(b.video).slice(0, 300) : '',
      goals: (Array.isArray(b.goals) ? b.goals : String(b.goals || '').split(',')).map(x => String(x).trim()).filter(x => HEDEFLER.includes(x)),
      photo: /^https:\/\//.test(b.photo || '') ? String(b.photo).slice(0, 400) : '',
    };
    kaydet(); res.json(teacherRow(req.me.id));
  });
  router.get('/api/my-slots', teacherOnly, (req, res) => {
    const now = nowIso();
    res.json(S.slots.filter(s => s.teacher_id === req.me.id && s.starts_at > now).sort((a, b) => a.starts_at < b.starts_at ? -1 : 1).map(s => ({ ...s, booked: slotBooking(s.id)?.id || null })));
  });
  router.post('/api/slots', teacherOnly, (req, res) => {
    const d = new Date(req.body?.starts_at);
    if (isNaN(d) || d < new Date()) return err(res, 400, 'Geçerli ve ileri bir saat seçin.');
    const iso = d.toISOString();
    if (S.slots.some(s => s.teacher_id === req.me.id && s.starts_at === iso)) return err(res, 409, 'Bu saat zaten ekli.');
    if (S.slots.filter(s => s.teacher_id === req.me.id).length >= 300) return err(res, 400, 'Çok fazla saat var. Önce eskileri silin.');
    S.slots.push({ id: S.seq++, teacher_id: req.me.id, starts_at: iso, minutes: 50 });
    kaydet(); res.json({ ok: true });
  });
  router.post('/api/slots/delete', teacherOnly, (req, res) => {
    const id = Number(req.body?.id);
    const i = S.slots.findIndex(s => s.id === id && s.teacher_id === req.me.id && !slotBooking(s.id));
    if (i < 0) return err(res, 400, 'Silinemedi. Saat dolu olabilir.');
    S.slots.splice(i, 1); kaydet(); res.json({ ok: true });
  });

  router.post('/api/book', (req, res) => {
    if (req.me?.role !== 'student') return err(res, 403, 'Ders almak için öğrenci olarak giriş yapın.');
    const s = S.slots.find(x => x.id === Number(req.body?.slot_id));
    if (!s || new Date(s.starts_at) < new Date()) return err(res, 400, 'Bu saat artık yok.');
    if (slotBooking(s.id)) return err(res, 409, 'Bu saati başkası az önce aldı.');
    const u = S.users.find(x => x.id === req.me.id);
    if (!(u.credits > 0)) return err(res, 402, 'Ders hakkın kalmadı. Önce bir paket seç.');
    u.credits--; const id = S.seq++;
    S.bookings.push({ id, slot_id: s.id, student_id: req.me.id, price: 0, commission: 0, teacher_pay: OGRETMEN_UCRETI, status: 'paid',
      room: 'DilKopru-' + crypto.randomBytes(8).toString('hex'), rating: null, created_at: nowIso() });
    kaydet(); res.json({ id });
  });
  const myBooking = (req, statuses) => S.bookings.find(b => b.id === Number(req.body?.id) && b.student_id === req.me?.id && statuses.includes(b.status));
  router.post('/api/cancel', (req, res) => {
    const b = myBooking(req, ['paid']); const s = b && S.slots.find(x => x.id === b.slot_id);
    if (!s || new Date(s.starts_at) - Date.now() < IPTAL_SAAT * 3600e3) return err(res, 400, `Ders en geç ${IPTAL_SAAT} saat önce iptal edilebilir.`);
    S.bookings.splice(S.bookings.indexOf(b), 1);
    const u = S.users.find(x => x.id === req.me.id); u.credits = (u.credits || 0) + 1;
    kaydet(); res.json({ ok: true });
  });
  router.post('/api/rate', (req, res) => {
    const n = Math.round(Number(req.body?.rating));
    if (!(n >= 1 && n <= 5)) return err(res, 400, '1 ile 5 arası puan verin.');
    const b = myBooking(req, ['paid', 'done']);
    const s = b && S.slots.find(x => x.id === b.slot_id);
    if (!s || new Date(s.starts_at) > new Date()) return err(res, 400, 'Ders bitince puan verebilirsiniz.');
    b.rating = n; b.status = 'done'; kaydet(); res.json({ ok: true });
  });
  router.get('/api/lessons', (req, res) => {
    if (!req.me) return err(res, 401, 'Giriş yapın.');
    const name = id => S.users.find(u => u.id === id)?.name || '?';
    const out = [];
    for (const b of S.bookings) {
      const s = S.slots.find(x => x.id === b.slot_id); if (!s) continue;
      if (req.me.role === 'teacher' ? s.teacher_id !== req.me.id : b.student_id !== req.me.id) continue;
      out.push({ ...b, starts_at: s.starts_at, minutes: s.minutes, teacher: name(s.teacher_id), student: name(b.student_id) });
    }
    res.json(out.sort((a, b) => a.starts_at < b.starts_at ? 1 : -1));
  });
  router.use('/api', (req, res) => err(res, 404, 'Yok.'));

  router.use(express.static(KLASOR));
  router.get('*', (req, res) => res.sendFile(path.join(KLASOR, 'index.html')));
  app.get('/dilkopru', (req, res, next) => req.originalUrl.startsWith('/dilkopru/') ? next() : res.redirect(301, '/dilkopru/'));
  app.use('/dilkopru', router);
};
