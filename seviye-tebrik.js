// Seviye tebriki: puan nereden gelirse gelsin (ilan, beğeni, davet, haftalık kart, yönetici) dakikada bir bakılır,
// kazandığı toplam puanla yeni seviyeye geçen üyeye bildirim gider. Aynı seviye için ikinci kez gönderilmez.
const FILE = 'seviye-tebrik.json';
const OVERLAP = 50;   // aynı anda yazılan puan satırları sıra atlayabilir, son satırlara yeniden bakılır

const isSpend = row => row.created_by === 'economy:vitrin_purchase' || String(row.created_by || '').startsWith('spend:');
const levelOf = earned => Math.floor(earned / 1000) + 1;

function mesaj(level, earned) {
  const kalan = level * 1000 - earned;
  return {
    title: `🎉 Tebrikler, Seviye ${level} oldun!`,
    body: `Toplam ${earned.toLocaleString('tr-TR')} Para Puan kazandın, harikasın! Seviye ${level + 1} için ${kalan.toLocaleString('tr-TR')} puan kaldı.`,
  };
}

function seviyeTebrik({ db, sendPush }) {
  let state = null, running = false;

  async function ledger(filter) {
    const rows = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await filter(db.supabase.from('newhal_points_ledger').select('id,user_id,amount,created_by'))
        .order('id', { ascending: true }).range(offset, offset + 999);
      if (error) throw new Error(error.message);
      rows.push(...(data || []));
      if (!data || data.length < 1000) return rows;
    }
  }

  function totals(rows) {
    const earned = new Map();
    rows.forEach(r => { if (!isSpend(r)) earned.set(r.user_id, (earned.get(r.user_id) || 0) + Number(r.amount || 0)); });
    return earned;
  }

  async function tick() {
    if (running) return;
    running = true;
    try {
      if (!state) state = await db.getPrivateJson(FILE);
      if (!state || !state.levels) {
        // İlk çalışma: şu anki seviyeler sessizce kaydedilir, geçmişe dönük tebrik gitmez
        const rows = await ledger(q => q);
        const first = { lastId: rows.length ? rows[rows.length - 1].id : 0, levels: {} };
        totals(rows).forEach((earned, id) => { first.levels[id] = levelOf(earned); });
        if (!(await db.savePrivateJson(FILE, first))) throw new Error('Seviye kaydı yazılamadı');
        state = first;
        return;
      }
      const fresh = await ledger(q => q.gt('id', state.lastId - OVERLAP));
      const lastId = fresh.length ? fresh[fresh.length - 1].id : state.lastId;
      if (lastId <= state.lastId) return;
      const ids = [...new Set(fresh.map(r => r.user_id))];
      const ups = [];
      totals(await ledger(q => q.in('user_id', ids))).forEach((earned, id) => {
        const level = levelOf(earned);
        if (level > (state.levels[id] || 1)) ups.push({ id, level, ...mesaj(level, earned) });
      });
      // Önce işaretlenir: yarıda kalırsa aynı kişiye iki kez gitmesin
      const next = { lastId, levels: { ...state.levels } };
      ups.forEach(u => { next.levels[u.id] = u.level; });
      if (ups.length && !(await db.savePrivateJson(FILE, next))) throw new Error('Seviye kaydı yazılamadı');
      state = next;
      if (!ups.length) return;
      const { error } = await db.supabase.from('user_notifications').insert(ups.map(u => ({
        recipient_id: u.id, actor_id: null, type: 'announcement', title: u.title, body: u.body,
      })));
      if (error) console.error('Seviye tebriki kaydedilemedi:', error.message);
      await Promise.all(ups.map(u => sendPush([u.id], { title: u.title, body: u.body, url: '/?openNotifications=1', tag: `seviye-${u.level}` }, 6 * 60 * 60)));
      console.log(`[seviye tebriki] ${ups.length} üyeye gönderildi`);
    } catch (err) {
      console.error('Seviye tebriki gönderilemedi:', err.message);
    } finally { running = false; }
  }
  setTimeout(tick, 60 * 1000).unref();
  setInterval(tick, 60 * 1000).unref();
  return tick;
}

module.exports = seviyeTebrik;
