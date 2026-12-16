'use strict';
// Kâtiple yapılan konuşmaların kaydı. Yalnız yönetim panelinde görünür, 30 gün sonra silinir (gizlilik sayfasında yazar).
const FILE = 'katip-kayitlar.json'; // [{ id, u: üyeNo, t: zaman, s: soru, c: cevap, v: sesli, h: hata }] eskiden yeniye
const GUN = 30, EN_FAZLA = 3000;

// dosya: aynı kaydı tutan başka sohbetler (Muzbir'e Sor) kendi dosyasını verir
module.exports = function katipKayit({ db, bekle = 3000, dosya = FILE }) {
  let queue = [], timer = null, chain = Promise.resolve(), n = 0;

  const taze = list => list.filter(k => k.t > Date.now() - GUN * 86400000).slice(-EN_FAZLA);
  // Her yazmada dosya yeniden okunur; okunamazsa hata fırlar, üzerine boş liste yazılmaz
  const oku = async () => ((await db.getPrivateJson(dosya)) || {}).list || [];
  function degistir(fn) {
    const job = chain.then(async () => {
      const list = taze(fn(await oku()));
      if (!(await db.savePrivateJson(dosya, { list }))) throw new Error('kaydedilemedi');
    });
    chain = job.catch(() => {});
    return job;
  }
  async function yaz() {
    timer = null;
    const batch = queue;
    queue = [];
    if (!batch.length) return;
    try { await degistir(list => [...list, ...batch]); } catch (err) {
      console.error('Kâtip konuşma kaydı yazılamadı:', err.message);
      queue = [...batch, ...queue].slice(-300);   // sonraki soruda yeniden denenir
    }
  }

  function ekle({ uye, soru, cevap, sesli, hata }) {
    queue.push({
      id: `${Date.now().toString(36)}-${(n++).toString(36)}`, u: uye, t: Date.now(), s: String(soru || '').slice(0, 1000),
      c: String(cevap || '').slice(0, 2000), ...(sesli ? { v: 1 } : {}), ...(hata ? { h: hata } : {}),
    });
    if (!timer) timer = setTimeout(yaz, bekle);
  }
  async function listele() {
    const bekleyen = [...queue];
    const list = await oku();
    const var_ = new Set(list.map(k => k.id));
    return taze([...list, ...bekleyen.filter(k => !var_.has(k.id))]).reverse();
  }
  async function temizle() { queue = []; await degistir(() => []); }
  async function forgetUser(id) {
    queue = queue.filter(k => k.u !== id);
    await degistir(list => list.filter(k => k.u !== id));
  }
  // Uzun süre soru gelmese de süresi dolanlar silinir
  async function eskiler() {
    const list = await oku();
    if (taze(list).length !== list.length) await degistir(l => l);
  }
  setInterval(() => eskiler().catch(() => {}), 12 * 3600000).unref();

  return { ekle, listele, temizle, forgetUser };
};
module.exports.GUN = GUN;
