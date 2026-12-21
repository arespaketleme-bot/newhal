// Seviye atlama tavsiyeleri: kalan puan, puan kazandıran işler ve her işin kısa yolu.
(() => {
  let kurallar = null, profil = null;
  const sayi = n => Number(n).toLocaleString('tr-TR');
  const yukle = fetch('/api/puan-kurallari').then(r => (r.ok ? r.json() : null)).then(d => { kurallar = d; }).catch(() => {});

  const kapatVe = is => () => { closeProfileModal(); setTimeout(is, 250); };
  // Beğen düğmesi olan ilk ilana iner (telefondaki kaydırmalı akışta kalp favoridir, puan vermez)
  const ilanlaraGit = () => {
    if (isMapFullscreen()) toggleMapFullscreen(false);
    const dugme = document.querySelector('#adsGrid .ad-like-btn:not(.is-liked)');
    (dugme || document.getElementById('adsGrid')).scrollIntoView({ block: dugme ? 'center' : 'start', behavior: 'instant' });
    if (!dugme) return;
    dugme.classList.add('sv-isaret');
    setTimeout(() => dugme.classList.remove('sv-isaret'), 4000);
  };
  const isler = k => [
    { puan: k.adCreated, ikon: '📢', ad: 'İlan ver', aciklama: 'Sattığın ya da aradığın ürünü yaz.', tus: 'İlan ver', git: kapatVe(() => openUserAdModal()) },
    { puan: k.referral, ikon: '💬', ad: 'Arkadaşını davet et', aciklama: 'Linkinle üye olan her arkadaşın için.', tus: 'Davet et', git: () => shareInvite('whatsapp') },
    { puan: k.adLike, ikon: '❤️', ad: 'İlan beğen', aciklama: 'İlanın altındaki Beğen düğmesine dokun.', tus: 'İlanlara git', git: kapatVe(ilanlaraGit) },
    { puan: k.adComment, ikon: '✍️', ad: 'İlana yorum yaz', aciklama: 'Fiyatı, miktarı ya da teslim yerini sor.', tus: 'İlanlara git', git: kapatVe(ilanlaraGit) },
    { puan: k.followGiven, ikon: '👥', ad: 'Esnafı takip et', aciklama: 'Alışveriş yaptığın üyeleri bul.', tus: 'Üye ara', git: () => setProfileTab('members') },
    { puan: k.followedReceived, ikon: '👤', ad: 'Takipçi kazan', aciklama: 'Fotoğrafını ve kendini anlatan yazıyı ekle, seni tanısınlar.', tus: 'Profilini düzenle', git: () => setProfileTab('info') },
  ].filter(i => i.puan > 0).sort((a, b) => b.puan - a.puan);

  function yaz() {
    const yer = document.getElementById('seviyeTavsiye');
    if (!yer || !profil) return;
    const seviye = Number(profil.level) || 1, kalan = 1000 - (Number(profil.level_progress) || 0);
    const kisa = document.getElementById('seviyeKisa');
    if (kisa) kisa.textContent = `Seviye ${seviye + 1} için ${sayi(kalan)} puan kaldı. Nasıl kazanırım?`;
    if (!kurallar) return;
    const kart = window.haftalikKart && window.haftalikKart();
    const gun = kart && kart.gun < 7 ? 7 - kart.gun : 0;
    yer.innerHTML = `<h4>⭐ Seviye ${seviye + 1} için ${sayi(kalan)} puan kaldı</h4>
      <p class="sv-kolay">${gun ? `En kolay yol: <b>${gun} gün</b> daha üst üste gir, haftalık kartın dolsun.` : 'En kolay yol: 7 gün üst üste gir, haftalık kartın dolsun.'} 1.000 puanla seviye atlarsın.</p><ul></ul>
      <p class="sv-not">Para Puan harcarsan seviyen de düşebilir.</p>`;
    const ul = yer.querySelector('ul');
    isler(kurallar).forEach(i => {
      const li = document.createElement('li');
      li.innerHTML = `<span class="sv-ikon" aria-hidden="true">${i.ikon}</span><div><b>${i.ad} <em>+${sayi(i.puan)} puan</em></b><small>${i.aciklama}</small></div><button type="button">${i.tus}</button>`;
      const b = li.querySelector('button');
      b.setAttribute('aria-label', `${i.ad}: ${i.tus}`);
      b.onclick = i.git;
      ul.append(li);
    });
    yer.hidden = false;
  }

  window.seviyeYaz = p => { profil = p; yaz(); yukle.then(yaz); };
  window.seviyeAc = async () => {
    if (!document.getElementById('profileModal').classList.contains('open')) await openProfileModal();
    if (!document.getElementById('profileModal').classList.contains('open')) return;
    setProfileTab('rewards');
    setTimeout(() => document.getElementById('seviyeTavsiye')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  };
})();
