'use strict';
// İçerik şikayeti ve kullanıcı engelleme (site + mağaza uygulamaları)
//  - Şikayetler "reports" tablosuna işletmesiz kayıt olarak düşer, yönetimdeki Hata Bildirimleri'nde görünür.
//  - Engeller gizli depoda user-blocks.json: { [userId]: [engellenen userId, ...] }
const BLOCKS_FILE = 'user-blocks.json';
const MAX_BLOCKS = 500;
const REPORTS_PER_HOUR = 20;
const TYPES = { ad: 'İlan', ad_comment: 'İlan yorumu', pin: 'İşletme', pin_comment: 'İşletme yorumu', user: 'Üye', chat: 'Sohbet mesajı', message: 'Özel mesajlaşma' };
const REASONS = { spam: 'Spam ya da dolandırıcılık', hakaret: 'Hakaret, nefret ya da taciz', yasadisi: 'Yasa dışı ürün ya da içerik', mustehcen: 'Müstehcen ya da şiddet içeren', yaniltici: 'Yanlış ya da yanıltıcı bilgi', diger: 'Diğer' };

module.exports = function registerSafety(app, { db, requireAuth, getIp, sendTelegram, tgEsc }) {
  let cache = null;
  const load = async () => (cache = cache || (await db.getPrivateJson(BLOCKS_FILE)) || {});
  const validId = v => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };
  const clean = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);
  const requireMember = (req, res, next) => requireAuth(req, res, () =>
    req.user.role === 'user' && validId(req.user.id) ? next() : res.status(403).json({ error: 'Kullanıcı girişi gerekli' }));

  const blockedIds = async userId => (await load())[userId] || [];
  // İki taraftan biri diğerini engellediyse mesajlaşamazlar
  const isBlocked = async (a, b) => (await blockedIds(a)).includes(Number(b)) || (await blockedIds(b)).includes(Number(a));

  async function setBlocks(userId, ids) {
    const all = await load();
    const before = all[userId];
    if (ids.length) all[userId] = ids; else delete all[userId];
    if (await db.savePrivateJson(BLOCKS_FILE, all)) return true;
    if (before) all[userId] = before; else delete all[userId];
    return false;
  }

  app.get('/api/blocks', requireMember, async (req, res) => {
    const ids = await blockedIds(req.user.id);
    if (!ids.length) return res.json([]);
    const { data, error } = await db.supabase.from('users').select('id,name').in('id', ids);
    if (error) return res.status(500).json({ error: 'Engellenenler açılamadı' });
    res.json(data || []);
  });

  app.put('/api/blocks/:id', requireMember, async (req, res) => {
    const target = validId(req.params.id);
    if (!target || target === Number(req.user.id)) return res.status(400).json({ error: 'Bu kullanıcı engellenemez' });
    const { data: person } = await db.supabase.from('users').select('id,name').eq('id', target).maybeSingle();
    if (!person) return res.status(404).json({ error: 'Kullanıcı bulunamadı' });
    const ids = await blockedIds(req.user.id);
    if (!ids.includes(target)) {
      if (ids.length >= MAX_BLOCKS) return res.status(400).json({ error: 'Engel listeniz dolu' });
      if (!(await setBlocks(req.user.id, [...ids, target]))) return res.status(500).json({ error: 'Kullanıcı engellenemedi' });
      // Karşılıklı takip de kalkar
      await db.supabase.from('user_follows').delete().eq('follower_id', req.user.id).eq('following_id', target);
      await db.supabase.from('user_follows').delete().eq('follower_id', target).eq('following_id', req.user.id);
    }
    res.json(person);
  });

  app.delete('/api/blocks/:id', requireMember, async (req, res) => {
    const ids = await blockedIds(req.user.id);
    if (!(await setBlocks(req.user.id, ids.filter(id => id !== Number(req.params.id))))) return res.status(500).json({ error: 'Engel kaldırılamadı' });
    res.json({ ok: true });
  });

  const recent = new Map();
  app.post('/api/content-reports', requireMember, async (req, res) => {
    const type = TYPES[req.body.type];
    const reason = REASONS[req.body.reason];
    const ref = clean(req.body.ref, 80);
    if (!type || !reason || !ref) return res.status(400).json({ error: 'Şikayet nedeni seçin' });
    const times = (recent.get(req.user.id) || []).filter(t => t > Date.now() - 3600e3);
    if (times.length >= REPORTS_PER_HOUR) return res.status(429).json({ error: 'Çok sık şikayet gönderdiniz, biraz sonra deneyin' });
    const excerpt = clean(req.body.excerpt, 300);
    const note = clean(req.body.note, 500);
    const message = `🚩 ${type} şikayeti (${ref}): ${reason}${note ? `. Not: ${note}` : ''}${excerpt ? ` | İçerik: "${excerpt}"` : ''} | Bildiren: ${req.user.name || 'Üye'} (#${req.user.id})`;
    const { error } = await db.supabase.from('reports').insert({ pin_id: null, ip: getIp(req), message });
    if (error) { console.error('Şikayet kaydedilemedi:', error.message); return res.status(500).json({ error: 'Şikayet gönderilemedi, tekrar deneyin' }); }
    recent.set(req.user.id, [...times, Date.now()]);
    Promise.resolve(sendTelegram(tgEsc(message))).catch(() => {});
    res.status(201).json({ ok: true });
  });

  async function forgetUser(userId) {
    const all = await load();
    const id = Number(userId);
    let changed = !!all[id];
    delete all[id];
    for (const k of Object.keys(all)) if (all[k].includes(id)) { all[k] = all[k].filter(x => x !== id); if (!all[k].length) delete all[k]; changed = true; }
    if (changed) await db.savePrivateJson(BLOCKS_FILE, all);
  }

  return { blockedIds, isBlocked, forgetUser };
};
