// Telefonda ilk ziyarette alt menüdeki "İlanlar" düğmesini oklu bir baloncukla tanıtır.
// Bir kez gösterilir (tarayıcı hatırlar). Çerez kutusu ya da başka bir pencere açıkken beklenir.
(function () {
  var KEY = 'newhal_ipucu_ilanlar';
  function seen() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function markSeen() { try { localStorage.setItem(KEY, '1'); } catch (e) {} }
  if (seen()) return;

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

  function hide(remember) {
    if (!tip) return;
    if (remember) markSeen();
    tip.classList.remove('show');
    btn && btn.classList.remove('ipucu-hedef');
    document.body.classList.remove('ipucu-acik');
    var t = tip; tip = null;
    setTimeout(function () { t.remove(); }, 250);
    window.removeEventListener('resize', place);
    clearInterval(gozcu);
  }

  function show() {
    btn = document.querySelector('.bottom-nav-item[data-tab="ads"]');
    if (!btn || !btn.offsetParent) return;   // telefon alt menüsü görünmüyor (bilgisayar)
    tip = document.createElement('div');
    tip.className = 'ipucu';
    tip.setAttribute('role', 'dialog');
    tip.innerHTML =
      '<div class="ipucu-baslik">🎬 İlanları kaydırarak izleyin</div>' +
      '<div class="ipucu-metin">Bu tuşa basarsanız ilanları Reels kaydırır gibi tam ekran açabilirsiniz. Yukarı kaydırdıkça yeni ilan gelir.</div>' +
      '<div class="ipucu-alt"><button type="button" class="ipucu-dene">Hemen dene</button><button type="button" class="ipucu-tamam">Anladım</button></div>' +
      '<span class="ipucu-ok" aria-hidden="true"></span>';
    document.body.appendChild(tip);
    btn.classList.add('ipucu-hedef');
    document.body.classList.add('ipucu-acik');
    place();
    requestAnimationFrame(function () { tip && tip.classList.add('show'); });
    tip.querySelector('.ipucu-tamam').onclick = function () { hide(true); };
    tip.querySelector('.ipucu-dene').onclick = function () { hide(true); btn.click(); };
    // Kullanıcı düğmeye kendisi basarsa da tanıtım tamamlanmış sayılır
    btn.addEventListener('click', function () { hide(true); }, { once: true });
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
