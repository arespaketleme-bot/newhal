// Yönetim: giden bildirimlerin kaydı. Ayrı bir kayıt tutulmaz, üyelerin bildirim kutusundaki satırlar gönderim başına toplanır.
const DAYS = 90;
const MAX_ROWS = 20000;
const MAX_GROUPS = 60;
const MERGE_MS = 10 * 60 * 1000;   // toplu gönderim 500'er kişilik parçalarla yazılır

function kindOf(title) {
  if (/^📊 İlan(ınız|larınız) bugün /.test(title)) return 'ozet';
  if (title.startsWith('Haftalık bülten:')) return 'bulten';
  if (title.startsWith('🔔 Takip ettiğiniz ')) return 'takip';
  if (title.startsWith('📌 Sanal Hal panosundaki')) return 'pano';
  if (title.startsWith('🎉 Tebrikler, Seviye ')) return 'seviye';
  return 'duyuru';
}
const PERSONAL = new Set(['ozet', 'takip', 'pano', 'seviye']);   // kişiye göre değişen bildirimler: alıcılar tek tek gösterilir

// rows: yeniden eskiye sıralı satırlar
function groupNotifications(rows) {
  const groups = [];
  for (const r of rows) {
    const title = r.title || 'NewHal Duyurusu';
    const kind = kindOf(title);
    const at = Date.parse(r.created_at);
    let g = groups.find(x => x.kind === kind && (PERSONAL.has(kind) ? x.created_at === r.created_at : x.title === title && x.last - at <= MERGE_MS));
    if (!g) {
      if (groups.length >= MAX_GROUPS) continue;
      g = { kind, title, created_at: r.created_at, last: at, sent: 0, read: 0, sampleId: r.id, people: [] };
      groups.push(g);
    }
    g.last = at;
    g.sent++;
    if (r.read_at) g.read++;
    if (PERSONAL.has(kind) && g.people.length < 50) g.people.push({ id: r.recipient_id, title, read: !!r.read_at });
  }
  return groups;
}

function registerNotificationLog(app, { db, requireAdmin }) {
  app.get('/api/admin/notifications/log', requireAdmin, async (req, res) => {
    const sb = db.supabase;
    const since = new Date(Date.now() - DAYS * 864e5).toISOString();
    const rows = [];
    while (rows.length < MAX_ROWS) {
      let q = sb.from('user_notifications').select('id,recipient_id,title,created_at,read_at')
        .eq('type', 'announcement').gte('created_at', since).order('id', { ascending: false }).limit(1000);
      if (rows.length) q = q.lt('id', rows[rows.length - 1].id);
      const { data, error } = await q;
      if (error) { console.error('Bildirim kaydı okunamadı:', error.message); return res.status(500).json({ error: 'Giden bildirimler okunamadı' }); }
      rows.push(...data);
      if (data.length < 1000) break;
    }
    const groups = groupNotifications(rows);
    const bodyIds = groups.filter(g => !PERSONAL.has(g.kind)).map(g => g.sampleId);
    const userIds = [...new Set(groups.flatMap(g => g.people.map(p => p.id)))];
    const [bodies, users] = await Promise.all([
      bodyIds.length ? sb.from('user_notifications').select('id,body').in('id', bodyIds) : { data: [] },
      userIds.length ? sb.from('users').select('id,name').in('id', userIds) : { data: [] },
    ]);
    const bodyOf = new Map((bodies.data || []).map(b => [b.id, b.body]));
    const nameOf = new Map((users.data || []).map(u => [u.id, u.name]));
    res.set('Cache-Control', 'no-store').json({
      days: DAYS,
      items: groups.map(g => ({
        kind: g.kind, title: g.title, created_at: g.created_at, sent: g.sent, read: g.read, body: bodyOf.get(g.sampleId) || '',
        people: g.people.map(p => ({ name: nameOf.get(p.id) || 'Üye', title: p.title, read: p.read })),
      })),
    });
  });
}

module.exports = { groupNotifications, registerNotificationLog };
