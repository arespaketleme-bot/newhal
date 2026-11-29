// Facebook gönderi sayfasından yazıyı ve fotoğrafları okur (uygulama içi tarayıcıda çalışır).
// Facebook'un sayfa yapısı sık değiştiği için birkaç yol birden denenir. Birkaç kez çağrılır (arada sayfa
// kaydırılır); Facebook ekrandan çıkan resimleri sildiği için bulunan fotoğraflar çağrılar arasında biriktirilir.
(function () {
  var W = window;
  W.__nh = W.__nh || { imgs: [], seen: {}, text: '' };
  var st = W.__nh;
  function meta(p) {
    var m = document.querySelector('meta[property="' + p + '"],meta[name="' + p + '"]');
    return m ? (m.content || '').trim() : '';
  }
  function norm(t) { return String(t || '').replace(/\s+/g, ' ').trim().toLowerCase(); }

  // "Devamını gör" düğmelerine basıp yazının tamamını aç
  var MORE = /^(…\s*)?(devamını gör|daha fazlasını gör|daha fazla gör|see more|daha fazla)$/i;
  Array.prototype.forEach.call(document.querySelectorAll('div[role="button"],span[role="button"],span,div'), function (e) {
    if (e.children.length > 2) return;
    var t = (e.innerText || '').trim();
    if (t.length < 30 && MORE.test(t)) { try { e.click(); } catch (x) {} }
  });

  // ── Açıklamaya girmemesi gereken adlar: grup adı, yazar, sayfa başlığı ──
  var names = {};
  function addName(t) { t = norm(t); if (t.length >= 2 && t.length <= 120) names[t] = 1; }
  (W.__nhSkip || []).forEach(addName);
  document.title.split(/\s[|–-]\s/).forEach(addName);
  addName(meta('og:title'));
  Array.prototype.forEach.call(document.querySelectorAll('a[href*="/groups/"], a[href*="profile.php"], a[href*="/people/"], h1, h2'), function (a) {
    var href = a.getAttribute('href') || '';
    if (/\/posts\/|\/permalink\/|story_fbid/.test(href)) return;   // gönderinin kendisine giden link değil
    addName(a.innerText);
  });
  // Satırdan bilinen adlar çıkarılınca geriye anlamlı bir şey kalmıyorsa o satır ad/başlık satırıdır
  function isName(t) {
    t = norm(t).replace(/[·•▶►›>|]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t) return true;
    if (names[t]) return true;
    var rest = t;
    Object.keys(names).sort(function (a, b) { return b.length - a.length; }).forEach(function (n) {
      if (n.length >= 3) rest = rest.split(n).join(' ');
    });
    rest = rest.replace(/\b(grubunda|grubuna|grubu|paylaştı|shared|in|ile birlikte|with)\b/g, ' ').replace(/[^0-9a-zçğıöşü]+/gi, '');
    return rest.length < 4 && rest.length < t.length;
  }
  // Satır satır temizle: ad satırları, "3 sa ·" gibi zaman satırları, beğeni/yorum sayıları atılır
  // Satır bilinen bir adla (grup/yazar) başlayıp devam ediyorsa baştaki ad kırpılır
  function stripLead(line) {
    var changed = true;
    while (changed) {
      changed = false;
      for (var n in names) {
        if (n.length < 6) continue;
        var l = norm(line);
        if (l.indexOf(n) === 0 && l.length > n.length + 3) {
          line = line.trim().slice(n.length).replace(/^[\s·•▶►›>|:,-]+/, '');
          changed = true;
        }
      }
    }
    return line;
  }
  function clean(t) {
    return String(t || '').split(/\n+/).map(stripLead).filter(function (line) {
      var l = line.trim();
      if (!l) return false;
      if (isName(l)) return false;
      if (/^(\d+\s*(sn|dk|sa|g|h|d|s|hf|y)\b|dün|yesterday|just now|şimdi)\s*[·•]?/i.test(l) && l.length < 40) return false;
      if (/^(beğen|yorum yap|paylaş|like|comment|share|takip et|follow|katıl|join)$/i.test(l)) return false;
      if (/^[\d.,]+\s*(b|bin|k|m)?\s*(yorum|paylaşım|comments?|shares?)?$/i.test(l)) return false;
      return true;
    }).join('\n').replace(/\s*(devamını gör|see more)\s*$/i, '').trim();
  }

  // ── Fotoğraflar: fbcdn adresli, yeterince büyük olanlar (profil resmi ve ikonlar elenir) ──
  function biggest(img) {
    var best = img.currentSrc || img.src || img.getAttribute('data-src') || '';
    var set = img.getAttribute('srcset') || '';
    var bw = 0;
    set.split(',').forEach(function (part) {
      var m = /(\S+)\s+(\d+)w/.exec(part.trim());
      if (m && +m[2] > bw) { bw = +m[2]; best = m[1]; }
    });
    return best;
  }
  function add(src, w, h) {
    if (!src) return;
    src = src.replace(/&amp;/g, '&');
    if (!/fbcdn\.net/.test(src) || /rsrc\.php|static\.xx|emoji|\/p\d{2}x\d{2}\//.test(src)) return;
    if (w < 120 || h < 90) return;
    // Aynı resmin farklı boyları aynı dosya adını taşır
    var key = (src.split('?')[0].split('/').pop()) || src;
    if (st.seen[key]) return;
    st.seen[key] = 1;
    st.imgs.push(src);
  }
  // Yorumlardaki ve "önerilen gönderiler"deki resimler alınmasın: ilk yorum/öneri başlığından sonrası atlanır
  var stopY = Infinity;
  Array.prototype.forEach.call(document.querySelectorAll('div, span, h2, h3'), function (e) {
    if (e.children.length > 1) return;
    var t = (e.innerText || '').trim();
    if (/^(en alakalı|en yeni|tüm yorumlar|most relevant|newest|all comments|önerilen|suggested for you|diğer gönderiler)/i.test(t) && t.length < 40) {
      var y = e.getBoundingClientRect().top + W.scrollY;
      if (y > 150 && y < stopY) stopY = y;
    }
  });
  function inPost(el) { return el.getBoundingClientRect().top + W.scrollY < stopY; }
  Array.prototype.forEach.call(document.images, function (i) {
    if (!inPost(i)) return;
    var r = i.getBoundingClientRect();
    add(biggest(i), Math.max(i.naturalWidth || 0, r.width), Math.max(i.naturalHeight || 0, r.height));
  });
  Array.prototype.forEach.call(document.querySelectorAll('[style*="background-image"]'), function (e) {
    if (!inPost(e)) return;
    var m = /url\(["']?([^"')]+)/.exec(e.style.backgroundImage || '');
    var r = e.getBoundingClientRect();
    if (m) add(m[1], r.width, r.height);
  });
  var og = meta('og:image');
  if (og) add(og, 999, 999);

  // ── Yazı: gönderi metin kutularından adlar dışında ilk yeterince uzun olan (sonrakiler yorumdur) ──
  var text = '';
  var boxes = document.querySelectorAll('[data-mcomponent="TextArea"], [data-ad-preview="message"], [data-ad-comet-preview="message"], .story_body_container, div[dir="auto"]');
  for (var k = 0; k < boxes.length; k++) {
    if (!inPost(boxes[k])) break;
    var t = clean(boxes[k].innerText);
    if (t.length >= 20 && t.length < 6000) { text = t; break; }
  }
  var d = clean(meta('og:description'));
  if (d.length > text.length) text = d;
  if (text.length > st.text.length) st.text = text;

  // "+3" gibi: ekranda görünenden fazla fotoğraf olduğunu bildirir
  var more = 0;
  Array.prototype.forEach.call(document.querySelectorAll('div, span'), function (e) {
    if (e.children.length) return;
    var m = /^\+(\d{1,2})$/.exec((e.innerText || '').trim());
    if (m && inPost(e)) more = Math.max(more, +m[1]);
  });

  var login = !!document.querySelector('input[name="email"], input[name="pass"], form[action*="login"]')
    || /\/login|checkpoint/.test(location.pathname);
  return JSON.stringify({ text: st.text, images: st.imgs.slice(0, 15), more: more, login: login, url: location.href });
})();
