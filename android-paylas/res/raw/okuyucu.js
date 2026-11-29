// Facebook gönderi sayfasından yazıyı ve fotoğrafları okur (uygulama içi tarayıcıda çalışır).
// Facebook'un sayfa yapısı sık değiştiği için birkaç yol birden denenir.
(function () {
  function meta(p) {
    var m = document.querySelector('meta[property="' + p + '"],meta[name="' + p + '"]');
    return m ? (m.content || '').trim() : '';
  }
  // "Devamını gör" bağlantılarına basıp yazının tamamını aç
  var MORE = /^(devamını gör|daha fazlasını gör|daha fazla gör|see more|… daha fazla|\.\.\. daha fazla)$/i;
  Array.prototype.forEach.call(document.querySelectorAll('div[role="button"],span[role="button"],span,div'), function (e) {
    if (e.children.length > 2) return;
    var t = (e.innerText || '').trim();
    if (t.length < 30 && MORE.test(t.replace(/^…\s*/, ''))) { try { e.click(); } catch (x) {} }
  });

  // Fotoğraflar: fbcdn adresli, yeterince büyük olanlar (profil resmi ve ikonlar elenir)
  var imgs = [], seen = {};
  function add(src, w, h) {
    if (!src || seen[src] || !/fbcdn\.net/.test(src) || /rsrc\.php|static\.xx/.test(src)) return;
    if (w < 200 || h < 150) return;
    seen[src] = 1; imgs.push(src);
  }
  Array.prototype.forEach.call(document.images, function (i) {
    var r = i.getBoundingClientRect();
    add(i.currentSrc || i.src, Math.max(i.naturalWidth || 0, r.width), Math.max(i.naturalHeight || 0, r.height));
  });
  Array.prototype.forEach.call(document.querySelectorAll('[style*="background-image"]'), function (e) {
    var m = /url\(["']?([^"')]+)/.exec(e.style.backgroundImage || '');
    var r = e.getBoundingClientRect();
    if (m) add(m[1].replace(/&amp;/g, '&'), r.width, r.height);
  });
  var og = meta('og:image');
  if (og && !seen[og] && /fbcdn\.net/.test(og)) imgs.unshift(og);

  // Yazı: önce gönderi metin kutuları (ilk yeterince uzun olan gönderinin kendisidir, sonrakiler yorum)
  var text = '';
  var boxes = document.querySelectorAll('[data-mcomponent="TextArea"], [data-ad-preview="message"], [data-ad-comet-preview="message"], .story_body_container, div[dir="auto"]');
  for (var k = 0; k < boxes.length; k++) {
    var t = (boxes[k].innerText || '').trim();
    if (t.length >= 25 && t.length < 6000) { text = t; break; }
  }
  var d = meta('og:description');
  if (d.length > text.length) text = d;
  text = text.replace(/\s*(devamını gör|see more)\s*$/i, '').trim();

  var login = !!document.querySelector('input[name="email"], input[name="pass"], form[action*="login"]')
    || /\/login|checkpoint/.test(location.pathname);
  return JSON.stringify({ text: text, images: imgs.slice(0, 10), login: login, url: location.href, title: document.title });
})();
