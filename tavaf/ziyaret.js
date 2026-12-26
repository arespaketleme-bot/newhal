// Açılış ekranındaki ziyaretçi sayıları. Yalnız sitede çalışır, telefon uygulaması internetsizdir.
const kutu = document.getElementById('ziyaret'), site = /^(tavaf\.cc|newhal\.com|localhost)$/.test(location.hostname);
if (site) {
  const ANAHTAR = 'tavaf-sayildi', yeniId = Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2, '0')).join('');
  let id = yeniId; try { id = sessionStorage.getItem('tavaf-sekme') || yeniId; sessionStorage.setItem('tavaf-sekme', id); } catch {} // yenilenen sekme ikinci kez sayılmaz
  const oku = () => { try { return localStorage.getItem(ANAHTAR); } catch { return '1'; } }, yaz = () => { try { localStorage.setItem(ANAHTAR, '1'); } catch {} };
  let sayildi = !!oku();
  const sor = async () => {
    try {
      const r = await fetch('sayac', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, yeni: !sayildi }) });
      if (!r.ok) throw 0; const c = await r.json();
      if (c.sayildi) { sayildi = true; yaz(); }
      const s = n => n.toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'tr-TR');
      document.getElementById('ztoplam').textContent = c.toplam === null ? '' : s(c.toplam); document.getElementById('ztoplam').parentElement.hidden = c.toplam === null;
      document.getElementById('zacik').textContent = s(Math.max(1, c.cevrimici)); kutu.hidden = false;
    } catch { kutu.hidden = true; }
  };
  sor(); setInterval(sor, 30000); document.addEventListener('visibilitychange', () => { if (!document.hidden) sor(); });
}
