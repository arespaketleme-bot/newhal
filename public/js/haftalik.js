// Haftalık giriş kartı: 7 gün üst üste giren üye 7. günde 1.000 Para Puan kazanır.
(() => {
  const SOZLER = {
    1: ['Güzel başlangıç! İlk adımı attın.', 'Harika, yeni haftaya başladın!'],
    2: ['İyi gidiyorsun!', 'Süper, yarın da bekleriz!'],
    3: ['Süper! Seriyi yakaladın.', 'Çok iyi gidiyorsun!'],
    4: ['Yarıyı geçtin, bravo!', 'Harikasın, böyle devam!'],
    5: ['Müthiş gidiyorsun, az kaldı!', 'Süpersin, ödül göründü!'],
    6: ['Son bir gün! Yarın 1.000 puan senin.', 'Bravo! Yarını sakın kaçırma.'],
    7: ['Başardın! Tebrikler!', 'Şampiyonsun, tebrikler!'],
  };
  let kart = null, istek = null;
  const okundu = () => { try { return localStorage.getItem('haftalikKart') || ''; } catch { return ''; } };
  const isaretle = v => { try { localStorage.setItem('haftalikKart', v); } catch {} };
  const uye = () => (typeof readToken === 'function' ? readToken('userToken') : null);
  const bugun = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());

  function icerik(k) {
    const kalan = 7 - k.gun, sozler = SOZLER[k.gun];
    const soz = sozler[Number(k.tarih.slice(-2)) % sozler.length];
    const gunler = Array.from({ length: 7 }, (_, i) => {
      const n = i + 1, tamam = n <= k.gun;
      return `<li class="${tamam ? 'tamam' : ''}${n === k.gun ? ' bugun' : ''}${n === 7 ? ' odul' : ''}">
        <b aria-hidden="true">${tamam ? '✓' : n === 7 ? '🎁' : n}</b><span>${n === k.gun ? 'Bugün' : `${n}. gün`}</span></li>`;
    }).join('');
    const durum = kalan
      ? `1.000 Para Puan için <b>${kalan} gün</b> daha giriş yap.`
      : '<b>1.000 Para Puan</b> hesabına eklendi. Yarın yeni kartın başlıyor.';
    return `<h3>${soz}</h3><p class="hk-durum">${durum}</p><ol class="hk-gunler" aria-label="7 günün ${k.gun} günü tamam">${gunler}</ol>
      <p class="hk-not">${k.sifirlandi ? 'Arada gün kaçtığı için kart baştan başladı. ' : ''}${kalan ? 'Bir gün atlarsan kart baştan başlar.' : ''}</p>`;
  }

  function profileYaz() {
    const yer = document.getElementById('haftalikProfil');
    if (!yer) return;
    yer.hidden = !kart;
    if (kart) yer.innerHTML = icerik(kart);
  }

  // Karşılama kartı, açık pencere ya da izin sorusu varken araya girmez
  const mesgul = () => !!document.querySelector('#welcomeCard, .modal-overlay.open, .app-push-ask, body.katip-open, body.map-fs-open');

  function goster() {
    if (document.querySelector('.hk-perde')) return;
    const perde = document.createElement('div');
    perde.className = 'hk-perde';
    perde.innerHTML = `<div class="hk-kart" role="dialog" aria-modal="true" aria-label="Haftalık giriş kartı">${icerik(kart)}
      <button type="button" class="hk-tamam">${kart.gun === 7 ? 'Yaşasın!' : 'Tamam'}</button>
      <button type="button" class="hk-hizli">Daha hızlı nasıl puan kazanırım?</button></div>`;
    const tus = e => { if (e.key === 'Escape') kapat(); };
    const kapat = () => { perde.remove(); document.removeEventListener('keydown', tus); };
    perde.onclick = e => { if (e.target === perde) kapat(); };
    perde.querySelector('.hk-tamam').onclick = kapat;
    perde.querySelector('.hk-hizli').onclick = () => { kapat(); window.seviyeAc?.(); };
    document.addEventListener('keydown', tus);
    document.body.appendChild(perde);
    perde.querySelector('.hk-tamam').focus({ preventScroll: true });
    isaretle(`${uye()?.payload.id}:${kart.tarih}`);
  }

  let bekleyen = null;
  function sirayaKoy() {
    clearInterval(bekleyen);
    bekleyen = setInterval(() => {
      if (document.hidden || mesgul()) return;
      clearInterval(bekleyen);
      const u = uye();
      if (u && kart && okundu() !== `${u.payload.id}:${kart.tarih}`) goster();
    }, 700);
  }

  async function yokla() {
    const u = uye();
    if (!u || istek) return;
    if (kart && kart.uye === u.payload.id && kart.tarih === bugun()) return;
    istek = fetch('/api/giris-karti', { method: 'POST', headers: { Authorization: 'Bearer ' + u.token } });
    try {
      const r = await istek;
      if (!r.ok) return;
      kart = { ...(await r.json()), uye: u.payload.id };
      profileYaz();
      sirayaKoy();
    } catch { /* bağlantı yoksa sonraki açılışta denenir */ } finally { istek = null; }
  }

  window.haftalikKart = () => kart;
  window.haftalikKartYokla = yokla;
  // Google dönüşünde oturum sayfa hazır olunca kaydedilir; o yüzden yükleme bitince bakılır
  if (document.readyState === 'complete') yokla(); else window.addEventListener('load', yokla);
  // Uygulama arka planda açık kalmışsa ertesi gün öne gelince de sayılır
  document.addEventListener('visibilitychange', () => { if (!document.hidden) yokla(); });
})();
