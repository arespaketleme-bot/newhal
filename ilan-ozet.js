// Dükkan sahiplerine günlük ilan özeti: "İlanınız bugün 24 kez görüntülendi"
// Her akşam 21.00'den sonra bir kez çalışır; görüntülenmesi olmayana bildirim gitmez.
const MARK_FILE = 'ilan-ozet.json';
const SEND_HOUR = 21;
const MAX_LINES = 5;

// İlanın bugünkü sayacı; gün değişince sıfırdan başlar
function countToday(adStat, type, day) {
  if (!adStat.today || adStat.today.day !== day) adStat.today = { day, views: 0, opens: 0 };
  if (type === 'view') adStat.today.views++;
  else if (type === 'open') adStat.today.opens++;
}

const adName = ad => String(ad.title || ad.body || '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'İlan';

// shops: [{ id, owner_id }] yayındaki sahipli dükkanlar. Dönen liste: kişi başına tek bildirim
function buildDigests(ads, adStats, shops, day, siteUrl) {
  const shopOwner = new Map(shops.map(s => [String(s.id), Number(s.owner_id)]));
  const owners = new Set(shopOwner.values());
  const byUser = new Map();
  for (const ad of ads) {
    if (ad.active === false || ad.pending) continue;
    const uid = ad.owner && ad.owner.id ? Number(ad.owner.id) : ad.pinId ? shopOwner.get(String(ad.pinId)) : null;
    if (!uid || !owners.has(uid)) continue;
    const t = (adStats[ad.id] || {}).today;
    if (!t || t.day !== day || !t.views) continue;
    if (!byUser.has(uid)) byUser.set(uid, []);
    byUser.get(uid).push({ id: ad.id, no: ad.no, name: adName(ad), views: t.views, opens: t.opens });
  }
  return [...byUser].map(([userId, list]) => {
    list.sort((a, b) => b.views - a.views);
    const views = list.reduce((n, a) => n + a.views, 0);
    const label = a => `${a.no ? `#${a.no} ` : ''}${a.name}`;
    const opened = a => (a.opens ? `, ${a.opens} kez açıldı` : '');
    if (list.length === 1) {
      const a = list[0];
      return {
        userId, title: `📊 İlanınız bugün ${views} kez görüntülendi`, push: label(a) + opened(a), url: `/?ilan=${a.id}`,
        body: `${label(a)}: ${a.views} görüntülenme${opened(a)}\nİlanı görmek için: ${siteUrl}/?ilan=${a.id}`,
      };
    }
    const lines = list.slice(0, MAX_LINES).map(a => `• ${label(a)}: ${a.views} görüntülenme${opened(a)}`);
    if (list.length > MAX_LINES) lines.push(`ve ${list.length - MAX_LINES} ilan daha`);
    return {
      userId, title: `📊 İlanlarınız bugün ${views} kez görüntülendi`, push: `En çok bakılan: ${label(list[0])} (${list[0].views})`,
      url: '/?openNotifications=1', body: lines.join('\n'),
    };
  });
}

function startAdDigest({ db, loadStats, sendPush, today, siteUrl }) {
  let running = false;
  async function run() {
    const hour = Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Istanbul', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
    if (running || hour < SEND_HOUR) return;
    running = true;
    try {
      const day = today();
      const stats = await loadStats();
      // Sayımın başladığı gün eksik olur, ilk bildirim ertesi akşam gider
      if (!stats.dailySince || stats.dailySince >= day) return;
      const mark = (await db.getPrivateJson(MARK_FILE)) || {};
      if (mark.day === day) return;
      const { data: shops, error } = await db.supabase.from('pins').select('id,owner_id').eq('status', 'approved').not('owner_id', 'is', null);
      if (error) throw new Error(error.message);
      const digests = buildDigests(await db.getAds(), stats.ads, shops || [], day, siteUrl);
      // Gün önce işaretlenir: yarıda kalırsa aynı kişiye iki kez gitmesin
      if (!(await db.savePrivateJson(MARK_FILE, { day, sent: digests.length }))) return;
      if (!digests.length) return;
      const { error: insertError } = await db.supabase.from('user_notifications').insert(digests.map(d => ({
        recipient_id: d.userId, actor_id: null, type: 'announcement', title: d.title.slice(0, 120), body: d.body,
      })));
      if (insertError) {
        await db.savePrivateJson(MARK_FILE, mark);   // hiçbiri yazılmadı, sonraki turda yeniden denenir
        throw new Error(insertError.message);
      }
      await Promise.all(digests.map(d => sendPush([d.userId], { title: d.title, body: d.push, url: d.url, tag: `ilan-ozet-${day}` }, 3 * 60 * 60)));
      console.log(`[ilan özeti] ${digests.length} dükkan sahibine gönderildi`);
    } catch (err) {
      console.error('Günlük ilan özeti gönderilemedi:', err.message);
    } finally { running = false; }
  }
  setTimeout(run, 90 * 1000).unref();
  setInterval(run, 10 * 60 * 1000).unref();
  return run;
}

module.exports = { countToday, buildDigests, startAdDigest };
