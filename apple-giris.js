'use strict';
// "Apple ile Giriş" (iPhone uygulaması). Uygulama Apple'dan imzalı kimlik belgesi alır, burada doğrulanır.
// Hesap bağları gizli depoda apple-accounts.json: { [apple sub]: { userId, refresh } }
// Hesap silinince Apple'daki yetki de geri alınır. Bunun için APNS_KEY ile aynı anahtarda
// "Sign in with Apple" de açık olmalı; değilse giriş çalışır, yalnız bu son adım atlanır.
const crypto = require('crypto');
const FILE = 'apple-accounts.json';
const BUNDLE = () => String(process.env.APNS_BUNDLE_ID || 'com.newhal.app').trim();

module.exports = function registerApple(app, { db, jwt, JWT_SECRET, awardEconomyPoints, notifyNewMember, todayInIstanbul }) {
  let keys = [], keysAt = 0;
  async function appleKey(kid) {
    const find = () => keys.find(k => k.kid === kid);
    if (!find() && Date.now() - keysAt > 60e3 || Date.now() - keysAt > 864e5) {
      const r = await fetch('https://appleid.apple.com/auth/keys', { signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error('Apple anahtarları alınamadı');
      keys = (await r.json()).keys || []; keysAt = Date.now();
    }
    const jwk = find();
    if (!jwk) throw new Error('Apple anahtarı bulunamadı');
    return crypto.createPublicKey({ key: jwk, format: 'jwk' });
  }
  async function verify(token, nonce) {
    const head = jwt.decode(token, { complete: true });
    if (!head || !head.header.kid) throw new Error('Geçersiz belge');
    const p = jwt.verify(token, await appleKey(head.header.kid), { algorithms: ['RS256'], issuer: 'https://appleid.apple.com', audience: BUNDLE() });
    if (p.nonce !== crypto.createHash('sha256').update(nonce).digest('hex')) throw new Error('Belge eşleşmedi');
    return p;
  }
  function clientSecret() {
    const key = String(process.env.APNS_KEY || '').replace(/\\n/g, '\n').trim();
    const kid = String(process.env.APNS_KEY_ID || '').trim(), team = String(process.env.APNS_TEAM_ID || '').trim();
    if (!key || !kid || !team) return null;
    return jwt.sign({}, key, { algorithm: 'ES256', keyid: kid, issuer: team, subject: BUNDLE(), audience: 'https://appleid.apple.com', expiresIn: '5m' });
  }
  const appleCall = (path, fields) => fetch(`https://appleid.apple.com/auth/${path}`, {
    method: 'POST', body: new URLSearchParams({ client_id: BUNDLE(), client_secret: clientSecret(), ...fields }), signal: AbortSignal.timeout(10000),
  });
  async function refreshTokenFor(code) {
    try {
      if (!code || !clientSecret()) return '';
      const r = await appleCall('token', { code, grant_type: 'authorization_code' });
      if (!r.ok) { console.error('Apple yetkisi alınamadı:', r.status); return ''; }
      return (await r.json()).refresh_token || '';
    } catch (err) { console.error('Apple yetkisi alınamadı:', err.message); return ''; }
  }

  let links = null;
  const load = async () => (links = links || (await db.getPrivateJson(FILE)) || {});
  const users = () => db.supabase.from('users');

  app.post('/api/auth/apple', async (req, res) => {
    const { identityToken, nonce, code, name } = req.body || {};
    let p;
    try { p = await verify(String(identityToken || ''), String(nonce || '')); }
    catch (err) { console.error('Apple girişi doğrulanamadı:', err.message); return res.status(401).json({ error: 'Apple ile giriş doğrulanamadı, tekrar deneyin' }); }
    try {
      const all = await load();
      const link = all[p.sub];
      const verifiedEmail = p.email && String(p.email_verified) === 'true' ? String(p.email).toLowerCase() : '';
      let user = null, created = false;
      if (link) user = (await users().select('*').eq('id', link.userId).maybeSingle()).data;
      if (!user) user = (await users().select('*').eq('google_id', `apple:${p.sub}`).maybeSingle()).data;
      // Aynı e-postayla Google'dan üye olmuşsa o hesaba girer, ikinci hesap açılmaz
      if (!user && verifiedEmail) user = ((await users().select('*').eq('email', verifiedEmail).limit(1)).data || [])[0];
      if (!user) {
        const clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        const r = await users().insert({ google_id: `apple:${p.sub}`, name: clean || 'NewHal Üyesi', email: verifiedEmail, avatar: '' }).select().single();
        if (r.error || !r.data) throw new Error(r.error ? r.error.message : 'hesap açılamadı');
        user = r.data; created = true;
      }
      const refresh = (await refreshTokenFor(String(code || ''))) || (link && link.refresh) || '';
      if (!link || link.userId !== user.id || link.refresh !== refresh) {
        all[p.sub] = { userId: user.id, refresh };
        if (!(await db.savePrivateJson(FILE, all))) console.error('Apple hesap bağı kaydedilemedi');
      }
      const { data: daily } = await db.supabase.rpc('newhal_award_daily_login', { p_user_id: user.id, p_day_key: todayInIstanbul() });
      let welcome = 0;
      if (created) {
        welcome = (await awardEconomyPoints(user.id, 'welcome_bonus', `welcome:${user.id}`)).amount;
        notifyNewMember(user).catch(err => console.error('Yeni üye Telegram bildirimi gönderilemedi:', err.message));
      }
      const token = jwt.sign({ id: user.id, name: user.name, email: user.email, role: 'user' }, JWT_SECRET, { expiresIn: '30d' });
      res.set('Cache-Control', 'no-store').json({ token, name: user.name, points: daily === true ? 100 : 0, welcome });
    } catch (err) {
      console.error('Apple girişi tamamlanamadı:', err.message);
      res.status(500).json({ error: 'Giriş tamamlanamadı, tekrar deneyin' });
    }
  });

  async function forgetUser(userId) {
    const all = await load();
    let changed = false;
    for (const [sub, link] of Object.entries(all)) if (Number(link.userId) === Number(userId)) {
      if (link.refresh && clientSecret()) {
        try { await appleCall('revoke', { token: link.refresh, token_type_hint: 'refresh_token' }); }
        catch (err) { console.error('Apple yetkisi geri alınamadı:', err.message); }
      }
      delete all[sub]; changed = true;
    }
    if (changed) await db.savePrivateJson(FILE, all);
  }
  return { forgetUser };
};
