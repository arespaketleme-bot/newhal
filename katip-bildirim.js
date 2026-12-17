// Günlük Kâtip hatırlatması: bildirim izni veren herkese günde bir kez "Yenilikleri Kâtibe sorun" bildirimi.
// Açık/kapalı, saat ve mesajlar yönetim panelinden değiştirilir. Mesajlar her gün sırayla döner.
const FILE = 'katip-gunluk-bildirim.json';
const LAST_HOUR = 22;          // sunucu geç uyanırsa gece bildirim atılmaz
const MAX_MESSAGES = 10;

const DEFAULTS = {
  enabled: true,
  hour: 11,
  title: '📜 Kâtibe sorun',
  messages: [
    'NewHal\'deki tüm yenilikleri Kâtibe sorabilirsiniz. Merak ettiğinizi yazın, hemen cevaplasın.',
    'İlan nasıl verilir, Para Puan nasıl kazanılır? Kâtip size adım adım anlatır.',
    'Bugün halde ne var? Kâtibe sorun, aradığınız ürünün ilanlarını bulsun.',
  ],
};

const clean = (s, max) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max);

function normalize(input, base = DEFAULTS) {
  const s = { ...base };
  if (typeof input.enabled === 'boolean') s.enabled = input.enabled;
  if (input.hour !== undefined) {
    const h = Number(input.hour);
    if (!Number.isInteger(h) || h < 6 || h > 21) throw new Error('Saat 06 ile 21 arasında olmalı');
    s.hour = h;
  }
  if (input.title !== undefined) {
    s.title = clean(input.title, 80);
    if (!s.title) throw new Error('Başlık boş olamaz');
  }
  if (input.messages !== undefined) {
    const list = (Array.isArray(input.messages) ? input.messages : String(input.messages).split('\n'))
      .map(m => clean(m, 240)).filter(Boolean);
    if (!list.length) throw new Error('En az bir mesaj yazın');
    if (list.length > MAX_MESSAGES) throw new Error(`En fazla ${MAX_MESSAGES} mesaj yazılabilir`);
    s.messages = list;
  }
  return s;
}

// Aynı gün herkese aynı mesaj, ertesi gün sıradaki
function messageFor(settings, day) {
  const n = Math.floor(Date.parse(day + 'T00:00:00Z') / 864e5);
  return settings.messages[((n % settings.messages.length) + settings.messages.length) % settings.messages.length];
}

function istanbulHour() {
  return Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Istanbul', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
}

module.exports = function katipBildirim(app, { db, requireAdmin, sendPush, today }) {
  let state = null;
  async function load() {
    if (!state) {
      const saved = (await db.getPrivateJson(FILE)) || {};
      state = { settings: { ...DEFAULTS, ...(saved.settings || {}) }, lastDay: saved.lastDay || '', last: saved.last || null };
    }
    return state;
  }
  const save = () => db.savePrivateJson(FILE, state);

  async function allUserIds() {
    const ids = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db.supabase.from('users').select('id').order('id', { ascending: true }).range(offset, offset + 999);
      if (error) throw new Error('Kullanıcı listesi alınamadı');
      ids.push(...(data || []).map(u => u.id));
      if (!data || data.length < 1000) break;
    }
    return ids;
  }

  async function subscriberCount() {
    const { count } = await db.supabase.from('web_push_subscriptions').select('user_id', { count: 'exact', head: true });
    return count || 0;
  }

  async function send(day, manual) {
    const s = state.settings;
    const message = messageFor(s, day);
    // Gün önce işaretlenir: yarıda kalırsa aynı gün ikinci kez gitmesin
    const prev = { lastDay: state.lastDay, last: state.last };
    state.lastDay = day;
    if (!(await save())) { Object.assign(state, prev); throw new Error('Ayar kaydedilemedi'); }
    const ids = await allUserIds();
    await sendPush(ids, { title: s.title, body: message, url: '/?katip=1', tag: `katip-gunluk-${day}` }, 6 * 60 * 60);
    state.last = { at: new Date().toISOString(), day, message, users: ids.length, subscribers: await subscriberCount().catch(() => null), manual: !!manual };
    await save();
    return state.last;
  }

  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try {
      await load();
      const s = state.settings;
      const hour = istanbulHour();
      const day = today();
      if (!s.enabled || hour < s.hour || hour >= LAST_HOUR || state.lastDay === day) return;
      const r = await send(day, false);
      console.log(`[kâtip bildirimi] gönderildi: ${r.users} üye`);
    } catch (err) {
      console.error('Günlük Kâtip bildirimi gönderilemedi:', err.message);
    } finally { running = false; }
  }
  setTimeout(tick, 2 * 60 * 1000).unref();
  setInterval(tick, 10 * 60 * 1000).unref();

  async function view() {
    await load();
    const day = today();
    return {
      settings: state.settings,
      last: state.last,
      sentToday: state.lastDay === day,
      todayMessage: messageFor(state.settings, day),
      subscribers: await subscriberCount().catch(() => null),
    };
  }

  app.get('/api/admin/katip-bildirim', requireAdmin, async (req, res) => {
    try { res.set('Cache-Control', 'no-store').json(await view()); } catch (err) { res.status(500).json({ error: 'Ayarlar okunamadı' }); }
  });

  app.put('/api/admin/katip-bildirim', requireAdmin, async (req, res) => {
    await load();
    let next;
    try { next = normalize(req.body || {}, state.settings); } catch (err) { return res.status(400).json({ error: err.message }); }
    const prev = state.settings;
    state.settings = next;
    if (!(await save())) { state.settings = prev; return res.status(500).json({ error: 'Ayarlar kaydedilemedi' }); }
    res.json(await view());
  });

  // Hemen gönder: bugünün bildirimi sayılır, aynı gün otomatik olarak bir daha gitmez
  app.post('/api/admin/katip-bildirim/gonder', requireAdmin, async (req, res) => {
    await load();
    if (running) return res.status(409).json({ error: 'Bildirim şu anda gönderiliyor' });
    running = true;
    try {
      await send(today(), true);
      res.json(await view());
    } catch (err) {
      res.status(500).json({ error: err.message || 'Bildirim gönderilemedi' });
    } finally { running = false; }
  });

  return { tick };
};

module.exports.normalize = normalize;
module.exports.messageFor = messageFor;
module.exports.DEFAULTS = DEFAULTS;
