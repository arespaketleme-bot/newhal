// Ziyaretçi sayacı: toplam (kalıcı) ve çevrimiçi (bellekte). Aynı dosya newhal/tavaf-sayac.js olarak kopyalanır.
// oku(): kayıtlı toplam, yaz(n): kaydeder ve başarıyı döner, ipAl(q): adres. Adres yalnız bellekte ve en çok 1 saat tutulur.
module.exports = function sayacKur({ oku, yaz, ipAl, bekleMs = 5000, simdi = Date.now }) {
  const PENCERE = 70e3, SAAT = 36e5, SINIR = 20, EN_COK = 10000;
  const acik = new Map(), adres = new Map();
  let taban = null, bekleyen = 0, zaman = null, yukleme = null, sonHata = -Infinity;
  const yukle = () => {
    if (taban !== null || simdi() - sonHata < 30e3) return;
    return yukleme ||= oku().then(n => { taban = Math.max(0, Number(n) || 0); }).catch(() => { sonHata = simdi(); }).finally(() => { yukleme = null; });
  };
  async function kaydet() {
    const d = bekleyen;
    try { const n = Math.max(taban, Number(await oku()) || 0) + d; if (!await yaz(n)) throw 0; taban = n; bekleyen -= d; } catch { /* sonraki denemede yazılır */ }
    zaman = null; if (bekleyen) planla(bekleMs * 6);
  }
  const planla = ms => { if (!zaman) { zaman = setTimeout(kaydet, ms); zaman.unref?.(); } };
  return async function (q, govde) {
    const { id, yeni } = govde || {};
    if (typeof id !== 'string' || !/^[a-z0-9-]{8,64}$/i.test(id)) return null;
    const z = simdi(), bot = /bot|crawl|spider|headless|lighthouse/i.test(q.headers['user-agent'] || '');
    if (!bot && (acik.has(id) || acik.size < EN_COK)) acik.set(id, z);
    for (const [k, t] of acik) if (z - t > PENCERE) acik.delete(k);
    await yukle();
    let sayildi = false;
    if (yeni === true && !bot && taban !== null) {
      for (const [k, a] of adres) if (z - a.t > SAAT) adres.delete(k);
      const ip = ipAl(q), a = adres.get(ip) || { t: z, n: 0 };
      if (a.n < SINIR) { a.n++; adres.set(ip, a); bekleyen++; sayildi = true; planla(bekleMs); }
    }
    return { toplam: taban === null ? null : taban + bekleyen, cevrimici: acik.size, sayildi };
  };
};
