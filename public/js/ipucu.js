// Telefonda alt menüdeki düğmeleri sırayla oklu bir baloncukla tanıtır: önce "Kâtibe Sor", sonra "İlanlar".
// Her biri bir kez gösterilir (tarayıcı hatırlar). Çerez kutusu ya da başka bir pencere açıkken beklenir.
(function () {
  var TIPS = [
    { key: 'newhal_ipucu_katip', sel: '.bottom-nav-item[data-tab="katip"]',
      baslik: '💬 Kâtibe sorun', dene: 'Hemen sor',
      metin: 'Halde ne var, kim satıyor, hangi ihale açık? Buraya dokunun, yazarak ya da konuşarak sorun. İlanınızı da sizin için yazar.' },
    { key: 'newhal_ipucu_ilanlar', sel: '.bottom-nav-item[data-tab="ads"]',
      baslik: '🎬 İlanları kaydırarak izleyin', dene: 'Hemen dene',
      metin: 'Bu tuşa basarsanız ilanları Reels kaydırır gibi tam ekran açabilirsiniz. Yukarı kaydırdıkça yeni ilan gelir.' },
  ];
  function isSeen(t) { try { return localStorage.getItem(t.key) === '1'; } catch (e) { return false; } }
  function next() { for (var i = 0; i < TIPS.length; i++) if (!isSeen(TIPS[i])) return TIPS[i]; return null; }
  var cur = next();
  function seen() { return !cur || isSeen(cur); }
  function markSeen() { try { localStorage.setItem(cur.key, '1'); } catch (e) {} }
  if (!cur) return;

  var tip = null, btn = null, tries = 0, gozcu = null;

  function busy() {
    var b = document.body;
    if (!b || b.classList.contains('modal-open') || b.classList.contains('katip-open') || b.classList.contains('map-fs-open')) return true;
    if (document.querySelector('.welcome-popup-overlay.open')) return true;
    var kur = document.getElementById('installBanner');
    if (kur && !kur.hidden && kur.getClientRects().length) return true;
    // Çerez tercihi yapılmadıysa onun kutusuyla çakışmasın
    try { if (!localStorage.getItem('newhal_cerez')) return true; } catch (e) {}
    return false;
  }

  function place() {
    if (!tip || !btn) return;
    var r = btn.getBoundingClientRect();
    var w = tip.offsetWidth;
    var cx = r.left + r.width / 2;
    var left = Math.max(12, Math.min(window.innerWidth - w - 12, cx - w / 2));
    tip.style.left = left + 'px';
    tip.style.bottom = (window.innerHeight - r.top + 14) + 'px';
    tip.querySelector('.ipucu-ok').style.left = (cx - left - 9) + 'px';
  }

  function onBtn() { hide(true); }

  function hide(remember) {
    if (!tip) return;
    if (remember) { markSeen(); cur = next(); if (cur) { tries = 0; setTimeout(wait, 20000); } }
    tip.classList.remove('show');
    if (btn) { btn.classList.remove('ipucu-hedef'); btn.removeEventListener('click', onBtn); }
    document.body.classList.remove('ipucu-acik');
    var t = tip; tip = null;
    setTimeout(function () { t.remove(); }, 250);
    window.removeEventListener('resize', place);
    clearInterval(gozcu);
  }

  function show() {
    btn = document.querySelector(cur.sel);
    if (!btn || !btn.offsetParent) {
      // Düğme gizli (ör. Kâtip kapalı) ama alt menü görünüyorsa sıradaki tanıtıma geç
      var nav = document.getElementById('bottomNav');
      if (nav && nav.offsetParent) { markSeen(); cur = next(); if (cur) setTimeout(wait, 1000); }
      return;
    }
    tip = document.createElement('div');
    tip.className = 'ipucu';
    tip.setAttribute('role', 'dialog');
    tip.innerHTML =
      '<div class="ipucu-baslik">' + cur.baslik + '</div>' +
      '<div class="ipucu-metin">' + cur.metin + '</div>' +
      '<div class="ipucu-alt"><button type="button" class="ipucu-dene">' + cur.dene + '</button><button type="button" class="ipucu-tamam">Anladım</button></div>' +
      '<span class="ipucu-ok" aria-hidden="true"></span>';
    document.body.appendChild(tip);
    btn.classList.add('ipucu-hedef');
    document.body.classList.add('ipucu-acik');
    place();
    requestAnimationFrame(function () { tip && tip.classList.add('show'); });
    tip.querySelector('.ipucu-tamam').onclick = function () { hide(true); };
    tip.querySelector('.ipucu-dene').onclick = function () { hide(true); btn.click(); };
    // Kullanıcı düğmeye kendisi basarsa da tanıtım tamamlanmış sayılır
    btn.addEventListener('click', onBtn);
    window.addEventListener('resize', place);
    // Başka bir pencere (kurulum bandı, modal vb.) açılırsa geri çekil, sonra tekrar dene
    gozcu = setInterval(function () {
      if (tip && busy()) { hide(false); setTimeout(wait, 3000); }
    }, 700);
  }

  function wait() {
    if (seen() || tries++ > 60) return;          // en fazla ~3 dakika bekler
    if (busy()) return setTimeout(wait, 3000);
    show();
  }

  window.addEventListener('load', function () { setTimeout(wait, 5000); });
})();
