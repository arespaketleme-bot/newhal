'use strict';
// Kâtibe soru hakkı: her üyenin her gün yenilenen ücretsiz hakkı vardır, bitince Para Puan ile ek hak alır.
// Alınan haklar Para Puan kayıtlarının içindedir (created_by: "spend:katip:30" = 30 soru alındı), yani puan
// düşmeden hak eklenmez ya da puan düşüp hak kaybolmaz. Bu dosya yalnız kullanılan hakları sayar.
const FILE = 'katip-kullanim.json'; // { üyeNo: { g: gün, u: o gün kullanılan ücretsiz, e: toplam kullanılan ek hak } }

const gun = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });

module.exports = function katipHak({ db, getBalance }) {
  let store = null, dirty = false, saving = false;
  const buying = new Set();

  // Okunamazsa hata fırlatır; boş sanılıp üzerine yazılmaz
  async function load() {
    if (!store) { const saved = (await db.getPrivateJson(FILE)) || {}; store = store || saved; }
    return store;
  }
  async function save() {
    dirty = true;
    if (saving) return;
    saving = true;
    try {
      while (dirty) {
        dirty = false;
        const today = gun();
        for (const [id, k] of Object.entries(store)) if (!k.e && k.g !== today) delete store[id];
        await db.savePrivateJson(FILE, store);
      }
    } catch (err) { console.error('Kâtip kullanım sayacı kaydedilemedi:', err.message); } finally { saving = false; }
  }
  function row(all, id) {
    const k = all[id] || (all[id] = { g: gun(), u: 0, e: 0 });
    if (k.g !== gun()) { k.g = gun(); k.u = 0; }
    return k;
  }
  async function bought(id) {
    const { data, error } = await db.supabase.from('newhal_points_ledger').select('created_by').eq('user_id', id).like('created_by', 'spend:katip:%');
    if (error) throw new Error(error.message);
    return (data || []).reduce((sum, r) => sum + (Number(String(r.created_by).split(':')[2]) || 0), 0);
  }

  async function kalan(id, ayar) {
    const [all, total] = await Promise.all([load(), bought(id)]);
    const k = row(all, id);
    return { ucretsiz: Math.max(0, ayar.ucretsiz - k.u), ek: Math.max(0, total - k.e), gunluk: ayar.ucretsiz };
  }

  // Cevap istenmeden önce bir hak ayırır: 'u' ücretsizden, 'e' satın alınandan, '' hak yok
  async function kullan(id, ayar) {
    const all = await load();
    if (row(all, id).u < ayar.ucretsiz) { row(all, id).u++; void save(); return 'u'; }
    const total = await bought(id);
    const k = row(all, id);
    if (k.e >= total) return '';
    k.e++; void save();
    return 'e';
  }
  // Cevap verilemediyse hak geri verilir
  async function iade(id, tur) {
    const k = row(await load(), id);
    if (k[tur] > 0) { k[tur]--; void save(); }
  }

  // istek: tarayıcının ürettiği numara; aynı istek iki kez gelirse puan bir kez düşer
  async function al(id, paket, istek) {
    if (buying.has(id)) return { status: 429, error: 'Önceki işleminiz sürüyor, bir saniye bekleyin.' };
    buying.add(id);
    try {
      const balance = await getBalance(id);
      const { data: done, error: readError } = await db.supabase.from('newhal_points_ledger').select('created_by').eq('idempotency_key', `katip:${id}:${istek}`);
      if (readError) throw new Error(readError.message);
      if (done && done.length) return { status: 200, balance };
      if (balance < paket.puan) return { status: 400, error: `Bu paket için ${paket.puan.toLocaleString('tr-TR')} Para Puan gerekir. Bakiyeniz: ${balance.toLocaleString('tr-TR')}` };
      const { error } = await db.supabase.from('newhal_points_ledger').insert({
        user_id: id, amount: paket.puan, reason: 'admin_credit', idempotency_key: `katip:${id}:${istek}`, created_by: `spend:katip:${paket.soru}`,
      });
      if (error) throw new Error(error.message);
      return { status: 200, balance: balance - paket.puan };
    } catch (err) {
      console.error('Kâtip soru hakkı alınamadı:', err.message);
      return { status: 500, error: 'İşlem yapılamadı, tekrar deneyin.' };
    } finally { buying.delete(id); }
  }

  async function forgetUser(id) { const all = await load(); if (all[id]) { delete all[id]; await save(); } }

  return { kalan, kullan, iade, al, forgetUser };
};
module.exports.gun = gun;
