require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const jwt     = require('jsonwebtoken');
const path    = require('path');
const fs      = require('fs');
const crypto  = require('crypto');
const aiIlan  = require('./ai-ilan');
const db      = require('./database');
const bcrypt  = require('bcryptjs');
const webpush = require('web-push');
const emailNotifications = require('./email-notifications');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;

const app        = express();
// Yollardaki beklenmeyen hatalar sunucuyu çökertmesin, isteği askıda bırakmasın:
// async işleyicilerin hataları en sondaki hata işleyiciye gider.
const wrapAsync = fn => function wrapped(req, res, next) {
  try {
    const result = fn.call(this, req, res, next);
    if (result && typeof result.catch === 'function') result.catch(next);
  } catch (err) { next(err); }
};
for (const method of ['get', 'post', 'put', 'patch', 'delete', 'use']) {
  const original = app[method].bind(app);
  app[method] = (...args) => original(...args.map(a => (typeof a === 'function' && a.length < 4 ? wrapAsync(a) : a)));
}
process.on('unhandledRejection', err => console.error('Yakalanmamış hata:', err && err.message ? err.message : err));
// newhal.com/halim adresi Halim programini kendi adresiyle gosterir
app.use(require('./halim-vekil')());
// newhal.com/halder adresi Halder (tüccar veresiye takip) servisini gösterir; Halder kendisi /halder altında çalışır
app.use(require('./halim-vekil')({
  hedef: process.env.HALDER_URL || 'https://halder.onrender.com/halder', onek: '/halder', ad: 'Halder',
}));
const PORT       = process.env.PORT       || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'newhal_secret';
const cleanReferralCode = value => /^NH[1-9]\d{0,17}$/i.test(String(value || '').trim())
  ? String(value).trim().toUpperCase() : '';
const todayInIstanbul = () => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date()).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};
let vapidConfigured = false;
let vapidPublicKey = '';
const vapidInitialization = (async () => {
  let keys = await db.getPrivateJson('web-push-vapid.json');
  if (!keys || !keys.publicKey || !keys.privateKey) {
    keys = webpush.generateVAPIDKeys();
    if (!(await db.savePrivateJson('web-push-vapid.json', keys))) throw new Error('VAPID anahtarı güvenli depoya yazılamadı');
  }
  webpush.setVapidDetails('mailto:arespaketleme@gmail.com', keys.publicKey, keys.privateKey);
  vapidPublicKey = keys.publicKey;
  vapidConfigured = true;
})().catch(err => {
  console.error('Tarayıcı bildirim anahtarları yüklenemedi:', err.message);
});

app.use(cors());
// Temel güvenlik başlıkları (tarayıcıya yalnız güvenli bağlantı kullanmasını, dosya türünü tahmin etmemesini söyler)
app.use((req, res, next) => {
  res.set({
    'Strict-Transport-Security': 'max-age=31536000',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  next();
});
// Fotoğraf yükleme kendi (daha büyük) sınırıyla ayrıca okunur
const jsonSmall = express.json();
app.use((req, res, next) => (req.path === '/api/uploads' || req.path === '/api/collector/posts' || req.path.startsWith('/projevitrini/api/') || req.hostname === 'www.projevitrini.com.tr' || /^(\/muzbir)?\/api\/(paylasim|foto|yonetim\/paylas)$/.test(req.path) ? next() : jsonSmall(req, res, next)));
// "/?ilan=<kimlik>" bağlantısı paylaşılınca Facebook/WhatsApp önizlemesi ilanın kendi resmi ve başlığıyla çıksın
const INDEX_HTML = path.join(__dirname, 'public', 'index.html');
const escAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Eski adres (newhal.onrender.com) ile açılan sayfalar kalıcı olarak newhal.com'a gider
const OLD_HOST = 'newhal.onrender.com';
const NEW_ORIGIN = 'https://newhal.com';
app.use((req, res, next) => {
  if (req.hostname === OLD_HOST && req.method === 'GET' && !req.path.startsWith('/api/') && !req.path.startsWith('/auth/')) {
    return res.redirect(301, NEW_ORIGIN + req.originalUrl);
  }
  // muzbir.com: adres çubuğu muzbir.com kalır, içerik newhal'deki /muzbir bölümünden sunulur
  if (req.hostname === 'www.muzbir.com') return res.redirect(301, 'https://muzbir.com' + req.originalUrl);
  if (req.hostname === 'muzbir.com') {
    if (req.path === '/muzbir' || req.path.startsWith('/muzbir/')) return res.redirect(301, req.originalUrl.replace(/^\/muzbir/, '') || '/');
    req.url = '/muzbir' + req.url;
  }
  // tavaf.cc: adres çubuğu tavaf.cc kalır, içerik /tavaf bölümünden sunulur
  if (req.hostname === 'www.tavaf.cc') return res.redirect(301, 'https://tavaf.cc' + req.originalUrl);
  if (req.hostname === 'tavaf.cc') {
    if (req.path === '/tavaf' || req.path.startsWith('/tavaf/')) return res.redirect(301, req.originalUrl.replace(/^\/tavaf\/*/, '/'));
    req.url = '/tavaf' + req.url;
  }
  // projevitrini.com.tr: adres çubuğu www.projevitrini.com.tr kalır, içerik /projevitrini bölümünden sunulur
  if (req.hostname === 'projevitrini.com.tr') return res.redirect(301, 'https://www.projevitrini.com.tr' + req.originalUrl);
  if (req.hostname === 'www.projevitrini.com.tr') {
    if (req.method === 'GET' && (req.path === '/projevitrini' || req.path.startsWith('/projevitrini/'))) {
      return res.redirect(301, req.originalUrl.replace(/^\/projevitrini/, '') || '/');
    }
    if (!req.path.startsWith('/icons/')) req.url = '/projevitrini' + req.url; // simgeler sitenin ortak klasöründen gelir
  }
  next();
});

// Ana sayfadaki işletme sayısı her zaman güncel görünsün (Google'daki açıklama dahil)
const seoHelpers = require('./seo');
let pinCountCache = { at: 0, n: 0 };
async function approvedPinCount() {
  if (Date.now() - pinCountCache.at > 10 * 60 * 1000) {
    try { pinCountCache = { at: Date.now(), n: (await db.getApprovedPins()).filter(p => seoHelpers.placeOf(p).city === 'Mersin').length }; } catch { /* eski sayı kalır */ }
  }
  return pinCountCache.n;
}
const countText = n => {
  const r = Math.floor((n - 1) / 10) * 10;
  if (r < 20) return 'tüm';
  const suffix = r % 100 === 0 ? "'den"
    : ({ 1: "'dan", 2: "'den", 3: "'dan", 4: "'tan", 5: "'den", 6: "'tan", 7: "'ten", 8: "'den", 9: "'dan" })[(r / 10) % 10];
  return `${r}${suffix} fazla`;
};
async function indexHtml() {
  const n = await approvedPinCount();
  let html = fs.readFileSync(INDEX_HTML, 'utf8');
  if (n) html = html.replace(/140'tan fazla/g, countText(n));
  return html;
}

app.use(async (req, res, next) => {
  if (req.method !== 'GET' || req.path !== '/') return next();
  try {
    if (!req.query.ilan) return res.set('Cache-Control', 'no-cache').type('html').send(await indexHtml());
    const ad = (await db.getAds()).find(a => a.id === String(req.query.ilan) && a.active !== false && !a.pending);
    if (!ad) return next();
    const siteUrl = process.env.SITE_URL || 'https://newhal.com';
    const summary = (ad.title || ad.body || 'İlan').replace(/\s+/g, ' ').trim();
    const title = `#${ad.no} · ${summary.slice(0, 70)} | NewHal İlanlar`;
    const desc = (seoHelpers.stripPhones(ad.body || ad.title) || 'Mersin Hal Kompleksi ilanı').slice(0, 200);
    const image = (ad.images || [])[0]
      || (ad.video && ad.video.type === 'youtube' ? `https://i.ytimg.com/vi/${ad.video.id}/hqdefault.jpg` : `${siteUrl}/img/ilan-logo.jpg`);
    const url = `${siteUrl}/?ilan=${encodeURIComponent(ad.id)}`;
    // Google bu ilanın asıl sayfası olarak /ilan/... adresini tanısın; paylaşılan bağlantı uygulamayı açmaya devam eder
    const canonical = seoHelpers.isPublicAd(ad) ? siteUrl + seoHelpers.adPath(ad) : url;
    let html = await indexHtml();
    const setMeta = (prop, value) => {
      html = html.replace(new RegExp(`(<meta property="${prop}" content=")[^"]*(")`), `$1${escAttr(value)}$2`);
    };
    setMeta('og:url', url); setMeta('twitter:url', url);
    setMeta('og:title', title); setMeta('twitter:title', title);
    setMeta('og:description', desc); setMeta('twitter:description', desc);
    setMeta('og:image', image); setMeta('twitter:image', image);
    html = html.replace(/<title>[^<]*<\/title>/, `<title>${escAttr(title)}</title>`);
    html = html.replace(/(<meta name="description" content=")[^"]*(")/, `$1${escAttr(desc)}$2`);
    html = html.replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${escAttr(canonical)}$2`);
    res.set('Cache-Control', 'no-cache').type('html').send(html);
  } catch (err) {
    next();
  }
});
// Eski APK linkleri artik Google Play'e gider
app.get(['/indir', '/indir/', '/indir/NewHal.apk', '/indir/newhal.apk'], (req, res) => res.redirect(301, 'https://play.google.com/store/apps/details?id=com.newhal.app'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(passport.initialize());

if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
  console.error('HATA: GOOGLE_CLIENT_ID veya GOOGLE_CLIENT_SECRET ortam değişkenleri tanımlı değil.');
  process.exit(1);
}

passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: '/auth/google/callback',
    proxy: true // In case it runs behind a proxy (e.g. Render)
  },
  async function(accessToken, refreshToken, profile, cb) {
    try {
      const user = await db.findOrCreateGoogleUser({
        googleId: profile.id,
        name: profile.displayName,
        email: profile.emails && profile.emails.length > 0 ? profile.emails[0].value : '',
        avatar: profile.photos && profile.photos.length > 0 ? profile.photos[0].value : ''
      });
      return cb(null, user);
    } catch (err) {
      return cb(err);
    }
  }
));

// ── Auth Middleware ───────────────────────────────────────────
function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ error: 'Bu işlemi yapmak için giriş yapmalısınız' });
  try {
    req.user = jwt.verify(header.split(' ')[1], JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Oturum süresi dolmuş, lütfen tekrar giriş yapın' });
  }
}

function requireAdmin(req, res, next) {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ error: 'Token gerekli' });
  try {
    req.admin = jwt.verify(header.split(' ')[1], JWT_SECRET);
    if (req.admin.role !== 'admin') return res.status(403).json({ error: 'Yetkisiz erişim' });
    next();
  } catch {
    return res.status(401).json({ error: 'Geçersiz token' });
  }
}

// iPhone uygulaması: Google girişinden dönüş kodu ve iPhone bildirimleri (ios.js)
const ios = require('./ios')(app, { db, jwt, requireAuth });

// ttl: telefon kapalıysa bildirimin kaç saniye bekletileceği
async function sendBrowserPushMany(userIds, payload, ttl = 60) {
  // Uygulamayı kullananlara aynı bildirim iPhone bildirimi olarak da gider
  void ios.sendApnsMany(userIds, payload).catch(err => console.error('iPhone bildirimi gönderilemedi:', err.message));
  try {
    await vapidInitialization;
    if (!vapidConfigured || !userIds.length) return;
    const { data: subscriptions, error } = await db.supabase.from('web_push_subscriptions')
      .select('endpoint,subscription').in('user_id', [...new Set(userIds)]);
    if (error) {
      console.error('Tarayıcı bildirim abonelikleri alınamadı:', error.message);
      return;
    }
    await Promise.all((subscriptions || []).map(async item => {
      try {
        await webpush.sendNotification(item.subscription, JSON.stringify(payload), { TTL: ttl });
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) {
          await db.supabase.from('web_push_subscriptions').delete().eq('endpoint', item.endpoint);
        } else {
          console.error('Tarayıcı bildirimi gönderilemedi:', err.statusCode || err.message);
        }
      }
    }));
  } catch (err) {
    console.error('Tarayıcı bildirimi gönderilemedi:', err.statusCode || err.message);
  }
}

const sendBrowserPush = (userId, payload) => sendBrowserPushMany([userId], payload);

// ── PUBLIC: Admin Girişi ──────────────────────────────────────
const adminLoginFails = new Map();   // IP → yanlış deneme zamanları
app.post('/api/admin/login', (req, res) => {
  const ip = String(getIp(req)).split(',')[0].trim();
  const fails = (adminLoginFails.get(ip) || []).filter(t => t > Date.now() - 15 * 60 * 1000);
  if (fails.length >= 5) return res.status(429).json({ error: 'Çok fazla yanlış deneme. 15 dakika sonra tekrar deneyin.' });
  const { username, password } = req.body || {};
  if (!process.env.ADMIN_PASSWORD) return res.status(503).json({ error: 'Yönetici şifresi ayarlanmamış' });
  if (
    username !== (process.env.ADMIN_USERNAME || 'admin') ||
    password !== (process.env.ADMIN_PASSWORD || 'newhal2024')
  ) {
    fails.push(Date.now());
    adminLoginFails.set(ip, fails);
    if (fails.length === 5) sendTelegram(`🚨 <b>Yönetim paneline 5 yanlış giriş denemesi</b>\nIP: <code>${tgEsc(ip)}</code>`).catch(() => {});
    return res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı' });
  }
  adminLoginFails.delete(ip);
  const token = jwt.sign({ username, role: 'admin' }, JWT_SECRET, { expiresIn: '8h' });
  res.json({ token, username });
});

// Harcama kayıtları bakiyeden düşülür
function isSpendRow(row) { const c = String(row.created_by || ''); return c === 'economy:vitrin_purchase' || c.startsWith('spend:'); }

// ── ADMIN: Tüm kullanıcıları getir ───────────────────────────
app.get('/api/admin/users', requireAdmin, async (req, res) => {
  const balances = new Map(), earned = new Map();
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.supabase.from('newhal_points_ledger')
    .select('user_id,amount,created_by').order('id', { ascending: true }).range(offset, offset + 999);
    if (error) return res.status(500).json({ error: 'Kullanıcı puanları alınamadı' });
    (data || []).forEach(row => balances.set(row.user_id, (balances.get(row.user_id) || 0) + (isSpendRow(row) ? -Math.abs(Number(row.amount || 0)) : Number(row.amount || 0))));
    (data || []).filter(row => !isSpendRow(row)).forEach(row => earned.set(row.user_id, (earned.get(row.user_id) || 0) + Number(row.amount || 0)));
    if (!data || data.length < 1000) break;
  }
  const users = await db.getAllUsers();
  const phoneNumbers = await accounts.getAdminPhones(users.map(user => user.id));
  res.json(users.map(user => {
    const pointsBalance = balances.get(user.id) || 0;
    const { googleId, google_id, ...rest } = user;
    return { ...rest, phone_number: phoneNumbers[user.id] || '', points_balance: pointsBalance, points_earned: earned.get(user.id) || 0, level: Math.floor((earned.get(user.id) || 0) / 1000) + 1 };
  }));
});

app.post('/api/admin/users/:id/points', requireAdmin, async (req, res) => {
  const userId = Number(req.params.id);
  const amount = Number(req.body.amount);
  if (!Number.isSafeInteger(userId) || userId <= 0) return res.status(400).json({ error: 'Geçersiz kullanıcı' });
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000) {
    return res.status(400).json({ error: 'Yüklenecek puan 1 ile 100.000 arasında olmalı' });
  }
  const { data: user, error: userError } = await db.supabase.from('users').select('id').eq('id', userId).maybeSingle();
  if (userError || !user) return res.status(404).json({ error: 'Kullanıcı bulunamadı' });
  const { error } = await db.supabase.from('newhal_points_ledger').insert({
    user_id: userId,
    amount,
    reason: 'admin_credit',
    idempotency_key: `admin-credit:${crypto.randomUUID()}`,
    created_by: String(req.admin.username || 'admin').slice(0, 80),
  });
  if (error) {
    console.error('Admin Para Puan yüklemesi yapılamadı:', error.message);
    return res.status(500).json({ error: 'Para Puan yüklenemedi' });
  }
  res.json({ userId, amount });
});

app.get('/api/push/public-key', requireAuth, async (req, res) => {
  await vapidInitialization;
  if (!vapidConfigured) return res.status(503).json({ error: 'Tarayıcı bildirimi şu anda kullanılamıyor' });
  res.json({ publicKey: vapidPublicKey });
});

app.post('/api/push/subscriptions', requireAuth, async (req, res) => {
  if (req.user.role !== 'user') return res.status(403).json({ error: 'Kullanıcı girişi gerekli' });
  if (!vapidConfigured) return res.status(503).json({ error: 'Tarayıcı bildirimi şu anda kullanılamıyor' });
  const subscription = req.body || {};
  const endpoint = String(subscription.endpoint || '');
  const keys = subscription.keys || {};
  let pushHost = '';
  try {
    const parsed = new URL(endpoint);
    pushHost = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'https:' || endpoint.length > 2048) throw new Error('endpoint');
  } catch {
    return res.status(400).json({ error: 'Tarayıcı bildirimi aboneliği geçersiz' });
  }
  const supportedHost = pushHost === 'fcm.googleapis.com'
    || pushHost.endsWith('.push.services.mozilla.com')
    || pushHost.endsWith('.push.apple.com')
    || pushHost.endsWith('.notify.windows.com');
  if (!supportedHost) return res.status(400).json({ error: 'Desteklenmeyen tarayıcı bildirimi servisi' });
  if (typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string') {
    return res.status(400).json({ error: 'Tarayıcı bildirimi anahtarları eksik' });
  }
  const { error } = await db.supabase.from('web_push_subscriptions').upsert({
    user_id: req.user.id,
    endpoint,
    subscription,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'endpoint' });
  if (error) {
    console.error('Tarayıcı bildirimi aboneliği kaydedilemedi:', error.message);
    return res.status(500).json({ error: 'Tarayıcı bildirimi açılamadı' });
  }
  res.json({ subscribed: true });
});

app.delete('/api/push/subscriptions', requireAuth, async (req, res) => {
  if (req.user.role !== 'user') return res.status(403).json({ error: 'Kullanıcı girişi gerekli' });
  const endpoint = String(req.body.endpoint || '');
  if (!endpoint) return res.status(400).json({ error: 'Abonelik bulunamadı' });
  const { error } = await db.supabase.from('web_push_subscriptions').delete()
    .eq('user_id', req.user.id).eq('endpoint', endpoint);
  if (error) return res.status(500).json({ error: 'Tarayıcı bildirimi kapatılamadı' });
  res.json({ subscribed: false });
});

app.post('/api/admin/notifications/broadcast', requireAdmin, async (req, res) => {
  const title = String(req.body.title || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const body = String(req.body.body || '').trim().slice(0, 1500);
  if (!title || !body) return res.status(400).json({ error: 'Başlık ve mesaj zorunludur' });

  const allUsers = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.supabase.from('users').select('id,email').order('id', { ascending: true }).range(offset, offset + 999);
    if (error) return res.status(500).json({ error: 'Kullanıcı listesi alınamadı' });
    allUsers.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const ids = allUsers.map(user => user.id);
  if (!ids.length) return res.json({ sent: 0 });

  let sent = 0;
  for (let offset = 0; offset < ids.length; offset += 500) {
    const rows = ids.slice(offset, offset + 500).map(recipient_id => ({
      recipient_id, actor_id: null, type: 'announcement', title, body,
    }));
    const { error } = await db.supabase.from('user_notifications').insert(rows);
    if (error) {
      console.error('Toplu bildirim gönderilemedi:', error.message);
      return res.status(500).json({ error: 'Bildirim gönderimi tamamlanamadı', sent, total: ids.length });
    }
    await sendBrowserPushMany(rows.map(row => row.recipient_id), {
      title, body, url: '/?openNotifications=1', tag: `announcement-${Date.now()}`,
    });
    sent += rows.length;
  }
  const emailResults = await emailNotifications.sendNotificationEmails(allUsers, {
    subject: `NewHal duyurusu: ${title}`, title, body, path: '/?openNotifications=1',
  });
  res.json({ sent, email: emailResults });
});

require('./bildirim-kaydi').registerNotificationLog(app, { db, requireAdmin });
// Günde bir kez "Yenilikleri Kâtibe sorun" bildirimi (ayarı yönetim panelinden)
require('./katip-bildirim')(app, { db, requireAdmin, sendPush: sendBrowserPushMany, today: todayInIstanbul });

// ── PUBLIC: Google Auth Routes ────────────────────────────────
app.get('/auth/google', (req, res, next) => {
  res.cookie('newhal_referral', cleanReferralCode(req.query.ref), {
    httpOnly: true, secure: true, sameSite: 'lax', maxAge: 10 * 60 * 1000, path: '/',
  });
  // iPhone uygulaması girişi Safari penceresinde yapar; dönüşte uygulamaya kodla geri gidilir
  if (req.query.app === 'ios') res.cookie('newhal_app', 'ios', { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 10 * 60 * 1000, path: '/' });
  else res.clearCookie('newhal_app', { httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
  next();
}, passport.authenticate('google', { scope: ['profile', 'email'], session: false }));

const isAppLogin = req => String(req.headers.cookie || '').split(';').some(part => part.trim() === 'newhal_app=ios');

const guvenlik = require('./guvenlik')(app, { db, requireAuth, getIp, sendTelegram, tgEsc: s => tgEsc(s) });
const appleGiris = require('./apple-giris')(app, { db, jwt, JWT_SECRET, awardEconomyPoints, notifyNewMember });

// Google'dan dönüşte hata olursa çıplak "Internal Server Error" yerine siteye dönülür ve hata yöneticiye bildirilir
let googleAuthFailNotifiedAt = 0;
function googleAuthCallback(req, res, next) {
  passport.authenticate('google', { session: false }, (err, user) => {
    if (err || !user) {
      const reason = err
        ? `${err.name || 'Hata'}: ${err.message || ''}${err.oauthError && err.oauthError.data ? ` · ${String(err.oauthError.data).slice(0, 200)}` : ''}`
        : 'Kullanıcı bilgisi alınamadı';
      console.error('Google giriş hatası:', reason, '| tarayıcı:', String(req.headers['user-agent'] || '').slice(0, 120));
      // Aynı hata art arda gelirse Telegram'ı doldurmasın: 10 dakikada en fazla bir bildirim
      if (Date.now() - googleAuthFailNotifiedAt > 10 * 60 * 1000) {
        googleAuthFailNotifiedAt = Date.now();
        sendTelegram(`⚠️ <b>Google ile giriş başarısız</b>\n${tgEsc(reason)}\n📱 ${tgEsc(describeDevice(req.headers['user-agent'] || ''))}`).catch(() => {});
      }
      if (isAppLogin(req)) {
        res.clearCookie('newhal_app', { httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
        return res.redirect('/app-giris?error=1');
      }
      return res.redirect('/?error=google_auth_failed');
    }
    req.user = user;
    next();
  })(req, res, next);
}

app.get('/auth/google/callback',
  googleAuthCallback,
  async function(req, res) {
    const cookie = String(req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith('newhal_referral='));
    let referralCode = '';
    try { referralCode = cleanReferralCode(cookie ? decodeURIComponent(cookie.slice('newhal_referral='.length)) : ''); } catch {}
    if (req.user._newhalCreated && referralCode) {
      const referrerId = Number(referralCode.slice(2));
      if (Number.isSafeInteger(referrerId) && referrerId !== Number(req.user.id)) {
        try {
          const { error } = await db.supabase.rpc('newhal_award_referral', {
            p_referrer_id: referrerId,
            p_referred_id: req.user.id,
          });
          if (error) console.error('Google kayıt referans puanı verilemedi:', error.message);
        } catch (err) {
          console.error('Google kayıt referans puanı verilemedi:', err.message);
        }
      }
    }
    res.clearCookie('newhal_referral', { httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
    const token = jwt.sign(
      { id: req.user.id, name: req.user.name, email: req.user.email, role: 'user' },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
    let welcomeBonus = 0;
    if (req.user._newhalCreated) {
      welcomeBonus = (await awardEconomyPoints(req.user.id, 'welcome_bonus', `welcome:${req.user.id}`)).amount;
      notifyNewMember(req.user).catch(err => console.error('Yeni üye Telegram bildirimi gönderilemedi:', err.message));
    }
    if (isAppLogin(req)) {
      res.clearCookie('newhal_app', { httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
      const code = ios.issueAppCode({ token, name: req.user.name, points: 0, welcome: welcomeBonus || 0 });
      return res.redirect(`/app-giris?code=${encodeURIComponent(code)}`);
    }
    res.redirect(`/?googleAuth=success&token=${token}&name=${encodeURIComponent(req.user.name)}${welcomeBonus ? `&welcome=${welcomeBonus}` : ''}`);
  }
);

// ── PUBLIC: Onaylı iğneleri getir ────────────────────────────
// IP adresleri kişisel veri: herkese açık yanıtlardan çıkarılır, sadece admin görür
const stripIp = ({ ip, ...rest }) => rest;

function optionalViewerId(req) {
  const header = req.headers.authorization;
  if (!header) return null;
  try {
    const user = jwt.verify(header.split(' ')[1], JWT_SECRET);
    return user.role === 'user' && Number.isSafeInteger(Number(user.id)) ? Number(user.id) : null;
  } catch {
    return null;
  }
}

const DEFAULT_BUSINESS_LEVEL_RULES = Object.freeze({ interactionsPerLevel: 5 });
let businessLevelRulesCache = { ...DEFAULT_BUSINESS_LEVEL_RULES };
let businessLevelRulesCacheAt = 0;

async function getBusinessLevelRules() {
  if (Date.now() - businessLevelRulesCacheAt < 30_000) return businessLevelRulesCache;
  try {
    const saved = await db.getPrivateJson('business-level-rules.json');
    const interactionsPerLevel = Number(saved && saved.interactionsPerLevel);
    businessLevelRulesCache = Number.isInteger(interactionsPerLevel) && interactionsPerLevel >= 1 && interactionsPerLevel <= 10000
      ? { interactionsPerLevel }
      : { ...DEFAULT_BUSINESS_LEVEL_RULES };
  } catch (err) {
    console.error('İşletme seviye kuralı okunamadı:', err.message);
  }
  businessLevelRulesCacheAt = Date.now();
  return businessLevelRulesCache;
}

function businessLevel(commentCount, likeCount, adminBonus = 0, interactionsPerLevel = DEFAULT_BUSINESS_LEVEL_RULES.interactionsPerLevel) {
  return Math.floor((Number(commentCount || 0) + Number(likeCount || 0)) / interactionsPerLevel) + 1 + Math.max(0, Number(adminBonus) || 0);
}

async function decoratePinsWithEngagement(pins, viewerId = null) {
  const [engagements, rules] = await Promise.all([
    db.getPinEngagement(pins.map(p => p.id), viewerId),
    getBusinessLevelRules(),
  ]);
  return pins.map(pin => {
    const engagement = engagements.get(Number(pin.id)) || { likeCount: 0, likedByViewer: false };
    const comments = pin.comments || [];
    return {
      ...pin,
      like_count: engagement.likeCount,
      liked_by_me: engagement.likedByViewer,
      level: businessLevel(comments.length, engagement.likeCount, pin.admin_level_bonus, rules.interactionsPerLevel),
    };
  });
}

app.get('/api/pins', async (req, res) => {
  const [pins, claims] = await Promise.all([db.getApprovedPins(), getClaims()]);
  const decoratedPins = await decoratePinsWithEngagement(pins, optionalViewerId(req));
  res.json(decoratedPins.map(p => ({
    ...p,
    verified: !!claims.verified[p.id],
    comments: (p.comments || []).map(stripIp),
  })));
});

// ── PUBLIC: Online & ziyaretçi sayacı ─────────────────────────
// Online sayısı bellekte tutulur: her sekme 30 sn'de bir sinyal gönderir,
// son 70 sn içinde sinyal göndermeyen sekme çevrimdışı sayılır.
const ONLINE_WINDOW_MS = 70 * 1000;
const MAX_PRESENCE     = 10000;
const presence = new Map(); // sekme id → son görülme zamanı

function countOnline() {
  const cutoff = Date.now() - ONLINE_WINDOW_MS;
  for (const [id, seen] of presence) {
    if (seen < cutoff) presence.delete(id);
  }
  return presence.size;
}

app.post('/api/presence', async (req, res) => {
  const { id } = req.body || {};
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{8,64}$/.test(id)) {
    return res.status(400).json({ error: 'Geçersiz oturum' });
  }
  if (presence.has(id) || presence.size < MAX_PRESENCE) presence.set(id, Date.now());
  res.json({ online: countOnline(), visits: await db.getVisits() });
});

// Tarayıcı oturumu başına bir kez çağrılır
app.post('/api/visit', async (req, res) => {
  await db.incrementVisits();
  const visits = await db.getVisits();
  res.json({ visits });
  notifyNewVisitor(req, visits).catch(err => console.error('Telegram bildirimi gönderilemedi:', err.message));
});

// ── Sesli tanıtım sonuna kadar dinlendi → Telegram bildirimi ───
// Tanıtım her tarayıcıda bir kez çalar; yine de kötüye kullanıma karşı
// aynı IP'ye 6 saatte bir ve saatte en fazla 20 bildirim gönderilir.
const VOICE_TG_MAX_PER_HOUR = 20;
const voiceTgLastByIp = new Map();
let voiceTgHour = { at: 0, sent: 0 };
app.post('/api/voice-intro', async (req, res) => {
  res.status(204).end();
  try {
    const info = (req.body && typeof req.body === 'object') ? req.body : {};
    if (info.event !== 'completed') return;
    const ua = req.headers['user-agent'] || '';
    if (/bot|crawl|spider|headless/i.test(ua)) return;
    const ip = String(getIp(req)).split(',')[0].trim();
    const now = Date.now();
    if (now - (voiceTgLastByIp.get(ip) || 0) < TG_SAME_VISITOR_MS) return;
    if (now - voiceTgHour.at > 60 * 60 * 1000) voiceTgHour = { at: now, sent: 0 };
    if (voiceTgHour.sent >= VOICE_TG_MAX_PER_HOUR) return;
    voiceTgLastByIp.set(ip, now);
    voiceTgHour.sent++;
    if (voiceTgLastByIp.size > 5000) voiceTgLastByIp.clear();
    const seconds = Math.max(0, Math.min(600, Math.round(Number(info.seconds) || 0)));
    const location = await getIpLocation(ip).catch(() => null);
    const time = new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    const lines = [
      '🔊 <b>Sesli tanıtım sonuna kadar dinlendi</b>',
      '',
      `🕒 ${tgEsc(time)}${seconds ? ` · ⏱ ${seconds} sn` : ''}`,
      `🗣 Ses: ${tgEsc(String(info.voice || 'bilinmiyor').slice(0, 60))}`,
      location ? `📍 Konum: ${tgEsc(location)}` : null,
      `${tgEsc(describeDevice(ua))}`,
      `🌐 IP: <code>${tgEsc(ip)}</code>`,
    ].filter(line => line !== null);
    await sendTelegram(lines.join('\n'));
  } catch (err) {
    console.error('Sesli tanıtım Telegram bildirimi gönderilemedi:', err.message);
  }
});

// ── Yeni ziyaretçi → Telegram bildirimi ────────────────────────
// Bot bilgisi gizli depoda (telegram.json: { bot_token, chat_id }); koda ve GitHub'a yazılmaz.
const TG_CONFIG_FILE = 'telegram.json';
const TG_SAME_VISITOR_MS = 6 * 60 * 60 * 1000;   // aynı IP'ye 6 saatte bir bildirim
const TG_MAX_PER_HOUR = 30;
const IP_LOCATION_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const IP_LOCATION_CACHE_MAX = 2000;
let tgConfig;                                     // undefined: henüz okunmadı, null: ayarlı değil
const tgLastByIp = new Map();
const ipLocationCache = new Map();                 // IP → { value, expiresAt }
let tgHour = { at: 0, sent: 0, skipped: 0 };

async function getTelegramConfig() {
  if (tgConfig === undefined) tgConfig = await db.getPrivateJson(TG_CONFIG_FILE);
  return tgConfig;
}

const tgEsc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// IP konumu yaklaşık şehir/ülke bilgisidir; Telegram bildirimi gecikmesin diye
// başarısız lookup'lar sessizce atlanır ve başarılı sonuçlar 24 saat saklanır.
async function getIpLocation(ip) {
  const cached = ipLocationCache.get(ip);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  if (cached) ipLocationCache.delete(ip);

  try {
    // İlk servis cevap vermezse yedek servise sorulur
    let data = null;
    try {
      const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,city,region,country`, {
        signal: AbortSignal.timeout(4000),
        headers: { 'User-Agent': 'NewHal-Visitor-Notification/1.0' },
      });
      const d = r.ok ? await r.json() : null;
      if (d && d.success) data = d;
    } catch {}
    if (!data) {
      try {
        const r = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,city,regionName,country&lang=tr`, {
          signal: AbortSignal.timeout(4000),
        });
        const d = r.ok ? await r.json() : null;
        if (d && d.status === 'success') data = { city: d.city, region: d.regionName, country: d.country };
      } catch {}
    }
    if (!data) {
      console.warn('[ziyaret] konum bulunamadı:', ip);
      return null;
    }

    const location = [data.city, data.region, data.country]
      .map(value => String(value || '').trim())
      .filter((value, index, values) => value && values.indexOf(value) === index)
      .join(', ');
    if (!location) return null;

    if (ipLocationCache.size >= IP_LOCATION_CACHE_MAX) ipLocationCache.delete(ipLocationCache.keys().next().value);
    ipLocationCache.set(ip, { value: location, expiresAt: Date.now() + IP_LOCATION_CACHE_TTL_MS });
    return location;
  } catch {
    return null;
  }
}

async function sendTelegram(html) {
  const cfg = await getTelegramConfig();
  if (!cfg || !cfg.bot_token || !cfg.chat_id) return false;
  const r = await fetch(`https://api.telegram.org/bot${cfg.bot_token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: cfg.chat_id, text: html, parse_mode: 'HTML', disable_web_page_preview: true }),
  });
  const d = await r.json().catch(() => ({}));
  if (!d.ok) throw new Error(d.description || `HTTP ${r.status}`);
  return true;
}

async function sendTelegramPhoto(photoUrl, captionHtml) {
  const cfg = await getTelegramConfig();
  if (!cfg || !cfg.bot_token || !cfg.chat_id) return false;
  const r = await fetch(`https://api.telegram.org/bot${cfg.bot_token}/sendPhoto`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: cfg.chat_id, photo: photoUrl, caption: captionHtml, parse_mode: 'HTML' }),
  });
  const d = await r.json().catch(() => ({}));
  if (!d.ok) throw new Error(d.description || `HTTP ${r.status}`);
  return true;
}

async function notifyNewMember(user) {
  const time = new Date().toLocaleString('tr-TR', {
    timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  await sendTelegram([
    '🆕 <b>NewHal’e yeni üye katıldı</b>',
    '',
    `👤 ${tgEsc(user && user.name)}`,
    `🔢 Üye no: ${tgEsc(user && user.id)}`,
    `🕒 ${tgEsc(time)}`,
  ].join('\n'));
}

// Tarayıcı bilgisinden kısa cihaz tanımı: "📱 Android · Chrome"
function describeDevice(ua) {
  ua = String(ua || '');
  const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Bilinmiyor';
  const app = /Instagram/.test(ua) ? 'Instagram içi' : /FBAN|FBAV|FB_IAB/.test(ua) ? 'Facebook içi' : /WhatsApp/.test(ua) ? 'WhatsApp içi' : null;
  const browser = app || (/SamsungBrowser/.test(ua) ? 'Samsung İnternet' : /OPR|Opera/.test(ua) ? 'Opera' : /Edg\//.test(ua) ? 'Edge'
    : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /CriOS|Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Diğer');
  const kind = /iPad|Tablet/.test(ua) ? '📟 Tablet' : /Mobi|iPhone|Android/.test(ua) ? '📱 Telefon' : '💻 Bilgisayar';
  return `${kind} · ${os} · ${browser}`;
}

function describeReferrer(ref) {
  if (!ref) return 'Doğrudan (adres yazarak ya da yer imiyle)';
  try {
    const host = new URL(ref).hostname.replace(/^www\./, '');
    if (/google\./.test(host)) return 'Google araması';
    if (/facebook|fb\.com|m\.facebook/.test(host)) return 'Facebook';
    if (/instagram/.test(host)) return 'Instagram';
    if (/whatsapp|wa\.me/.test(host)) return 'WhatsApp';
    if (/t\.co$|twitter|x\.com/.test(host)) return 'X (Twitter)';
    if (/^newhal\.com$|newhal\.onrender\.com/.test(host)) return 'Site içi';
    return host;
  } catch {
    return 'Bilinmiyor';
  }
}

async function notifyNewVisitor(req, visits) {
  const info = (req.body && typeof req.body === 'object') ? req.body : {};
  if (info.admin) return;                                   // yöneticinin kendi girişi
  const ua = req.headers['user-agent'] || '';
  if (/bot|crawl|spider|preview|facebookexternalhit|headless/i.test(ua)) return;
  const ip = String(getIp(req)).split(',')[0].trim();
  const now = Date.now();
  if (now - (tgLastByIp.get(ip) || 0) < TG_SAME_VISITOR_MS) return;
  tgLastByIp.set(ip, now);
  if (now - tgHour.at > 60 * 60 * 1000) tgHour = { at: now, sent: 0, skipped: 0 };
  if (tgHour.sent >= TG_MAX_PER_HOUR) { tgHour.skipped++; return; }

  // Giriş yapmış kullanıcının adı (varsa)
  let who = null;
  const auth = req.headers.authorization;
  if (auth) { try { who = jwt.verify(auth.split(' ')[1], JWT_SECRET).name; } catch {} }

  const page = String(info.page || '/').slice(0, 200);
  const ilan = (page.match(/[?&]ilan=([0-9a-f-]{36})/i) || [])[1];
  let pageText = page === '/' ? 'Ana sayfa' : page;
  if (ilan) {
    const ad = (await db.getAds()).find(a => a.id === ilan);
    if (ad) pageText = `İlan #${ad.no} · ${(ad.title || ad.body || '').split('\n')[0].slice(0, 50)}`;
  }
  const location = await getIpLocation(ip);
  const time = new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const lines = [
    `👋 <b>NewHal'e yeni ziyaretçi</b> · #${tgEsc(visits)}. ziyaret`,
    '',
    `🕒 ${tgEsc(time)}`,
    `🌐 IP: <code>${tgEsc(ip)}</code> · <a href="https://ipinfo.io/${encodeURIComponent(ip)}">konumu gör</a>`,
    location ? `📍 Konum: ${tgEsc(location)}` : null,
    `${tgEsc(describeDevice(ua))}${info.app ? ' · 📲 uygulamadan' : ''}`,
    `↪️ Geldiği yer: ${tgEsc(describeReferrer(info.referrer))}`,
    info.referrer ? `🔙 Geldiği adres: ${tgEsc(String(info.referrer).slice(0, 300))}` : null,
    `🔗 Girdiği link: ${tgEsc('https://newhal.com' + page)}`,
    `📄 Açtığı sayfa: ${tgEsc(pageText)}`,
  ].filter(line => line !== null);
  if (info.screen) lines.push(`🖥 Ekran: ${tgEsc(String(info.screen).slice(0, 15))}${info.lang ? ` · Dil: ${tgEsc(String(info.lang).slice(0, 10))}` : ''}`);
  if (who) lines.push(`👤 Giriş yapmış: ${tgEsc(who)}`);
  if (tgHour.skipped) { lines.push('', `ℹ️ Son bir saatte ${tgHour.skipped} ziyaretçi daha bildirim sınırı yüzünden atlandı.`); tgHour.skipped = 0; }
  tgHour.sent++;
  await sendTelegram(lines.join('\n'));
}

// Eski IP kayıtlarını temizle
setInterval(() => {
  const cutoff = Date.now() - TG_SAME_VISITOR_MS;
  for (const [ip, at] of tgLastByIp) if (at < cutoff) tgLastByIp.delete(ip);
}, 60 * 60 * 1000).unref();

// ── Konumdan adres bulma (OpenStreetMap Nominatim) ────────────
// Nominatim kuralları: saniyede en fazla 1 istek, uygulama adı belirtilir, sonuçlar saklanır.
const GEO_CACHE_MAX = 1000;
const GEO_PER_IP_MIN = 20;
const geoCache = new Map();          // "36.82940,34.65724" → adres
const geoByIp = new Map();           // IP → son bir dakikadaki istek zamanları
let geoQueue = Promise.resolve();
let geoLastAt = 0;

function formatOsmAddress(d) {
  const a = (d && d.address) || {};
  const street = a.road ? `${a.road}${a.house_number ? ` No:${a.house_number}` : ''}` : '';
  const place = d.name && d.name !== a.road ? d.name : '';
  const area = a.neighbourhood || a.suburb || a.quarter || a.village || '';
  const district = a.town || a.county || a.city_district || '';
  const province = a.province || a.city || a.state || '';
  const tail = [a.postcode, [district, province].filter((v, i, arr) => v && arr.indexOf(v) === i).join('/')].filter(Boolean).join(' ');
  const parts = [place, street, area, tail].filter(Boolean);
  return parts.filter((p, i) => parts.indexOf(p) === i).join(', ').slice(0, 250);
}

function osmReverse(lat, lng) {
  // İstekler sıraya girer, aralarında en az 1,1 saniye olur
  const run = geoQueue.then(async () => {
    const wait = 1100 - (Date.now() - geoLastAt);
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    geoLastAt = Date.now();
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=tr`;
    const r = await fetch(url, { headers: { 'User-Agent': 'NewHal/1.0 (https://newhal.com)' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  });
  geoQueue = run.catch(() => {});
  return run;
}

app.get('/api/geocode/reverse', async (req, res) => {
  const lat = Number(req.query.lat), lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return res.status(400).json({ error: 'Geçersiz konum' });
  }
  const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  if (geoCache.has(key)) return res.json({ address: geoCache.get(key) });

  const ip = String(getIp(req)).split(',')[0].trim();
  const minuteAgo = Date.now() - 60 * 1000;
  const recent = (geoByIp.get(ip) || []).filter(t => t > minuteAgo);
  if (recent.length >= GEO_PER_IP_MIN) return res.status(429).json({ error: 'Çok sık istek, biraz bekleyin' });
  recent.push(Date.now());
  geoByIp.set(ip, recent);

  try {
    const address = formatOsmAddress(await osmReverse(lat.toFixed(6), lng.toFixed(6)));
    if (geoCache.size >= GEO_CACHE_MAX) geoCache.delete(geoCache.keys().next().value);
    geoCache.set(key, address);
    res.json({ address });
  } catch (err) {
    console.error('Adres bulunamadı:', err.message);
    res.status(502).json({ error: 'Adres bulunamadı' });
  }
});

setInterval(() => {
  const minuteAgo = Date.now() - 60 * 1000;
  for (const [ip, times] of geoByIp) if (!times.some(t => t > minuteAgo)) geoByIp.delete(ip);
}, 10 * 60 * 1000).unref();

// ── PUBLIC: Yeni iğne ekle (onay bekliyor) ───────────────────
app.post('/api/pins', requireAuth, async (req, res) => {
  const { title, address, phone, website, email, lat, lng, category } = req.body;
  if (!title || !address || !lat || !lng) {
    return res.status(400).json({ error: 'Ünvan, adres ve konum zorunlu' });
  }
  const pin = await db.addPin({
    title, address, phone, website, email, lat, lng, category,
    sells: cleanProducts(req.body.sells),
    seeks: cleanProducts(req.body.seeks),
    images: cleanImages(req.body.images),
    ownerId: req.user.role === 'user' ? req.user.id : null,
  });
  res.status(201).json({ id: pin.id, message: 'İğne başarıyla gönderildi, onay bekleniyor.' });
});

// ── Ürünler & Fotoğraflar ─────────────────────────────────────
const MAX_PRODUCTS     = 30;
const MAX_PRODUCT_LEN  = 40;
const MAX_IMAGES       = 5;
const MAX_IMAGE_BYTES  = 2 * 1024 * 1024;
const UPLOADS_PER_HOUR = 30;

// Dizi ya da virgülle ayrılmış metin kabul eder; boşları ve tekrarları atar
function cleanProducts(input) {
  const list = Array.isArray(input) ? input : String(input || '').split(',');
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const item = String(raw).trim().slice(0, MAX_PRODUCT_LEN);
    const key = item.toLocaleLowerCase('tr-TR');
    if (!item || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= MAX_PRODUCTS) break;
  }
  return out;
}

// Sadece kendi fotoğraf depomuzdaki adresler kabul edilir
function cleanImages(input) {
  if (!Array.isArray(input)) return [];
  const prefix = db.pinImageUrlPrefix();
  return [...new Set(input.filter(u => typeof u === 'string' && u.startsWith(prefix) && !u.includes('..')))]
    .slice(0, MAX_IMAGES);
}

function detectImageType(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' };
  if (buf.length > 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', type: 'image/png' };
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return { ext: 'webp', type: 'image/webp' };
  return null;
}

const uploadLog = new Map(); // kullanıcı → son bir saatteki yükleme zamanları

app.post('/api/uploads', express.json({ limit: '3mb' }), requireAuth, async (req, res) => {
  const who = String(req.user.id || req.user.username || 'anon');
  const hourAgo = Date.now() - 60 * 60 * 1000;
  const recent = (uploadLog.get(who) || []).filter(t => t > hourAgo);
  if (recent.length >= UPLOADS_PER_HOUR) {
    return res.status(429).json({ error: 'Çok fazla fotoğraf yüklediniz, biraz sonra tekrar deneyin' });
  }

  const match = /^data:image\/[a-z]+;base64,(.+)$/.exec(String((req.body && req.body.data) || ''));
  if (!match) return res.status(400).json({ error: 'Geçersiz fotoğraf' });
  const buffer = Buffer.from(match[1], 'base64');
  if (buffer.length > MAX_IMAGE_BYTES) return res.status(400).json({ error: 'Fotoğraf en fazla 2 MB olabilir' });
  const kind = detectImageType(buffer);
  if (!kind) return res.status(400).json({ error: 'Sadece JPG, PNG veya WEBP yüklenebilir' });

  const filePath = `${who.replace(/[^a-zA-Z0-9_-]/g, '')}/${Date.now()}-${crypto.randomUUID()}.${kind.ext}`;
  const url = await db.uploadPinImage(filePath, buffer, kind.type);
  if (!url) return res.status(500).json({ error: 'Fotoğraf yüklenemedi' });

  recent.push(Date.now());
  uploadLog.set(who, recent);
  res.status(201).json({ url });
});

// İşletme sahibi (ekleyen kişi) veya admin ürünleri ve fotoğrafları günceller
app.put('/api/pins/:id/catalog', requireAuth, async (req, res) => {
  const pin = await db.getPin(req.params.id);
  if (!pin) return res.status(404).json({ error: 'İşletme bulunamadı' });
  const isAdmin = req.user.role === 'admin';
  const isOwner = req.user.role === 'user' && pin.owner_id && pin.owner_id === req.user.id;
  if (!isAdmin && !isOwner) return res.status(403).json({ error: 'Bu işletmeyi sadece ekleyen kişi düzenleyebilir' });

  const images = cleanImages(req.body.images);
  const updated = await db.updatePinCatalog(pin.id, {
    sells: cleanProducts(req.body.sells),
    seeks: cleanProducts(req.body.seeks),
    images,
  });
  if (!updated) return res.status(500).json({ error: 'Güncellenemedi' });
  await db.deletePinImages((pin.images || []).filter(u => !images.includes(u)));
  res.json({ message: 'Ürünler ve fotoğraflar güncellendi', pin: updated });
});

// İşletme sahibi veya admin dükkan bilgilerini günceller (konum sadece admin panelinden)
app.put('/api/pins/:id/info', requireAuth, async (req, res) => {
  const pin = await db.getPin(req.params.id);
  if (!pin) return res.status(404).json({ error: 'İşletme bulunamadı' });
  const isAdmin = req.user.role === 'admin';
  const isOwner = req.user.role === 'user' && pin.owner_id && pin.owner_id === req.user.id;
  if (!isAdmin && !isOwner) return res.status(403).json({ error: 'Bu dükkanı sadece sahibi düzenleyebilir' });

  const field = (name, max) => String(req.body[name] || '').trim().slice(0, max);
  const title = field('title', 120), address = field('address', 250);
  if (!title || !address) return res.status(400).json({ error: 'Dükkan adı ve adres boş olamaz' });
  const categories = await db.getCategories();
  const category = categories.some(c => c.name === req.body.category) ? req.body.category : pin.category;

  const updated = await db.updatePin(pin.id, {
    title, address, category,
    phone: field('phone', 40), website: field('website', 200), email: field('email', 120),
    lat: pin.lat, lng: pin.lng,
  });
  if (!updated) return res.status(500).json({ error: 'Güncellenemedi' });
  res.json({ message: 'Dükkan bilgileri güncellendi', pin: updated });
});

// ── "Bu dükkan benim": sahiplenme istekleri ───────────────────
// Gizli depoda tutulur (claims.json): { requests: [...], verified: { pinId: { userId, name, at } } }
const CLAIMS_FILE = 'claims.json';
const MAX_OPEN_CLAIMS = 3;          // bir kişinin aynı anda bekleyen isteği
let claimsCache = null;

async function getClaims() {
  if (!claimsCache) {
    const data = await db.getPrivateJson(CLAIMS_FILE);
    claimsCache = {
      requests: Array.isArray(data && data.requests) ? data.requests : [],
      verified: (data && data.verified && typeof data.verified === 'object') ? data.verified : {},
    };
  }
  return claimsCache;
}

async function saveClaims(claims) {
  claims.requests = claims.requests.slice(-1000);
  claimsCache = claims;
  return db.savePrivateJson(CLAIMS_FILE, claims);
}

app.post('/api/pins/:id/claim', requireAuth, async (req, res) => {
  if (req.user.role !== 'user') return res.status(403).json({ error: 'Sahiplenmek için Google ile giriş yapın' });
  const pin = await db.getPin(req.params.id);
  if (!pin || pin.status !== 'approved') return res.status(404).json({ error: 'İşletme bulunamadı' });

  const phone = String(req.body.phone || '').trim().slice(0, 40);
  const note = String(req.body.note || '').trim().slice(0, 500);
  if (phone.replace(/\D/g, '').length < 10) return res.status(400).json({ error: 'Size ulaşabileceğimiz bir telefon numarası yazın' });

  const claims = await getClaims();
  if (claims.verified[pin.id]) {
    return res.status(409).json({ error: claims.verified[pin.id].userId === req.user.id ? 'Bu dükkan zaten sizin' : 'Bu dükkanın onaylı bir sahibi var. Yanlışlık varsa hata bildirin.' });
  }
  const open = claims.requests.filter(r => r.userId === req.user.id && r.status === 'pending');
  if (open.some(r => r.pinId === pin.id)) return res.status(409).json({ error: 'Bu dükkan için isteğiniz zaten inceleniyor' });
  if (open.length >= MAX_OPEN_CLAIMS) return res.status(429).json({ error: 'İncelenen isteğiniz çok, önce onlar sonuçlansın' });

  const request = {
    id: crypto.randomUUID(), pinId: pin.id, pinTitle: pin.title,
    userId: req.user.id, userName: req.user.name || '', userEmail: req.user.email || '',
    phone, note, status: 'pending', createdAt: new Date().toISOString(),
  };
  claims.requests.push(request);
  if (!await saveClaims(claims)) return res.status(500).json({ error: 'İstek kaydedilemedi, tekrar deneyin' });
  res.status(201).json({ message: 'İsteğiniz alındı', request: { pinId: request.pinId, status: request.status } });

  sendTelegram([
    '🏷️ <b>Yeni dükkan sahiplenme isteği</b>',
    '',
    `🏪 ${tgEsc(pin.title)}`,
    `👤 ${tgEsc(request.userName)} · ${tgEsc(request.userEmail)}`,
    `📞 ${tgEsc(phone)}`,
    note ? `📝 ${tgEsc(note)}` : null,
    '',
    'Onaylamak için: yönetim paneli → Dükkan Sahipleri',
  ].filter(l => l !== null).join('\n')).catch(err => console.error('Telegram bildirimi gönderilemedi:', err.message));
});

app.get('/api/my-claims', requireAuth, async (req, res) => {
  const claims = await getClaims();
  res.json(claims.requests
    .filter(r => r.userId === req.user.id)
    .map(r => ({ pinId: r.pinId, status: r.status, reason: r.reason || '', createdAt: r.createdAt })));
});

app.get('/api/admin/claims', requireAdmin, async (req, res) => {
  const claims = await getClaims();
  const verified = Object.entries(claims.verified).map(([pinId, v]) => ({ pinId: Number(pinId), ...v }));
  res.json({ requests: [...claims.requests].reverse(), verified });
});

app.patch('/api/admin/claims/:id/approve', requireAdmin, async (req, res) => {
  const claims = await getClaims();
  const request = claims.requests.find(r => r.id === req.params.id);
  if (!request) return res.status(404).json({ error: 'İstek bulunamadı' });
  if (request.status !== 'pending') return res.status(409).json({ error: 'Bu istek zaten sonuçlanmış' });
  const pin = await db.setPinOwner(request.pinId, request.userId);
  if (!pin) return res.status(404).json({ error: 'Dükkan sahibi atanamadı (dükkan ya da kullanıcı silinmiş olabilir)' });

  const now = new Date().toISOString();
  request.status = 'approved';
  request.reviewedAt = now;
  claims.verified[request.pinId] = { title: request.pinTitle, userId: request.userId, name: request.userName, email: request.userEmail, phone: request.phone, at: now };
  for (const r of claims.requests) {
    if (r !== request && r.pinId === request.pinId && r.status === 'pending') {
      Object.assign(r, { status: 'rejected', reason: 'Dükkan başka bir sahibe verildi', reviewedAt: now });
    }
  }
  await saveClaims(claims);
  await db.logActivity(`'${pin.title}' dükkanı ${request.userName} adına onaylandı`, true);
  res.json({ message: 'Dükkan sahibi onaylandı' });
});

app.patch('/api/admin/claims/:id/reject', requireAdmin, async (req, res) => {
  const claims = await getClaims();
  const request = claims.requests.find(r => r.id === req.params.id);
  if (!request) return res.status(404).json({ error: 'İstek bulunamadı' });
  if (request.status !== 'pending') return res.status(409).json({ error: 'Bu istek zaten sonuçlanmış' });
  Object.assign(request, { status: 'rejected', reason: String(req.body.reason || '').trim().slice(0, 200), reviewedAt: new Date().toISOString() });
  await saveClaims(claims);
  res.json({ message: 'İstek reddedildi' });
});

// Onaylı sahipliği kaldırır: rozet gider, dükkan sahipsiz kalır
app.delete('/api/admin/claims/verified/:pinId', requireAdmin, async (req, res) => {
  const claims = await getClaims();
  const pinId = Number(req.params.pinId);
  if (!claims.verified[pinId]) return res.status(404).json({ error: 'Bu dükkanın onaylı sahibi yok' });
  delete claims.verified[pinId];
  await saveClaims(claims);
  await db.setPinOwner(pinId, null);
  res.json({ message: 'Sahiplik kaldırıldı' });
});

// ── ADMIN: Tüm iğneleri getir ─────────────────────────────────
app.get('/api/admin/pins', requireAdmin, async (req, res) => {
  const pins = await db.getPins(req.query.status || null);
  res.json(await decoratePinsWithEngagement(pins));
});

app.get('/api/admin/business-level-rules', requireAdmin, async (req, res) => {
  res.json(await getBusinessLevelRules());
});

app.put('/api/admin/business-level-rules', requireAdmin, async (req, res) => {
  const interactionsPerLevel = Number(req.body && req.body.interactionsPerLevel);
  if (!Number.isInteger(interactionsPerLevel) || interactionsPerLevel < 1 || interactionsPerLevel > 10000) {
    return res.status(400).json({ error: 'Seviye için etkileşim sayısı 1 ile 10.000 arasında tam sayı olmalı' });
  }
  const rules = { interactionsPerLevel };
  if (!(await db.savePrivateJson('business-level-rules.json', rules))) {
    return res.status(500).json({ error: 'Seviye kuralı kaydedilemedi' });
  }
  businessLevelRulesCache = rules;
  businessLevelRulesCacheAt = Date.now();
  res.json(rules);
});

// ── Vitrin işletmeleri: seçilen işletmeler belirli gün vitrinde görünür ──
const FEATURED_PINS_FILE = 'featured-pins.json';
let featuredPinsCache = null;
async function getFeaturedPins() {
  if (!featuredPinsCache) {
    const saved = await db.getPrivateJson(FEATURED_PINS_FILE);
    featuredPinsCache = (saved && saved.pins && typeof saved.pins === 'object') ? saved.pins : {};
  }
  const now = Date.now();
  return Object.entries(featuredPinsCache)
    .filter(([, until]) => Date.parse(until) > now)
    .map(([id, until]) => ({ id: Number(id), until }));
}
app.get('/api/featured-pins', async (req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  try { res.json({ pins: await getFeaturedPins() }); } catch { res.json({ pins: [] }); }
});
app.put('/api/admin/pins/:id/featured', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Geçersiz işletme' });
  await getFeaturedPins();
  const days = Number(req.body && req.body.days) || 0;
  const next = { ...featuredPinsCache };
  if (days > 0) {
    // Zaten vitrindeyse süre kalan sürenin üstüne eklenir
    const from = next[id] && Date.parse(next[id]) > Date.now() ? Date.parse(next[id]) : Date.now();
    next[id] = new Date(from + Math.min(365, days) * DAY_MS).toISOString();
  } else {
    delete next[id];
  }
  // Süresi geçenler temizlenir
  for (const [k, until] of Object.entries(next)) if (Date.parse(until) <= Date.now()) delete next[k];
  if (!(await db.savePrivateJson(FEATURED_PINS_FILE, { pins: next }))) return res.status(500).json({ error: 'Kaydedilemedi' });
  featuredPinsCache = next;
  res.json({ id, until: next[id] || null });
});

app.patch('/api/admin/pins/:id/level', requireAdmin, async (req, res) => {
  const pin = await db.getPin(req.params.id);
  if (!pin || pin.status !== 'approved') return res.status(404).json({ error: 'İşletme bulunamadı' });
  const { bonus, error } = await db.adjustPinLevelBonus(pin.id, 1);
  if (error) return res.status(500).json({ error: 'İşletme seviyesi artırılamadı' });
  const [updatedPin] = await decoratePinsWithEngagement([{ ...pin, admin_level_bonus: Number(bonus) || 0 }]);
  res.json({ id: pin.id, level: updatedPin.level, admin_level_bonus: updatedPin.admin_level_bonus });
});

// ── ADMIN: İğne onayla ───────────────────────────────────────
app.patch('/api/admin/pins/:id/approve', requireAdmin, async (req, res) => {
  const pin = await db.approvePin(req.params.id);
  if (!pin) return res.status(404).json({ error: 'İğne bulunamadı' });
  res.json({ message: 'İğne onaylandı' });
});

// ── ADMIN: İğne reddet ───────────────────────────────────────
app.patch('/api/admin/pins/:id/reject', requireAdmin, async (req, res) => {
  const pin = await db.rejectPin(req.params.id, req.body.reason || '');
  if (!pin) return res.status(404).json({ error: 'İğne bulunamadı' });
  res.json({ message: 'İğne reddedildi' });
});

// ── ADMIN: İğne sil ──────────────────────────────────────────
app.delete('/api/admin/pins/:id', requireAdmin, async (req, res) => {
  const ok = await db.deletePin(req.params.id);
  if (!ok) return res.status(404).json({ error: 'İğne bulunamadı' });
  res.json({ message: 'İğne silindi' });
});

// ── ADMIN: İğne güncelle ─────────────────────────────────────
app.put('/api/admin/pins/:id', requireAdmin, async (req, res) => {
  const { title, address, phone, website, email, category, lat, lng } = req.body;
  if (!title || !address || !lat || !lng) {
    return res.status(400).json({ error: 'Ünvan, adres ve konum zorunlu' });
  }
  const pin = await db.updatePin(req.params.id, { title, address, phone, website, email, category, lat, lng });
  if (!pin) return res.status(404).json({ error: 'İğne bulunamadı' });
  res.json({ message: 'İğne güncellendi', pin });
});

// ── ADMIN: Toplu konum güncelle ───────────────────────────────
app.put('/api/admin/pin-locations', requireAdmin, async (req, res) => {
  const items = req.body && req.body.items;
  if (!Array.isArray(items) || !items.length || items.length > 200) {
    return res.status(400).json({ error: 'Tek seferde 1 ile 200 arası konum gönderilebilir' });
  }
  const valid = items.every(i => i && Number.isInteger(i.id) && i.id > 0
    && Number.isFinite(i.lat) && Math.abs(i.lat) <= 90 && Number.isFinite(i.lng) && Math.abs(i.lng) <= 180);
  if (!valid) return res.status(400).json({ error: 'Geçersiz konum var' });
  const updated = [], failed = [];
  for (let i = 0; i < items.length; i += 10) {
    await Promise.all(items.slice(i, i + 10).map(async it => {
      const ok = await db.updatePinLocation(it.id, it.lat, it.lng).catch(() => false);
      (ok ? updated : failed).push(it.id);
    }));
  }
  res.json({ updated, failed });
});

// ── ADMIN: İstatistik ─────────────────────────────────────────
// ── Sistem kullanımı: sunucu (bellek/işlemci), depolama ve veritabanı ──
const SYS_LIMITS = {
  memMb: Number(process.env.SERVER_MEM_MB) || 512,       // Render ücretsiz plan
  storageMb: Number(process.env.STORAGE_LIMIT_MB) || 1024, // Supabase ücretsiz plan
  dbMb: Number(process.env.DB_LIMIT_MB) || 500,
};
function readCg(file) { try { return fs.readFileSync('/sys/fs/cgroup/' + file, 'utf8').trim(); } catch { return null; } }
let cpuSample = null;
function serverUsage() {
  const os = require('os');
  let memUsed = process.memoryUsage().rss, memMax = SYS_LIMITS.memMb * 1048576;
  const cur = Number(readCg('memory.current')), max = readCg('memory.max');
  if (cur > 0) memUsed = cur;
  if (max && max !== 'max' && Number(max) > 0) memMax = Number(max);
  // İşlemci: son ölçümden bu yana kullanılan pay
  let cores = os.cpus().length || 1;
  const cm = (readCg('cpu.max') || '').split(' ');
  if (cm[0] && cm[0] !== 'max' && Number(cm[1]) > 0) cores = Number(cm[0]) / Number(cm[1]);
  const usec = Number(((readCg('cpu.stat') || '').match(/usage_usec (\d+)/) || [])[1]) || (() => { const c = process.cpuUsage(); return c.user + c.system; })();
  const now = Date.now();
  let cpuPct = null;
  if (cpuSample && now > cpuSample.at) cpuPct = Math.min(100, ((usec - cpuSample.usec) / 1000) / ((now - cpuSample.at) * cores) * 100);
  cpuSample = { at: now, usec };
  return { memUsed, memMax, cpuPct, cores: Math.round(cores * 100) / 100, uptimeSec: Math.round(process.uptime()), node: process.version };
}
async function bucketSize(sb, bucket, prefix = '') {
  let bytes = 0, files = 0;
  for (let off = 0; ; off += 1000) {
    const { data } = await sb.storage.from(bucket).list(prefix, { limit: 1000, offset: off });
    if (!data || !data.length) break;
    for (const f of data) {
      if (f.id) { bytes += (f.metadata && f.metadata.size) || 0; files++; }
      else { const r = await bucketSize(sb, bucket, prefix ? `${prefix}/${f.name}` : f.name); bytes += r.bytes; files += r.files; }
    }
    if (data.length < 1000) break;
  }
  return { bytes, files };
}
const SYS_TABLES = ['pins', 'categories', 'users', 'chat_messages', 'direct_messages', 'logs', 'newhal_points_ledger', 'pin_comments', 'pin_likes', 'reports', 'site_stats', 'user_follows', 'user_notifications'];
let sysCache = null;
app.get('/api/admin/system', requireAdmin, async (req, res) => {
  const server = serverUsage();
  if (!sysCache || Date.now() - sysCache.at > 10 * 60 * 1000 || req.query.yenile) {
    const sb = db.supabase;
    const { data: buckets } = await sb.storage.listBuckets();
    const storage = [];
    for (const b of buckets || []) storage.push({ name: b.name, ...(await bucketSize(sb, b.name)) });
    const tables = [];
    for (const t of SYS_TABLES) {
      const { count, error } = await sb.from(t).select('*', { count: 'exact', head: true });
      if (!error) tables.push({ name: t, rows: count || 0 });
    }
    let dbBytes = null;
    try { const { data, error } = await sb.rpc('newhal_db_size'); if (!error && data) dbBytes = Number(data); } catch {}
    sysCache = { at: Date.now(), storage, tables, dbBytes };
  }
  res.set('Cache-Control', 'no-store').json({ server, limits: SYS_LIMITS, measuredAt: new Date(sysCache.at).toISOString(), ...sysCache });
});

app.get('/api/admin/stats', requireAdmin, async (req, res) => {
  res.json(await db.getStats());
});

// ── PUBLIC: Dinamik Kategoriler ──────────────────────────────
const MAP_START_FILE = 'map-start.json';
let mapStartCache = null;
async function getMapStart() {
  if (mapStartCache) return mapStartCache;
  const saved = await db.getPrivateJson(MAP_START_FILE).catch(() => null);
  mapStartCache = { cats: Array.isArray(saved && saved.cats) ? saved.cats : ['Komisyoncu'] };
  return mapStartCache;
}
app.get('/api/map-start', async (req, res) => {
  res.set('Cache-Control', 'no-store').json(await getMapStart());
});
app.put('/api/admin/map-start', requireAdmin, async (req, res) => {
  const cats = (Array.isArray(req.body && req.body.cats) ? req.body.cats : [])
    .map(c => String(c).trim().slice(0, 40)).filter(Boolean).slice(0, 60);
  const next = { cats: [...new Set(cats)] };
  if (!(await db.savePrivateJson(MAP_START_FILE, next))) return res.status(500).json({ error: 'Kaydedilemedi' });
  mapStartCache = next;
  res.json(next);
});

app.get('/api/categories', async (req, res) => {
  res.json(await db.getCategories());
});

app.post('/api/categories', requireAuth, async (req, res) => {
  const { name, icon } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Kategori adı zorunlu' });
  }
  const iconLength = typeof icon === 'string' ? icon.trim().length : 0;
  if (name.trim().length > 40 || iconLength > 32) {
    return res.status(400).json({ error: 'Kategori adı en fazla 40, emoji en fazla 32 karakter olabilir' });
  }
  const result = await db.addCategory({ name, icon });
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  res.status(201).json(result);
});

// ── ADMIN: Kategori Sil ───────────────────────────────────────
app.delete('/api/admin/categories/:name', requireAdmin, async (req, res) => {
  const result = await db.deleteCategory(req.params.name);
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  res.json({ message: 'Kategori silindi' });
});

// ── ADMIN: Kategori Güncelle ──────────────────────────────────
app.put('/api/admin/categories/:name', requireAdmin, async (req, res) => {
  const { name, icon } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Kategori adı zorunlu' });
  }
  const iconLength = typeof icon === 'string' ? icon.trim().length : 0;
  if (name.trim().length > 40 || iconLength > 32) {
    return res.status(400).json({ error: 'Kategori adı en fazla 40, emoji en fazla 32 karakter olabilir' });
  }
  const result = await db.updateCategory(req.params.name, { name, icon });
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  res.json({ message: 'Kategori güncellendi', category: result });
});


// ── PUBLIC: Chat Endpoints ────────────────────────────────────
// Yönetici genel sohbeti tamamen açıp kapatabilir
const CHAT_CFG_FILE = 'sohbet-ayar.json';
let chatEnabled = null;
async function isChatEnabled() {
  if (chatEnabled === null) { const c = await db.getPrivateJson(CHAT_CFG_FILE).catch(() => null); chatEnabled = !c || c.enabled !== false; }
  return chatEnabled;
}
app.get('/api/chat/status', async (req, res) => {
  res.set('Cache-Control', 'no-store').json({ enabled: await isChatEnabled() });
});
app.put('/api/admin/chat/enabled', requireAdmin, async (req, res) => {
  chatEnabled = req.body.enabled !== false;
  await db.savePrivateJson(CHAT_CFG_FILE, { enabled: chatEnabled });
  res.json({ enabled: chatEnabled });
});
// WhatsApp baloncuğu da yöneticiden açılıp kapanır
const WA_BUBBLE_FILE = 'wa-baloncuk-ayar.json';
const WA_BUBBLE_DEF = {
  enabled: true,
  message: "👋 Merhaba! Hal'deki yeni ilanlar, fiyatlar ve duyurular WhatsApp grubumuzda. Katılmak ister misin?",
  btn1Text: 'WhatsApp grubuna katıl', btn1Url: 'https://chat.whatsapp.com/LmYOXYNJ6cMKMEE8LM6WPP',
  btn2Text: 'Bu haftanın bültenini gör', btn2Url: '/bulten',
  badge: '1', tabText: '(1) Yeni mesaj', tabBlink: true, openAfter: 6, autoOpen: true,
};
let waBubbleCfg = null;
async function getWaBubble() {
  if (!waBubbleCfg) waBubbleCfg = { ...WA_BUBBLE_DEF, ...((await db.getPrivateJson(WA_BUBBLE_FILE).catch(() => null)) || {}) };
  return waBubbleCfg;
}
const cleanBubbleUrl = u => { u = String(u || '').trim().slice(0, 300); return /^(https:\/\/|\/(?!\/))/.test(u) ? u : ''; };
app.get('/api/wa-bubble/status', async (req, res) => {
  res.set('Cache-Control', 'no-store').json(await getWaBubble());
});
app.put('/api/admin/wa-bubble/enabled', requireAdmin, async (req, res) => {
  const cfg = { ...(await getWaBubble()), enabled: req.body.enabled !== false };
  await db.savePrivateJson(WA_BUBBLE_FILE, cfg); waBubbleCfg = cfg;
  res.json(cfg);
});
app.put('/api/admin/wa-bubble', requireAdmin, async (req, res) => {
  const b = req.body || {}, t = (v, n) => String(v || '').trim().slice(0, n);
  const cfg = {
    ...(await getWaBubble()),
    message: t(b.message, 500), btn1Text: t(b.btn1Text, 60), btn1Url: cleanBubbleUrl(b.btn1Url),
    btn2Text: t(b.btn2Text, 60), btn2Url: cleanBubbleUrl(b.btn2Url), badge: t(b.badge, 3),
    tabText: t(b.tabText, 60), tabBlink: b.tabBlink !== false, autoOpen: b.autoOpen !== false,
    openAfter: Math.min(120, Math.max(0, Number(b.openAfter) || 0)),
  };
  await db.savePrivateJson(WA_BUBBLE_FILE, cfg); waBubbleCfg = cfg;
  res.json(cfg);
});
app.get('/api/chat', async (req, res) => {
  if (!(await isChatEnabled())) return res.json([]);
  res.json((await db.getChatMessages()).map(stripIp));
});

function getIp(req) {
  let ip = req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || req.ip || '127.0.0.1';
  if (ip === '::1' || ip === '::ffff:127.0.0.1') {
    ip = '127.0.0.1';
  }
  if (ip.startsWith('::ffff:')) {
    ip = ip.substring(7);
  }
  return ip;
}

app.post('/api/chat', requireAuth, async (req, res) => {
  if (!(await isChatEnabled())) return res.status(403).json({ error: 'Sohbet şu an kapalı' });
  const { message } = req.body;
  if (!message || !message.trim()) {
    return res.status(400).json({ error: 'Mesaj boş olamaz' });
  }
  const ip = getIp(req);
  const newMsg = await db.addChatMessage({
    nickname: req.user.name || 'Kullanıcı',
    ip,
    message: message.trim(),
  });
  res.status(201).json(stripIp(newMsg));
});

// ── PUBLIC: Yorum Ekleme ──────────────────────────────────────
app.post('/api/pins/:id/comments', requireAuth, async (req, res) => {
  const { message } = req.body;
  if (!message || !message.trim()) {
    return res.status(400).json({ error: 'Yorum boş olamaz' });
  }
  const ip = getIp(req);
  const comment = await db.addPinComment(req.params.id, {
    nickname: req.user.name || 'Kullanıcı',
    ip,
    message: message.trim()
  });
  if (!comment) return res.status(404).json({ error: 'İşletme bulunamadı' });
  res.status(201).json(stripIp(comment));
});

// ── PUBLIC: İşletme beğenisi ──────────────────────────────────
app.post('/api/pins/:id/likes', requireAuth, async (req, res) => {
  const pin = await db.getPin(req.params.id);
  if (!pin || pin.status !== 'approved') return res.status(404).json({ error: 'İşletme bulunamadı' });
  if (Number(pin.owner_id) === Number(req.user.id)) {
    return res.status(400).json({ error: 'Kendi işletmenizi beğenemezsiniz' });
  }
  const { error } = await db.setPinLike(pin.id, req.user.id, true);
  if (error) return res.status(500).json({ error: 'Beğeni kaydedilemedi' });
  const [engagement, commentCount] = await Promise.all([
    db.getPinEngagement([pin.id], req.user.id),
    db.getPinCommentCount(pin.id),
  ]);
  const rules = await getBusinessLevelRules();
  const result = engagement.get(Number(pin.id)) || { likeCount: 0, likedByViewer: false };
  res.json({ liked: result.likedByViewer, like_count: result.likeCount, level: businessLevel(commentCount, result.likeCount, pin.admin_level_bonus, rules.interactionsPerLevel) });
});

app.delete('/api/pins/:id/likes', requireAuth, async (req, res) => {
  const pin = await db.getPin(req.params.id);
  if (!pin || pin.status !== 'approved') return res.status(404).json({ error: 'İşletme bulunamadı' });
  const { error } = await db.setPinLike(pin.id, req.user.id, false);
  if (error) return res.status(500).json({ error: 'Beğeni kaldırılamadı' });
  const [engagement, commentCount] = await Promise.all([
    db.getPinEngagement([pin.id], req.user.id),
    db.getPinCommentCount(pin.id),
  ]);
  const rules = await getBusinessLevelRules();
  const result = engagement.get(Number(pin.id)) || { likeCount: 0, likedByViewer: false };
  res.json({ liked: result.likedByViewer, like_count: result.likeCount, level: businessLevel(commentCount, result.likeCount, pin.admin_level_bonus, rules.interactionsPerLevel) });
});

// ── PUBLIC: Hata Bildirme ──────────────────────────────────────
app.post('/api/pins/:id/reports', requireAuth, async (req, res) => {
  const { message } = req.body;
  if (!message || !message.trim()) {
    return res.status(400).json({ error: 'Bildirim içeriği boş olamaz' });
  }
  const ip = getIp(req);
  const report = await db.addReport({
    pinId: req.params.id,
    ip,
    message: message.trim()
  });
  res.status(201).json(stripIp(report || {}));
});

// ── ADMIN: Hata Bildirimlerini Listele ──────────────────────────
app.get('/api/admin/reports', requireAdmin, async (req, res) => {
  res.json(await db.getReports());
});

// ── ADMIN: Hata Bildirimini Sil ────────────────────────────────
app.delete('/api/admin/reports/:id', requireAdmin, async (req, res) => {
  const ok = await db.deleteReport(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Bildirim bulunamadı' });
  res.json({ message: 'Bildirim silindi' });
});

// ── İlanlar (sadece admin ekler, herkes görür) ────────────────
const AD_TITLE_MAX   = 120;
const AD_BODY_MAX    = 2000;
const AD_MAX_IMAGES  = 5;
const AD_UPLOAD_RULES = {
  image: { types: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }, maxBytes: 5 * 1024 * 1024 },
  video: { types: { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' }, maxBytes: 50 * 1024 * 1024 },
};

// YouTube bağlantısından video kimliğini çıkarır (watch, youtu.be, shorts, embed)
function youtubeId(url) {
  const m = String(url || '').match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

// İlan metninin ilk dolu satırı başlık, kalanı metin olur
function splitAdText(title, body) {
  const lines = [String(title || ''), String(body || '')].join('\n').replace(/\r/g, '').split('\n');
  const first = lines.findIndex(l => /[\p{L}\p{N}]/u.test(l));   // süs çizgileri başlık olmaz
  if (first === -1) return { title: '', body: '' };
  return {
    title: lines[first].trim().slice(0, AD_TITLE_MAX),
    body: lines.slice(first + 1).join('\n').replace(/^\s*\n/, '').trim().slice(0, AD_BODY_MAX),
  };
}

function cleanAd(body, { allowVideoFile = true } = {}) {
  const { title, body: text } = splitAdText(body.title, body.body);
  const prefix = db.adMediaUrlPrefix();
  const prefixes = [prefix, db.pinImageUrlPrefix()];
  const images = (Array.isArray(body.images) ? body.images : [])
    .filter(u => typeof u === 'string' && prefixes.some(pre => u.startsWith(pre)) && !u.includes('..'))
    .slice(0, AD_MAX_IMAGES);
  let video = null;
  if (allowVideoFile && body.video && body.video.type === 'file' && typeof body.video.url === 'string' && body.video.url.startsWith(prefix)) {
    video = { type: 'file', url: body.video.url };
  } else if (body.video && body.video.type === 'youtube') {
    const id = youtubeId(body.video.url);
    if (id) video = { type: 'youtube', id };
  } else if (body.video && body.video.type === 'facebook' && /^https:\/\/(www\.|web\.|m\.)?facebook\.com\/\S+$/.test(String(body.video.url || ''))) {
    video = { type: 'facebook', url: String(body.video.url).slice(0, 500) };
  }
  return { title, body: text, images, video };
}

// ── Vitrin süresi ──────────────────────────────────────────────
const FEATURED_DEFAULT_DAYS = 7;
const FEATURED_MAX_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
const featuredDays = v => Math.min(FEATURED_MAX_DAYS, Math.max(1, Math.round(Number(v) || FEATURED_DEFAULT_DAYS)));
const DEFAULT_AD_STORY_SETTINGS = Object.freeze({ enabled: true, days: 7, groupSize: 10, fbVitrin: false, fbVitrinAll: true, fbVitrinIds: [], feedAutoSec: 7 });
let adStorySettingsCache = { ...DEFAULT_AD_STORY_SETTINGS };
let adStorySettingsCacheAt = 0;

async function getAdStorySettings() {
  if (Date.now() - adStorySettingsCacheAt < 30_000) return adStorySettingsCache;
  try {
    const saved = await db.getPrivateJson('ad-story-settings.json');
    const days = Number(saved && saved.days);
    const groupSize = Number(saved && saved.groupSize);
    adStorySettingsCache = {
      enabled: saved && typeof saved.enabled === 'boolean' ? saved.enabled : DEFAULT_AD_STORY_SETTINGS.enabled,
      days: Number.isInteger(days) && days >= 1 && days <= 30 ? days : DEFAULT_AD_STORY_SETTINGS.days,
      groupSize: Number.isInteger(groupSize) && groupSize >= 1 && groupSize <= 50 ? groupSize : DEFAULT_AD_STORY_SETTINGS.groupSize,
      fbVitrin: !!(saved && saved.fbVitrin === true),
      fbVitrinAll: !(saved && saved.fbVitrinAll === false),
      feedAutoSec: Number.isInteger(saved && saved.feedAutoSec) && saved.feedAutoSec >= 0 && saved.feedAutoSec <= 60 ? saved.feedAutoSec : DEFAULT_AD_STORY_SETTINGS.feedAutoSec,
      fbVitrinIds: Array.isArray(saved && saved.fbVitrinIds) ? saved.fbVitrinIds.map(String).slice(0, 100) : [],
    };
  } catch (err) {
    console.error('Haftalık ilan hikayesi ayarları okunamadı:', err.message);
  }
  adStorySettingsCacheAt = Date.now();
  return adStorySettingsCache;
}

// Süresiz vitrin ilanına varsayılan süre verir, süresi dolanı vitrinden indirir; değişiklik olduysa kaydeder
async function getAdsWithFeaturedExpiry() {
  const ads = await db.getAds();
  const now = Date.now();
  let changed = false;
  for (const ad of ads) {
    if (ad.featured && !ad.featured_until) {
      ad.featured_until = new Date(now + FEATURED_DEFAULT_DAYS * DAY_MS).toISOString();
      changed = true;
    }
    if (ad.featured && Date.parse(ad.featured_until) <= now) {
      ad.featured = false;
      ad.featured_ended_at = ad.featured_until;
      delete ad.featured_until;
      changed = true;
    }
  }
  if (changed) await db.saveAds(ads);
  return ads;
}

// Vitrine koy ya da süresini uzat: bitiş, (şimdi ya da mevcut bitiş) + gün
function setFeatured(ad, on, days) {
  if (!on) {
    ad.featured = false;
    delete ad.featured_until;
    return;
  }
  const from = ad.featured && ad.featured_until ? Math.max(Date.now(), Date.parse(ad.featured_until)) : Date.now();
  ad.featured = true;
  ad.featured_until = new Date(from + featuredDays(days) * DAY_MS).toISOString();
}

// ── Dükkan hikayesi: işletmenin ilanı 24 saat haritada dükkanın üzerinde görünür ──
const STORY_MS = DAY_MS;

// İlanı dükkana bağlar (ya da bağı kaldırır); dükkan değiştiyse 24 saat yeniden başlar
function setAdStory(ad, pin) {
  if (!pin) {
    delete ad.pinId;
    delete ad.story_until;
    return;
  }
  if (ad.pinId === pin.id && ad.story_until) return;
  ad.pinId = pin.id;
  ad.story_until = new Date(Date.now() + STORY_MS).toISOString();
}

// Kullanıcı yalnız kendi dükkanını seçebilir; seçmediyse ilk dükkanı kullanılır
async function userStoryPin(userId, requested) {
  if (requested === 0 || requested === '0' || requested === 'none') return null;
  const mine = await db.getPinsByOwner(userId);
  if (!mine.length) return null;
  return mine.find(p => p.id === Number(requested)) || mine[0];
}

async function adminStoryPin(requested) {
  if (!requested) return null;
  const pin = await db.getPin(requested);
  return pin && pin.status === 'approved' ? pin : null;
}

const adMedia = ad => [...(ad.images || []), ad.video && ad.video.type === 'file' ? ad.video.url : null];

// İlanın resim/video dosyalarını hangi depodaysa oradan siler
async function deleteAdFiles(ad) {
  const files = adMedia(ad).filter(Boolean);
  await db.deleteAdMedia(files);
  await db.deletePinImages(files);
}

// Herkese açık ilan: ekleyenin hesap kimliği gösterilmez
// Facebook video: ilan yazısındaki "🎬 Video: bağlantı" satırından da tanınır (eski ilanlar için)
const FB_VIDEO_LINE = /🎬 Video: (https:\/\/(?:www\.|web\.|m\.)?facebook\.com\/\S+)/;
function withFbVideo(ad) {
  if (ad.video || !ad.body) return ad;
  const m = String(ad.body).match(FB_VIDEO_LINE);
  return m ? { ...ad, video: { type: 'facebook', url: m[1] } } : ad;
}
const publicAd = ({ owner, ...ad }) => { ad = withFbVideo(ad); return owner ? { ...ad, owner_name: owner.name, owner_id: owner.id } : ad; };

// İlan etkileşimleri ilanların kendisi gibi özel veri deposunda tutulur. Böylece
// ilanlar için yeni bir SQL migration gerekmez ve eski ilanlar da desteklenir.
const AD_INTERACTIONS_FILE = 'ad-interactions.json';
const AD_COMMENT_MAX_LENGTH = 500;
let adInteractionsCache = null;

async function getAdInteractions() {
  if (adInteractionsCache) return adInteractionsCache;
  const saved = await db.getPrivateJson(AD_INTERACTIONS_FILE);
  adInteractionsCache = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  return adInteractionsCache;
}

async function saveAdInteractions(interactions) {
  adInteractionsCache = interactions;
  if (!(await db.savePrivateJson(AD_INTERACTIONS_FILE, interactions))) {
    throw new Error('İlan etkileşimleri kaydedilemedi');
  }
}

function adEngagement(ad, interactions, viewerId) {
  const entry = interactions[ad.id] || {};
  const likes = entry.likes && typeof entry.likes === 'object' ? entry.likes : {};
  const comments = Array.isArray(entry.comments) ? entry.comments : [];
  return {
    ...ad,
    like_count: Object.keys(likes).length,
    liked_by_me: !!(viewerId && likes[String(viewerId)]),
    comments: comments.map(comment => ({
      id: comment.id, name: comment.name || 'Kullanıcı', message: comment.message,
      created_at: comment.created_at,
    })),
  };
}

async function publicAdsWithEngagement(ads, viewerId) {
  const interactions = await getAdInteractions();
  return ads.map(ad => ad.weather ? ad : adEngagement(ad, interactions, viewerId));
}

async function activeAdForEngagement(id) {
  const ads = await getAdsWithFeaturedExpiry();
  return ads.find(ad => ad.id === id && ad.active !== false && !ad.pending);
}

// Mersin Hal için her gün otomatik hava durumu hikayesi.
const WEATHER_TZ = 'Europe/Istanbul';
let mersinWeatherStory = null;
let mersinWeatherLoading = null;
let mersinWeatherLastAttempt = 0;

function localWeatherDay(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: WEATHER_TZ, year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(date);
}

function weatherDescription(code) {
  const value = String(code || '').toLowerCase();
  if (value.includes('thunder')) return ['Gök gürültülü fırtına', '⛈️'];
  if (value.includes('snow') || value.includes('sleet')) return ['Karlı', '🌨️'];
  if (value.includes('rain') || value.includes('shower')) return ['Yağmurlu', '🌧️'];
  if (value.includes('fog')) return ['Sisli', '🌫️'];
  if (value.includes('partlycloudy')) return ['Parçalı bulutlu', '⛅'];
  if (value.includes('cloudy')) return ['Bulutlu', '☁️'];
  if (value.startsWith('fair')) return ['Az bulutlu', '🌤️'];
  if (value.startsWith('clearsky')) return ['Açık', '☀️'];
  return ['Hava durumu', '🌤️'];
}

// Görsel kartın ikon türü (istemcideki çizimlerle aynı adlar)
function weatherKind(code) {
  const value = String(code || '').toLowerCase();
  if (value.includes('thunder')) return 'storm';
  if (value.includes('snow') || value.includes('sleet')) return 'snow';
  if (value.includes('rain') || value.includes('shower')) return 'rain';
  if (value.includes('fog')) return 'fog';
  if (value.includes('partlycloudy') || value.startsWith('fair')) return 'partly';
  if (value.includes('cloudy')) return 'cloudy';
  if (value.startsWith('clearsky')) return 'clear';
  return 'partly';
}

async function loadMersinWeatherStory() {
  const day = localWeatherDay();
  if (mersinWeatherStory && mersinWeatherStory.weather.date === day) return mersinWeatherStory;
  if (mersinWeatherLoading) return mersinWeatherLoading;
  if (Date.now() - mersinWeatherLastAttempt < 5 * 60 * 1000) return null;
  mersinWeatherLastAttempt = Date.now();
  mersinWeatherLoading = (async () => {
    const pins = await db.getApprovedPins();
    const pin = pins.find(item => String(item.title || '').trim().toLocaleLowerCase('tr-TR') === 'mersin hal');
    if (!pin) throw new Error('Mersin Hal işletmesi bulunamadı');
    const params = new URLSearchParams({ lat: Number(pin.lat).toFixed(4), lon: Number(pin.lng).toFixed(4) });
    const response = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?${params}`, {
      headers: { 'User-Agent': 'NewHal/1.0 (https://newhal.com)' }, signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error(`Hava durumu servisi ${response.status} yanıtı verdi`);
    const forecast = await response.json();
    const timeseries = forecast.properties && forecast.properties.timeseries;
    const todayPoints = Array.isArray(timeseries) ? timeseries.filter(point => localWeatherDay(new Date(point.time)) === day) : [];
    const temperatures = todayPoints.map(point => Number(point.data?.instant?.details?.air_temperature)).filter(Number.isFinite);
    if (!todayPoints.length || !temperatures.length) {
      throw new Error('Günlük hava tahmini eksik geldi');
    }
    const midday = todayPoints.reduce((best, point) => {
      const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: WEATHER_TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date(point.time)));
      const bestHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: WEATHER_TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date(best.time)));
      return Math.abs(hour - 12) < Math.abs(bestHour - 12) ? point : best;
    });
    const middayDetails = midday.data?.next_1_hours || midday.data?.next_6_hours || midday.data?.next_12_hours;
    const [description, icon] = weatherDescription(middayDetails?.summary?.symbol_code);
    const formattedDate = new Intl.DateTimeFormat('tr-TR', { timeZone: WEATHER_TZ, day: 'numeric', month: 'long' }).format(new Date(`${day}T12:00:00+03:00`));
    const winds = todayPoints.map(point => Number(point.data?.instant?.details?.wind_speed)).filter(Number.isFinite);
    // Görsel kart için: günün hava tipi ve 06–21 arası 3 saatte bir sıcaklık
    const pointHour = point => Number(new Intl.DateTimeFormat('en-GB', { timeZone: WEATHER_TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date(point.time)));
    const pointSymbol = point => (point.data?.next_1_hours || point.data?.next_6_hours || point.data?.next_12_hours)?.summary?.symbol_code;
    const hours = todayPoints
      .filter(point => { const h = pointHour(point); return h >= 6 && h <= 21 && h % 3 === 0; })
      .map(point => ({ hour: pointHour(point), temp: Math.round(Number(point.data?.instant?.details?.air_temperature)), kind: weatherKind(pointSymbol(point)) }))
      .filter(item => Number.isFinite(item.temp))
      .slice(0, 6);
    const weather = {
      date: day, formattedDate, description, icon, kind: weatherKind(middayDetails?.summary?.symbol_code),
      high: Math.round(Math.max(...temperatures)), low: Math.round(Math.min(...temperatures)),
      wind: winds.length ? Math.round(Math.max(...winds) * 3.6) : null,
      hours
    };
    const nextMidnight = new Date(new Date(`${day}T21:00:00.000Z`).getTime() + DAY_MS);
    mersinWeatherStory = {
      id: `mersin-weather-${day}`, pinId: pin.id, created_at: new Date().toISOString(), story_until: nextMidnight.toISOString(),
      active: true, featured: true, title: 'Mersin Günlük Hava Durumu',
      body: `${description} · En yüksek ${weather.high}°C, en düşük ${weather.low}°C${weather.wind === null ? '' : ` · En yüksek rüzgâr ${weather.wind} km/sa`} · Tahmin düzenlenmiştir · MET Norway, CC BY 4.0`,
      images: [], weather
    };
    return mersinWeatherStory;
  })().catch(err => {
    console.error('Mersin hava durumu hikayesi hazırlanamadı:', err.message);
    return null;
  }).finally(() => { mersinWeatherLoading = null; });
  return mersinWeatherLoading;
}

function scheduleMersinWeatherRefresh() {
  const day = localWeatherDay();
  // Türkiye saatiyle 00.05'te yeni günlük hikayeyi hazırla.
  const next = new Date(`${day}T21:05:00.000Z`).getTime();
  const delay = Math.max(1000, next - Date.now());
  setTimeout(async () => {
    mersinWeatherStory = null;
    mersinWeatherLastAttempt = 0;
    await loadMersinWeatherStory();
    scheduleMersinWeatherRefresh();
  }, delay).unref?.();
}

app.get('/api/ad-story-settings', async (req, res) => {
  res.json(await getAdStorySettings());
});

app.get('/api/ads', async (req, res) => {
  const ads = (await getAdsWithFeaturedExpiry()).filter(a => a.active !== false && !a.pending);
  const weatherStory = await loadMersinWeatherStory();
  if (weatherStory && Date.parse(weatherStory.story_until) > Date.now()) ads.push(weatherStory);
  const withEngagement = await publicAdsWithEngagement(ads, optionalViewerId(req));
  res.json(withEngagement.sort((a, b) => b.created_at.localeCompare(a.created_at)).map(publicAd));
});

// Son ilanlar: Facebook sayfasındaki yapay zeka asistanı ve benzeri botlar için sade, her an güncel liste
async function latestAdsForAgents(limit) {
  const ads = (await getAdsWithFeaturedExpiry()).filter(a => a.active !== false && !a.pending && !a.weather);
  return ads.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, limit).map(a => ({
    no: a.no || null, title: a.title || '', text: String(a.body || '').slice(0, 600),
    date: a.created_at, url: `${SITE_URL}/?ilan=${encodeURIComponent(a.id)}`, image: (a.images || [])[0] || null,
  }));
}
app.get('/api/son-ilanlar', async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
  res.set('Cache-Control', 'public, max-age=300').set('Access-Control-Allow-Origin', '*').json(await latestAdsForAgents(limit));
});
// Google E-Tablolar IMPORTDATA ile çekilebilen sürüm (Facebook asistanı Drive'daki tabloyu okur)
app.get('/son-ilanlar.csv', async (req, res) => {
  const q = v => `"${String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' · ')}"`;
  const fmt = d => new Date(d).toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
  const rows = (await latestAdsForAgents(50)).map(a => [a.no, fmt(a.date), a.title, a.text, a.url].map(q).join(','));
  res.set('Cache-Control', 'public, max-age=300').type('text/csv; charset=utf-8')
    .send(['İlan no,Tarih,Başlık,İlan metni,Bağlantı', ...rows].join('\n'));
});
app.get('/son-ilanlar', async (req, res) => {
  const esc = v => String(v || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = d => new Date(d).toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
  const list = await latestAdsForAgents(50);
  const items = list.map(a => `<article><h2><a href="${esc(a.url)}">${a.no ? `#${esc(a.no)} ` : ''}${esc(a.title || 'İlan')}</a></h2><p class="d">${esc(fmt(a.date))}</p>${a.text ? `<p>${esc(a.text).replace(/\n/g, '<br>')}</p>` : ''}</article>`).join('\n');
  res.set('Cache-Control', 'public, max-age=300').type('html').send(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Son ilanlar | NewHal Mersin Hal</title><meta name="description" content="NewHal'de paylaşılan en son 50 ilan: Mersin Hal Kompleksi alım satım ilanları. Liste her ilanla güncellenir.">
<link rel="canonical" href="${SITE_URL}/son-ilanlar">
<style>body{font-family:system-ui,sans-serif;max-width:760px;margin:0 auto;padding:16px;color:#17211a;background:#f4f7f2}article{background:#fff;border:1px solid #e2e8dc;border-radius:12px;padding:12px 14px;margin:10px 0}h1{font-size:22px}h2{font-size:17px;margin:0 0 4px}a{color:#15803d}.d{color:#5d6b60;font-size:13px;margin:0 0 6px}p{margin:4px 0;line-height:1.45}</style></head>
<body><h1>NewHal son ilanlar</h1><p>Mersin Hal Kompleksi'nde paylaşılan en son ${list.length} ilan. Güncellenme: ${esc(fmt(new Date()))}. İlan vermek ve tüm ilanlar için: <a href="${SITE_URL}">newhal.com</a></p>
${items || '<p>Şu an ilan yok.</p>'}
</body></html>`);
});

app.post('/api/ads/:id/likes', requireAuth, async (req, res) => {
  const ad = await activeAdForEngagement(req.params.id);
  if (!ad) return res.status(404).json({ error: 'İlan bulunamadı' });
  if (ad.owner && String(ad.owner.id) === String(req.user.id)) return res.status(400).json({ error: 'Kendi ilanınızı beğenemezsiniz' });
  try {
    const interactions = await getAdInteractions();
    const entry = interactions[ad.id] || { likes: {}, comments: [] };
    entry.likes = entry.likes && typeof entry.likes === 'object' ? entry.likes : {};
    entry.likes[String(req.user.id)] = { name: req.user.name || 'Kullanıcı', created_at: new Date().toISOString() };
    interactions[ad.id] = entry;
    await saveAdInteractions(interactions);
    const reward = await awardEconomyPoints(req.user.id, 'ad_like', `ad-like:${ad.id}:${req.user.id}`);
    res.json({ liked: true, like_count: Object.keys(entry.likes).length, points_awarded: reward.amount });
  } catch (err) {
    console.error('İlan beğenisi kaydedilemedi:', err.message);
    res.status(500).json({ error: 'Beğeni kaydedilemedi' });
  }
});

app.delete('/api/ads/:id/likes', requireAuth, async (req, res) => {
  const ad = await activeAdForEngagement(req.params.id);
  if (!ad) return res.status(404).json({ error: 'İlan bulunamadı' });
  try {
    const interactions = await getAdInteractions();
    const entry = interactions[ad.id] || { likes: {}, comments: [] };
    entry.likes = entry.likes && typeof entry.likes === 'object' ? entry.likes : {};
    delete entry.likes[String(req.user.id)];
    interactions[ad.id] = entry;
    await saveAdInteractions(interactions);
    res.json({ liked: false, like_count: Object.keys(entry.likes).length });
  } catch (err) {
    console.error('İlan beğenisi silinemedi:', err.message);
    res.status(500).json({ error: 'Beğeni geri alınamadı' });
  }
});

app.post('/api/ads/:id/comments', requireAuth, async (req, res) => {
  const ad = await activeAdForEngagement(req.params.id);
  if (!ad) return res.status(404).json({ error: 'İlan bulunamadı' });
  const message = String(req.body?.message || '').trim();
  if (!message || message.length > AD_COMMENT_MAX_LENGTH) {
    return res.status(400).json({ error: `Yorum 1 ile ${AD_COMMENT_MAX_LENGTH} karakter arasında olmalı` });
  }
  try {
    const interactions = await getAdInteractions();
    const entry = interactions[ad.id] || { likes: {}, comments: [] };
    entry.comments = Array.isArray(entry.comments) ? entry.comments : [];
    const comment = { id: crypto.randomUUID(), name: req.user.name || 'Kullanıcı', message, created_at: new Date().toISOString() };
    entry.comments.unshift(comment);
    interactions[ad.id] = entry;
    await saveAdInteractions(interactions);
    const reward = await awardEconomyPoints(req.user.id, 'ad_comment', `ad-comment:${comment.id}`);
    res.status(201).json({ comment, comment_count: entry.comments.length, points_awarded: reward.amount });
  } catch (err) {
    console.error('İlan yorumu kaydedilemedi:', err.message);
    res.status(500).json({ error: 'Yorum kaydedilemedi' });
  }
});

// ── Kullanıcı ilanları: giriş yapan herkes verebilir, hemen yayınlanır (yönetici gizleyip silebilir) ──
const USER_MAX_ADS_PER_DAY = 10;
const ECONOMY_DEFAULTS = Object.freeze({ adCreated: 25, followGiven: 5, followedReceived: 10, adLike: 2, adComment: 5, welcomeBonus: 50 });
let economyRulesCache = null;
let economyRulesCacheAt = 0;

function normalizeEconomyRules(input = {}) {
  const rules = {};
  for (const [key, fallback] of Object.entries(ECONOMY_DEFAULTS)) {
    const value = Number(input[key]);
    rules[key] = Number.isInteger(value) && value >= 0 && value <= 100000 ? value : fallback;
  }
  return rules;
}

async function getEconomyRules() {
  if (economyRulesCache && Date.now() - economyRulesCacheAt < 60_000) return economyRulesCache;
  economyRulesCache = normalizeEconomyRules(await db.getPrivateJson('economy-rules.json'));
  economyRulesCacheAt = Date.now();
  return economyRulesCache;
}

async function awardEconomyPoints(userId, reason, idempotencyKey) {
  const ruleForReason = { ad_created: 'adCreated', follow_given: 'followGiven', followed_received: 'followedReceived', ad_like: 'adLike', ad_comment: 'adComment', welcome_bonus: 'welcomeBonus' };
  const amount = (await getEconomyRules())[ruleForReason[reason]] || 0;
  if (!amount) return { awarded: false, amount: 0 };
  // Mevcut Para Puan muhasebe şemasıyla uyumlu kalır; ödül kaynağı denetim alanında korunur.
  const { error } = await db.supabase.from('newhal_points_ledger').insert({
    user_id: userId, amount, reason: 'admin_credit', idempotency_key: idempotencyKey, created_by: `economy:${reason}`,
  });
  if (error && error.code !== '23505') {
    console.error('Ekonomi puanı verilemedi:', error.message);
    return { awarded: false, amount: 0 };
  }
  return { awarded: !error, amount: error ? 0 : amount };
}

app.get('/api/admin/economy-rules', requireAdmin, async (req, res) => res.json(await getEconomyRules()));
// Herkese açık: giriş penceresindeki "hoş geldin hediyesi" yazısı için
app.get('/api/welcome-bonus', async (req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  try { res.json({ amount: (await getEconomyRules()).welcomeBonus || 0 }); } catch { res.json({ amount: 0 }); }
});
app.put('/api/admin/economy-rules', requireAdmin, async (req, res) => {
  if (req.body && req.body.welcomeBonus === undefined) req.body.welcomeBonus = (await getEconomyRules()).welcomeBonus;
  for (const key of Object.keys(ECONOMY_DEFAULTS)) {
    if (!Number.isInteger(Number(req.body && req.body[key])) || Number(req.body[key]) < 0 || Number(req.body[key]) > 100000) {
      return res.status(400).json({ error: 'Her ekonomi kuralı 0 ile 100.000 arasında tam sayı olmalı' });
    }
  }
  const rules = normalizeEconomyRules(req.body);
  if (!(await db.savePrivateJson('economy-rules.json', rules))) return res.status(500).json({ error: 'Ekonomi kuralları kaydedilemedi' });
  economyRulesCache = rules; economyRulesCacheAt = Date.now();
  res.json(rules);
});

app.get('/api/admin/economy-ledger', requireAdmin, async (req, res) => {
  const { data: rows, error } = await db.supabase.from('newhal_points_ledger')
    .select('user_id,amount,reason,created_by,created_at,idempotency_key')
    .or('created_by.like.economy:%,reason.in.(daily_login,referral)')
    .order('created_at', { ascending: false }).limit(200);
  if (error) return res.status(500).json({ error: 'Ekonomi kayıtları alınamadı' });
  const userIds = [...new Set((rows || []).map(row => row.user_id))];
  let users = [];
  if (userIds.length) {
    const result = await db.supabase.from('users').select('id,name,created_at').in('id', userIds);
    if (result.error) return res.status(500).json({ error: 'Kullanıcılar alınamadı' });
    users = result.data || [];
  }
  const usersById = new Map(users.map(user => [Number(user.id), user]));
  const entries = (rows || []).map(row => {
    const user = usersById.get(Number(row.user_id));
    const isWelcome = row.reason === 'daily_login' && user && Math.abs(Date.parse(row.created_at) - Date.parse(user.created_at)) < 5 * 60 * 1000;
    return { ...row, user_name: user?.name || `Kullanıcı #${row.user_id}`, activity: row.created_by?.replace(/^economy:/, '') || (isWelcome ? 'new_user' : row.reason) };
  });
  res.json({ total_distributed: entries.reduce((total, row) => total + Number(row.amount || 0), 0), entries });
});

// ── İlan takibi: üye kelime kaydeder, uyan yeni ilan yayına girince bildirim alır ──
const AD_ALERT_FILE = 'ad-alerts.json';
const AD_ALERT_MAX_WORDS = 10;
let adAlertCache = null;
async function getAdAlerts() {
  if (adAlertCache) return adAlertCache;
  const saved = await db.getPrivateJson(AD_ALERT_FILE);
  adAlertCache = saved && saved.users && typeof saved.users === 'object' ? saved : { users: {} };
  return adAlertCache;
}
const trLower = s => String(s || '').toLocaleLowerCase('tr-TR');
function cleanAlertWords(list) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const w = trLower(raw).replace(/\s+/g, ' ').trim().slice(0, 40);
    if (w.length >= 2 && !out.includes(w)) out.push(w);
    if (out.length >= AD_ALERT_MAX_WORDS) break;
  }
  return out;
}
const requireMember = (req, res) => {
  if (req.user.role !== 'user' || !req.user.id) { res.status(403).json({ error: 'İlan takibi için giriş yapmalısınız' }); return false; }
  return true;
};
app.get('/api/ad-alerts', requireAuth, async (req, res) => {
  if (!requireMember(req, res)) return;
  const store = await getAdAlerts();
  res.json({ words: (store.users[String(req.user.id)] || {}).words || [], max: AD_ALERT_MAX_WORDS });
});
app.put('/api/ad-alerts', requireAuth, async (req, res) => {
  if (!requireMember(req, res)) return;
  const words = cleanAlertWords(req.body && req.body.words);
  const store = await getAdAlerts();
  const next = { users: { ...store.users } };
  if (words.length) next.users[String(req.user.id)] = { words, updated_at: new Date().toISOString() };
  else delete next.users[String(req.user.id)];
  if (!(await db.savePrivateJson(AD_ALERT_FILE, next))) return res.status(500).json({ error: 'Kaydedilemedi' });
  adAlertCache = next;
  res.json({ words, max: AD_ALERT_MAX_WORDS });
});

// Yayına giren ilanı takip kelimeleriyle karşılaştır, uyan üyelere bildirim gönder (bir ilan için bir kez)
const adAlertSent = new Set();
// Anında Bildirim: yayına giren ilanı WhatsApp grubuna/kişilere, WhatsApp kanalına ve Telegram'a kendiliğinden gönderir.
// Ayarlar: ANINDA_API_KEY, ANINDA_WA_TO (virgüllü numara ya da grup kimliği), ANINDA_WA_CHANNEL (kanal bağlantısı), ANINDA_TG_TO (@kanal)
const ANINDA_API = 'https://api.anindabildirim.com';
async function anindaPost(path, body) {
  const res = await fetch(ANINDA_API + path, {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.ANINDA_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) throw new Error(json.message || json.error || `HTTP ${res.status}`);
  return json;
}
function adWhatsAppText(ad) {
  const body = String(ad.body || '').trim();
  return [`📢 *${String(ad.title || 'Yeni ilan').trim()}*`, body.length > 700 ? body.slice(0, 700) + '…' : body,
    `👉 ${SITE_URL}/?ilan=${encodeURIComponent(ad.id)}`, 'NewHal · Mersin Hal Kompleksi'].filter(Boolean).join('\n\n');
}
async function shareAdToWhatsApp(ad) {
  if (!process.env.ANINDA_API_KEY || ad.whatsapp_sent_at || ad.weather) return;
  const to = String(process.env.ANINDA_WA_TO || '').split(',').map(x => x.trim()).filter(Boolean);
  const channel = String(process.env.ANINDA_WA_CHANNEL || '').trim();
  const tg = String(process.env.ANINDA_TG_TO || '').trim();
  if (!to.length && !channel && !tg) return;
  const text = adWhatsAppText(ad), image = (ad.images || [])[0];
  let ok = false;
  for (const t of to) {
    try {
      await (image ? anindaPost('/api/send-media', { to: t, mediaUrl: image, mediaType: 'image', caption: text })
                   : anindaPost('/api/send-direct', { to: t, message: text }));
      ok = true;
    } catch (err) { console.error('WhatsApp ilan gönderimi başarısız:', t, err.message); }
  }
  if (channel || tg) {
    try {
      await anindaPost('/api/channels/posts', {
        title: String(ad.title || 'Yeni ilan').slice(0, 120), content: text, ...(image ? { mediaUrl: image } : {}),
        targetPlatforms: channel && tg ? 'both' : channel ? 'whatsapp' : 'telegram',
        ...(channel ? { whatsappChannel: channel } : {}), ...(tg ? { telegramChannelId: tg } : {}),
      });
      ok = true;
    } catch (err) { console.error('Kanal ilan paylaşımı başarısız:', err.message); }
  }
  if (!ok) return;
  try {
    const ads = await db.getAds();
    const row = ads.find(a => a.id === ad.id);
    if (row && !row.whatsapp_sent_at) { row.whatsapp_sent_at = new Date().toISOString(); await countWaSent(ads); await db.saveAds(ads); }
  } catch (err) { console.error('WhatsApp gönderim işareti kaydedilemedi:', err.message); }
}

async function notifyAdAlerts(ad) {
  try {
    if (!ad || ad.active === false || ad.pending || adAlertSent.has(ad.id)) return;
    adAlertSent.add(ad.id);
    void shareAdToWhatsApp(ad);
    const store = await getAdAlerts();
    const text = trLower(`${ad.title || ''} ${ad.body || ''}`);
    if (!text.trim()) return;
    const ownerId = ad.owner && ad.owner.id ? String(ad.owner.id) : null;
    const hits = [];
    for (const [uid, entry] of Object.entries(store.users)) {
      if (uid === ownerId) continue;
      const word = (entry.words || []).find(w => text.includes(w));
      if (word) hits.push({ id: Number(uid), word });
    }
    if (!hits.length) return;
    const snippet = String(ad.title || ad.body || '').replace(/\s+/g, ' ').trim().slice(0, 140);
    const rows = hits.map(h => ({
      recipient_id: h.id, actor_id: null, type: 'announcement',
      title: `🔔 Takip ettiğiniz "${h.word}" için yeni ilan`.slice(0, 120),
      body: `${ad.no ? `#${ad.no} · ` : ''}${snippet}\nİlanı görmek için: ${SITE_URL}/?ilan=${ad.id}`,
    }));
    const { error } = await db.supabase.from('user_notifications').insert(rows);
    if (error) console.error('İlan takibi bildirimi kaydedilemedi:', error.message);
    for (const h of hits) {
      void sendBrowserPush(h.id, {
        title: `NewHal: "${h.word}" için yeni ilan`, body: snippet, url: `/?ilan=${ad.id}`, tag: `ad-alert-${ad.id}`,
      });
    }
    console.log(`[ilan takibi] ${ad.no || ad.id}: ${hits.length} üyeye bildirim`);
  } catch (err) {
    console.error('İlan takibi bildirimi gönderilemedi:', err.message);
  }
}

app.post('/api/ads', requireAuth, async (req, res) => {
  if (req.user.role !== 'user' || !req.user.id) return res.status(403).json({ error: 'Google ile giriş yapmalısınız' });
  const ad = cleanAd(req.body, { allowVideoFile: false });
  if (!ad.title && !ad.body && !ad.images.length && !ad.video) {
    return res.status(400).json({ error: 'İlan boş olamaz: yazı ya da resim ekleyin' });
  }
  if (req.body.video && req.body.video.url && !ad.video) {
    return res.status(400).json({ error: 'YouTube bağlantısı anlaşılamadı' });
  }
  // İlan verirken Para Puan ile vitrin: gün başına 1.000, en fazla 7 gün
  const vitrinDays = Math.min(VITRIN_BUY_MAX_DAYS, Math.max(0, Math.round(Number(req.body.vitrin_days) || 0)));
  const vitrinCost = vitrinDays * VITRIN_DAY_POINTS;
  let balance = null;
  if (vitrinDays) {
    try { balance = await userPointsBalance(req.user.id); } catch { return res.status(500).json({ error: 'Para Puan bakiyesi alınamadı' }); }
    if (balance < vitrinCost) return res.status(400).json({ error: `${vitrinDays} günlük vitrin için ${vitrinCost.toLocaleString('tr-TR')} Para Puan gerekir. Bakiyeniz: ${balance.toLocaleString('tr-TR')}` });
  }
  const ads = await db.getAds();
  const mine = ads.filter(a => a.owner && a.owner.id === req.user.id);
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  if (mine.filter(a => a.created_at > dayAgo).length >= USER_MAX_ADS_PER_DAY) {
    return res.status(429).json({ error: `Günde en fazla ${USER_MAX_ADS_PER_DAY} ilan verebilirsiniz` });
  }
  // Ad, oturumdaki eski addan değil profildeki güncel addan alınır
  const { data: owner } = await db.supabase.from('users').select('name').eq('id', req.user.id).maybeSingle();
  const created = {
    id: crypto.randomUUID(), ...ad, featured: false, active: true, pending: true,
    owner: { id: req.user.id, name: (owner && owner.name) || req.user.name || 'Kullanıcı' }, created_at: new Date().toISOString(),
  };
  setAdStory(created, await userStoryPin(req.user.id, req.body.pinId));
  const vitrinKey = `vitrin-buy:${created.id}`;
  if (vitrinDays) {
    const { error } = await db.supabase.from('newhal_points_ledger').insert({
      user_id: req.user.id, amount: vitrinCost, reason: 'admin_credit', idempotency_key: vitrinKey, created_by: 'economy:vitrin_purchase',
    });
    if (error) return res.status(500).json({ error: 'Para Puan kullanılamadı, ilan gönderilmedi' });
    setFeatured(created, true, vitrinDays);
    created.featured_paid_points = vitrinCost;
  }
  if (!(await db.saveAds([created, ...ads]))) {
    // İlan kaydedilemezse harcanan puan geri verilir
    if (vitrinDays) await db.supabase.from('newhal_points_ledger').delete().eq('idempotency_key', vitrinKey);
    return res.status(500).json({ error: 'İlan kaydedilemedi' });
  }
  notifyUserAdPending(created).catch(err => console.error('Onay bildirimi gönderilemedi:', err.message));
  const reward = await awardEconomyPoints(req.user.id, 'ad_created', `ad:${created.id}`);
  res.status(201).json({
    id: created.id, pending: true, story: !!created.pinId, points_awarded: reward.amount, message: 'İlanınız onaya gönderildi',
    vitrin_days: vitrinDays, points_spent: vitrinCost, ...(vitrinDays ? { featured_until: created.featured_until } : {}),
  });
});

// Kullanıcının sahibi olduğu dükkanlar (ilanı hangi dükkan adına vereceğini seçer)
app.get('/api/my-shops', requireAuth, async (req, res) => {
  if (req.user.role !== 'user') return res.json([]);
  res.json(await db.getPinsByOwner(req.user.id));
});

app.get('/api/my-ads', requireAuth, async (req, res) => {
  const ads = (await db.getAds()).filter(a => a.owner && a.owner.id === req.user.id);
  res.json(ads.sort((a, b) => b.created_at.localeCompare(a.created_at)).map(a => ({
    id: a.id, no: a.no, title: a.title, body: a.body, images: a.images, video: a.video, created_at: a.created_at,
    status: a.pending ? 'pending' : a.active === false ? 'hidden' : 'live', featured: !!a.featured,
    featured_request_status: a.featured_request_status || '',
  })));
});

const VITRIN_APPLICATION_POINTS = 1000;
const VITRIN_DAY_POINTS = 1000;
const VITRIN_BUY_MAX_DAYS = 7;
const ledgerAmount = row => isSpendRow(row) ? -Math.abs(Number(row.amount || 0)) : Number(row.amount || 0);

async function userPointsBalance(userId) {
  const { data, error } = await db.supabase.from('newhal_points_ledger').select('amount,created_by').eq('user_id', userId);
  if (error) throw error;
  return (data || []).reduce((sum, row) => sum + ledgerAmount(row), 0);
}

// ── Google Play üzerinden Para Puan satın alma (Android uygulaması) ──
// Ürün kimlikleri Play Console > Uygulama içi ürünler bölümündekiyle aynı olmalı (tüketilebilir ürün).
const PLAY_POINT_PRODUCTS = { parapuan_1000: 1000, parapuan_2500: 2500, parapuan_5000: 5000 };
const PP_PACKS = Object.values(PLAY_POINT_PRODUCTS);
let playTokenCache = null;
// Panele yapıştırırken oluşan küçük bozulmaları (tırnak, base64, kaçışlı satır sonu) tolere eder
function playServiceAccountState() {
  let raw = String(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT || '').replace(/^﻿/, '').trim();
  if (!raw) return { why: 'missing' };
  if (/^['"`]/.test(raw) && raw.slice(-1) === raw[0]) raw = raw.slice(1, -1).trim();
  const tries = [raw, raw.replace(/\r?\n/g, '\\n')];
  if (!raw.startsWith('{')) { try { tries.push(Buffer.from(raw, 'base64').toString('utf8')); } catch {} }
  for (const t of tries) {
    try {
      let sa = JSON.parse(t);
      if (typeof sa === 'string') sa = JSON.parse(sa);
      if (!sa || !sa.client_email || !sa.private_key) return { why: 'fields' };
      sa.private_key = String(sa.private_key).replace(/\\n/g, '\n');
      return { sa };
    } catch {}
  }
  // Yalnız gizli anahtar kısmı yapıştırıldıysa hesap adresi bilinen değerden alınır
  let pem = raw.replace(/\\n/g, '\n').match(/-----BEGIN PRIVATE KEY-----[\s\S]+?-----END PRIVATE KEY-----/);
  // Başlık satırları olmadan yalnız anahtar gövdesi yapıştırıldıysa başlıklar eklenir
  if (!pem) {
    const body = raw.replace(/\\n/g, '').replace(/\s+/g, '');
    if (body.length > 1000 && /^[A-Za-z0-9+/=]+$/.test(body)) pem = [`-----BEGIN PRIVATE KEY-----\n${body.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----`];
  }
  if (pem) return { sa: { client_email: process.env.GOOGLE_PLAY_CLIENT_EMAIL || 'newhal-play-odeme@stone-album-517318-c2.iam.gserviceaccount.com', private_key: pem[0] + '\n' } };
  return { why: `parse:${raw.length}:${raw[0]}${raw.slice(-1)}` };
}
function playServiceAccount() { return playServiceAccountState().sa || null; }
async function playAccessToken() {
  if (playTokenCache && playTokenCache.exp > Date.now() + 60000) return playTokenCache.token;
  const sa = playServiceAccount();
  if (!sa || !sa.client_email || !sa.private_key) throw new Error('play-not-configured');
  const now = Math.floor(Date.now() / 1000);
  const assertion = jwt.sign({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }, sa.private_key, { algorithm: 'RS256' });
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
  const d = await r.json();
  if (!r.ok || !d.access_token) throw new Error('play-auth-failed');
  playTokenCache = { token: d.access_token, exp: Date.now() + (d.expires_in || 3600) * 1000 };
  return playTokenCache.token;
}
const playProductUrl = (productId, token) => `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${ANDROID_PACKAGE}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}`;

app.get('/api/points/packages', async (req, res) => {
  const st = playServiceAccountState();
  if (st.sa && req.query.check === '1') return playAccessToken().then(() => res.json({ enabled: true, auth: 'ok' })).catch(e => res.json({ enabled: true, auth: e.message }));
  const tg = await getTgStars().catch(() => null);
  res.json({ enabled: !!st.sa, telegram: tg ? { enabled: true, stars: tgStarsPrice(tg) } : { enabled: false }, ...(st.sa ? {} : { why: st.why }), packages: Object.entries(PLAY_POINT_PRODUCTS).map(([id, points]) => ({ id, points, price_tl: points, stars: tg ? tgStarsFor(tg, points) : null })) });
});

// ── Para Puan ile Facebook sayfasında reklam (yönetici Telegram'dan haber alır, reklamı elle yayınlar) ──
const FB_AD_POINTS = 5000;
const fbAdHits = new Map();
app.post('/api/points/facebook-ad', requireAuth, async (req, res) => {
  if (req.user.role !== 'user' || !req.user.id) return res.status(403).json({ error: 'Kullanıcı girişi gerekli' });
  const note = String((req.body && req.body.note) || '').replace(/\s+/g, ' ').trim().slice(0, 600);
  const phone = String((req.body && req.body.phone) || '').replace(/[^\d+ ]/g, '').trim().slice(0, 20);
  if (note.length < 5) return res.status(400).json({ error: 'Reklamda ne duyurmak istediğinizi kısaca yazın' });
  const recent = (fbAdHits.get(req.user.id) || []).filter(t => Date.now() - t < 60e3);
  if (recent.length) return res.status(429).json({ error: 'Lütfen bir dakika sonra tekrar deneyin' });
  fbAdHits.set(req.user.id, [Date.now()]);
  let balance;
  try { balance = await userPointsBalance(req.user.id); } catch { return res.status(500).json({ error: 'Para Puan bakiyesi alınamadı' }); }
  if (balance < FB_AD_POINTS) return res.status(400).json({ error: `Bu reklam için ${FB_AD_POINTS.toLocaleString('tr-TR')} Para Puan gerekir. Bakiyeniz: ${balance.toLocaleString('tr-TR')}` });
  const orderId = crypto.randomUUID().slice(0, 8);
  const { error } = await db.supabase.from('newhal_points_ledger').insert({
    user_id: req.user.id, amount: FB_AD_POINTS, reason: 'admin_credit', idempotency_key: `fb-ad:${req.user.id}:${orderId}`, created_by: 'spend:facebook_ad',
  });
  if (error) { console.error('Facebook reklamı için puan düşülemedi:', error.message); return res.status(500).json({ error: 'Para Puan kullanılamadı, tekrar deneyin' }); }
  const { data: u } = await db.supabase.from('users').select('id,name,email').eq('id', req.user.id).maybeSingle();
  let savedPhone = '';
  try { savedPhone = (await accounts.getAdminPhones([req.user.id]))[req.user.id] || ''; } catch {}
  const sent = await sendTelegram([
    `📣 <b>Facebook reklamı satıldı: ${FB_AD_POINTS.toLocaleString('tr-TR')} Para Puan</b>`,
    `Sipariş: <code>${orderId}</code>`,
    `Üye: ${tgEsc((u && u.name) || req.user.name || '')} (#${req.user.id})`,
    u && u.email ? `E-posta: ${tgEsc(u.email)}` : '',
    phone || savedPhone ? `Telefon: ${tgEsc(phone || savedPhone)}` : '',
    `Reklam: ${tgEsc(note)}`,
    `Kalan bakiye: ${(balance - FB_AD_POINTS).toLocaleString('tr-TR')}`,
  ].filter(Boolean).join('\n')).catch(() => false);
  if (!sent) console.error('Facebook reklam siparişi Telegram\'a gönderilemedi:', orderId, req.user.id);
  res.json({ ok: true, order: orderId, balance: balance - FB_AD_POINTS });
});

// ── Para Puan satın alma: Telegram Yıldızı (XTR) ──
// Yönetici panelden bir Telegram botu bağlar; bot ödemeleri bu sunucuya iletir (webhook).
const TG_STARS_FILE = 'telegram-yildiz-odeme.json';
const TG_STARS_DEFAULT_PRICE = 1500; // 1.000 Para Puan karşılığı yıldız
let tgStars = null, tgStarsLoaded = false;
async function getTgStars() {
  if (!tgStarsLoaded) { const v = await db.getPrivateJson(TG_STARS_FILE).catch(() => null); tgStars = v && v.token && v.secret ? v : null; tgStarsLoaded = true; }
  return tgStars;
}
async function tgStarsCall(token, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(10000) });
  const v = await r.json().catch(() => ({}));
  if (!v.ok) throw new Error(v.description || 'Telegram cevap vermedi');
  return v.result;
}
const tgStarsPrice = cfg => Math.min(100000, Math.max(1, Math.round(Number(cfg && cfg.stars) || TG_STARS_DEFAULT_PRICE)));
// Yönetimdeki fiyat 1.000 Para Puan içindir; büyük paketler orantılı hesaplanır
const tgStarsFor = (cfg, points) => Math.max(1, Math.round(tgStarsPrice(cfg) * points / 1000));
const tgPayload = (userId, points) => `pp:${Number(userId)}:${points}`;
function tgPayloadParse(p) { const m = /^pp:(\d{1,12}):(\d+)$/.exec(String(p || '')); return m && PP_PACKS.includes(Number(m[2])) ? { userId: Number(m[1]), points: Number(m[2]) } : null; }
const ppText = n => Number(n).toLocaleString('tr-TR');

app.get('/api/admin/tg-stars', requireAdmin, async (req, res) => {
  const c = await getTgStars();
  res.json(c ? { connected: true, bot: c.bot, stars: tgStarsPrice(c) } : { connected: false, stars: TG_STARS_DEFAULT_PRICE });
});
app.post('/api/admin/tg-stars/connect', requireAdmin, async (req, res) => {
  const token = String((req.body && req.body.token) || '').trim();
  if (!/^\d{5,15}:[\w-]{30,60}$/.test(token)) return res.status(400).json({ error: 'Bot anahtarı geçersiz görünüyor' });
  try {
    const me = await tgStarsCall(token, 'getMe');
    const secret = crypto.randomBytes(24).toString('hex');
    const site = (process.env.SITE_URL || 'https://newhal.com').replace(/\/$/, '');
    await tgStarsCall(token, 'setWebhook', { url: `${site}/api/telegram/parapuan`, secret_token: secret, allowed_updates: ['message', 'pre_checkout_query', 'callback_query'] });
    const prev = await getTgStars();
    tgStars = { token, secret, bot: me.username, stars: tgStarsPrice(prev || req.body) };
    if (!(await db.savePrivateJson(TG_STARS_FILE, tgStars))) throw new Error('Kaydedilemedi');
    res.json({ connected: true, bot: tgStars.bot, stars: tgStars.stars });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.put('/api/admin/tg-stars/price', requireAdmin, async (req, res) => {
  const c = await getTgStars();
  if (!c) return res.status(400).json({ error: 'Önce bot bağlayın' });
  c.stars = tgStarsPrice({ stars: req.body && req.body.stars });
  await db.savePrivateJson(TG_STARS_FILE, c);
  res.json({ connected: true, bot: c.bot, stars: c.stars });
});
app.post('/api/admin/tg-stars/disconnect', requireAdmin, async (req, res) => {
  const c = await getTgStars();
  if (c) { try { await tgStarsCall(c.token, 'deleteWebhook'); } catch {} }
  tgStars = null;
  await db.savePrivateJson(TG_STARS_FILE, {});
  res.json({ connected: false });
});

const tgInvoiceHits = new Map();
app.post('/api/points/telegram-invoice', requireAuth, async (req, res) => {
  if (req.user.role !== 'user') return res.status(403).json({ error: 'Kullanıcı girişi gerekli' });
  const c = await getTgStars();
  if (!c) return res.status(503).json({ error: 'Telegram ile ödeme şu an kapalı' });
  const recent = (tgInvoiceHits.get(req.user.id) || []).filter(t => Date.now() - t < 3600e3);
  if (recent.length >= 20) return res.status(429).json({ error: 'Çok fazla deneme oldu, biraz sonra tekrar deneyin' });
  tgInvoiceHits.set(req.user.id, [...recent, Date.now()]);
  const points = Number(req.body && req.body.points) || 1000;
  if (!PP_PACKS.includes(points)) return res.status(400).json({ error: 'Geçersiz paket' });
  const stars = tgStarsFor(c, points);
  try {
    const link = await tgStarsCall(c.token, 'createInvoiceLink', {
      title: `${ppText(points)} Para Puan`, description: `NewHal hesabınıza ${ppText(points)} Para Puan yüklenir. Para Puan ile ilanınızı vitrine çıkarabilirsiniz.`,
      payload: tgPayload(req.user.id, points), provider_token: '', currency: 'XTR', prices: [{ label: `${ppText(points)} Para Puan`, amount: stars }],
    });
    res.json({ link, stars, points });
  } catch (e) {
    console.error('Telegram faturası açılamadı:', e.message);
    res.status(502).json({ error: 'Ödeme sayfası açılamadı, biraz sonra tekrar deneyin' });
  }
});

app.post('/api/telegram/parapuan', async (req, res) => {
  const c = await getTgStars();
  const a = Buffer.from(String(req.headers['x-telegram-bot-api-secret-token'] || ''));
  const b = Buffer.from(c ? c.secret : '');
  if (!c || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).end();
  const g = req.body || {};
  if (g.callback_query) return res.json(await handleAdApprovalCallback(g.callback_query));
  if (g.pre_checkout_query) {
    const q = g.pre_checkout_query;
    const qp = tgPayloadParse(q.invoice_payload);
    const ok = !!qp && q.currency === 'XTR' && q.total_amount === tgStarsFor(c, qp.points);
    return res.json({ method: 'answerPreCheckoutQuery', pre_checkout_query_id: q.id, ok, ...(ok ? {} : { error_message: 'Fiyat değişti, lütfen NewHal üzerinden yeniden deneyin. Ücret alınmadı.' }) });
  }
  const m = g.message;
  if (!m || !m.chat) return res.json({});
  const say = text => res.json({ method: 'sendMessage', chat_id: m.chat.id, text });
  if (m.successful_payment) {
    const sp = m.successful_payment;
    const p = tgPayloadParse(sp.invoice_payload);
    const chargeId = String(sp.telegram_payment_charge_id || '');
    if (!p || sp.currency !== 'XTR' || !chargeId) {
      console.error('Telegram ödemesi eşleşmedi:', sp.invoice_payload, sp.total_amount);
      return say('Ödemeniz alındı ama hesabınız bulunamadı. Lütfen NewHal destek ile iletişime geçin.');
    }
    const { error } = await db.supabase.from('newhal_points_ledger').insert({
      user_id: p.userId, amount: p.points, reason: 'telegram_stars',
      idempotency_key: `tg:${chargeId}`, created_by: `tg:${sp.total_amount}xtr`,
    });
    if (error && error.code !== '23505') {
      console.error('Telegram ile alınan Para Puan yüklenemedi:', error.message, chargeId);
      return say('Ödemeniz alındı ama puan yüklenemedi. Destek ile iletişime geçin, ödeme numaranız: ' + chargeId);
    }
    return say(`✅ ${ppText(p.points)} Para Puan NewHal hesabınıza yüklendi. newhal.com üzerinden kullanabilirsiniz.`);
  }
  if (typeof m.text === 'string' && m.text.startsWith('/start')) return say('Merhaba! Para Puan satın almak için newhal.com profilinizdeki "Satın al" düğmesini kullanın.');
  if (typeof m.text === 'string' && m.text.startsWith('/paysupport')) return say('Ödeme sorunları için NewHal yönetimiyle iletişime geçin: https://newhal.com');
  res.json({});
});

app.post('/api/points/play-purchase', requireAuth, async (req, res) => {
  if (req.user.role !== 'user') return res.status(403).json({ error: 'Kullanıcı girişi gerekli' });
  const productId = String(req.body.productId || '');
  const purchaseToken = String(req.body.purchaseToken || '');
  const points = PLAY_POINT_PRODUCTS[productId];
  if (!points || !/^[A-Za-z0-9._:-]{10,600}$/.test(purchaseToken)) return res.status(400).json({ error: 'Geçersiz satın alma' });
  let purchase;
  try {
    const token = await playAccessToken();
    const r = await fetch(playProductUrl(productId, purchaseToken), { headers: { Authorization: `Bearer ${token}` } });
    purchase = await r.json();
    if (!r.ok) return res.status(400).json({ error: 'Satın alma Google Play tarafından doğrulanamadı' });
  } catch (err) {
    console.error('Google Play doğrulaması yapılamadı:', err.message);
    return res.status(503).json({ error: 'Satın alma şu anda doğrulanamıyor, birazdan tekrar deneyin' });
  }
  if (Number(purchase.purchaseState) !== 0) return res.status(400).json({ error: 'Ödeme tamamlanmamış' });
  const { error } = await db.supabase.from('newhal_points_ledger').insert({
    user_id: req.user.id,
    amount: points,
    reason: 'play_purchase',
    idempotency_key: `play:${crypto.createHash('sha256').update(purchaseToken).digest('hex')}`,
    created_by: `play:${productId}`,
  });
  const already = error && error.code === '23505';
  if (error && !already) {
    console.error('Satın alınan Para Puan yüklenemedi:', error.message);
    return res.status(500).json({ error: 'Para Puan yüklenemedi, destekle iletişime geçin' });
  }
  // Tüketilebilir ürün: tekrar satın alınabilsin diye Google tarafında tüketilir
  if (Number(purchase.consumptionState) !== 1) {
    try {
      const token = await playAccessToken();
      await fetch(`${playProductUrl(productId, purchaseToken)}:consume`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    } catch (err) { console.error('Google Play tüketimi yapılamadı:', err.message); }
  }
  let balance = null;
  try { balance = await userPointsBalance(req.user.id); } catch {}
  res.json({ ok: true, points: already ? 0 : points, already_credited: already, balance });
});

app.post('/api/my-ads/:id/vitrin-application', requireAuth, async (req, res) => {
  if (req.user.role !== 'user') return res.status(403).json({ error: 'Kullanıcı girişi gerekli' });
  const ads = await db.getAds();
  const ad = ads.find(item => item.id === req.params.id && item.owner && Number(item.owner.id) === Number(req.user.id));
  if (!ad) return res.status(404).json({ error: 'İlan bulunamadı' });
  if (ad.active === false || ad.pending) return res.status(400).json({ error: 'Yayında olan bir ilan için başvuru yapabilirsiniz' });
  if (ad.featured) return res.status(400).json({ error: 'Bu ilan zaten vitrinde' });
  if (ad.featured_request_status === 'pending') return res.status(409).json({ error: 'Bu ilan için vitrin başvurusu zaten bekliyor' });
  let balance;
  try { balance = await userPointsBalance(req.user.id); } catch { return res.status(500).json({ error: 'Para Puan bakiyesi alınamadı' }); }
  if (balance < VITRIN_APPLICATION_POINTS) return res.status(400).json({ error: `Vitrin başvurusu için ${VITRIN_APPLICATION_POINTS.toLocaleString('tr-TR')} Para Puan gerekir` });
  const { error } = await db.supabase.from('newhal_points_ledger').insert({
    user_id: req.user.id, amount: VITRIN_APPLICATION_POINTS, reason: 'admin_credit',
    // Her başvuru ayrı sayılır: vitrin süresi bitince aynı ilan için tekrar başvurulabilir
    idempotency_key: `vitrin-request:${ad.id}:${(Number(ad.featured_request_count) || 0) + 1}`, created_by: 'economy:vitrin_purchase',
  });
  if (error && error.code !== '23505') return res.status(500).json({ error: 'Para Puan kullanılamadı' });
  if (error) return res.status(409).json({ error: 'Bu ilan için vitrin başvurusu zaten yapıldı' });
  ad.featured_request_status = 'pending'; ad.featured_requested_at = new Date().toISOString();
  ad.featured_request_count = (Number(ad.featured_request_count) || 0) + 1;
  if (!(await db.saveAds(ads))) return res.status(500).json({ error: 'Başvuru kaydedilemedi' });
  res.status(201).json({ message: 'Vitrin başvurunuz alındı', points_spent: VITRIN_APPLICATION_POINTS, balance: balance - VITRIN_APPLICATION_POINTS });
});

app.delete('/api/my-ads/:id', requireAuth, async (req, res) => {
  const ads = await db.getAds();
  const ad = ads.find(a => a.id === req.params.id && a.owner && a.owner.id === req.user.id);
  if (!ad) return res.status(404).json({ error: 'İlan bulunamadı' });
  if (!(await db.saveAds(ads.filter(a => a.id !== ad.id)))) return res.status(500).json({ error: 'Silinemedi' });
  await deleteAdFiles(ad);
  res.json({ message: 'İlan silindi' });
});

app.get('/api/admin/ads', requireAdmin, async (req, res) => {
  const ads = await getAdsWithFeaturedExpiry();
  res.json([...ads].sort((a, b) => b.created_at.localeCompare(a.created_at)));
});

app.get('/api/admin/ad-story-settings', requireAdmin, async (req, res) => {
  res.json(await getAdStorySettings());
});

app.put('/api/admin/ad-story-settings', requireAdmin, async (req, res) => {
  const { enabled, days, groupSize } = req.body || {};
  if (typeof enabled !== 'boolean' || !Number.isInteger(days) || days < 1 || days > 30
    || !Number.isInteger(groupSize) || groupSize < 1 || groupSize > 50) {
    return res.status(400).json({ error: 'Gösterim seçimi, 1-30 gün ve grup başına 1-50 ilan girin' });
  }
  const feedAutoSec = Math.min(60, Math.max(0, Math.round(Number(req.body.feedAutoSec ?? 7))));
  const settings = { enabled, days, groupSize, feedAutoSec: Number.isFinite(feedAutoSec) ? feedAutoSec : 7, fbVitrin: req.body.fbVitrin === true, fbVitrinAll: req.body.fbVitrinAll !== false,
    fbVitrinIds: Array.isArray(req.body.fbVitrinIds) ? req.body.fbVitrinIds.map(x => String(x).slice(0, 120)).slice(0, 100) : [] };
  if (!(await db.savePrivateJson('ad-story-settings.json', settings))) {
    return res.status(500).json({ error: 'Hikaye ayarları kaydedilemedi' });
  }
  adStorySettingsCache = settings;
  adStorySettingsCacheAt = Date.now();
  res.json(settings);
});

// Resim/video tarayıcıdan doğrudan depoya yüklenir; sunucu sadece tek kullanımlık adres verir
app.post('/api/admin/ads/upload-url', requireAdmin, async (req, res) => {
  const rule = AD_UPLOAD_RULES[req.body.kind];
  const ext = rule && rule.types[req.body.type];
  if (!ext) return res.status(400).json({ error: 'Bu dosya türü yüklenemez' });
  if (!(req.body.size > 0) || req.body.size > rule.maxBytes) {
    return res.status(400).json({ error: `Dosya en fazla ${rule.maxBytes / 1024 / 1024} MB olabilir` });
  }
  const result = await db.createAdUploadUrl(`ads/${Date.now()}-${crypto.randomUUID()}.${ext}`);
  if (!result) return res.status(500).json({ error: 'Yükleme başlatılamadı' });
  res.json(result);
});

// Facebook gönderisinden kopyalanan resim adresini indirip ilan deposuna kaydeder.
// Güvenlik: yalnızca Facebook'un resim sunucularından, en fazla 5 MB, sadece resim.
const FB_IMAGE_HOST = /(^|\.)(fbcdn\.net|fbsbx\.com)$/i;
async function importFbImage(href) {
  let url;
  try { url = new URL(String(href || '')); } catch { throw new Error('Resim adresi geçersiz'); }
  if (url.protocol !== 'https:' || !FB_IMAGE_HOST.test(url.hostname)) throw new Error('Sadece Facebook resimleri alınabilir');
  const r = await fetch(url.href, { signal: AbortSignal.timeout(15000), redirect: 'error' });
  if (!r.ok) throw new Error(`Resim alınamadı (${r.status})`);
  const type = String(r.headers.get('content-type') || '').split(';')[0].trim();
  const ext = AD_UPLOAD_RULES.image.types[type];
  if (!ext) throw new Error('Bu resim türü desteklenmiyor');
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length || buf.length > AD_UPLOAD_RULES.image.maxBytes) throw new Error('Resim çok büyük');
  const target = await db.createAdUploadUrl(`ads/${Date.now()}-${crypto.randomUUID()}.${ext}`);
  if (!target) throw new Error('Resim kaydedilemedi');
  const up = await fetch(target.uploadUrl, { method: 'PUT', headers: { 'Content-Type': type }, body: buf });
  if (!up.ok) throw new Error('Resim kaydedilemedi');
  return target.publicUrl;
}
app.post('/api/admin/ads/import-image', requireAdmin, async (req, res) => {
  try { res.json({ url: await importFbImage(req.body.url) }); }
  catch (err) { res.status(400).json({ error: err.message || 'Resim alınamadı' }); }
});

// ── Facebook linkinden ilan (Apify ile okunur) ─────────────────
// Apify anahtarı herkese kapalı depoda tutulur, tarayıcıya hiç gönderilmez.
// ── Claude API anahtarı (ilan ajanının yapay zeka elemesi) ─────
// Özel depoda saklanır; koda ve GitHub'a yazılmaz. Ortam değişkeni de kullanılabilir.
const ANTHROPIC_FILE = 'anthropic.json';
async function getAnthropicKey() {
  const saved = await db.getPrivateJson(ANTHROPIC_FILE);
  return (saved && saved.key) || process.env.ANTHROPIC_API_KEY || '';
}
app.get('/api/admin/anthropic', requireAdmin, async (req, res) => {
  const key = await getAnthropicKey();
  res.json({ saved: !!key, hint: key ? `${key.slice(0, 10)}…${key.slice(-4)}` : '' });
});
app.put('/api/admin/anthropic', requireAdmin, async (req, res) => {
  const key = String((req.body && req.body.key) || '').trim();
  if (!key) {
    if (!(await db.savePrivateJson(ANTHROPIC_FILE, {}))) return res.status(500).json({ error: 'Kaydedilemedi' });
    return res.json({ saved: !!process.env.ANTHROPIC_API_KEY });
  }
  if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(key)) return res.status(400).json({ error: 'Anahtar "sk-ant-" ile başlamalı' });
  const problem = await aiIlan.testApiKey(key);
  if (problem) return res.status(400).json({ error: problem });
  if (!(await db.savePrivateJson(ANTHROPIC_FILE, { key, saved_at: new Date().toISOString() }))) return res.status(500).json({ error: 'Kaydedilemedi' });
  res.json({ saved: true, hint: `${key.slice(0, 10)}…${key.slice(-4)}` });
});

const APIFY_FILE = 'apify.json';
async function getApifyToken() {
  const saved = await db.getPrivateJson(APIFY_FILE);
  return (saved && saved.token) || process.env.APIFY_TOKEN || process.env.APIFY_API_KEY || '';
}
app.get('/api/admin/apify', requireAdmin, async (req, res) => {
  const token = await getApifyToken();
  res.json({ configured: !!token, hint: token ? `…${token.slice(-4)}` : '' });
});
app.put('/api/admin/apify', requireAdmin, async (req, res) => {
  const token = String(req.body.token || '').trim();
  if (!/^apify_api_[A-Za-z0-9]{20,}$/.test(token)) return res.status(400).json({ error: 'Anahtar "apify_api_" ile başlamalı' });
  try {
    const r = await fetch(`https://api.apify.com/v2/users/me?token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return res.status(400).json({ error: 'Apify bu anahtarı kabul etmedi' });
  } catch { return res.status(502).json({ error: 'Apify şu an yanıt vermiyor, biraz sonra deneyin' }); }
  if (!(await db.savePrivateJson(APIFY_FILE, { token, saved_at: new Date().toISOString() }))) return res.status(500).json({ error: 'Kaydedilemedi' });
  res.json({ configured: true, hint: `…${token.slice(-4)}` });
});

// Apify sonucundan gönderi resimlerini toplar: profil resimleri ve küçük simgeler atlanır
function fbPostImages(item) {
  const found = [];
  const seen = new Set();
  const skipKeys = new Set(['user', 'profilePic', 'pageName', 'comments', 'topComments', 'author', 'collaborators', 'pageAdLibrary']);
  const walk = (v, depth) => {
    if (depth > 6 || v == null) return;
    if (typeof v === 'string') {
      if (!/^https:\/\/[^/]*fbcdn\.net\//.test(v)) return;
      if (/t39\.30808-1\/|\/rsrc\.php|emoji|ctp=s\d{2}x\d{2}|p\d{2}x\d{2}[^\d]/.test(v)) return;
      const id = (v.match(/\/(\d+_\d+_\d+_[a-z])\.(jpg|png|webp)/) || [])[1] || v.split('?')[0];
      if (seen.has(id)) return;
      seen.add(id);
      found.push(v);
      return;
    }
    if (Array.isArray(v)) { v.forEach(x => walk(x, depth + 1)); return; }
    if (typeof v === 'object') {
      // Önce büyük resim adresi: photo_image.uri, image.uri
      for (const k of ['photo_image', 'image', 'full_image']) if (v[k] && v[k].uri) walk(v[k].uri, depth + 1);
      for (const [k, x] of Object.entries(v)) if (!skipKeys.has(k)) walk(x, depth + 1);
    }
  };
  walk(item.media, 0);
  walk(item.attachments, 0);
  if (!found.length && item.sharedPost) { walk(item.sharedPost.media, 0); walk(item.sharedPost.attachments, 0); }
  return found;
}

// Facebook linkini tek bir gönderinin linkine çevirir; gönderi göstermiyorsa (ana sayfa, grup ana sayfası) null
function fbPostUrl(u) {
  const q = k => u.searchParams.get(k);
  const path = u.pathname.replace(/\/+$/, '/');
  const group = (path.match(/^\/groups\/([^/]+)\//) || [])[1];
  // Grup akışında seçili gönderi: /groups/G/?multi_permalinks=P  veya  ?view=permalink&id=P
  const gPost = q('multi_permalinks') || (q('view') === 'permalink' && q('id')) || q('story_fbid');
  if (group && gPost && /^\d+$/.test(String(gPost).split(',')[0])) {
    return `https://www.facebook.com/groups/${group}/posts/${String(gPost).split(',')[0]}/`;
  }
  if (/\/(posts|permalink|videos|reel|photos?)\/|\/share\/(p|v|r)\//i.test(path)
    || (/\/(permalink|story|photo)\.php$/i.test(path) && (q('story_fbid') || q('fbid')))
    || (/^\/watch/.test(path) && q('v'))
    || /(^|\.)fb\.watch$/i.test(u.hostname)) {
    const clean = new URL(`https://www.facebook.com${u.pathname}`);
    if (/(^|\.)fb\.watch$/i.test(u.hostname)) return u.href;
    ['story_fbid', 'id', 'fbid', 'set', 'v'].forEach(k => { if (q(k)) clean.searchParams.set(k, q(k)); });
    return clean.href;
  }
  return null;
}

// Facebook gönderi linkinden yazı ve resimleri okur (Apify). Hata durumunda { status, error } fırlatır.
async function fetchFbPostByLink(rawUrl) {
  const fail = (status, error) => { const e = new Error(error); e.status = status; throw e; };
  let link;
  try { link = new URL(String(rawUrl || '').trim()); } catch { fail(400, 'Facebook linki geçersiz'); }
  if (!/(^|\.)(facebook\.com|fb\.com|fb\.watch)$/i.test(link.hostname)) fail(400, 'Bu bir Facebook linki değil');
  const postUrl = fbPostUrl(link);
  if (!postUrl) fail(400, 'Bu link tek bir gönderiyi göstermiyor. Facebook\'ta gönderinin tarihine (ör. "3 sa") tıklayıp gönderiyi açın, sonra tekrar deneyin.');
  const token = await getApifyToken();
  if (!token) fail(400, 'Önce Apify anahtarını kaydedin');
  const isGroup = /\/groups\//i.test(postUrl);
  // Grup gönderileri de gönderi okuyucusuyla doğru gelir; grup okuyucusu grubun son gönderisini getiriyordu
  const actor = 'apify~facebook-posts-scraper';
  link = new URL(postUrl);
  let items;
  try {
    const r = await fetch(`https://api.apify.com/v2/acts/${actor}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&timeout=150`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ startUrls: [{ url: link.href }], resultsLimit: 1, viewOption: 'CHRONOLOGICAL' }),
      signal: AbortSignal.timeout(170000),
    });
    items = await r.json().catch(() => null);
    if (!r.ok) {
      const msg = items && items.error && items.error.message;
      console.error('Apify Facebook okuma hatası:', r.status, msg);
      fail(502, r.status === 402 ? 'Apify bakiyesi yetersiz' : 'Gönderi okunamadı, linki kontrol edin');
    }
  } catch (err) {
    if (err.status) throw err;
    console.error('Apify Facebook okuma hatası:', err.message);
    fail(504, 'Gönderi zamanında okunamadı, tekrar deneyin');
  }
  const item = Array.isArray(items) ? items.find(x => x && !x.error) : null;
  if (!item) fail(404, isGroup ? 'Gönderi okunamadı. Grup kapalıysa gönderi dışarıdan görülemez.' : 'Gönderi bulunamadı ya da herkese açık değil');
  const text = String(item.text || item.message || (item.sharedPost && item.sharedPost.text) || '').trim();
  const urls = fbPostImages(item).slice(0, 5);
  const images = [];
  let failed = 0;
  for (const u of urls) {
    try { images.push(await importFbImage(u)); } catch { failed++; }
  }
  return { text, images, failed, source: item.url || link.href, author: (item.user && item.user.name) || '' };
}


// Apify'sız ücretsiz okuma: Facebook, herkese açık gönderilerin önizleme bilgisini (og: etiketleri)
// bağlantı önizleyicilerine verir. Genelde yazı ve bir kapak fotoğrafı gelir; kapalı gruplarda gelmez.
function decodeHtml(t) {
  return String(t || '').replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
async function fetchFbPostPreview(rawUrl) {
  let link;
  try { link = new URL(String(rawUrl || '').trim()); } catch { throw new Error('Facebook linki geçersiz'); }
  if (!/(^|\.)(facebook\.com|fb\.com|fb\.watch)$/i.test(link.hostname)) throw new Error('Bu bir Facebook linki değil');
  const r = await fetch(link.href, {
    headers: { 'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'Accept-Language': 'tr-TR,tr;q=0.9' },
    signal: AbortSignal.timeout(20000),
  });
  const html = (await r.text()).slice(0, 2_000_000);
  const meta = name => {
    const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']*)["']`, 'i'))
      || html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${name}["']`, 'i'));
    return m ? decodeHtml(m[1]).trim() : '';
  };
  let text = meta('og:description') || meta('description');
  const title = meta('og:title');
  if (/log in|giriş yap|log into facebook/i.test(title + ' ' + text) && text.length < 120) text = '';
  const img = meta('og:image');
  const images = [];
  let failed = 0;
  if (img && !/static\.xx\.fbcdn|rsrc\.php/.test(img)) { try { images.push(await importFbImage(img)); } catch { failed++; } }
  if (!text && !images.length) throw new Error('gönderi herkese açık değil');
  return { text, images, failed, source: r.url || link.href };
}

app.post('/api/admin/ads/from-facebook', requireAdmin, async (req, res) => {
  try { res.json(await fetchFbPostByLink(req.body.url)); }
  catch (err) { res.status(err.status || 500).json({ error: err.status ? err.message : 'Gönderi okunamadı' }); }
});

// ── Android "NewHal Paylaş" uygulaması: telefonda Paylaş → NewHal ile gelen fotoğraf, yazı ve linkler
// onay bekleyen ilan olur. Kimlik doğrulama tarayıcı betiğiyle aynı gizli anahtarla (İlan Ajanı paneli).
// Fotoğraflar telefondan doğrudan depoya yüklenir (imzalı adres); sunucu trafiği harcanmaz.
app.post('/api/collector/upload-url', async (req, res) => {
  const s = await collectorAuth(req, res);
  if (!s) return;
  const rule = AD_UPLOAD_RULES.image;
  const ext = rule.types[req.body && req.body.type];
  if (!ext) return res.status(400).json({ error: 'Yalnızca JPEG, PNG ya da WEBP fotoğraf yüklenebilir' });
  if (!(req.body.size > 0) || req.body.size > rule.maxBytes) return res.status(400).json({ error: `Fotoğraf en fazla ${rule.maxBytes / 1024 / 1024} MB olabilir` });
  const result = await db.createAdUploadUrl(`ads/${Date.now()}-${crypto.randomUUID()}.${ext}`);
  if (!result) return res.status(500).json({ error: 'Yükleme başlatılamadı' });
  res.json(result);
});

app.post('/api/collector/ad', async (req, res) => {
  const s = await collectorAuth(req, res);
  if (!s) return;
  const b = req.body || {};
  const prefix = db.adMediaUrlPrefix();
  let images = (Array.isArray(b.images) ? b.images : []).filter(u => typeof u === 'string' && u.startsWith(prefix) && !u.includes('..')).slice(0, AD_MAX_IMAGES);
  let text = String(b.text || '').replace(/\r/g, '').trim().slice(0, AD_BODY_MAX);
  let link = '';
  try { const u = new URL(String(b.link || '').trim()); if (/^https?:$/.test(u.protocol)) link = u.href.slice(0, 500); } catch {}
  const isFb = /^https?:\/\/([^/]+\.)?(facebook\.com|fb\.com|fb\.watch)\//i.test(link);
  const notes = [];
  // Facebook linki tek başına geldiyse gönderinin fotoğrafları ve yazısı linkten okunur:
  // Apify kayıtlıysa tam okuma, değilse ücretsiz önizleme (yazı + kapak fotoğrafı)
  if (isFb && !images.length) {
    try {
      const post = (await getApifyToken()) ? await fetchFbPostByLink(link) : await fetchFbPostPreview(link);
      images = post.images.slice(0, AD_MAX_IMAGES);
      if (!text) text = String(post.text || '').trim();
      if (post.source) link = String(post.source).split('?')[0];
      if (post.failed) notes.push(`${post.failed} fotoğraf alınamadı`);
    } catch (err) {
      notes.push(`Facebook gönderisi okunamadı: ${err.message}`);
    }
  }
  if (!text && !images.length) {
    return res.status(400).json({ error: notes[0] || 'Gönderilecek yazı ya da fotoğraf yok' });
  }
  try {
    const result = await withFbBotLock(async () => {
      const ads = await db.getAds();
      if (link && ads.some(a => a.source && a.source.url && a.source.url.split('?')[0] === link.split('?')[0])) return { duplicate: true };
      const ad = cleanAd({ body: text || '📸 Paylaşılan ilan', images });
      if (!ad.title) ad.title = '📸 Paylaşılan ilan';
      const newAd = {
        id: crypto.randomUUID(), ...ad, featured: false, active: true, pending: true,
        created_at: new Date().toISOString(),
        source: { type: isFb ? 'facebook' : 'paylas', url: link, author: '', bot: true, via: 'android-paylas' },
      };
      if (!(await db.saveAds([newAd, ...ads]))) throw new Error('İlan kaydedilemedi');
      return { ad: newAd };
    });
    if (result.duplicate) return res.status(409).json({ error: 'Bu gönderi zaten NewHal\'de var' });
    s.lastShare = { at: new Date().toISOString(), title: String(result.ad.title || '').slice(0, 80) };
    saveFbBot().catch(() => {});
    notifyFbBotAd(result.ad, 'pending').catch(err => console.error('Paylaşım bildirimi gönderilemedi:', err.message));
    res.json({ ok: true, id: result.ad.id, title: result.ad.title, images: result.ad.images.length, notes });
  } catch (err) {
    console.error('Paylaşılan ilan kaydedilemedi:', err.message);
    res.status(500).json({ error: 'İlan kaydedilemedi, tekrar deneyin' });
  }
});

// ── Facebook ilan botu: yönetimden "Çalıştır" denince seçili Facebook sayfa/gruplarındaki
// sebze-meyve gönderilerini okur (Apify), daha önce eklenmeyenleri ilan olarak ekler.
const FBBOT_FILE = 'fb-bot.json';
const FBBOT_DEFAULT = {
  sources: ['https://www.facebook.com/groups/mersinhal'],
  keywords: ['sebze', 'meyve', 'domates', 'biber', 'salatalık', 'patlıcan', 'kabak', 'fasulye', 'limon', 'portakal', 'mandalina',
    'greyfurt', 'muz', 'çilek', 'karpuz', 'kavun', 'üzüm', 'elma', 'armut', 'nar', 'patates', 'soğan', 'lahana', 'marul',
    'maydanoz', 'roka', 'enginar', 'brokoli', 'karnabahar', 'havuç', 'ıspanak', 'kiraz', 'kayısı', 'şeftali', 'erik', 'avokado', 'hurma', 'ton', 'kasa'],
  catalog: [
    { name: 'Mersin Hal (grup)', url: 'https://www.facebook.com/groups/mersinhal', stars: 4 },
    { name: 'Mersin Hal Kompleksi Sebze Meyve', url: 'https://www.facebook.com/halkompleksi33/', stars: 4 },
    { name: 'Özerler Komisyon (Mersin)', url: 'https://www.facebook.com/Ozerler.Komisyon.Ltd.srt/', stars: 3 },
    { name: 'İstanbulluoğlu Sebze Meyve Komisyonu (Mersin)', url: 'https://www.facebook.com/IstanbulluogluOtomotiv/', stars: 2 },
    { name: 'Defne Sebze Meyve Komisyonculuğu (Antalya)', url: 'https://www.facebook.com/people/Defne-Sebze-Meyve-Komisyonculu%C4%9Fu/100063556180892/', stars: 2 },
    { name: 'Star Komisyon (Antalya)', url: 'https://www.facebook.com/p/Star-Komisyon-100064114081495/', stars: 2 },
  ],
  perSource: 15,
  maxAgeHours: 24,      // yalnız son X saatte paylaşılanlar (0 = sınır yok)
  publish: 'pending',   // 'pending' = onay bekler, 'live' = hemen yayınlanır
  photoPosts: true,     // yazısız ama resimli ve telefonlu gönderiler de alınır
  auto: false,          // ajan: belirlenen aralıkla kendiliğinden çalışır (Apify ücretli olduğu için varsayılan kapalı)
  intervalHours: 6,
  notifyEach: true,     // bulunan her ilan için ayrı Telegram mesajı
  aiFilter: true,       // anahtar kayıtlıysa adaylar yapay zekayla elenir
  aiModel: 'claude-opus-5-5',
};
const FBBOT_INTERVALS = [1, 2, 3, 4, 6, 8, 12, 24];
const FBBOT_NOTIFY_MAX = 10;   // bir çalışmada en fazla bu kadar ilan tek tek bildirilir
let fbBotState = null;   // { settings, seen: [], lastRun }
let fbBotRunning = false;
async function getFbBot() {
  if (!fbBotState) {
    const saved = (await db.getPrivateJson(FBBOT_FILE)) || {};
    fbBotState = { settings: { ...FBBOT_DEFAULT, ...(saved.settings || {}) }, seen: saved.seen || [], lastRun: saved.lastRun || null, history: saved.history || [], cronKey: saved.cronKey || '', collectorKey: saved.collectorKey || '', lastCollect: saved.lastCollect || null, lastShare: saved.lastShare || null };
    // Dış zamanlayıcının ve tarayıcı betiğinin gizli anahtarları (bir kez üretilir)
    let changed = false;
    if (!fbBotState.cronKey) { fbBotState.cronKey = crypto.randomBytes(18).toString('base64url'); changed = true; }
    if (!fbBotState.collectorKey) { fbBotState.collectorKey = 'nh_' + crypto.randomBytes(18).toString('base64url'); changed = true; }
    if (changed) await saveFbBot();
  }
  return fbBotState;
}
const fbBotCronUrl = s => `${SITE_URL}/api/cron/fb-bot?key=${encodeURIComponent(s.cronKey)}`;

// Sıradaki otomatik çalışma zamanı (otomatik kapalıysa null)
function fbBotNextRunAt(s) {
  if (!s.settings.auto) return null;
  const last = s.lastRun ? Date.parse(s.lastRun.at) : 0;
  return last ? last + s.settings.intervalHours * 3600000 : Date.now();
}
// 5 dk pay: zamanlayıcı birkaç dakika erken gelirse tur kaçmasın
const fbBotDue = s => s.settings.auto && Date.now() >= fbBotNextRunAt(s) - 5 * 60000;

// Botu başlatır; hata varsa metnini döndürür
async function startFbBot(trigger) {
  if (fbBotRunning) return 'Bot zaten çalışıyor';
  const s = await getFbBot();
  if (!s.settings.sources.length) return 'Önce en az bir Facebook sayfa ya da grup linki ekleyin';
  if (!(await getApifyToken())) return 'Önce Apify anahtarını kaydedin (İlanlar → Facebook kutusu)';
  fbBotRunning = true;
  withFbBotLock(() => runFbBot(trigger)).catch(err => {
    console.error('İlan botu hatası:', err.message);
    sendTelegram(`❌ <b>İlan botu hata verdi</b>\n${tgEsc(err.message)}`).catch(() => {});
  }).finally(() => { fbBotRunning = false; });
  return null;
}

// Sunucu uyanıkken 10 dakikada bir sıra gelip gelmediğine bakılır.
// Render'ın ücretsiz planında site uyuyabildiği için dış zamanlayıcı da /api/cron/fb-bot'u çağırabilir.
setInterval(async () => {
  try { const s = await getFbBot(); if (fbBotDue(s)) await startFbBot('otomatik'); }
  catch (err) { console.error('İlan botu zamanlayıcı hatası:', err.message); }
}, 10 * 60000).unref();

app.get('/api/cron/fb-bot', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const s = await getFbBot();
  const key = String(req.query.key || '');
  const given = Buffer.from(key), expected = Buffer.from(s.cronKey);
  const ok = given.length === expected.length && crypto.timingSafeEqual(given, expected);
  if (!ok) return res.status(403).json({ error: 'Geçersiz anahtar' });
  if (!s.settings.auto) return res.json({ ok: true, started: false, reason: 'Otomatik çalışma kapalı' });
  if (fbBotRunning) return res.json({ ok: true, started: false, reason: 'Bot zaten çalışıyor' });
  if (!fbBotDue(s)) return res.json({ ok: true, started: false, reason: 'Henüz sırası gelmedi', nextRunAt: new Date(fbBotNextRunAt(s)).toISOString() });
  const error = await startFbBot('otomatik');
  res.json({ ok: !error, started: !error, ...(error ? { reason: error } : {}) });
});
const saveFbBot = () => db.savePrivateJson(FBBOT_FILE, fbBotState);

app.get('/api/admin/fb-bot', requireAdmin, async (req, res) => {
  const s = await getFbBot();
  const next = fbBotNextRunAt(s);
  res.json({ settings: s.settings, lastRun: s.lastRun, history: s.history || [], running: fbBotRunning, apify: !!(await getApifyToken()),
    cronUrl: fbBotCronUrl(s), nextRunAt: next ? new Date(next).toISOString() : null,
    collectorKey: s.collectorKey, lastCollect: s.lastCollect || null, lastShare: s.lastShare || null, shareApkUrl: `${SITE_URL}/indir/NewHal-Paylas.apk`, scriptUrl: `${SITE_URL}/newhal-facebook.user.js`,
    ai: !!(await getAnthropicKey()), aiModels: Object.fromEntries(Object.entries(aiIlan.AI_MODELS).map(([k, v]) => [k, v.label])), telegram: !!(await getTelegramConfig().catch(() => null))?.bot_token });
});
app.put('/api/admin/fb-bot', requireAdmin, async (req, res) => {
  const s = await getFbBot();
  const b = req.body || {};
  const sources = (Array.isArray(b.sources) ? b.sources : String(b.sources || '').split(/\n+/))
    .map(x => String(x).trim()).filter(x => /^https:\/\/([^/]+\.)?facebook\.com\//i.test(x)).slice(0, 15);
  const keywords = (Array.isArray(b.keywords) ? b.keywords : String(b.keywords || '').split(/[,\n]+/))
    .map(x => trLower(x).trim()).filter(x => x.length >= 2).slice(0, 120);
  s.settings = {
    sources, keywords,
    perSource: Math.min(50, Math.max(1, Math.round(Number(b.perSource) || FBBOT_DEFAULT.perSource))),
    publish: b.publish === 'live' ? 'live' : 'pending',
    photoPosts: b.photoPosts !== false,
    catalog: (Array.isArray(b.catalog) ? b.catalog : s.settings.catalog || []).map(c => ({
      name: String(c && c.name || '').trim().slice(0, 80),
      url: String(c && c.url || '').trim(),
      stars: Math.min(5, Math.max(0, Math.round(Number(c && c.stars) || 0))),
    })).filter(c => /^https:\/\/([^/]+\.)?facebook\.com\//i.test(c.url)).slice(0, 60),
    maxAgeHours: Math.min(720, Math.max(0, Math.round(Number(b.maxAgeHours) || 0))),
    auto: b.auto === true,
    intervalHours: FBBOT_INTERVALS.includes(Number(b.intervalHours)) ? Number(b.intervalHours) : FBBOT_DEFAULT.intervalHours,
    notifyEach: b.notifyEach !== false,
    aiFilter: b.aiFilter !== false,
    aiModel: aiIlan.AI_MODELS[b.aiModel] ? b.aiModel : aiIlan.AI_DEFAULT_MODEL,
  };
  if (!(await saveFbBot())) return res.status(500).json({ error: 'Kaydedilemedi' });
  res.json({ settings: s.settings });
});
app.post('/api/admin/fb-bot/run', requireAdmin, async (req, res) => {
  const error = await startFbBot('elle');
  if (error) return res.status(fbBotRunning ? 409 : 400).json({ error });
  res.status(202).json({ started: true });
});
app.post('/api/admin/fb-bot/collector-key', requireAdmin, async (req, res) => {
  const s = await getFbBot();
  s.collectorKey = 'nh_' + crypto.randomBytes(18).toString('base64url');
  if (!(await saveFbBot())) return res.status(500).json({ error: 'Kaydedilemedi' });
  res.json({ collectorKey: s.collectorKey });
});
// Gizli adres sızdıysa yenisi üretilir (eski adres çalışmaz olur)
app.post('/api/admin/fb-bot/cron-key', requireAdmin, async (req, res) => {
  const s = await getFbBot();
  s.cronKey = crypto.randomBytes(18).toString('base64url');
  if (!(await saveFbBot())) return res.status(500).json({ error: 'Kaydedilemedi' });
  res.json({ cronUrl: fbBotCronUrl(s) });
});

// Apify hata yanıtını yöneticinin anlayacağı Türkçe açıklamaya çevirir
function fbSourceProblem(status, body) {
  const e = (body && body.error) || {};
  const type = String(e.type || '');
  const msg = String(e.message || '').slice(0, 160);
  let why;
  if (status === 401) why = 'Apify anahtarı geçersiz ya da silinmiş. İlanlar → Facebook kutusundan yeni anahtar kaydedin';
  else if (status === 402 || /not-enough-usage|insufficient|limit-exceeded|usage/i.test(type)) why = 'Apify kredisi bitti ya da aylık sınır doldu. Apify hesabınızdan bakiye ekleyin';
  else if (/not-rented|rent|paid-actor|subscription/i.test(type + ' ' + msg)) why = 'Bu Apify aracı için kiralama/abonelik gerekiyor. Apify Store\'da aracı açıp "Try for free" ya da kiralama adımını tamamlayın';
  else if (status === 403) why = 'Apify bu işleme izin vermedi';
  else if (status === 404) why = 'Apify aracı bulunamadı';
  else if (status === 408 || /timeout/i.test(type)) why = 'süre doldu (5 dk). Kaynak başına gönderi sayısını azaltın';
  else if (status === 429) why = 'Apify çok sık çağrıldı; bir süre sonra kendiliğinden düzelir';
  else if (status === 400) why = 'Apify linki kabul etmedi; linkin doğru ve herkese açık bir Facebook grup/sayfa linki olduğundan emin olun';
  else if (status >= 500) why = 'Apify tarafında geçici bir hata';
  else why = 'okunamadı';
  return `${why} (${status}${type ? ` · ${type}` : ''}${msg && !why.includes(msg) ? ` · ${msg}` : ''})`;
}

function fbBotCleanText(text) {
  return String(text || '').replace(/\r/g, '')
    .split('\n').map(l => l.replace(/\s+/g, ' ').trim())
    .filter(l => l && !/^(… )?(daha fazla gör|see more|beğen|yorum yap|paylaş)$/i.test(l))
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// İlan ajanının ortak adımları: Apify turu da, tarayıcı betiği de buradan geçer.
// Aynı anda tek iş çalışır (görülen gönderi listesi ve ilanlar birbirini ezmesin).
let fbBotQueue = Promise.resolve();
function withFbBotLock(fn) {
  const p = fbBotQueue.then(fn, fn);
  fbBotQueue = p.catch(() => {});
  return p;
}

const fbPostKey = (url, text) => url || `txt:${crypto.createHash('sha1').update(String(text || '')).digest('hex').slice(0, 20)}`;

// Bir gönderiyi kurallardan geçirir; aday değilse null döner (sayaçlar run üzerinde tutulur)
function fbBotCandidate(post, ctx) {
  const { s, run, seen, known, minTime } = ctx;
  const { keywords, photoPosts } = s.settings;
  run.read++;
  // Gönderi linki sorgu kısmıyla düzgünleştirilir (permalink.php?story_fbid=.. gibi linkler kırpılınca hepsi aynı görünüyordu)
  let url = '';
  try { url = fbPostUrl(new URL(String(post.url || ''))) || ''; } catch {}
  let text = fbBotCleanText(post.text || '');
  const key = post.key || fbPostKey(url, text);
  // Elle gönderimde yalnız gerçekten ilanı olan gönderi "zaten var" sayılır
  if (!key || (!post.force && seen.has(key)) || (url && known.has(url))) { run.skipped++; run.duplicates = (run.duplicates || 0) + 1; return null; }
  if (minTime && post.time && post.time < minTime) { run.skipped++; run.old = (run.old || 0) + 1; return null; }
  seen.add(key);
  const photos = post.photos || [];
  if (post.force) {   // yönetici gönderiyi kendisi seçti: kelime ve yapay zeka elemesi yok
    run.matched++;
    return { text, photos, keywordHit: true, forced: true, url, video: post.video || '', author: post.author || '' };
  }
  const low = trLower(text);
  const hasPhone = (text.replace(/\D/g, '').match(/0?5\d{9}/) || []).length > 0;
  const keywordHit = text.length >= 15 && keywords.some(k => low.includes(k));
  // Grupta çoğu ilan sadece fotoğraf + telefon: ayar açıksa bunlar da alınır
  const photoHit = photoPosts && photos.length > 0 && hasPhone;
  if (!keywordHit && !photoHit) { run.skipped++; return null; }
  if (!keywordHit) {
    const who = post.author || '';
    text = `📸 Hal ilanı${who ? ` · ${who}` : ''}
${text}`;
  }
  run.matched++;
  return { text, photos, keywordHit, url, video: post.video || '', author: post.author || '' };
}

async function fbBotContext(s) {
  const maxAgeHours = s.settings.maxAgeHours ?? FBBOT_DEFAULT.maxAgeHours;
  const ads = await db.getAds();
  return {
    s, seen: new Set(s.seen),
    known: new Set(ads.map(a => a.source && a.source.url).filter(Boolean)),
    minTime: maxAgeHours > 0 ? Date.now() - maxAgeHours * 3600000 : 0,
  };
}

// Adaylar: yapay zeka elemesi → fotoğraflar → ilan kaydı → bildirimler
async function fbBotFinish(ctx, candidates, { notifySummary }) {
  const { s, run, seen } = ctx;
  const log = run.log;
  const publish = s.settings.publish;
  const newAds = [];

  // Yapay zeka elemesi: yazısı olan adaylar tek istekte değerlendirilir.
  // Yalnızca fotoğraf + telefon olan gönderilerde değerlendirilecek yazı olmadığı için eleme yapılmaz.
  const aiKey = s.settings.aiFilter !== false && candidates.some(c => c.keywordHit && !c.forced) ? await getAnthropicKey() : '';
  if (aiKey) {
    const textual = candidates.map((c, i) => ({ c, i })).filter(x => x.c.keywordHit && !x.c.forced);
    try {
      const { results, costUsd, model } = await aiIlan.classifyPosts({
        apiKey: aiKey, model: s.settings.aiModel,
        posts: textual.map(x => ({ text: x.c.text, hasPhoto: x.c.photos.length > 0 })),
      });
      let rejected = 0;
      const samples = [];
      textual.forEach((x, k) => {
        const info = results.get(k);
        if (!info) return;                       // sonuç gelmediyse aday korunur (temkinli taraf)
        x.c.ai = info;
        if (info.is_listing) return;
        x.c.rejected = true;
        rejected++;
        if (samples.length < 5) samples.push(`🚫 Elendi: "${x.c.text.replace(/\s+/g, ' ').slice(0, 60)}…" (${aiIlan.KIND_LABELS[info.kind] || info.kind}: ${info.reason})`);
      });
      run.ai = { checked: textual.length, rejected, costUsd: Math.round(costUsd * 10000) / 10000, model };
      log.push(`🤖 Yapay zeka ${textual.length} adayı inceledi, ${rejected} tanesini eledi · yaklaşık $${costUsd.toFixed(4)}`);
      log.push(...samples);
    } catch (err) {
      run.ai = { error: err.message };
      log.push(`⚠️ Yapay zeka kontrolü yapılamadı, anahtar kelime eşleşmesi kullanıldı: ${err.message}`);
    }
  }

  // Elenmeyen adaylar ilan olur; fotoğraflar yalnızca bunlar için indirilir
  for (const c of candidates) {
    if (c.rejected) { run.skipped++; continue; }
    const images = [];
    for (const u of c.photos.slice(0, 5)) {
      try { images.push(await importFbImage(u)); } catch {}
    }
    if (!c.keywordHit && !images.length) { run.skipped++; continue; }
    const ad = cleanAd({ body: c.text, images });
    if (!ad.title) { run.skipped++; continue; }
    if (!c.video && /\/(videos|reel|watch)\b|\/share\/(v|r)\/|[?&]v=\d/i.test(c.url || '')) c.video = c.url;
    // Gönderide video varsa bağlantısı ilan yazısında görünür
    if (c.video && !ad.video) ad.video = { type: 'facebook', url: c.video };
    if (c.video && !String(ad.body || '').includes(c.video)) ad.body = `${ad.body ? ad.body + '\n\n' : ''}🎬 Video: ${c.video}`;
    newAds.push({
      id: crypto.randomUUID(), ...ad, featured: false, active: true,
      ...(publish === 'pending' || c.forced ? { pending: true } : {}),
      created_at: new Date().toISOString(),
      source: {
        type: 'facebook', url: c.url, author: c.author, bot: true, via: run.trigger === 'betik' || run.trigger === 'betik-elle' ? 'tarayici' : 'apify',
        ...(c.ai ? { ai: { kind: c.ai.kind, product: c.ai.product, quantity: c.ai.quantity, price: c.ai.price, location: c.ai.location } } : {}),
      },
    });
  }
  if (newAds.length) {
    const fresh = await db.getAds();
    if (!(await db.saveAds([...newAds, ...fresh]))) {
      log.push('❌ İlanlar kaydedilemedi');
      run.status = 'error';
    } else {
      newAds.filter(ad => !ad.pending).forEach(ad => { void notifyAdAlerts(ad); });
    }
  }
  run.added = newAds.length;
  if (run.status === 'running') run.status = 'done';
  run.finishedAt = new Date().toISOString();
  s.seen = [...seen].slice(-3000);
  // Betikten gelen boş turlar geçmişi doldurmasın
  if (!run.trigger.startsWith('betik') || run.matched) s.history = [run, ...(s.history || [])].slice(0, 50);
  await saveFbBot();
  // Bulunan her ilan için ayrı mesaj (fotoğraflı), en fazla FBBOT_NOTIFY_MAX tane
  const saved = run.status !== 'error';
  if (saved && s.settings.notifyEach !== false) {
    for (const ad of newAds.slice(0, FBBOT_NOTIFY_MAX)) await notifyFbBotAd(ad, ad.pending ? 'pending' : 'live').catch(err => console.error('İlan bildirimi gönderilemedi:', err.message));
  }
  const errors = log.filter(l => l.startsWith('❌')).length;
  if (notifySummary(run, errors)) {
    const label = { otomatik: '⏰ otomatik', elle: '👆 elle', betik: '🧭 tarayıcı', 'betik-elle': '🧭 tarayıcı' }[run.trigger] || run.trigger;
    const extra = s.settings.notifyEach !== false && run.added > FBBOT_NOTIFY_MAX ? `\n➕ ${run.added - FBBOT_NOTIFY_MAX} ilan daha var, yönetim panelinden bakın.` : '';
    sendTelegram(`🤖 <b>İlan botu bitti</b> · ${label}\n📖 ${run.read} gönderi okundu · ✅ ${run.added} ilan eklendi${publish === 'pending' && run.added ? ' (onay bekliyor)' : ''}${run.ai && run.ai.checked ? `\n🤖 Yapay zeka ${run.ai.rejected} gönderiyi eledi (~$${run.ai.costUsd})` : ''}${run.ai && run.ai.error ? '\n⚠️ Yapay zeka kontrolü yapılamadı' : ''}${errors ? `\n⚠️ ${errors} kaynak okunamadı:\n${log.filter(l => l.startsWith('❌')).slice(0, 3).map(l => tgEsc(l)).join('\n')}` : ''}${extra}`).catch(() => {});
  }
  return newAds;
}

async function runFbBot(trigger = 'elle') {
  const s = await getFbBot();
  const { sources, perSource } = s.settings;
  const ctx = await fbBotContext(s);
  const token = await getApifyToken();
  const log = [];
  const run = { at: new Date().toISOString(), status: 'running', trigger, read: 0, matched: 0, added: 0, skipped: 0, log };
  ctx.run = run;
  s.lastRun = run;
  const candidates = [];
  for (const source of sources) {
    const isGroup = /\/groups\//i.test(source);
    const actor = isGroup ? 'apify~facebook-groups-scraper' : 'apify~facebook-posts-scraper';
    let items = [];
    try {
      const r = await fetch(`https://api.apify.com/v2/acts/${actor}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&timeout=280`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startUrls: [{ url: source }], resultsLimit: perSource, viewOption: 'CHRONOLOGICAL',
          ...(ctx.minTime ? { onlyPostsNewerThan: new Date(ctx.minTime - 86400000).toISOString().slice(0, 10) } : {}) }),
        signal: AbortSignal.timeout(300000),
      });
      const body = await r.json().catch(() => null);
      if (!r.ok || !Array.isArray(body)) { log.push(`❌ ${source}: ${fbSourceProblem(r.status, body)}`); continue; }
      items = body;
      // Apify bazen 200 döner ama gönderi yerine hata kaydı verir (kapalı grup, giriş isteyen sayfa vb.)
      const failed = items.filter(it => it && it.error);
      if (items.length && failed.length === items.length) {
        const why = String(failed[0].errorDescription || failed[0].error || '').slice(0, 160);
        log.push(`❌ ${source}: hiç gönderi alınamadı${isGroup ? ' — grup kapalı (gizli) olabilir; yalnızca herkese açık gruplar okunabilir' : ' — sayfa herkese açık olmayabilir'}${why ? ` (Apify: ${why})` : ''}`);
        continue;
      }
      if (!items.length) log.push(`⚠️ ${source}: 0 gönderi döndü — ${isGroup ? 'grup kapalı olabilir ya da' : 'sayfa herkese açık olmayabilir ya da'} seçilen süre içinde gönderi yok`);
    } catch (err) {
      log.push(`❌ ${source}: ${err && err.name === 'TimeoutError' ? 'süre doldu (5 dk). Kaynak başına gönderi sayısını azaltın' : `bağlantı hatası: ${err.message}`}`);
      continue;
    }
    let srcCandidates = 0;
    for (const item of items) {
      if (!item || item.error) continue;
      const url = String(item.url || item.facebookUrl || '').split('?')[0];
      const postTime = Date.parse(item.time || item.timestamp || item.date || '') || (Number(item.timestamp) > 1e9 ? Number(item.timestamp) * 1000 : 0);
      const c = fbBotCandidate({
        key: item.postId || url, url, text: item.text || item.message || '', photos: fbPostImages(item),
        author: (item.user && item.user.name) || '', time: postTime,
      }, ctx);
      if (c) { candidates.push(c); srcCandidates++; }
    }
    log.push(`✅ ${source}: ${items.length} gönderi okundu, ${srcCandidates} aday`);
  }
  // Özet: elle çalıştırmada her zaman; otomatikte yalnızca ilan bulunduysa ya da hata varsa (boş turlar rahatsız etmesin)
  await fbBotFinish(ctx, candidates, { notifySummary: (r, errors) => trigger !== 'otomatik' || r.added || errors });
}

// ── Tarayıcı betiği (Apify'sız): Facebook'ta gezerken ekrandaki gönderiler buraya gelir ──
// Betik, yöneticinin kendi tarayıcısında çalışır; gizli bir anahtarla kimlik doğrular.
const COLLECTOR_MAX_POSTS = 30;
const FB_CDN_URL = /^https:\/\/[^/]*(fbcdn\.net|fbsbx\.com)\//i;
const FB_URL = /^https:\/\/([^/]+\.)?facebook\.com\//i;

async function collectorAuth(req, res) {
  const s = await getFbBot();
  const given = Buffer.from(String(req.get('x-newhal-key') || ''));
  const expected = Buffer.from(s.collectorKey || '');
  if (!expected.length || given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    res.status(403).json({ error: 'NewHal anahtarı geçersiz. Yönetim panelinden betik anahtarını kopyalayın.' });
    return null;
  }
  return s;
}

// Betiğin süzgeç ayarları: yalnızca uyan gönderiler sunucuya gönderilir
app.get('/api/collector/config', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const s = await collectorAuth(req, res);
  if (!s) return;
  res.json({ keywords: s.settings.keywords, photoPosts: s.settings.photoPosts !== false, sources: s.settings.sources });
});

app.post('/api/collector/posts', express.json({ limit: '300kb' }), async (req, res) => {
  const s = await collectorAuth(req, res);
  if (!s) return;
  const b = req.body || {};
  const manual = b.mode === 'manual';
  const posts = (Array.isArray(b.posts) ? b.posts : []).slice(0, manual ? 1 : COLLECTOR_MAX_POSTS).map(p => ({
    url: FB_URL.test(String(p && p.url || '')) ? String(p.url).slice(0, 500) : '',
    video: FB_URL.test(String(p && p.video || '')) ? String(p.video).slice(0, 500) : '',
    text: String(p && p.text || '').slice(0, 5000),
    author: String(p && p.author || '').slice(0, 120),
    photos: (Array.isArray(p && p.images) ? p.images : []).filter(u => typeof u === 'string' && FB_CDN_URL.test(u)).slice(0, 6),
    force: manual,
  })).filter(p => p.text.trim() || p.photos.length);
  if (!posts.length) return res.status(400).json({ error: 'Gönderide okunacak yazı ya da fotoğraf bulunamadı' });
  try {
    const result = await withFbBotLock(async () => {
      const ctx = await fbBotContext(s);
      const run = { at: new Date().toISOString(), status: 'running', trigger: manual ? 'betik-elle' : 'betik', read: 0, matched: 0, added: 0, skipped: 0, log: [] };
      ctx.run = run;
      if (manual) ctx.minTime = 0;    // elle gönderilen eski gönderi de alınır
      const candidates = posts.map(p => fbBotCandidate(p, ctx)).filter(Boolean);
      run.log.push(`🧭 Tarayıcıdan ${posts.length} gönderi geldi${b.pageUrl && FB_URL.test(String(b.pageUrl)) ? ` (${String(b.pageUrl).split('?')[0].slice(0, 120)})` : ''}, ${candidates.length} aday`);
      const ads = await fbBotFinish(ctx, candidates, { notifySummary: () => false });
      s.lastCollect = { at: run.at, read: run.read, added: run.added };
      await saveFbBot();
      return { run, ads };
    });
    const { run, ads } = result;
    res.json({
      added: run.added, duplicates: run.duplicates || 0, rejected: run.ai && run.ai.rejected || 0,
      ads: ads.map(a => ({ id: a.id, title: a.title })),
      message: manual
        ? (run.added ? '✅ NewHal\'e eklendi (onay bekliyor)' : (run.duplicates ? 'Bu gönderi zaten eklenmiş' : 'Gönderi eklenemedi'))
        : `${run.added} ilan eklendi`,
    });
  } catch (err) {
    console.error('Tarayıcı betiği gönderisi işlenemedi:', err.message);
    res.status(500).json({ error: 'Gönderi işlenemedi' });
  }
});

// ── Kullanıcı ilanı → Telegram'dan onay / ret ──────────────────
// Bildirim botu (telegram.json) ilanı düğmelerle yollar. Düğmeye basılınca Telegram
// bu sunucuya haber verir; yalnız bildirimlerin gittiği sohbetten gelen basışlar kabul edilir.
const TG_ADMIN_HOOK_FILE = 'telegram-ilan-onay.json';
let tgAdminHookReady = false;
async function ensureAdApprovalWebhook() {
  if (tgAdminHookReady) return;
  const cfg = await getTelegramConfig();
  if (!cfg || !cfg.bot_token) return;
  const site = (process.env.SITE_URL || 'https://newhal.com').replace(/\/$/, '');
  const stars = await getTgStars().catch(() => null);
  if (stars && stars.token === cfg.bot_token) {
    // Aynı bot ödeme için de kullanılıyorsa onun adresi korunur, sadece düğme basışları da istenir
    await tgStarsCall(cfg.bot_token, 'setWebhook', { url: `${site}/api/telegram/parapuan`, secret_token: stars.secret, allowed_updates: ['message', 'pre_checkout_query', 'callback_query'] });
  } else {
    let hook = await db.getPrivateJson(TG_ADMIN_HOOK_FILE);
    if (!hook || !hook.secret) {
      hook = { secret: crypto.randomBytes(24).toString('hex') };
      await db.savePrivateJson(TG_ADMIN_HOOK_FILE, hook);
    }
    await tgStarsCall(cfg.bot_token, 'setWebhook', { url: `${site}/api/telegram/ilan-onay`, secret_token: hook.secret, allowed_updates: ['callback_query'] });
  }
  tgAdminHookReady = true;
}

function userAdApprovalHtml(ad, state) {
  const body = String(ad.body || '').replace(/\s+\n/g, '\n').trim();
  const excerpt = body.length > 600 ? body.slice(0, 600) + '…' : body;
  const head = state === 'approved' ? '✅ <b>İlan onaylandı, yayında</b>'
    : state === 'rejected' ? '🗑 <b>İlan reddedildi ve silindi</b>'
    : '📝 <b>Yeni kullanıcı ilanı · onay bekliyor</b>';
  return [
    head, '',
    `<b>${tgEsc(ad.title || 'İlan')}</b>`,
    excerpt && excerpt !== ad.title ? tgEsc(excerpt) : null,
    '',
    ad.owner && ad.owner.name ? `👤 ${tgEsc(ad.owner.name)}` : null,
    ad.featured ? '⭐ Vitrin satın alındı' : null,
    state === 'approved' ? `👀 <a href="${tgEsc(`${SITE_URL}/?ilan=${ad.id}`)}">Sitede gör</a>` : null,
  ].filter(l => l !== null).join('\n').replace(/\n{3,}/g, '\n\n').slice(0, 1000);
}

async function notifyUserAdPending(ad) {
  const cfg = await getTelegramConfig();
  if (!cfg || !cfg.bot_token || !cfg.chat_id) return;
  try { await ensureAdApprovalWebhook(); } catch (err) { console.error('Telegram onay düğmeleri bağlanamadı:', err.message); }
  const reply_markup = { inline_keyboard: [[
    { text: '✅ Onayla', callback_data: `ad:ok:${ad.id}` },
    { text: '🗑 Reddet', callback_data: `ad:no:${ad.id}` },
  ]] };
  const html = userAdApprovalHtml(ad, 'pending');
  const photo = (ad.images || []).find(u => /^https:\/\//.test(u));
  if (photo) {
    try { await tgStarsCall(cfg.bot_token, 'sendPhoto', { chat_id: cfg.chat_id, photo, caption: html, parse_mode: 'HTML', reply_markup }); return; } catch {}
  }
  await tgStarsCall(cfg.bot_token, 'sendMessage', { chat_id: cfg.chat_id, text: html, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup });
}

// Telegram'a dönülecek cevap (webhook cevabı olarak gönderilir)
async function handleAdApprovalCallback(cq) {
  const cfg = await getTelegramConfig();
  const answer = text => ({ method: 'answerCallbackQuery', callback_query_id: cq.id, text });
  const m = /^ad:(ok|no):([0-9a-f-]{36})$/i.exec(String(cq.data || ''));
  if (!m) return answer('');
  const chatId = cq.message && cq.message.chat && String(cq.message.chat.id);
  if (!cfg || !cfg.chat_id || chatId !== String(cfg.chat_id)) return answer('Bu işlem için yetkiniz yok');
  const ads = await db.getAds();
  const ad = ads.find(a => a.id === m[2]);
  const edit = async state => {
    const msg = cq.message;
    const html = ad ? userAdApprovalHtml(ad, state) : (state === 'rejected' ? '🗑 <b>İlan reddedildi</b>' : '✅ <b>İlan onaylandı</b>');
    const method = msg.photo ? 'editMessageCaption' : 'editMessageText';
    const field = msg.photo ? { caption: html } : { text: html, disable_web_page_preview: true };
    await tgStarsCall(cfg.bot_token, method, { chat_id: msg.chat.id, message_id: msg.message_id, parse_mode: 'HTML', reply_markup: { inline_keyboard: [] }, ...field }).catch(() => {});
  };
  if (!ad) { await edit('rejected'); return answer('İlan artık yok (silinmiş olabilir)'); }
  if (!ad.pending) { await edit(ad.active === false ? 'rejected' : 'approved'); return answer('Bu ilan zaten sonuçlanmış'); }
  if (m[1] === 'ok') {
    ad.active = true; delete ad.pending;
    if (!(await db.saveAds(ads))) return answer('Kaydedilemedi, tekrar deneyin');
    void notifyAdAlerts(ad);
    await edit('approved');
    return answer('İlan yayına alındı');
  }
  if (!(await db.saveAds(ads.filter(a => a.id !== ad.id)))) return answer('Silinemedi, tekrar deneyin');
  await deleteAdFiles(ad).catch(() => {});
  await edit('rejected');
  return answer('İlan reddedildi');
}

app.post('/api/telegram/ilan-onay', async (req, res) => {
  const hook = await db.getPrivateJson(TG_ADMIN_HOOK_FILE);
  const a = Buffer.from(String(req.headers['x-telegram-bot-api-secret-token'] || ''));
  const b = Buffer.from(hook && hook.secret ? hook.secret : '');
  if (!b.length || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).end();
  const g = req.body || {};
  if (!g.callback_query) return res.json({});
  try { res.json(await handleAdApprovalCallback(g.callback_query)); }
  catch (err) { console.error('Telegram ilan onayı işlenemedi:', err.message); res.json({}); }
});

// Telegram: tek ilan bildirimi (fotoğraf varsa fotoğraflı)
async function notifyFbBotAd(ad, publish) {
  const body = String(ad.body || '').replace(/\s+\n/g, '\n').trim();
  const excerpt = body.length > 600 ? body.slice(0, 600) + '…' : body;
  const lines = [
    `🆕 <b>Facebook'ta yeni ilan bulundu</b>${publish === 'pending' ? ' · onay bekliyor' : ' · yayında'}`,
    '',
    `<b>${tgEsc(ad.title || 'İlan')}</b>`,
    excerpt && excerpt !== ad.title ? tgEsc(excerpt) : null,
    '',
    ad.source && ad.source.ai && aiIlan.describeAi(ad.source.ai) ? `🤖 ${tgEsc(aiIlan.describeAi(ad.source.ai))}` : null,
    ad.source && ad.source.author ? `👤 ${tgEsc(ad.source.author)}` : null,
    ad.source && ad.source.url ? `🔗 <a href="${tgEsc(ad.source.url)}">Facebook'taki gönderi</a>` : null,
    publish === 'pending'
      ? `✅ <a href="${tgEsc(`${SITE_URL}/admin?bolum=ads`)}">Yönetim panelinde onayla</a>`
      : `👀 <a href="${tgEsc(`${SITE_URL}/?ilan=${ad.id}`)}">Sitede gör</a>`,
  ].filter(l => l !== null);
  const html = lines.join('\n').replace(/\n{3,}/g, '\n\n');
  const photo = (ad.images || []).find(u => /^https:\/\//.test(u));
  if (photo && html.length <= 1024) {
    try { if (await sendTelegramPhoto(photo, html)) return; } catch {}
  }
  await sendTelegram(html);
}

app.post('/api/admin/ads', requireAdmin, async (req, res) => {
  const ad = cleanAd(req.body);
  if (!ad.title && !ad.body && !ad.images.length && !ad.video) {
    return res.status(400).json({ error: 'İlan boş olamaz: yazı, resim ya da video ekleyin' });
  }
  if (req.body.video && req.body.video.type === 'youtube' && !ad.video) {
    return res.status(400).json({ error: 'YouTube bağlantısı anlaşılamadı' });
  }
  const ads = await db.getAds();
  const created = { id: crypto.randomUUID(), ...ad, featured: false, active: true, created_at: new Date().toISOString() };
  if (req.body.featured) setFeatured(created, true, req.body.featured_days);
  setAdStory(created, await adminStoryPin(req.body.pinId));
  if (!(await db.saveAds([created, ...ads]))) return res.status(500).json({ error: 'İlan kaydedilemedi' });
  void notifyAdAlerts(created);
  res.status(201).json(created);
});

// İlanı düzenle: içerik değişir; numara, tarih, ekleyen, paylaşım bilgileri korunur
app.put('/api/admin/ads/:id', requireAdmin, async (req, res) => {
  const ads = await db.getAds();
  const ad = ads.find(a => a.id === req.params.id);
  if (!ad) return res.status(404).json({ error: 'İlan bulunamadı' });
  const next = cleanAd(req.body);
  if (!next.title && !next.body && !next.images.length && !next.video) {
    return res.status(400).json({ error: 'İlan boş olamaz: yazı, resim ya da video ekleyin' });
  }
  if (req.body.video && req.body.video.type === 'youtube' && !next.video) {
    return res.status(400).json({ error: 'YouTube bağlantısı anlaşılamadı' });
  }
  const before = adMedia(ad).filter(Boolean);
  Object.assign(ad, next, { updated_at: new Date().toISOString() });
  if (!req.body.featured) setFeatured(ad, false);
  else if (!ad.featured) setFeatured(ad, true, req.body.featured_days);
  if ('pinId' in req.body) setAdStory(ad, await adminStoryPin(req.body.pinId));
  if (!(await db.saveAds(ads))) return res.status(500).json({ error: 'İlan kaydedilemedi' });
  // Artık kullanılmayan resim/video dosyalarını depodan sil
  const now = new Set(adMedia(ad).filter(Boolean));
  await deleteAdFiles({ images: before.filter(u => !now.has(u)) });
  res.json(ad);
});

// Yayından kaldır / yeniden yayınla
app.patch('/api/admin/ads/:id', requireAdmin, async (req, res) => {
  const ads = await db.getAds();
  const ad = ads.find(a => a.id === req.params.id);
  if (!ad) return res.status(404).json({ error: 'İlan bulunamadı' });
  // Yayında/gizli ve vitrin durumu ayrı ayrı değiştirilebilir
  if ('active' in req.body) ad.active = !!req.body.active;
  if (ad.active) delete ad.pending;   // yayına alınan kullanıcı ilanı artık onaylıdır
  if ('featured' in req.body) setFeatured(ad, !!req.body.featured, req.body.featured_days);
  if (req.body.featured) { ad.featured_request_status = 'approved'; ad.featured_approved_at = new Date().toISOString(); }
  if (req.body.whatsapp_sent) {
    ad.whatsapp_sent_at = new Date().toISOString();
    await countWaSent(ads);
  }
  if (!(await db.saveAds(ads))) return res.status(500).json({ error: 'Kaydedilemedi' });
  if (req.body.active === true) void notifyAdAlerts(ad);
  res.json(ad);
});

// ── İlan sahiplerine gönderilen WhatsApp mesajı sayacı (gün gün, İstanbul saatiyle) ──
const WA_SENT_FILE = 'wa-sent-counts.json';
const istanbulDay = (d = new Date()) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });
async function countWaSent(ads) {
  try {
    const saved = (await db.getPrivateJson(WA_SENT_FILE)) || { days: {} };
    const days = saved.days || {};
    const key = istanbulDay();
    // Günün ilk kaydında o gün daha önce gönderilenler de sayılır (bu gönderim dahil)
    days[key] = days[key] ? days[key] + 1 : Math.max(1, (ads || []).filter(a => a.whatsapp_sent_at && istanbulDay(a.whatsapp_sent_at) === key).length);
    // 90 günden eski kayıtlar silinir
    const keep = Object.keys(days).sort().slice(-90);
    await db.savePrivateJson(WA_SENT_FILE, { days: Object.fromEntries(keep.map(k => [k, days[k]])) });
  } catch (err) {
    console.error('WhatsApp sayacı yazılamadı:', err.message);
  }
}
app.get('/api/admin/wa-sent-counts', requireAdmin, async (req, res) => {
  const saved = (await db.getPrivateJson(WA_SENT_FILE)) || { days: {} };
  const today = istanbulDay();
  const yesterday = istanbulDay(Date.now() - 24 * 60 * 60 * 1000);
  // Sayaç başlamadan önceki gönderimler ilanlardaki "gönderildi" tarihinden sayılır
  const ads = await db.getAds();
  const fromAds = day => ads.filter(a => a.whatsapp_sent_at && istanbulDay(a.whatsapp_sent_at) === day).length;
  const pick = day => Math.max((saved.days || {})[day] || 0, fromAds(day));
  res.json({ today: pick(today), yesterday: pick(yesterday), todayDate: today, yesterdayDate: yesterday });
});

// Toplu onay / ret: onay yayına alır, ret ilanı ve dosyalarını siler
app.post('/api/admin/ads/bulk', requireAdmin, async (req, res) => {
  const ids = new Set((Array.isArray(req.body && req.body.ids) ? req.body.ids : []).map(String).slice(0, 500));
  const action = req.body && req.body.action;
  if (!ids.size || !['approve', 'reject'].includes(action)) return res.status(400).json({ error: 'Seçim geçersiz' });
  const ads = await db.getAds();
  const hit = ads.filter(a => ids.has(a.id));
  if (!hit.length) return res.status(404).json({ error: 'İlan bulunamadı' });
  if (action === 'approve') {
    hit.forEach(a => { a.active = true; delete a.pending; });
    if (!(await db.saveAds(ads))) return res.status(500).json({ error: 'Kaydedilemedi' });
    hit.forEach(a => { void notifyAdAlerts(a); });
  } else {
    if (!(await db.saveAds(ads.filter(a => !ids.has(a.id))))) return res.status(500).json({ error: 'Silinemedi' });
    for (const a of hit) await deleteAdFiles(a).catch(() => {});
  }
  res.json({ count: hit.length });
});

app.delete('/api/admin/ads/:id', requireAdmin, async (req, res) => {
  const ads = await db.getAds();
  const ad = ads.find(a => a.id === req.params.id);
  if (!ad) return res.status(404).json({ error: 'İlan bulunamadı' });
  if (!(await db.saveAds(ads.filter(a => a.id !== ad.id)))) return res.status(500).json({ error: 'Silinemedi' });
  await deleteAdFiles(ad);
  res.json({ message: 'İlan silindi' });
});

// ── Facebook sayfasına ilan gönderme ──────────────────────────
// Sayfa bağlantısı (kalıcı sayfa anahtarı) herkese kapalı depoda tutulur, tarayıcıya hiç gönderilmez.
const FB_GRAPH        = `https://graph.facebook.com/${process.env.FB_GRAPH_VERSION || 'v24.0'}`;
const FB_GRAPH_VIDEO  = `https://graph-video.facebook.com/${process.env.FB_GRAPH_VERSION || 'v24.0'}`;
const FB_PAGE_USERNAME = process.env.FB_PAGE_USERNAME || 'halkompleksi33';
const FB_CONFIG_FILE  = 'facebook.json';
const SITE_URL        = process.env.SITE_URL || 'https://newhal.com';

async function fbRequest(url, params, method = 'POST') {
  const body = new URLSearchParams(params);
  const res = method === 'GET'
    ? await fetch(`${url}?${body}`)
    : await fetch(url, { method, body });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(json.error ? json.error.message : `Facebook yanıt vermedi (${res.status})`);
  return json;
}

function adFacebookMessage(ad) {
  const parts = [ad.title, ad.body].filter(Boolean);
  parts.push(`📍 NewHal · Mersin Hal Kompleksi Rehberi\n${SITE_URL}`);
  return parts.join('\n\n');
}

// İlanın türüne göre doğru Facebook gönderisini oluşturur; gönderi kimliğini döner
async function publishAdToFacebook(ad, fb) {
  const token = fb.page_token;
  const page = fb.page_id;
  const message = adFacebookMessage(ad);
  const images = ad.images || [];

  if (ad.video && ad.video.type === 'file') {
    const r = await fbRequest(`${FB_GRAPH_VIDEO}/${page}/videos`, {
      file_url: ad.video.url, description: message, title: ad.title || '', access_token: token,
    });
    return { post_id: r.id, kind: 'video' };
  }
  if (ad.video && ad.video.type === 'youtube') {
    const r = await fbRequest(`${FB_GRAPH}/${page}/feed`, {
      message, link: `https://www.youtube.com/watch?v=${ad.video.id}`, access_token: token,
    });
    return { post_id: r.id, kind: 'link' };
  }
  if (images.length === 1) {
    const r = await fbRequest(`${FB_GRAPH}/${page}/photos`, { url: images[0], message, access_token: token });
    return { post_id: r.post_id || r.id, kind: 'photo' };
  }
  if (images.length > 1) {
    // Önce resimler yayınlanmadan yüklenir, sonra tek gönderide birleştirilir
    const ids = [];
    for (const url of images) {
      const r = await fbRequest(`${FB_GRAPH}/${page}/photos`, { url, published: 'false', access_token: token });
      ids.push(r.id);
    }
    const params = { message, access_token: token };
    ids.forEach((id, i) => { params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id }); });
    const r = await fbRequest(`${FB_GRAPH}/${page}/feed`, params);
    return { post_id: r.id, kind: 'album' };
  }
  // Resimsiz ilan NewHal logosuyla fotoğraflı gönderi olarak paylaşılır
  const r = await fbRequest(`${FB_GRAPH}/${page}/photos`, { url: `${SITE_URL}/img/ilan-logo.jpg`, message, access_token: token });
  return { post_id: r.post_id || r.id, kind: 'photo' };
}

app.get('/api/admin/facebook', requireAdmin, async (req, res) => {
  const fb = await db.getPrivateJson(FB_CONFIG_FILE);
  res.json(fb ? { connected: true, page_name: fb.page_name, page_username: fb.page_username, connected_at: fb.connected_at }
              : { connected: false, page_username: FB_PAGE_USERNAME });
});

// Sayfa anahtarını bulup saklar. İki yol:
//  1) İşletme (Business) sistem kullanıcısı anahtarı: tek başına yeterli, süresi dolmaz.
//  2) Kısa süreli kullanıcı anahtarı + uygulama kimliği + gizli anahtar: kalıcı anahtara çevrilir
//     (uygulama gizli anahtarı saklanmaz).
app.post('/api/admin/facebook/connect', requireAdmin, async (req, res) => {
  const appId = String(req.body.appId || '').trim();
  const appSecret = String(req.body.appSecret || '').trim();
  const userToken = String(req.body.userToken || '').trim();
  if (!userToken) return res.status(400).json({ error: 'Erişim anahtarı gerekli' });
  if ((appId || appSecret) && (!/^\d{5,20}$/.test(appId) || !appSecret)) {
    return res.status(400).json({ error: 'Uygulama kimliği ve gizli anahtar birlikte girilmeli' });
  }
  try {
    let token = userToken;
    if (appId && appSecret) {
      const longLived = await fbRequest(`${FB_GRAPH}/oauth/access_token`, {
        grant_type: 'fb_exchange_token', client_id: appId, client_secret: appSecret, fb_exchange_token: userToken,
      }, 'GET');
      token = longLived.access_token;
    }
    // Gönderi atma izni var mı? (yoksa sayfa bulunsa bile paylaşım reddedilir)
    const perms = await fbRequest(`${FB_GRAPH}/me/permissions`, { access_token: token }, 'GET');
    const granted = (perms.data || []).filter(p => p.status === 'granted').map(p => p.permission);
    if (!granted.includes('pages_manage_posts')) {
      return res.status(400).json({ error: 'Bu anahtarda "pages_manage_posts" (sayfada gönderi paylaşma) izni yok. Anahtarı bu izni işaretleyerek yeniden oluşturun.' });
    }
    const pages = await fbRequest(`${FB_GRAPH}/me/accounts`, {
      fields: 'id,name,username,access_token,tasks', limit: '100', access_token: token,
    }, 'GET');
    const list = pages.data || [];
    const page = list.find(p => (p.username || '').toLowerCase() === FB_PAGE_USERNAME.toLowerCase())
      || (list.length === 1 ? list[0] : null);
    if (!page) {
      const names = list.map(p => p.name).join(', ') || 'hiç sayfa yok';
      return res.status(400).json({ error: `"${FB_PAGE_USERNAME}" sayfası bulunamadı. Bu hesabın yönettiği sayfalar: ${names}` });
    }
    if (page.tasks && !page.tasks.includes('CREATE_CONTENT')) {
      return res.status(400).json({ error: `"${page.name}" sayfasında gönderi paylaşma yetkiniz yok` });
    }
    const config = {
      page_id: page.id, page_name: page.name, page_username: page.username || FB_PAGE_USERNAME,
      page_token: page.access_token, connected_at: new Date().toISOString(),
    };
    if (!(await db.savePrivateJson(FB_CONFIG_FILE, config))) return res.status(500).json({ error: 'Bağlantı kaydedilemedi' });
    res.json({ connected: true, page_name: config.page_name, page_username: config.page_username });
  } catch (err) {
    res.status(400).json({ error: 'Facebook: ' + err.message });
  }
});

// ── İstatistikler: ilan görüntülenme/açılma/paylaşım ve aramalar (kimlik tutulmaz) ──
const adDigest = require('./ilan-ozet');
const STATS_FILE = 'stats.json';
const STATS_FLUSH_MS = 30 * 1000;
const SHARE_CHANNELS = ['whatsapp', 'facebook', 'x', 'telegram', 'copy', 'more'];
const SEARCH_SOURCES = ['map', 'ads'];
const STATS_EVENTS_PER_MIN = 300;
let stats = null;          // { ads: { id: { views, opens, shares: {kanal: n} } }, searches: { terim: { count, last, map, ads } } }
let statsDirty = false;
const statsRate = new Map(); // ip → { at, n }

async function loadStats() {
  if (!stats) stats = (await db.getPrivateJson(STATS_FILE)) || { ads: {}, searches: {} };
  stats.ads = stats.ads || {};
  stats.searches = stats.searches || {};
  if (!stats.dailySince) { stats.dailySince = todayInIstanbul(); statsDirty = true; }
  return stats;
}

setInterval(async () => {
  if (!statsDirty || !stats) return;
  statsDirty = false;
  if (!(await db.savePrivateJson(STATS_FILE, stats))) statsDirty = true;
}, STATS_FLUSH_MS).unref();

// Arama terimi: küçük harf, fazla boşluksuz, telefon numarası ya da çok uzun metin değil
function cleanSearchTerm(q) {
  const t = String(q || '').toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim();
  if (t.length < 2 || t.length > 40) return null;
  if ((t.match(/\d/g) || []).length >= 6) return null;
  return t;
}

// Harita filtresi sayacı: yalnız var olan kategoriler ve iki sabit seçim sayılır
let filterNames = null, filterNamesAt = 0;
async function knownFilters() {
  if (!filterNames || Date.now() - filterNamesAt > 5 * 60 * 1000) {
    const names = (await db.getCategories()).map(c => c.name);
    if (names.length || !filterNames) filterNames = new Set(['all', 'son24', ...names]);
    filterNamesAt = Date.now();
  }
  return filterNames;
}
app.get('/api/filter-counts', async (req, res) => {
  try {
    const [s, known] = await Promise.all([loadStats(), knownFilters()]);
    res.set('Cache-Control', 'no-store').json(Object.fromEntries(Object.entries(s.filters || {}).filter(([k]) => known.has(k))));
  } catch { res.status(503).json({ error: 'Sayaçlar okunamadı' }); }
});

app.post('/api/stats', async (req, res) => {
  const events = Array.isArray(req.body && req.body.events) ? req.body.events.slice(0, 50) : [];
  const ip = getIp(req);
  const now = Date.now();
  const rate = statsRate.get(ip);
  const bucket = rate && now - rate.at < 60000 ? rate : { at: now, n: 0 };
  bucket.n += events.length;
  statsRate.set(ip, bucket);
  if (bucket.n > STATS_EVENTS_PER_MIN) return res.status(429).end();

  const s = await loadStats();
  const day = todayInIstanbul();
  for (const ev of events) {
    if (!ev || typeof ev !== 'object') continue;
    if (['view', 'open', 'share'].includes(ev.type)) {
      const id = String(ev.adId || '');
      if (!/^[0-9a-f-]{36}$/i.test(id)) continue;
      const a = s.ads[id] || (s.ads[id] = { views: 0, opens: 0, shares: {} });
      adDigest.countToday(a, ev.type, day);
      if (ev.type === 'view') a.views++;
      else if (ev.type === 'open') a.opens++;
      else if (SHARE_CHANNELS.includes(ev.channel)) a.shares[ev.channel] = (a.shares[ev.channel] || 0) + 1;
      statsDirty = true;
    } else if (ev.type === 'filter') {
      const cat = String(ev.cat || '');
      if (!(await knownFilters().catch(() => new Set())).has(cat)) continue;
      s.filters = s.filters || {};
      s.filters[cat] = (s.filters[cat] || 0) + 1;
      statsDirty = true;
    } else if (ev.type === 'search') {
      const term = cleanSearchTerm(ev.q);
      if (!term) continue;
      const t = s.searches[term] || (s.searches[term] = { count: 0, last: null });
      t.count++;
      t.last = new Date().toISOString();
      if (SEARCH_SOURCES.includes(ev.source)) t[ev.source] = (t[ev.source] || 0) + 1;
      statsDirty = true;
    }
  }
  res.status(204).end();
});

// Saatlik temizlik: bir saatten eski hız sınırı kayıtları
setInterval(() => {
  const cutoff = Date.now() - 60 * 60 * 1000;
  for (const [ip, r] of statsRate) if (r.at < cutoff) statsRate.delete(ip);
}, 60 * 60 * 1000).unref();

// Dükkan sahiplerine her akşam ilanlarının günlük görüntülenmesi bildirilir
adDigest.startAdDigest({ db, loadStats, sendPush: sendBrowserPushMany, today: todayInIstanbul, siteUrl: SITE_URL });
require('./seviye-tebrik')({ db, sendPush: sendBrowserPushMany });

const totalShares = a => Object.values(a.shares || {}).reduce((x, y) => x + y, 0);

app.get('/api/admin/stats/ads', requireAdmin, async (req, res) => {
  const s = await loadStats();
  res.json(s.ads);
});

app.get('/api/admin/stats/overview', requireAdmin, async (req, res) => {
  const s = await loadStats();
  const ads = await getAdsWithFeaturedExpiry();
  const rows = ads.map(ad => {
    const a = s.ads[ad.id] || { views: 0, opens: 0, shares: {} };
    return { id: ad.id, no: ad.no, title: ad.title || (ad.body || '').split('\n')[0].slice(0, 80), image: (ad.images || [])[0] || null,
      featured: !!ad.featured, views: a.views, opens: a.opens, shares: totalShares(a), share_detail: a.shares };
  });
  const totals = rows.reduce((t, r) => ({ views: t.views + r.views, opens: t.opens + r.opens, shares: t.shares + r.shares }), { views: 0, opens: 0, shares: 0 });
  const searches = Object.entries(s.searches)
    .map(([term, v]) => ({ term, count: v.count, last: v.last, map: v.map || 0, ads: v.ads || 0 }))
    .sort((a, b) => b.count - a.count).slice(0, 30);
  res.json({ totals, topAds: rows.sort((a, b) => b.views - a.views).slice(0, 15), searches });
});

// Herkese açık özet ("Bugün Halde" kutusu): en çok aranan kelimeler ve en çok görüntülenen ilanlar.
// Kişisel bilgi sızmasın diye yalnızca birden çok kez aranmış, rakam içermeyen kelimeler gösterilir.
const PUBLIC_SEARCH_MIN_COUNT = 3;
let publicStatsCache = null;
let publicStatsCacheAt = 0;
app.get('/api/bugun-halde/stats', async (req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  try {
    if (!publicStatsCache || Date.now() - publicStatsCacheAt > 5 * 60 * 1000) {
      const s = await loadStats();
      const ads = (await getAdsWithFeaturedExpiry()).filter(a => a.active !== false && !a.pending);
      const topAds = ads
        .map(ad => ({ id: ad.id, no: ad.no || null, title: ad.title || String(ad.body || '').split('\n')[0].slice(0, 80) || 'İlan',
          image: (ad.images || [])[0] || null, views: (s.ads[ad.id] || {}).views || 0 }))
        .filter(a => a.views > 0)
        .sort((a, b) => b.views - a.views)
        .slice(0, 5);
      const ranked = Object.entries(s.searches)
        .filter(([term, v]) => v.count >= PUBLIC_SEARCH_MIN_COUNT && term.length >= 3 && !/\d|@|https?:/.test(term))
        .sort((a, b) => b[1].count - a[1].count)
        .map(([term, v]) => ({ term, count: v.count }));
      // Yazarken kaydedilen yarım kelimeler ("lim" → "limon") listede tekrar etmesin
      const searches = ranked.filter(t => !ranked.some(o => o !== t && o.term.startsWith(t.term) && o.count >= t.count / 2)).slice(0, 8);
      const totalViews = Object.values(s.ads).reduce((t, a) => t + (a.views || 0), 0);
      publicStatsCache = { searches, topAds, totalViews };
      publicStatsCacheAt = Date.now();
    }
    res.json(publicStatsCache);
  } catch (err) {
    console.error('Bugün Halde istatistikleri okunamadı:', err.message);
    res.json({ searches: [], topAds: [], totalViews: 0 });
  }
});

// ── WhatsApp mesaj şablonu (yönetici panelinden düzenlenir) ───
const WA_TEMPLATE_FILE = 'whatsapp.json';
const WA_TEMPLATE_MAX = 1500;

app.get('/api/admin/whatsapp-template', requireAdmin, async (req, res) => {
  const saved = await db.getPrivateJson(WA_TEMPLATE_FILE);
  res.json({ template: saved && saved.template ? saved.template : null });
});

app.put('/api/admin/whatsapp-template', requireAdmin, async (req, res) => {
  const template = String(req.body.template || '').trim().slice(0, WA_TEMPLATE_MAX);
  if (!template) return res.status(400).json({ error: 'Şablon boş olamaz' });
  if (!(await db.savePrivateJson(WA_TEMPLATE_FILE, { template, updated_at: new Date().toISOString() }))) {
    return res.status(500).json({ error: 'Şablon kaydedilemedi' });
  }
  res.json({ template });
});

const WA_WELCOME_FILE = 'whatsapp_hosgeldin.json';
app.get('/api/admin/whatsapp-welcome-template', requireAdmin, async (req, res) => {
  const saved = await db.getPrivateJson(WA_WELCOME_FILE);
  res.json({ template: saved && saved.template ? saved.template : null });
});
app.put('/api/admin/whatsapp-welcome-template', requireAdmin, async (req, res) => {
  const template = String(req.body.template || '').trim().slice(0, WA_TEMPLATE_MAX);
  if (!template) return res.status(400).json({ error: 'Şablon boş olamaz' });
  if (!(await db.savePrivateJson(WA_WELCOME_FILE, { template, updated_at: new Date().toISOString() }))) {
    return res.status(500).json({ error: 'Şablon kaydedilemedi' });
  }
  res.json({ template });
});

const WA_INVITE_FILE = 'whatsapp_davet.json';
app.get('/api/admin/whatsapp-invite-template', requireAdmin, async (req, res) => {
  const saved = await db.getPrivateJson(WA_INVITE_FILE);
  res.json({ template: saved && saved.template ? saved.template : null });
});

app.put('/api/admin/whatsapp-invite-template', requireAdmin, async (req, res) => {
  const template = String(req.body.template || '').trim().slice(0, WA_TEMPLATE_MAX);
  if (!template) return res.status(400).json({ error: 'Şablon boş olamaz' });
  if (!(await db.savePrivateJson(WA_INVITE_FILE, { template, updated_at: new Date().toISOString() }))) {
    return res.status(500).json({ error: 'Şablon kaydedilemedi' });
  }
  res.json({ template });
});

app.delete('/api/admin/facebook', requireAdmin, async (req, res) => {
  await db.deletePrivateJson(FB_CONFIG_FILE);
  res.json({ connected: false });
});

// ── Facebook sayfasının hikayeleri sitede ─────────────────────
// Son 24 saatin hikayeleri; Facebook'un video adresleri süreli olduğu için 5 dakikada bir yenilenir
const FB_STORY_CACHE_MS = 5 * 60 * 1000;
const FB_STORY_MAX = 20;
let fbStoryCache = { at: 0, data: { stories: [] } };
let fbStoryLoading = null;

async function loadFacebookStories() {
  const fb = await db.getPrivateJson(FB_CONFIG_FILE);
  if (!fb || !fb.page_id || !fb.page_token) return { stories: [] };
  const token = encodeURIComponent(fb.page_token);
  const list = await (await fetch(`${FB_GRAPH}/${fb.page_id}/stories?access_token=${token}`, { signal: AbortSignal.timeout(10000) })).json();
  if (list.error) throw new Error(list.error.message);
  const dayAgo = Date.now() / 1000 - 24 * 60 * 60;
  const recent = (list.data || [])
    .filter(s => s.status === 'published' && Number(s.creation_time) > dayAgo && s.media_id)
    .slice(0, FB_STORY_MAX);
  const stories = (await Promise.all(recent.map(async s => {
    try {
      const isVideo = s.media_type === 'video';
      const fields = isVideo ? 'source,picture,length' : 'images,picture';
      const m = await (await fetch(`${FB_GRAPH}/${s.media_id}?fields=${fields}&access_token=${token}`, { signal: AbortSignal.timeout(10000) })).json();
      if (m.error) return null;
      const src = isVideo ? m.source : ((m.images || [])[0] || {}).source || m.picture;
      if (!src) return null;
      return {
        id: `fb_${s.post_id || s.media_id}`,
        type: isVideo ? 'video' : 'photo',
        src, thumb: m.picture || null, duration: m.length || null,
        url: s.url || null,
        created_at: new Date(Number(s.creation_time) * 1000).toISOString(),
      };
    } catch { return null; }
  }))).filter(Boolean).sort((a, b) => a.created_at.localeCompare(b.created_at));
  return { page: { name: fb.page_name, url: `https://www.facebook.com/${fb.page_username || fb.page_id}` }, stories };
}

app.get('/api/fb-stories', async (req, res) => {
  if (Date.now() - fbStoryCache.at > FB_STORY_CACHE_MS) {
    fbStoryLoading = fbStoryLoading || loadFacebookStories()
      .then(data => { fbStoryCache = { at: Date.now(), data }; })
      .catch(err => { console.error('Facebook hikayeleri alınamadı:', err.message); fbStoryCache.at = Date.now() - FB_STORY_CACHE_MS + 60 * 1000; })
      .finally(() => { fbStoryLoading = null; });
    await fbStoryLoading;
  }
  res.set('Cache-Control', 'public, max-age=60').json(fbStoryCache.data);
});

app.post('/api/admin/ads/:id/facebook', requireAdmin, async (req, res) => {
  const fb = await db.getPrivateJson(FB_CONFIG_FILE);
  if (!fb) return res.status(400).json({ error: 'Önce Facebook sayfasını bağlayın' });
  const ads = await db.getAds();
  const ad = ads.find(a => a.id === req.params.id);
  if (!ad) return res.status(404).json({ error: 'İlan bulunamadı' });
  try {
    const result = await publishAdToFacebook(ad, fb);
    ad.facebook = { ...result, url: `https://www.facebook.com/${result.post_id}`, shared_at: new Date().toISOString() };
    await db.saveAds(ads);
    res.json(ad.facebook);
  } catch (err) {
    res.status(400).json({ error: 'Facebook: ' + err.message });
  }
});

// ── ADMIN: Kod denetimi raporu (sadece yöneticiye gösterilir) ──
const AUDIT_REPORT = {
  date: '8 Kasım 2026',
  note: 'Sitenin tüm kodu tarandı. Ziyaretçi yazılarıyla siteye zarar verme açığı bulunmadı; yazılar güvenli gösteriliyor.',
  items: [
    ['Önemli', 'İlan ekleyip silerek sınırsız Para Puan kazanılabiliyor.', 'Her ilan 25 puan veriyor, günde 10 ilan sınırı var. Ama sınır sadece duran ilanları sayıyor. İlanını silen biri tekrar ekleyip tekrar puan alabiliyor.'],
    ['Önemli', 'İlanlara yorum yazarak sınırsız puan kazanılabiliyor.', 'Her yorum 5 puan veriyor ve bir sınırı yok. 200 kısa yorum 1.000 puan ediyor, bu da bir vitrin başvurusu demek.'],
    ['Önemli', 'Sahte hesap açıp davet puanı toplanabiliyor.', 'Kayıtta telefon numarası doğrulanmıyor. Saatte 5 kayıt sınırı da kolayca aşılabiliyor. Biri kendi davet koduyla yüzlerce sahte hesap açıp puan toplayabilir.'],
    ['Önemli', 'Bir hata olunca site tamamen kapanabiliyor.', 'Sunucu tarafında yakalanmayan bir hata çıkınca site çöküp yeniden başlıyor. Veri bağlantısı bir an koparsa haritayı açan herkes birkaç saniye boş sayfa görebilir.'],
    ['Önemli', 'Yönetim girişi için kontrol edilmesi gereken bir şey var.', 'Sitenin barındırıldığı yerde (Render) yönetim kullanıcı adı ve şifresi tanımlı değilse site hazır gelen varsayılan şifreyle açılıyor. Yanlış şifre denemelerine de bir sınır yok.'],
    ['Orta', 'Vitrin başvurusu reddedilirse puan geri verilmiyor.', 'Ayrıca vitrin süresi biten bir ilan için tekrar başvuru yapılamıyor.'],
    ['Orta', 'Aynı anda yapılan işlemlerde ilan verisi kaybolabilir.', 'İki kişi aynı anda ilan verirse ya da beğeni yaparsa biri kaybolabilir. İlanlar tek bir dosyada tutulduğu için bu oluyor. Trafik şimdilik az, o yüzden nadir olur.'],
    ['Orta', 'Onaylanmamış işletmelere yorum yazılabiliyor.', 'Yorumların ve sohbet mesajlarının uzunluk sınırı da yok. Yorum yağdırarak bir işletmenin seviyesi yapay olarak yükseltilebilir.'],
    ['Küçük', 'Silinen hesabın bazı izleri kalıyor.', 'Hesabını silen kişinin ilanlara yazdığı yorumlar ve beğeniler adıyla birlikte duruyor.'],
  ].map(([level, title, detail]) => ({ level, title, detail })),
};
app.get('/api/admin/audit-report', requireAdmin, (req, res) => res.json(AUDIT_REPORT));

// ── Tıklama yoğunluk haritası ─────────────────────────────────
// Ekran 60x40 kareye bölünür; her karedeki tıklama sayısı cihaz türüne göre tutulur.
const HEATMAP_FILE = 'heatmap.json';
const HEATMAP_COLS = 60, HEATMAP_ROWS = 40;
const HEATMAP_PER_IP_MIN = 300;
let heatmap = null, heatmapDirty = false;
const heatmapRate = new Map();
const emptyHeat = () => ({ clicks: 0, grid: new Array(HEATMAP_COLS * HEATMAP_ROWS).fill(0) });
async function loadHeatmap() {
  if (!heatmap) {
    const saved = await db.getPrivateJson(HEATMAP_FILE);
    heatmap = { since: (saved && saved.since) || new Date().toISOString(), enabled: !saved || saved.enabled !== false };
    for (const d of ['desktop', 'mobile']) {
      const g = saved && saved[d];
      heatmap[d] = g && Array.isArray(g.grid) && g.grid.length === HEATMAP_COLS * HEATMAP_ROWS ? g : emptyHeat();
    }
  }
  return heatmap;
}
setInterval(async () => {
  if (!heatmapDirty || !heatmap) return;
  heatmapDirty = false;
  if (!(await db.savePrivateJson(HEATMAP_FILE, heatmap))) heatmapDirty = true;
}, 30 * 1000).unref();
setInterval(() => {
  const minuteAgo = Date.now() - 60 * 1000;
  for (const [ip, r] of heatmapRate) if (r.at < minuteAgo) heatmapRate.delete(ip);
}, 10 * 60 * 1000).unref();

app.post('/api/heatmap', express.text({ type: '*/*', limit: '20kb' }), async (req, res) => {
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  const device = body && (body.device === 'mobile' ? 'mobile' : body.device === 'desktop' ? 'desktop' : null);
  const points = body && Array.isArray(body.points) ? body.points.slice(0, 100) : [];
  if (!device || !points.length) return res.status(204).end();
  if (!(await loadHeatmap()).enabled) return res.status(204).end();
  const ip = String(getIp(req)).split(',')[0].trim();
  const now = Date.now();
  const rate = heatmapRate.get(ip);
  const bucket = rate && now - rate.at < 60000 ? rate : { at: now, n: 0 };
  bucket.n += points.length;
  heatmapRate.set(ip, bucket);
  if (bucket.n > HEATMAP_PER_IP_MIN) return res.status(204).end();
  const h = await loadHeatmap();
  for (const p of points) {
    const x = Array.isArray(p) ? Number(p[0]) : NaN, y = Array.isArray(p) ? Number(p[1]) : NaN;
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= HEATMAP_COLS || y >= HEATMAP_ROWS) continue;
    h[device].grid[y * HEATMAP_COLS + x]++;
    h[device].clicks++;
    heatmapDirty = true;
  }
  res.status(204).end();
});

app.get('/api/admin/heatmap', requireAdmin, async (req, res) => {
  res.json({ cols: HEATMAP_COLS, rows: HEATMAP_ROWS, ...(await loadHeatmap()) });
});

// Ziyaretçi sayfası toplamanın açık olup olmadığını buradan öğrenir
app.get('/api/heatmap/status', async (req, res) => {
  res.set('Cache-Control', 'public, max-age=60').json({ enabled: (await loadHeatmap()).enabled });
});

app.put('/api/admin/heatmap/enabled', requireAdmin, async (req, res) => {
  const h = await loadHeatmap();
  h.enabled = !!(req.body && req.body.enabled);
  if (!(await db.savePrivateJson(HEATMAP_FILE, h))) return res.status(500).json({ error: 'Kaydedilemedi' });
  heatmapDirty = false;
  res.json({ enabled: h.enabled });
});

app.delete('/api/admin/heatmap', requireAdmin, async (req, res) => {
  heatmap = { since: new Date().toISOString(), enabled: heatmap ? heatmap.enabled : true, desktop: emptyHeat(), mobile: emptyHeat() };
  if (!(await db.savePrivateJson(HEATMAP_FILE, heatmap))) return res.status(500).json({ error: 'Sıfırlanamadı' });
  heatmapDirty = false;
  res.json({ ok: true });
});

// ── PUBLIC: Ziyaretçi hareketleri (Aktivite Logları) ───────────
// Kişisel bilgi tutulmaz: sadece kısa eylem metni. IP başına dakikada 20 kayıt, tablo son 2000 kayıtla sınırlı.
const LOG_PER_IP_MIN = 20;
const LOG_KEEP = 2000;
const logRate = new Map();
let logWrites = 0;

// Yeni aktiviteler Telegram'a dakikada en fazla bir toplu mesajla gider (sohbet dolmasın, Telegram sınırına takılmasın)
const TG_LOG_MAX_QUEUE = 200;
const TG_LOG_MAX_CHARS = 3500;
let tgLogQueue = [];
let tgLogDropped = 0;
function queueLogForTelegram(message) {
  if (tgLogQueue.length >= TG_LOG_MAX_QUEUE) { tgLogDropped++; return; }
  const time = new Date().toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' });
  tgLogQueue.push(`${tgEsc(time)} · ${tgEsc(message)}`);
}
async function flushLogsToTelegram() {
  if (!tgLogQueue.length) return;
  const lines = [];
  let size = 0;
  while (tgLogQueue.length && size + tgLogQueue[0].length < TG_LOG_MAX_CHARS) {
    size += tgLogQueue[0].length + 1;
    lines.push(tgLogQueue.shift());
  }
  const notes = tgLogDropped ? ['', `ℹ️ ${tgLogDropped} kayıt yoğunluk yüzünden atlandı.`] : [];
  tgLogDropped = 0;
  await sendTelegram(['🧾 <b>Yeni aktiviteler</b>', '', ...lines, ...notes].join(String.fromCharCode(10)));
}
setInterval(() => {
  flushLogsToTelegram().catch(err => console.error('Aktivite Telegram bildirimi gönderilemedi:', err.message));
}, 60 * 1000).unref();
app.post('/api/logs', async (req, res) => {
  const message = String((req.body && req.body.action) || '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (!message) return res.status(400).json({ error: 'Eylem boş' });
  const ip = String(getIp(req)).split(',')[0].trim();
  const minuteAgo = Date.now() - 60 * 1000;
  const recent = (logRate.get(ip) || []).filter(t => t > minuteAgo);
  if (recent.length >= LOG_PER_IP_MIN) return res.status(429).end();
  recent.push(Date.now());
  logRate.set(ip, recent);
  res.status(204).end();
  try {
    const row = await db.logActivity(message, false);
    queueLogForTelegram(message);
    if (row && ++logWrites % 100 === 0) await db.supabase.from('logs').delete().lt('id', row.id - LOG_KEEP);
  } catch (err) {
    console.error('Aktivite kaydedilemedi:', err.message);
  }
});
setInterval(() => {
  const minuteAgo = Date.now() - 60 * 1000;
  for (const [ip, times] of logRate) if (!times.some(t => t > minuteAgo)) logRate.delete(ip);
}, 10 * 60 * 1000).unref();

// ── Açılış ekranı (yönetimden ayarlanır) ───────────────────────
const WELCOME_FILE = 'welcome-popup.json';
const DEFAULT_WELCOME = {
  enabled: true,
  image: 'img/banner.webp',
  title: 'NewHal Rehberine Hoş Geldiniz',
  text: "Mersin Hal Kompleksi'ndeki işletmeleri interaktif harita üzerinde keşfedin, yorum yapın ve kendi işletmenizi ekleyin.",
  button: 'Rehberi Keşfetmeye Başla',
  version: 1,
};
let welcomeCache = null;
async function getWelcomeSettings() {
  if (welcomeCache) return welcomeCache;
  const saved = await db.getPrivateJson(WELCOME_FILE);
  welcomeCache = { ...DEFAULT_WELCOME, ...(saved || {}) };
  return welcomeCache;
}
const welcomeText = (value, max) => String(value == null ? '' : value).trim().slice(0, max);
// ── Mobil uygulama indirme: menü düğmesi ve ana sayfa kartı yönetimden açılır/kapanır ──
const APP_PROMO_FILE = 'app-promo.json';
const APP_PROMO_DEFAULT = { menuButton: true, homeCard: true, playLink: true, label: 'Uygulamayı İndir' };
let appPromoCache = null;
async function getAppPromo() {
  if (appPromoCache) return appPromoCache;
  const saved = await db.getPrivateJson(APP_PROMO_FILE);
  appPromoCache = { ...APP_PROMO_DEFAULT, ...(saved || {}) };
  return appPromoCache;
}
app.get('/api/app-promo', async (req, res) => {
  try { res.json(await getAppPromo()); } catch { res.json(APP_PROMO_DEFAULT); }
});
app.put('/api/admin/app-promo', requireAdmin, async (req, res) => {
  const b = req.body || {};
  const label = String(b.label || '').replace(/\s+/g, ' ').trim().slice(0, 30) || APP_PROMO_DEFAULT.label;
  const next = { menuButton: b.menuButton === true, homeCard: b.homeCard === true, playLink: b.playLink === true, label };
  if (!(await db.savePrivateJson(APP_PROMO_FILE, next))) return res.status(500).json({ error: 'Kaydedilemedi' });
  appPromoCache = next;
  res.json(next);
});

// ── Google Türkiye günlük trendleri (herkese açık RSS, 20 dakikada bir yenilenir) ──
const TRENDS_URL = 'https://trends.google.com/trending/rss?geo=TR';
const TRENDS_TTL_MS = 20 * 60 * 1000;
let trendsCache = { at: 0, items: [] };
const xmlText = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
function toHashtag(term) {
  const words = String(term).replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  return '#' + words.map(w => w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1)).join('');
}
async function getTrends() {
  if (Date.now() - trendsCache.at < TRENDS_TTL_MS && trendsCache.items.length) return trendsCache.items;
  try {
    const r = await fetch(TRENDS_URL, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'NewHal/1.0 (https://newhal.com)' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const xml = await r.text();
    const items = [];
    for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const block = m[1];
      const term = xmlText((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1]);
      if (!term) continue;
      const traffic = xmlText((block.match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/) || [])[1]);
      const newsUrl = xmlText((block.match(/<ht:news_item_url>([\s\S]*?)<\/ht:news_item_url>/) || [])[1]);
      const newsTitle = xmlText((block.match(/<ht:news_item_title>([\s\S]*?)<\/ht:news_item_title>/) || [])[1]);
      items.push({ term: term.slice(0, 80), tag: toHashtag(term).slice(0, 60), traffic: traffic.slice(0, 12),
        news: /^https:\/\//.test(newsUrl) ? { url: newsUrl, title: newsTitle.slice(0, 140) } : null });
      if (items.length >= 25) break;
    }
    if (items.length) trendsCache = { at: Date.now(), items };
  } catch (err) {
    console.error('Google trendleri alınamadı:', err.message);
    trendsCache.at = Date.now() - TRENDS_TTL_MS + 2 * 60 * 1000;   // hata olunca 2 dakika sonra tekrar dene
  }
  return trendsCache.items;
}
// Yönetimden açılıp kapanır (kayıt yoksa açık)
const TRENDS_SETTING_FILE = 'trend-bar.json';
let trendSettingCache = null;
async function getTrendSetting() {
  if (trendSettingCache) return trendSettingCache;
  const saved = await db.getPrivateJson(TRENDS_SETTING_FILE);
  trendSettingCache = { enabled: !(saved && saved.enabled === false) };
  return trendSettingCache;
}
// ── Memnuniyet anketi: 1-5 yıldız, üyelik gerekmez, yönetimden ayarlanır ──
const SURVEY_FILE = 'survey.json';
const SURVEY_DEFAULT = { enabled: true, question: 'Sitemizden memnun musunuz?', delayMin: 2, version: 1 };
let surveyCache = null;
async function getSurvey() {
  if (surveyCache) return surveyCache;
  const saved = await db.getPrivateJson(SURVEY_FILE);
  surveyCache = {
    settings: { ...SURVEY_DEFAULT, ...((saved && saved.settings) || {}) },
    results: (saved && saved.results) || { total: 0, dist: [0, 0, 0, 0, 0], comments: [] },
  };
  return surveyCache;
}
let surveyDirty = false;
setInterval(async () => {
  if (!surveyDirty || !surveyCache) return;
  surveyDirty = false;
  if (!(await db.savePrivateJson(SURVEY_FILE, surveyCache))) surveyDirty = true;
}, 15000).unref();
const surveyHits = new Map();   // IP başına dakikada en fazla 5 oy
app.get('/api/survey', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const { settings } = await getSurvey();
    res.json(settings.enabled ? { enabled: true, question: settings.question, delayMin: settings.delayMin, version: settings.version } : { enabled: false });
  } catch { res.json({ enabled: false }); }
});
app.post('/api/survey', async (req, res) => {
  const ip = String(getIp(req)).split(',')[0].trim();
  const now = Date.now();
  const hit = surveyHits.get(ip) || { at: now, n: 0 };
  if (now - hit.at > 60000) { hit.at = now; hit.n = 0; }
  hit.n++;
  surveyHits.set(ip, hit);
  if (hit.n > 5) return res.status(429).json({ error: 'Çok fazla deneme' });
  if (/bot|crawl|spider|headless/i.test(req.headers['user-agent'] || '')) return res.json({ ok: true });
  const stars = Number(req.body && req.body.stars);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return res.status(400).json({ error: 'Lütfen 1 ile 5 arasında yıldız seçin' });
  const s = await getSurvey();
  if (Number(req.body.version) !== Number(s.settings.version)) return res.json({ ok: true });   // eski anket
  s.results.total++;
  s.results.dist[stars - 1]++;
  const comment = String(req.body.comment || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (comment) {
    s.results.comments.unshift({ stars, comment, at: new Date().toISOString() });
    s.results.comments = s.results.comments.slice(0, 200);
  }
  surveyDirty = true;
  if (comment || stars <= 2) {
    sendTelegram(`⭐ <b>Anket</b>: ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}${comment ? `\n💬 ${tgEsc(comment)}` : ''}`).catch(() => {});
  }
  res.json({ ok: true });
});
app.get('/api/admin/survey', requireAdmin, async (req, res) => {
  const s = await getSurvey();
  const sum = s.results.dist.reduce((a, n, i) => a + n * (i + 1), 0);
  res.json({ settings: s.settings, results: { ...s.results, average: s.results.total ? sum / s.results.total : 0 } });
});
app.put('/api/admin/survey', requireAdmin, async (req, res) => {
  const s = await getSurvey();
  const b = req.body || {};
  const question = String(b.question || '').replace(/\s+/g, ' ').trim().slice(0, 120) || SURVEY_DEFAULT.question;
  const delayMin = Math.min(60, Math.max(0, Number(b.delayMin) || 0));
  const next = { enabled: b.enabled === true, question, delayMin, version: s.settings.version };
  // Soru değişirse ya da "herkese tekrar sor" seçilirse daha önce cevap verenler de yeniden görür
  if (question !== s.settings.question || b.askAgain === true) next.version++;
  s.settings = next;
  if (b.resetResults === true) s.results = { total: 0, dist: [0, 0, 0, 0, 0], comments: [] };
  if (!(await db.savePrivateJson(SURVEY_FILE, s))) return res.status(500).json({ error: 'Kaydedilemedi' });
  surveyDirty = false;
  res.json({ ok: true, settings: next });
});

app.get('/api/trends', async (req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  const setting = await getTrendSetting().catch(() => ({ enabled: true }));
  if (!setting.enabled) return res.json({ enabled: false, items: [] });
  res.json({ enabled: true, items: await getTrends() });
});
app.get('/api/admin/trends', requireAdmin, async (req, res) => {
  const setting = await getTrendSetting();
  res.json({ ...setting, items: setting.enabled ? await getTrends() : [] });
});
app.put('/api/admin/trends', requireAdmin, async (req, res) => {
  const next = { enabled: req.body && req.body.enabled === true };
  if (!(await db.savePrivateJson(TRENDS_SETTING_FILE, next))) return res.status(500).json({ error: 'Kaydedilemedi' });
  trendSettingCache = next;
  res.json(next);
});

app.get('/api/welcome', async (req, res) => {
  try { res.json(await getWelcomeSettings()); }
  catch (err) { console.error('Açılış ekranı okunamadı:', err.message); res.json(DEFAULT_WELCOME); }
});
app.put('/api/admin/welcome', requireAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const current = await getWelcomeSettings();
    const title = welcomeText(body.title, 120);
    const button = welcomeText(body.button, 60);
    if (!title || !button) return res.status(400).json({ error: 'Başlık ve düğme yazısı boş olamaz' });
    const image = welcomeText(body.image, 500);
    if (image !== DEFAULT_WELCOME.image && !image.startsWith('https://')) return res.status(400).json({ error: 'Resim geçersiz' });
    const next = {
      enabled: body.enabled !== false,
      image,
      title,
      text: welcomeText(body.text, 500),
      button,
      version: Number(current.version || 1) + (body.showAgain ? 1 : 0),
    };
    if (!(await db.savePrivateJson(WELCOME_FILE, next))) return res.status(500).json({ error: 'Kaydedilemedi' });
    welcomeCache = next;
    res.json(next);
  } catch (err) {
    console.error('Açılış ekranı kaydedilemedi:', err.message);
    res.status(500).json({ error: 'Kaydedilemedi' });
  }
});

// ── "Bugün Halde" kutusu: yönetici duyurusu ve mevsim ürünleri ──
// Yeni işletme/ilan bilgisi tarayıcıda zaten yüklü verilerden hesaplanır;
// burada yalnızca yöneticinin elle yazdığı kısımlar saklanır.
const TODAY_FILE = 'bugun-halde.json';
const DEFAULT_TODAY = { enabled: true, note: '', noteUpdatedAt: '', products: '' };
let todayCache = null;
async function getTodaySettings() {
  if (todayCache) return todayCache;
  const saved = await db.getPrivateJson(TODAY_FILE);
  todayCache = { ...DEFAULT_TODAY, ...(saved || {}) };
  return todayCache;
}
app.get('/api/bugun-halde', async (req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  try { res.json(await getTodaySettings()); }
  catch (err) { console.error('Bugün Halde ayarı okunamadı:', err.message); res.json(DEFAULT_TODAY); }
});
app.put('/api/admin/bugun-halde', requireAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const current = await getTodaySettings();
    const note = welcomeText(body.note, 400);
    const products = welcomeText(body.products, 400);
    const next = {
      enabled: body.enabled !== false,
      note,
      // Duyuru değiştiyse tarihi yenilenir; ziyaretçi duyurunun ne zamandan kaldığını görür
      noteUpdatedAt: note && note !== current.note ? new Date().toISOString() : (note ? current.noteUpdatedAt : ''),
      products,
    };
    if (!(await db.savePrivateJson(TODAY_FILE, next))) return res.status(500).json({ error: 'Kaydedilemedi' });
    todayCache = next;
    res.json(next);
  } catch (err) {
    console.error('Bugün Halde ayarı kaydedilemedi:', err.message);
    res.status(500).json({ error: 'Kaydedilemedi' });
  }
});

// ── Sponsorlu reklamlar (birden fazla sponsor; her biri yönetimden açılır/kapanır) ──
const SPONSOR_FILE = 'sponsor.json';
const SPONSOR_PLACES = ['grid', 'strip', 'detail', 'side'];   // ilan listesi, vitrin altı bant, işletme detayı, masaüstü sağ/sol
const SPONSOR_MAX = 4;
const SPONSOR_DEFAULT_IMAGE = 'img/sponsor-qmove.webp';
const DEFAULT_SPONSORS = [
  {
    id: 'qmove', enabled: true, name: 'QMove',
    title: 'Halden çıkan malınıza araç mı lazım?',
    text: 'QMove ile kamyonetten TIR’a uygun aracı bulun, fiyatı sipariş vermeden görün, yükünüzü canlı takip edin.',
    button: 'QMove’da Araç Bul', url: 'https://www.qmove.com/tr-tr/', image: SPONSOR_DEFAULT_IMAGE,
    places: { grid: true, strip: true, detail: true, side: true },
  },
  {
    id: 'mersinmanset', enabled: true, name: 'Mersin Manşet',
    title: 'Mersin’in son dakika haberleri',
    text: 'İlçelerden gelişmeler, belediye duyuruları, ekonomi, yaşam ve spor haberleri Mersin Manşet’te.',
    button: 'Haberleri Oku', url: 'https://mersinmanset.tr/', image: '',
    places: { grid: true, strip: true, detail: true, side: true },
  },
];
const withDefaultPlaces = s => ({ ...s, places: { grid: true, strip: true, detail: true, side: true, ...((s && s.places) || {}) } });
let sponsorCache = null;
let sponsorCacheAt = 0;
async function getSponsorSettings() {
  // 5 dakikada bir depodan yeniden okunur
  if (sponsorCache && Date.now() - sponsorCacheAt < 5 * 60 * 1000) return sponsorCache;
  const saved = await db.getPrivateJson(SPONSOR_FILE);
  let sponsors;
  if (saved && Array.isArray(saved.sponsors)) sponsors = saved.sponsors;
  // Eski kayıt tek sponsordu (QMove): korunur, Mersin Manşet ikinci olarak eklenir
  else if (saved && saved.name) sponsors = [{ ...DEFAULT_SPONSORS[0], ...saved, id: 'qmove' }, DEFAULT_SPONSORS[1]];
  else sponsors = DEFAULT_SPONSORS;
  // Sağ/sol reklamda kapatma (×) düğmesi: kayıt yoksa açık
  sponsorCacheAt = Date.now();
  sponsorCache = { sponsors: sponsors.map(withDefaultPlaces), sideClose: !(saved && saved.sideClose === false) };
  return sponsorCache;
}
// Eski sayfa sürümleri tek sponsor bekler: ilk açık sponsor üst düzeyde de verilir
const publicSponsorPayload = settings => ({ ...(settings.sponsors.find(s => s.enabled) || { enabled: false }), sponsors: settings.sponsors, sideClose: settings.sideClose !== false });
app.get('/api/sponsor', async (req, res) => {
  try { res.json(publicSponsorPayload(await getSponsorSettings())); }
  catch (err) { console.error('Sponsor ayarı okunamadı:', err.message); res.json({ enabled: false, sponsors: [] }); }
});
function cleanSponsor(body, index) {
  const name = welcomeText(body.name, 40);
  const title = welcomeText(body.title, 120);
  const button = welcomeText(body.button, 40);
  if (!name || !title || !button) return { error: `${index + 1}. sponsor: ad, başlık ve düğme yazısı boş olamaz` };
  let parsed = null;
  try { parsed = new URL(welcomeText(body.url, 500)); } catch {}
  if (!parsed || parsed.protocol !== 'https:') return { error: `${index + 1}. sponsor: bağlantı https:// ile başlamalı` };
  // Resim: yok, sitedeki varsayılan afiş ya da yüklenen (https) resim
  const image = welcomeText(body.image, 500);
  if (image && image !== SPONSOR_DEFAULT_IMAGE && !image.startsWith('https://')) return { error: `${index + 1}. sponsor: resim geçersiz` };
  const id = /^[a-z0-9-]{1,40}$/.test(String(body.id || '')) ? body.id : `sponsor-${crypto.randomUUID().slice(0, 8)}`;
  const places = {};
  for (const p of SPONSOR_PLACES) places[p] = !!(body.places && body.places[p]);
  return { sponsor: { id, enabled: body.enabled === true, name, title, text: welcomeText(body.text, 300), button, url: parsed.href, image, places } };
}
app.put('/api/admin/sponsor', requireAdmin, async (req, res) => {
  try {
    const list = Array.isArray(req.body && req.body.sponsors) ? req.body.sponsors : null;
    if (!list || !list.length || list.length > SPONSOR_MAX) return res.status(400).json({ error: `1 ile ${SPONSOR_MAX} arasında sponsor olmalı` });
    const sponsors = [];
    for (const [i, item] of list.entries()) {
      const result = cleanSponsor(item || {}, i);
      if (result.error) return res.status(400).json({ error: result.error });
      sponsors.push(result.sponsor);
    }
    if (new Set(sponsors.map(s => s.id)).size !== sponsors.length) return res.status(400).json({ error: 'Sponsor kimlikleri tekrar ediyor' });
    const next = { sponsors, sideClose: req.body.sideClose !== false };
    if (!(await db.savePrivateJson(SPONSOR_FILE, next))) return res.status(500).json({ error: 'Kaydedilemedi' });
    sponsorCache = next;
    res.json(publicSponsorPayload(next));
  } catch (err) {
    console.error('Sponsor ayarı kaydedilemedi:', err.message);
    res.status(500).json({ error: 'Kaydedilemedi' });
  }
});

// ── Kalma süresi ölçümü: kişi bilgisi tutulmaz, sadece kaynağa göre toplam sayılar ──
const ENGAGE_FILE = 'engagement.json';
const ENGAGE_LIMITS = [10, 30, 120, 600];
const ENGAGE_PER_IP_MIN = 30;
const ENGAGE_KAYNAK = { davet: 'Davet linki', tanitim: 'Tanıtım linki', ilan: 'İlan linki' };
const ENGAGE_KNOWN = ['Google araması', 'Facebook', 'Instagram', 'WhatsApp', 'X (Twitter)'];
let engagement = null, engagementDirty = false;
const engageRate = new Map();
async function loadEngagement() {
  if (!engagement) {
    const saved = await db.getPrivateJson(ENGAGE_FILE);
    engagement = saved && saved.sources ? saved : { since: new Date().toISOString(), sources: {} };
  }
  return engagement;
}
function engageSource(body) {
  const kaynak = String(body.kaynak || '');
  if (Object.prototype.hasOwnProperty.call(ENGAGE_KAYNAK, kaynak)) return ENGAGE_KAYNAK[kaynak];
  const label = describeReferrer(String(body.referrer || '').slice(0, 300));
  if (ENGAGE_KNOWN.includes(label)) return label;
  return body.referrer ? 'Diğer' : 'Doğrudan';
}
setInterval(async () => {
  if (!engagementDirty || !engagement) return;
  engagementDirty = false;
  if (!(await db.savePrivateJson(ENGAGE_FILE, engagement))) engagementDirty = true;
}, 30 * 1000).unref();
setInterval(() => {
  const minuteAgo = Date.now() - 60 * 1000;
  for (const [ip, r] of engageRate) if (r.at < minuteAgo) engageRate.delete(ip);
}, 10 * 60 * 1000).unref();

app.post('/api/engagement', express.text({ type: '*/*', limit: '4kb' }), async (req, res) => {
  res.status(204).end();
  try {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
    if (!body || typeof body !== 'object') return;
    const seconds = Number(body.seconds);
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > 86400) return;
    const ua = req.headers['user-agent'] || '';
    if (/bot|crawl|spider|preview|facebookexternalhit|headless/i.test(ua)) return;
    const ip = String(getIp(req)).split(',')[0].trim();
    const now = Date.now();
    const rate = engageRate.get(ip);
    const bucket = rate && now - rate.at < 60000 ? rate : { at: now, n: 0 };
    bucket.n++;
    engageRate.set(ip, bucket);
    if (bucket.n > ENGAGE_PER_IP_MIN) return;
    const data = await loadEngagement();
    const source = engageSource(body);
    const row = data.sources[source] || (data.sources[source] = { total: 0, interacted: 0, seconds: 0, buckets: [0, 0, 0, 0, 0] });
    row.total++;
    if (body.interacted === true) row.interacted++;
    row.seconds += Math.min(seconds, 1800);
    const index = ENGAGE_LIMITS.findIndex(limit => seconds < limit);
    row.buckets[index === -1 ? ENGAGE_LIMITS.length : index]++;
    engagementDirty = true;
  } catch (err) {
    console.error('Kalma süresi kaydedilemedi:', err.message);
  }
});

app.get('/api/admin/engagement', requireAdmin, async (req, res) => {
  try { res.json(await loadEngagement()); }
  catch (err) { console.error('Kalma süresi okunamadı:', err.message); res.status(500).json({ error: 'Okunamadı' }); }
});

app.delete('/api/admin/engagement', requireAdmin, async (req, res) => {
  try {
    engagement = { since: new Date().toISOString(), sources: {} };
    if (!(await db.savePrivateJson(ENGAGE_FILE, engagement))) return res.status(500).json({ error: 'Sıfırlanamadı' });
    engagementDirty = false;
    res.json({ ok: true });
  } catch (err) {
    console.error('Kalma süresi sıfırlanamadı:', err.message);
    res.status(500).json({ error: 'Sıfırlanamadı' });
  }
});


// ── Paylaşım linkleri: WhatsApp'ta resimli önizleme çıkar, tıklayan siteye geçer ──
const SHARE_LINKS = {
  davet: { image: 'esnaf', kaynak: 'davet', title: 'Dükkanınız NewHal haritasında!', description: 'Dükkanınızı ücretsiz sahiplenin, ürünlerinizi ekleyin, müşteriler sizi kolayca bulsun.' },
  tanitim: { image: 'genel', kaynak: 'tanitim', title: 'Mersin Hali artık cebinizde!', description: 'Hal esnafı tek haritada. Esnafa tek dokunuşla ulaşın, ücretsiz ilan verin.' },
  'ilan-ver': { image: 'ilan', kaynak: 'ilan', title: 'İlanınız hal esnafına ulaşsın', description: 'Ücretsiz ilan verin, 1 dakikada yayında.' },
};
// ── Üye davet linki: /u/NH123 · WhatsApp'ta "X seni davet ediyor" önizlemesi çıkar ──
const htmlEsc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
app.get('/u/:code', async (req, res) => {
  const code = String(req.params.code || '').toUpperCase();
  if (!/^NH[1-9]\d{0,17}$/.test(code)) return res.redirect('/');
  let name = '';
  try {
    const { data } = await db.supabase.from('users').select('name').eq('id', Number(code.slice(2))).maybeSingle();
    name = data && data.name ? String(data.name).split(' ')[0].slice(0, 30) : '';
  } catch {}
  const target = `/?ref=${encodeURIComponent(code)}&kaynak=davet`;
  const title = name ? `${name} seni NewHal'e davet ediyor 🎁` : 'NewHal\'e davetlisin 🎁';
  const description = 'Mersin Hal Kompleksi cebinde: işletmeler haritada, ücretsiz ilan, esnafla mesajlaşma. Üyelik ücretsiz!';
  res.type('html').send(`<!doctype html><html lang="tr"><head><meta charset="utf-8">
<title>${htmlEsc(title)}</title>
<meta name="robots" content="noindex">
<meta name="description" content="${htmlEsc(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="NewHal">
<meta property="og:title" content="${htmlEsc(title)}">
<meta property="og:description" content="${htmlEsc(description)}">
<meta property="og:url" content="https://newhal.com/u/${code}">
<meta property="og:image" content="https://newhal.com/img/ads/newhal-yatay.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="628">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=${target}">
<script>location.replace(${JSON.stringify(target)});</script>
</head><body><a href="${target}">NewHal'e git</a></body></html>`);
});

// Üyenin davet sonuçları: kaç kişi katıldı, kaç puan kazandı
app.get('/api/profile/referrals', requireAuth, async (req, res) => {
  if (req.user.role !== 'user' || !req.user.id) return res.status(403).json({ error: 'Giriş gerekli' });
  try {
    const { count } = await db.supabase.from('newhal_referrals').select('referred_id', { count: 'exact', head: true }).eq('referrer_id', req.user.id);
    res.json({ count: count || 0, points: (count || 0) * 100, perInvite: 100, code: `NH${req.user.id}` });
  } catch {
    res.json({ count: 0, points: 0, perInvite: 100, code: `NH${req.user.id}` });
  }
});

Object.entries(SHARE_LINKS).forEach(([slug, link]) => {
  app.get(`/${slug}`, (req, res) => {
    const target = `/?kaynak=${link.kaynak}`;
    res.type('html').send(`<!doctype html><html lang="tr"><head><meta charset="utf-8">
<title>${link.title}</title>
<meta name="robots" content="noindex">
<meta name="description" content="${link.description}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="NewHal">
<meta property="og:title" content="${link.title}">
<meta property="og:description" content="${link.description}">
<meta property="og:url" content="https://newhal.com/${slug}">
<meta property="og:image" content="https://newhal.com/img/promo/${link.image}.jpg">
<meta property="og:image:secure_url" content="https://newhal.com/img/promo/${link.image}.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1080">
<meta property="og:image:height" content="1080">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=${target}">
<script>location.replace(${JSON.stringify(target)});</script>
</head><body><a href="${target}">NewHal'e git</a></body></html>`);
  });
});

// ── ADMIN: Etkinlik Kayıtları ─────────────────────────────────
app.get('/api/admin/logs', requireAdmin, async (req, res) => {
  res.json(await db.getLogs());
});

app.delete('/api/admin/logs', requireAdmin, async (req, res) => {
  const ok = await db.clearLogs();
  if (!ok) return res.status(500).json({ error: 'Loglar temizlenemedi' });
  res.json({ message: 'Loglar temizlendi' });
});

// ── ADMIN: Sohbet Geçmişini Temizle ──────────────────────────────
app.delete('/api/admin/chat', requireAdmin, async (req, res) => {
  await db.clearChat();
  res.json({ message: 'Sohbet geçmişi temizlendi' });
});

// ── Android uygulaması (Google Play) ile site bağı ──
// Uygulamanın imza parmak izleri; Google Play'in kendi imza anahtarı da eklenince
// ANDROID_SHA256 ortam değişkenine virgülle yazılır.
const ANDROID_PACKAGE = 'com.newhal.app';
const ANDROID_UPLOAD_SHA256 = '8E:D1:A2:6D:8E:9E:67:D5:E3:52:01:2A:B4:32:B8:17:22:AF:2A:83:7D:0C:C4:04:BA:46:D9:0B:41:CF:DD:D8';
// Google Play'in dağıttığı Android App Bundle sürümlerinin imza sertifikası.
const ANDROID_PLAY_SHA256 = '23:65:24:47:69:8F:CF:93:9A:A2:38:B1:47:79:58:19:D8:47:30:F6:93:BE:28:E8:EF:5D:4C:00:5E:8E:F0:1F';
app.get('/.well-known/assetlinks.json', (req, res) => {
  const prints = [ANDROID_UPLOAD_SHA256, ANDROID_PLAY_SHA256, ...String(process.env.ANDROID_SHA256 || '').split(',')]
    .map(s => s.trim().toUpperCase()).filter(Boolean);
  res.json([{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: [...new Set(prints)] },
  }]);
});

// ── Telefon + şifre ile hesap ve kullanıcı profilleri ──
require('./giris-karti')(app, { db, requireAuth, today: todayInIstanbul, getEconomyRules });
const accounts = require('./accounts')(app, { db, supabase: db.supabase, jwt, JWT_SECRET, requireAuth, getIp, notifyNewMember, awardEconomyPoints });
require('./social')(app, {
  supabase: db.supabase, jwt, JWT_SECRET, requireAuth, sendBrowserPush,
  sendNotificationEmail: emailNotifications.sendNotificationEmail, awardEconomyPoints, guvenlik,
});

// ── Hesabımı sil: kullanıcının hesabı ve kişisel verileri kalıcı olarak silinir ──
// İlanları (resim/video dosyalarıyla) silinir; sahibi olduğu dükkanlar rehberde sahipsiz kalır.
app.delete('/api/profile/me', requireAuth, async (req, res) => {
  if (req.user.role !== 'user' || !req.user.id) return res.status(403).json({ error: 'Kullanıcı girişi gerekli' });
  const userId = req.user.id;
  try {
    const ads = await db.getAds();
    const mine = ads.filter(a => a.owner && a.owner.id === userId);
    if (mine.length) {
      if (!(await db.saveAds(ads.filter(a => !mine.includes(a))))) throw new Error('İlanlar silinemedi');
      for (const ad of mine) await deleteAdFiles(ad);
    }
    for (const pin of await db.getPinsByOwner(userId)) await db.setPinOwner(pin.id, null);
    await db.supabase.from('pins').update({ owner_id: null }).eq('owner_id', userId);
    db.pinsChanged();

    const claims = await getClaims();
    claims.requests = claims.requests.filter(r => r.userId !== userId);
    for (const [pinId, v] of Object.entries(claims.verified)) if (v.userId === userId) delete claims.verified[pinId];
    await saveClaims(claims);

    await accounts.forgetUser(userId);
    await guvenlik.forgetUser(userId);
    await appleGiris.forgetUser(userId);
    await katip.forgetUser(userId);
    const { error } = await db.supabase.from('users').delete().eq('id', userId);
    if (error) throw new Error(error.message);
    await db.logActivity(`Bir kullanıcı hesabını sildi (${mine.length} ilan silindi)`, true);
    res.json({ message: 'Hesabınız ve verileriniz silindi' });
  } catch (err) {
    console.error('Hesap silinemedi:', err.message);
    res.status(500).json({ error: 'Hesap silinemedi, tekrar deneyin' });
  }
});

// ── Arama motoru sayfaları (işletme sayfaları, site haritası) ──
require('./seo')(app, { db, getClaims, siteUrl: SITE_URL });
// Herkese açık ilan API'si (belgesi /api)
require('./api-v1')(app, {
  getAds: async () => (await publicAdsWithEngagement(await getAdsWithFeaturedExpiry(), null)).map(publicAd),
  siteUrl: SITE_URL, adPath: seoHelpers.adPath, isPublicAd: seoHelpers.isPublicAd, getIp,
});
app.get('/api', (req, res) => res.sendFile(path.join(__dirname, 'public', 'api.html')));
// "Kâtibe Sor" yardım asistanı: yazılı ve sesli sohbet, canlı ilan/işletme/ihale araması
const acikVeri = {
  getAds: async () => (await getAdsWithFeaturedExpiry()).filter(seoHelpers.isPublicAd),
  getPins: () => db.getApprovedPins(), getIhaleler: () => getIhaleler(), phonesIn: require('./api-v1').phonesIn,
};
const katipAraclar = require('./katip-araclari')({ ...acikVeri, getWeather: () => loadMersinWeatherStory() });
const katip = require('./katip')(app, {
  db, requireAdmin, requireAuth, getBalance: userPointsBalance, getApiKey: getAnthropicKey, araclar: katipAraclar,
});
// Başka yapay zekaların bilgi alması (MCP ve düz adresler, salt okunur)
require('./yapay-zeka')(app, { ...acikVeri, bul: katipAraclar.bul, siteUrl: SITE_URL, adPath: seoHelpers.adPath, pinPath: seoHelpers.pinPath, getIp });

// ── Proje vitrini (/projevitrini): görüntülendikçe büyüyen proje topları ──
require('./projevitrini')(app, {
  db, webpush,
  vapidAnahtari: async () => { await vapidInitialization; return vapidConfigured ? vapidPublicKey : ''; },
});

// ── Anime dönüştürücü (/anime): sadece sahibi, şifreyle ──
require('./anime')(app, { db });

// ── Viral müzik üretici (/music): sadece sahibi, şifreyle, Kie AI Suno ──
require('./music')(app, { db });

// ── DilKöprü (/dilkopru): yurt dışı öğretmenlerle birebir dil dersi ──
require('./dilkopru')(app, { db });

// ── Son Adacık (/oyun): çok kişilik parti oyunu ──
const oyun = require('./oyun')('/oyun');
app.use((req, res, next) => { if (!oyun.sayfa(req, res)) next(); });

// ── Mersin Sokakları (/mersin): gerçek haritada sürüş ve kurye oyunu ──
const mersinSokaklari = require('./mersin-sokaklari')('/mersin');
app.use((req, res, next) => { if (!mersinSokaklari.sayfa(req, res)) next(); });

// ── Tavaf (/tavaf): Kabe'yi tavaf oyunu ──
const tavaf = require('./tavaf')('/tavaf', { db, getIp });
const tavafOnline = require('./tavaf-online')(['/tavaf/ws', '/ws'], (q) => q.url.startsWith('/tavaf/') || q.headers.host === 'tavaf.cc');
app.use((req, res, next) => { if (tavaf(req, res)) return; if (req.hostname === 'tavaf.cc') return res.status(404).type('text').send('Sayfa bulunamadı'); next(); });

// ── Muz birlikleri sayfası (/muzbir, muzbir.com buraya yönlenir) ──
require('./muzbir')(app, { db, getIp, motorlar: katip.motorlar });

// ── Kripto ödeme sayfası (/payments) ──
require('./payments')(app, { db, requireAdmin, siteUrl: SITE_URL });

// ── Sayfa yönlendirme ─────────────────────────────────────────
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/hesap-silme', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'hesap-silme.html'));
});

// ── Sanal Hal: aynı anda gezen ziyaretçiler (bellekte, kalıcı değil) ──
const halVisitors = new Map();   // oturum → { x, y, dir, name, at }
const HAL_TTL = 8000, HAL_MAX = 300;
app.post('/api/sanal/konum', (req, res) => {
  const sid = String((req.body && req.body.sid) || '').slice(0, 40);
  const x = Number(req.body && req.body.x), y = Number(req.body && req.body.y);
  const now = Date.now();
  for (const [k, v] of halVisitors) if (now - v.at > HAL_TTL) halVisitors.delete(k);
  if (/^[a-z0-9-]{8,40}$/i.test(sid) && Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x < 500 && y < 500) {
    if (halVisitors.has(sid) || halVisitors.size < HAL_MAX) {
      let name = 'Misafir';
      const header = req.headers.authorization;
      if (header) {
        try {
          const u = jwt.verify(header.split(' ')[1], JWT_SECRET);
          if (u.role === 'user' && u.name) name = String(u.name).trim().split(/\s+/)[0].slice(0, 16) || 'Üye';
        } catch {}
      }
      halVisitors.set(sid, { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, dir: req.body.dir < 0 ? -1 : 1, name, at: now });
    }
  }
  const others = [];
  for (const [k, v] of halVisitors) if (k !== sid) others.push({ id: k.slice(0, 8), x: v.x, y: v.y, dir: v.dir, name: v.name });
  const after = Number(req.body && req.body.after) || 0;
  const msgs = halMsgs.filter(m => m.id > after && now - m.at < 10 * 60 * 1000).slice(-30);
  res.set('Cache-Control', 'no-store').json({ count: halVisitors.size, others, msgs, me: sid.slice(0, 8), masalar: damaSummary() });
});
// Sanal Hal sohbeti: yalnız üyeler yazar, son 60 mesaj bellekte tutulur
const halMsgs = [];
let halMsgSeq = 0;
const halMsgLast = new Map();   // üye → son mesaj zamanı
app.post('/api/sanal/mesaj', (req, res) => {
  const text = String((req.body && req.body.text) || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
  if (!text) return res.status(400).json({ error: 'Mesaj boş' });
  if (/https?:\/\/|www\./i.test(text)) return res.status(400).json({ error: 'Sanal halde bağlantı paylaşılamaz' });
  // Üye ise adıyla, değilse "Misafir" olarak yazar; sınır hem oturuma hem bağlantıya göre
  let user = null;
  try { const h = req.headers.authorization; if (h) { const u = jwt.verify(h.split(' ')[1], JWT_SECRET); if (u.role === 'user') user = u; } } catch {}
  const sidFull = String((req.body && req.body.sid) || '');
  if (!/^[a-z0-9-]{8,40}$/i.test(sidFull)) return res.status(400).json({ error: 'Oturum geçersiz' });
  const now = Date.now();
  const keysToCheck = [user ? 'u' + user.id : 's' + sidFull, 'ip' + getIp(req)];
  const gap = user ? 2500 : 4000;
  if (keysToCheck.some(k => now - (halMsgLast.get(k) || 0) < (k.startsWith('ip') ? 1200 : gap))) return res.status(429).json({ error: 'Biraz yavaş yazın' });
  keysToCheck.forEach(k => halMsgLast.set(k, now));
  if (halMsgLast.size > 5000) halMsgLast.clear();
  const sid = sidFull.slice(0, 8);
  const name = user ? (String(user.name || 'Üye').trim().split(/\s+/)[0].slice(0, 16) || 'Üye') : 'Misafir';
  const msg = { id: ++halMsgSeq, from: sid, name, text, at: now };
  halMsgs.push(msg);
  if (halMsgs.length > 60) halMsgs.shift();
  res.json(msg);
});

// Sanal Hal katibi: yönetimin seçtiği günün hikayesi (ilan)
const KATIP_FILE = 'sanal-katip.json';
app.get('/api/sanal/katip', async (req, res) => {
  const saved = await db.getPrivateJson(KATIP_FILE).catch(() => null);
  // Yönetim ilan yerine doğrudan bir resim (örn. günlük fiyat listesi) koyabilir
  if (saved && saved.image) {
    return res.set('Cache-Control', 'no-store').json({ ad: { id: null, title: saved.title || 'Günün hikayesi', body: saved.body || '', images: [saved.image] }, chosen: true, adId: null, image: true, at: saved.at });
  }
  const id = saved && saved.adId;
  const ads = await db.getAds();
  let ad = id && ads.find(a => a.id === id && a.active !== false && !a.pending);
  let chosen = !!ad;
  if (!ad) ad = ads.filter(a => a.active !== false && !a.pending && ((a.images || []).length || a.video)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  res.set('Cache-Control', 'no-store').json({ ad: ad ? publicAd(ad) : null, chosen, adId: id || null, at: saved && saved.at });
});
app.put('/api/admin/sanal/katip', requireAdmin, async (req, res) => {
  const adId = req.body && req.body.adId ? String(req.body.adId) : null;
  if (!(await db.savePrivateJson(KATIP_FILE, { adId, at: new Date().toISOString() }))) return res.status(500).json({ error: 'Kaydedilemedi' });
  res.json({ adId });
});

// ── Sanal Hal kahvehanesi: iki kişilik dama masaları (bellekte) ──
const Dama = require('./public/js/dama-rules.js');
const DAMA_TABLES = 2, DAMA_IDLE = 40000;
const damaTables = Array.from({ length: DAMA_TABLES }, () => ({ board: Dama.init(), turn: 1, seats: { 1: null, '-1': null }, winner: 0, reason: '', last: null, moves: 0 }));
function damaReset(t) { t.board = Dama.init(); t.turn = 1; t.winner = 0; t.reason = ''; t.last = null; t.moves = 0; }
function damaPrune(t) {
  const now = Date.now();
  for (const k of ['1', '-1']) {
    const s = t.seats[k];
    if (s && now - s.at > DAMA_IDLE) {
      t.seats[k] = null;
      if (!t.winner && t.moves > 0 && t.seats[String(-Number(k))]) { t.winner = -Number(k); t.reason = 'Rakip masadan kalktı'; }
    }
  }
  if (!t.seats['1'] && !t.seats['-1']) damaReset(t);
}
function damaView(t, sid) {
  const me = t.seats['1'] && t.seats['1'].sid === sid ? 1 : t.seats['-1'] && t.seats['-1'].sid === sid ? -1 : 0;
  return { board: t.board, turn: t.turn, me, winner: t.winner, reason: t.reason, last: t.last, moves: t.moves,
    white: t.seats['1'] && t.seats['1'].name, black: t.seats['-1'] && t.seats['-1'].name,
    whiteN: Dama.count(t.board, 1), blackN: Dama.count(t.board, -1) };
}
function damaSummary() {
  return damaTables.map(t => { damaPrune(t); return { w: t.seats['1'] && t.seats['1'].name, b: t.seats['-1'] && t.seats['-1'].name, playing: !!(t.seats['1'] && t.seats['-1'] && !t.winner) }; });
}
function halName(req) {
  try { const h = req.headers.authorization; if (h) { const u = jwt.verify(h.split(' ')[1], JWT_SECRET); if (u.role === 'user' && u.name) return String(u.name).trim().split(/\s+/)[0].slice(0, 16) || 'Üye'; } } catch {}
  return 'Misafir';
}
app.post('/api/sanal/dama', (req, res) => {
  const b = req.body || {};
  const sid = String(b.sid || '');
  const t = damaTables[Number(b.masa)];
  if (!t || !/^[a-z0-9-]{8,40}$/i.test(sid)) return res.status(400).json({ error: 'Masa bulunamadı' });
  damaPrune(t);
  const mine = ['1', '-1'].find(k => t.seats[k] && t.seats[k].sid === sid);
  if (mine) t.seats[mine].at = Date.now();
  const fail = (msg) => res.status(400).json({ error: msg, ...damaView(t, sid) });
  if (b.action === 'otur') {
    if (mine) return res.json(damaView(t, sid));
    // başka masada oturuyorsa oradan kalkar
    damaTables.forEach(o => ['1', '-1'].forEach(k => { if (o !== t && o.seats[k] && o.seats[k].sid === sid) o.seats[k] = null; }));
    const want = b.renk === -1 ? '-1' : b.renk === 1 ? '1' : (!t.seats['1'] ? '1' : '-1');
    if (t.seats[want]) return fail('Bu yer dolu');
    if (t.winner) damaReset(t);
    t.seats[want] = { sid, name: halName(req), at: Date.now() };
  } else if (b.action === 'kalk') {
    if (mine) {
      t.seats[mine] = null;
      if (!t.winner && t.moves > 0 && t.seats[String(-Number(mine))]) { t.winner = -Number(mine); t.reason = 'Rakip masadan kalktı'; }
      if (!t.seats['1'] && !t.seats['-1']) damaReset(t);
    }
  } else if (b.action === 'hamle') {
    if (!mine) return fail('Önce masaya oturun');
    if (!t.seats['1'] || !t.seats['-1']) return fail('Rakip bekleniyor');
    if (t.winner) return fail('Oyun bitti');
    if (Number(mine) !== t.turn) return fail('Sıra rakipte');
    const path = Array.isArray(b.path) ? b.path.slice(0, 20).map(p => [Number(p[0]), Number(p[1])]) : [];
    if (path.length < 2 || !Dama.isLegal(t.board, t.turn, path)) return fail('Bu hamle kurala uymuyor');
    t.board = Dama.apply(t.board, path).board;
    t.last = path; t.moves++;
    t.turn = -t.turn;
    if (!Dama.legalMoves(t.board, t.turn).length) { t.winner = -t.turn; t.reason = Dama.count(t.board, t.turn) ? 'Rakibin oynayacak hamlesi kalmadı' : 'Bütün taşlar alındı'; }
  } else if (b.action === 'yeni') {
    if (!mine) return fail('Önce masaya oturun');
    if (t.winner) damaReset(t);
  } else if (b.action === 'pes') {
    if (mine && !t.winner && t.seats['1'] && t.seats['-1']) { t.winner = -Number(mine); t.reason = 'Rakip pes etti'; }
  }
  res.set('Cache-Control', 'no-store').json(damaView(t, sid));
});

// ── "Malım var" bağırması: halde herkes duyar, aynı anda ilan olarak yayınlanır ──
const halShoutLast = new Map();
const cleanLine = (v, n) => String(v || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
app.post('/api/sanal/bagir', async (req, res) => {
  // Üye ilanı hemen yayınlanır; misafirin ilanı yönetim onayına düşer
  let user = null;
  try { const h = req.headers.authorization; if (h) { const u = jwt.verify(h.split(' ')[1], JWT_SECRET); if (u.role === 'user' && u.id) user = u; } } catch {}
  req.user = user || { id: null, name: 'Misafir' };
  const sidFull = String((req.body && req.body.sid) || '');
  if (!user && !/^[a-z0-9-]{8,40}$/i.test(sidFull)) return res.status(400).json({ error: 'Oturum geçersiz' });
  const urun = cleanLine(req.body.urun, 40), miktar = cleanLine(req.body.miktar, 30), yer = cleanLine(req.body.yer, 40), not = cleanLine(req.body.not, 160);
  if (!urun || !miktar) return res.status(400).json({ error: 'Ürün ve miktar yazın' });
  if (/https?:\/\/|www\./i.test(`${urun} ${miktar} ${yer} ${not}`)) return res.status(400).json({ error: 'Bağlantı paylaşılamaz' });
  const now = Date.now();
  const limitKeys = user ? ['u' + user.id] : ['s' + sidFull, 'ip' + getIp(req)];
  if (limitKeys.some(k => now - (halShoutLast.get(k) || 0) < 5 * 60 * 1000)) return res.status(429).json({ error: '5 dakikada bir bağırabilirsiniz' });
  const ads = await db.getAds();
  const dayAgo = new Date(now - DAY_MS).toISOString();
  if (user && ads.filter(a => a.owner && a.owner.id === user.id && a.created_at > dayAgo).length >= USER_MAX_ADS_PER_DAY) {
    return res.status(429).json({ error: `Günde en fazla ${USER_MAX_ADS_PER_DAY} ilan verebilirsiniz` });
  }
  if (!user && ads.filter(a => a.source && a.source.type === 'sanal-hal-misafir' && a.created_at > dayAgo).length >= 60) {
    return res.status(429).json({ error: 'Bugün çok bağırıldı, yarın tekrar deneyin' });
  }
  limitKeys.forEach(k => halShoutLast.set(k, now));
  if (halShoutLast.size > 5000) halShoutLast.clear();
  let fullName = 'Misafir';
  if (user) { const { data: owner } = await db.supabase.from('users').select('name').eq('id', user.id).maybeSingle(); fullName = (owner && owner.name) || user.name || 'Kullanıcı'; }
  const title = `${miktar} ${urun} var${yer ? ` · ${yer}` : ''}`.slice(0, 120);
  const body = [`📣 ${miktar} ${urun} var!`, yer ? `📍 Yer: ${yer}` : '', not, '', 'Sanal Hal\'den bağırarak verildi.'].filter((l, i, a) => l || (i && a[i - 1])).join('\n').trim();
  const created = { id: crypto.randomUUID(), title, body, images: [], video: null, featured: false, active: true,
    ...(user ? { owner: { id: user.id, name: fullName } } : { pending: true }),
    created_at: new Date().toISOString(), source: { type: user ? 'sanal-hal' : 'sanal-hal-misafir' } };
  if (!(await db.saveAds([created, ...ads]))) return res.status(500).json({ error: 'İlan kaydedilemedi' });
  if (user) void notifyAdAlerts(created);
  const name = String(fullName).trim().split(/\s+/)[0].slice(0, 16) || 'Üye';
  const sid = String(req.body.sid || '').slice(0, 8);
  const msg = { id: ++halMsgSeq, from: sid, name, text: `📣 ${miktar} ${urun} var!${yer ? ` Yer: ${yer}.` : ''}${not ? ` ${not}` : ''}`.slice(0, 200), at: now, shout: true, ...(user ? { adId: created.id } : {}) };
  halMsgs.push(msg);
  if (halMsgs.length > 60) halMsgs.shift();
  const reward = user ? await awardEconomyPoints(user.id, 'ad_created', `ad:${created.id}`).catch(() => ({ amount: 0 })) : { amount: 0 };
  res.json({ msg, adId: created.id, pending: !user, points_awarded: reward.amount || 0 });
});

// ── Kahvehane "Aranıyor" panosu: alıcılar ne aradığını yazar, satıcılar cevap verir ──
const PANO_FILE = 'sanal-pano.json', PANO_MAX = 40, PANO_DAYS = 14;
async function getPano() {
  const list = (await db.getPrivateJson(PANO_FILE).catch(() => null)) || [];
  const cut = Date.now() - PANO_DAYS * DAY_MS;
  return (Array.isArray(list) ? list : []).filter(p => Date.parse(p.at) > cut);
}
const panoPublic = (list, who) => list.map(p => ({ id: p.id, name: p.name, text: p.text, at: p.at, mine: !!who && p.who === who,
  replies: (p.replies || []).map(r => ({ name: r.name, text: r.text, at: r.at, mine: !!who && r.who === who })) }));
// Panoda yazan: üye (u12) ya da misafir oturumu (s...)
function panoWho(req) {
  try { const h = req.headers.authorization; if (h) { const u = jwt.verify(h.split(' ')[1], JWT_SECRET); if (u.role === 'user' && u.id) return { who: 'u' + u.id, uid: u.id, name: String(u.name || 'Üye').trim().split(/\s+/)[0].slice(0, 16) || 'Üye' }; if (u.role === 'admin') return { who: 'admin', admin: true, name: 'Yönetim' }; } } catch {}
  const sid = String((req.body && req.body.sid) || req.query.sid || '');
  return /^[a-z0-9-]{8,40}$/i.test(sid) ? { who: 's' + sid, uid: null, name: 'Misafir' } : null;
}
function viewerUid(req) {
  try { const h = req.headers.authorization; if (h) { const u = jwt.verify(h.split(' ')[1], JWT_SECRET); if (u.role === 'user') return u.id; } } catch {}
  return null;
}
const panoLast = new Map();
app.get('/api/sanal/pano', async (req, res) => {
  const w = panoWho(req);
  res.set('Cache-Control', 'no-store').json(panoPublic(await getPano(), w && w.who));
});
app.post('/api/sanal/pano', async (req, res) => {
  const w = panoWho(req);
  if (!w) return res.status(400).json({ error: 'Sayfayı yenileyip tekrar deneyin' });
  const text = cleanLine(req.body.text, 200);
  if (text.length < 5) return res.status(400).json({ error: 'Ne aradığınızı yazın' });
  if (/https?:\/\/|www\./i.test(text)) return res.status(400).json({ error: 'Bağlantı paylaşılamaz' });
  const now = Date.now(), keys = ['p' + w.who, 'pip' + getIp(req)];
  if (keys.some(k => now - (panoLast.get(k) || 0) < 60 * 1000)) return res.status(429).json({ error: 'Biraz bekleyip tekrar yazın' });
  keys.forEach(k => panoLast.set(k, now));
  if (panoLast.size > 5000) panoLast.clear();
  const list = await getPano();
  const name = w.name;
  list.unshift({ id: crypto.randomUUID(), who: w.who, uid: w.uid, name, text, at: new Date().toISOString(), replies: [] });
  if (!(await db.savePrivateJson(PANO_FILE, list.slice(0, PANO_MAX)))) return res.status(500).json({ error: 'Kaydedilemedi' });
  const msg = { id: ++halMsgSeq, from: String(req.body.sid || '').slice(0, 8), name, text: `📌 Panoya yazdı: ${text}`.slice(0, 200), at: now, pano: true };
  halMsgs.push(msg); if (halMsgs.length > 60) halMsgs.shift();
  res.json(panoPublic(list.slice(0, PANO_MAX), w.who));
});
app.post('/api/sanal/pano/:id/cevap', async (req, res) => {
  const w = panoWho(req);
  if (!w) return res.status(400).json({ error: 'Sayfayı yenileyip tekrar deneyin' });
  const text = cleanLine(req.body.text, 200);
  if (text.length < 2) return res.status(400).json({ error: 'Cevap boş' });
  if (/https?:\/\/|www\./i.test(text)) return res.status(400).json({ error: 'Bağlantı paylaşılamaz' });
  const now = Date.now(), keys = ['c' + w.who, 'cip' + getIp(req)];
  if (keys.some(k => now - (panoLast.get(k) || 0) < 15 * 1000)) return res.status(429).json({ error: 'Biraz bekleyip tekrar yazın' });
  keys.forEach(k => panoLast.set(k, now));
  const list = await getPano();
  const post = list.find(p => p.id === req.params.id);
  if (!post) return res.status(404).json({ error: 'İlan bulunamadı' });
  post.replies = (post.replies || []).slice(-29);
  const name = w.name;
  post.replies.push({ who: w.who, uid: w.uid, name, text, at: new Date().toISOString() });
  if (!(await db.savePrivateJson(PANO_FILE, list))) return res.status(500).json({ error: 'Kaydedilemedi' });
  if (post.uid && post.uid !== w.uid) {
    db.supabase.from('user_notifications').insert({ recipient_id: post.uid, actor_id: w.uid || null, type: 'announcement',
      title: '📌 Sanal Hal panosundaki ilanınıza cevap geldi', body: `${name}: ${text}`.slice(0, 300) }).then(() => {}, () => {});
  }
  res.json(panoPublic(list, w.who));
});
app.post('/api/sanal/pano/:id/sil', async (req, res) => {
  const w = panoWho(req);
  const list = await getPano();
  const post = list.find(p => p.id === req.params.id);
  if (!post) return res.status(404).json({ error: 'İlan bulunamadı' });
  if (!w || (post.who !== w.who && !w.admin)) return res.status(403).json({ error: 'Yalnız kendi ilanınızı silebilirsiniz' });
  const next = list.filter(p => p !== post);
  if (!(await db.savePrivateJson(PANO_FILE, next))) return res.status(500).json({ error: 'Silinemedi' });
  res.json(panoPublic(next, w.who));
});

app.post('/api/sanal/cikis', (req, res) => {
  halVisitors.delete(String((req.body && req.body.sid) || ''));
  res.json({ ok: true });
});

// ── Tarım ihaleleri: İhaleSoft'un herkese açık RSS akışından sebze meyve ihaleleri birikir ──
const IHALE_FILE = 'tarim-ihaleleri.json';
const IHALE_RSS = 'https://www.ihalesoft.com/rss';
const IHALE_RX = /(?:^|[^a-zçğıöşü])(?:sebze|meyve|meyva|narenciye|yaş gıda|patates|soğan|domates|salatalık|biber|limon|portakal|mandalina|elma|armut|muz|üzüm|karpuz|kavun|marul|ıspanak|havuç|lahana|kuru ?(soğan|sarımsak)|sarımsak|hububat|buğday|arpa|mısır|fındık|ceviz|zeytin|çilek|kiraz|nar\b|ayva|şeftali|kayısı|erik|pırasa|kabak|patlıcan)/i;
let ihaleCache = null, ihaleCacheAt = 0;
async function getIhaleler(fresh) {
  if (fresh || !ihaleCache || Date.now() - ihaleCacheAt > 5 * 60 * 1000) { ihaleCache = (await db.getPrivateJson(IHALE_FILE)) || []; ihaleCacheAt = Date.now(); }
  return ihaleCache;
}
const ihaleXml = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
function parseIhaleItem(xml) {
  const tag = t => { const m = xml.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)); return m ? ihaleXml(m[1]) : ''; };
  const title = tag('title'), link = tag('link'), desc = tag('description'), category = tag('category');
  if (!title || !/^https:\/\/www\.ihalesoft\.com\/ihale\//.test(link)) return null;
  // "Açıklama — Kurum · İl · İhale: 25.11.2026 12:00"
  const [about, tail = ''] = desc.split(' — ');
  const parts = tail.split(' · ');
  const dm = tail.match(/İhale:\s*(\d{2})\.(\d{2})\.(\d{4})\s*(\d{2}):(\d{2})/);
  const date = dm ? new Date(`${dm[3]}-${dm[2]}-${dm[1]}T${dm[4]}:${dm[5]}:00+03:00`).toISOString() : null;
  return {
    id: link.split('-').pop().slice(0, 20), title: title.slice(0, 200), about: (about || '').slice(0, 400),
    org: (parts[0] || '').slice(0, 200), city: (parts[1] || '').replace(/İhale:.*$/, '').trim().slice(0, 60),
    date, category: category.slice(0, 40), link, seen: new Date().toISOString(),
  };
}
async function collectIhaleler() {
  try {
    const r = await fetch(IHALE_RSS, { headers: { 'User-Agent': 'NewHal/1.0 (+https://newhal.com)' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) return;
    const xml = await r.text();
    const items = (xml.match(/<item>[\s\S]*?<\/item>/g) || []).map(parseIhaleItem).filter(Boolean)
      .filter(i => IHALE_RX.test(`${i.title} ${i.about}`) && !/satış|kiraya|kiralama/i.test(i.title));
    const list = await getIhaleler(true);
    const known = new Set(list.map(i => i.id));
    const fresh = items.filter(i => !known.has(i.id));
    const cutoff = Date.now() - 24 * 3600 * 1000;
    const next = [...fresh, ...list].filter(i => !i.date || new Date(i.date).getTime() > cutoff).slice(0, 600);
    if (fresh.length || next.length !== list.length) {
      ihaleCache = next;
      await db.savePrivateJson(IHALE_FILE, next);
    }
  } catch (e) { console.error('İhale akışı okunamadı:', e.message); }
}
setTimeout(collectIhaleler, 15000);
setInterval(collectIhaleler, 20 * 60 * 1000);
app.get('/api/ihaleler', async (req, res) => {
  const now = Date.now();
  const list = (await getIhaleler()).filter(i => !i.date || new Date(i.date).getTime() > now - 3600 * 1000)
    .sort((a, b) => String(a.date || '9').localeCompare(String(b.date || '9')));
  res.set('Cache-Control', 'public, max-age=300').json(list);
});

// ── Haftalık bülten: her pazartesi geçen haftanın fiyatları, yeni ilanlar ve yeni ihaleler ──
const BULTEN_FILE = 'haftalik-bulten.json';
async function buildBulten() {
  const now = Date.now(), weekAgo = now - 7 * 24 * 3600 * 1000;
  const ads = (await db.getAds()).filter(a => a.active !== false && !a.pending && a.created_at && new Date(a.created_at).getTime() > weekAgo)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const ai = a => (a.source && a.source.ai) || {};
  const PRODUCTS = ['domates', 'salatalık', 'biber', 'patlıcan', 'kabak', 'fasulye', 'marul', 'ıspanak', 'lahana', 'karnabahar', 'brokoli', 'havuç', 'patates', 'soğan', 'sarımsak', 'pırasa', 'mantar', 'portakal', 'mandalina', 'limon', 'greyfurt', 'elma', 'armut', 'ayva', 'nar', 'muz', 'üzüm', 'çilek', 'kivi', 'avokado', 'ceviz', 'fındık', 'zeytin', 'kestane', 'hurma', 'karpuz', 'kavun', 'trabzon hurması', 'kayısı', 'şeftali', 'erik', 'kiraz', 'turp', 'pancar', 'bamya', 'enginar'];
  const textOf = a => `${a.title || ''} ${a.body || ''}`.replace(/🎬 Video:\S+|https?:\/\/\S+/g, ' ');
  const productOf = a => {
    if (ai(a).product) return String(ai(a).product).trim().toLocaleLowerCase('tr-TR');
    const t = textOf(a).toLocaleLowerCase('tr-TR');
    return PRODUCTS.find(w => new RegExp(`(?:^|[^a-zçğıöşü])${w}`).test(t)) || '';
  };
  const priceOf = a => {
    if (ai(a).price && /\d/.test(ai(a).price)) return String(ai(a).price);
    const m = textOf(a).match(/(?<![\d.,])(?:\d{1,3}(?:\.\d{3})+|\d{1,5})(?:,\d{1,2})?\s*(?:tl|₺|lira)\b(?:\s*\/?\s*(?:kg|kilo|ton|kasa|adet))?|₺\s*\d{1,4}(?:[.,]\d{1,2})?/i);
    return m ? m[0].trim() : '';
  };
  const titleOf = a => String(a.title || '').trim() || String(a.body || '').split('\n').map(x => x.trim()).find(x => x && !x.startsWith('🎬')) || '';
  const prices = [];
  const seen = new Set();
  for (const a of ads) {
    const product = productOf(a), price = priceOf(a);
    if (!product || !price) continue;
    const key = `${product}|${price}`;
    if (seen.has(key)) continue;
    seen.add(key);
    prices.push({ product: product.slice(0, 60), price: price.slice(0, 60), location: String(ai(a).location || '').slice(0, 60), kind: ai(a).kind || '', id: a.id });
    if (prices.length >= 15) break;
  }
  const counts = {};
  for (const a of ads) { const k = productOf(a); if (k) counts[k] = (counts[k] || 0) + 1; }
  const topProducts = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, n]) => ({ name, n }));
  const newAds = ads.filter(a => titleOf(a)).slice(0, 10).map(a => ({ id: a.id, title: titleOf(a).slice(0, 120), location: String(ai(a).location || '').slice(0, 60) }));
  const ihaleler = (await getIhaleler()).filter(i => i.date && new Date(i.date).getTime() > now);
  const newIhale = ihaleler.filter(i => i.seen && new Date(i.seen).getTime() > weekAgo);
  const ihaleList = [...ihaleler].sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(0, 8)
    .map(i => ({ title: i.title, org: i.org, city: i.city, date: i.date, link: i.link }));
  const fmtDay = d => new Date(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' });
  return {
    week: todayInIstanbul(), range: `${fmtDay(weekAgo)} - ${fmtDay(now)}`, createdAt: new Date(now).toISOString(),
    adCount: ads.length, ihaleNew: newIhale.length, ihaleOpen: ihaleler.length,
    prices, topProducts, newAds, ihaleList,
  };
}
function bultenText(b) {
  const lines = [`🌱 NewHal haftalık bülten (${b.range})`, ''];
  lines.push(`📢 Geçen hafta ${b.adCount} yeni ilan eklendi.`);
  if (b.topProducts.length) lines.push(`En çok ilan: ${b.topProducts.slice(0, 5).map(p => `${p.name} (${p.n})`).join(', ')}`);
  if (b.prices.length) {
    lines.push('', '💰 İlanlardaki fiyatlar:');
    b.prices.slice(0, 8).forEach(p => lines.push(`• ${p.product}: ${p.price}${p.location ? ` (${p.location})` : ''}`));
  }
  lines.push('', `🏛️ ${b.ihaleNew} yeni sebze meyve ihalesi, toplam ${b.ihaleOpen} açık ihale var.`);
  b.ihaleList.slice(0, 3).forEach(i => lines.push(`• ${i.title} (${(i.city || '').split(' / ')[0]})`));
  lines.push('', 'Tamamı: https://newhal.com/bulten');
  return lines.join('\n');
}
let bultenCache = null;
async function getBulten() {
  if (!bultenCache) bultenCache = (await db.getPrivateJson(BULTEN_FILE)) || null;
  return bultenCache;
}
async function sendBulten(b) {
  const title = `Haftalık bülten: ${b.adCount} yeni ilan, ${b.ihaleNew} yeni ihale`;
  const body = bultenText(b);
  const users = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.supabase.from('users').select('id,email').order('id', { ascending: true }).range(offset, offset + 999);
    if (error) throw new Error('Kullanıcı listesi alınamadı');
    users.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const ids = users.map(u => u.id);
  for (let offset = 0; offset < ids.length; offset += 500) {
    const rows = ids.slice(offset, offset + 500).map(recipient_id => ({ recipient_id, actor_id: null, type: 'announcement', title, body }));
    const { error } = await db.supabase.from('user_notifications').insert(rows);
    if (error) console.error('Bülten bildirimi yazılamadı:', error.message);
  }
  await sendBrowserPushMany(ids, { title, body: 'Geçen haftanın fiyatları, yeni ilanlar ve ihaleler', url: '/bulten', tag: `bulten-${b.week}` });
  const email = await emailNotifications.sendNotificationEmails(users, { subject: `NewHal ${title}`, title, body, path: '/bulten' });
  return { users: ids.length, email };
}
async function runBulten(force) {
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Istanbul', weekday: 'short', hour: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).map(p => [p.type, p.value]));
    if (!force && !(parts.weekday === 'Mon' && Number(parts.hour) >= 9)) return null;
    const last = await getBulten();
    if (!force && last && last.week === todayInIstanbul()) return null;
    const b = await buildBulten();
    b.text = bultenText(b);
    bultenCache = b;
    await db.savePrivateJson(BULTEN_FILE, b);
    b.sent = await sendBulten(b);
    await db.savePrivateJson(BULTEN_FILE, b);
    sendTelegram(`📰 <b>Haftalık bülten gönderildi</b>\n${b.adCount} ilan · ${b.ihaleNew} yeni ihale · ${b.sent.users} üyeye bildirim · e-posta: ${b.sent.email.sent} gitti\nWhatsApp grubuna atmak için: https://newhal.com/bulten`).catch(() => {});
    return b;
  } catch (e) { console.error('Haftalık bülten hazırlanamadı:', e.message); return null; }
}
setTimeout(() => runBulten(false), 60 * 1000);
setInterval(() => runBulten(false), 15 * 60 * 1000);
app.get('/api/bulten', async (req, res) => {
  let b = await getBulten();
  if (!b) { b = await buildBulten(); b.text = bultenText(b); b.preview = true; }
  const { sent, ...pub } = b;
  res.set('Cache-Control', 'public, max-age=300').json(pub);
});
app.post('/api/admin/bulten/gonder', requireAdmin, async (req, res) => {
  const b = await runBulten(true);
  if (!b) return res.status(500).json({ error: 'Bülten hazırlanamadı' });
  res.json({ ok: true, sent: b.sent });
});

// Eski adres yeni adrese yönlenir
app.get('/sanalofis', (req, res) => res.redirect(301, '/sanalhal' + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '')));

for (const sayfa of ['hakkimizda', 'iletisim', 'kullanim-sartlari', 'sanalhal', 'ihaleler', 'hasat-takvimi', 'bulten', 'katibesor']) {
  app.get(`/${sayfa}`, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', `${sayfa}.html`));
  });
}

app.get('/gizlilik', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'gizlilik.html'));
});

// En son: beklenmeyen hatalarda düzgün cevap
app.use((err, req, res, next) => {
  console.error('İstek hatası:', req.method, req.path, err && err.message ? err.message : err);
  if (res.headersSent) return next(err);
  const wantsJson = req.path.startsWith('/api/');
  // Bozuk istek gibi istemci hataları (4xx) kendi koduyla döner
  const status = Number(err && (err.status || err.statusCode));
  if (status >= 400 && status < 500) return res.status(status).json({ error: 'İstek anlaşılamadı' });
  res.status(500);
  if (wantsJson) return res.json({ error: 'Bir sorun oluştu, lütfen biraz sonra tekrar deneyin' });
  res.redirect('/?error=server');
});

const httpSunucusu = app.listen(PORT, () => {
  console.log(`\n✅ NewHal sunucusu çalışıyor!`);
  console.log(`🌐 Ana site   : http://localhost:${PORT}`);
  console.log(`🔐 Admin panel: http://localhost:${PORT}/admin\n`);
  loadMersinWeatherStory();
  scheduleMersinWeatherRefresh();
});
oyun.bagla(httpSunucusu);
tavafOnline.bagla(httpSunucusu);
mersinSokaklari.bagla(httpSunucusu);
httpSunucusu.on('upgrade', (req, soket) => { if (!['/oyun/ws', '/mersin/ws'].includes(req.url.split('?')[0]) && !tavafOnline.bizim(req)) soket.destroy(); });
