// "Muzbir'e Sor": yazılı ve sesli yardım sohbeti. Sorular api/sor'a gider, cevap yazıldıkça gelir.
// Sohbet yalnız bu sekmede tutulur. Üye bilgisi (uye, token), goster() ve istek() index.html'dedir; ses işleri sor-ses.js'te.
(function () {
  const SES = window.KatipSes;
  const MIK = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="2.500" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.500"/></svg>';
  const acDugme = document.getElementById('sorAc');
  let ayar = null, hak = null, gecmis = [], mesgul = false, iptal = null, uyeNo = null, girisBekliyor = false;
  let pencere, mesajlar, form, girdi, gonder, oneriler, hakSatiri, sesKutu, sesYazi, sesDugme;

  const anahtar = () => 'muzbirSor-' + uyeNo;
  function uyeYukle() {
    const no = uye ? uye.no : null;
    if (no === uyeNo) return;
    uyeNo = no; gecmis = []; hak = null;
    if (no) try { const g = JSON.parse(sessionStorage.getItem(anahtar()) || '[]'); if (Array.isArray(g)) gecmis = g; } catch {}
  }
  const sakla = () => { if (uyeNo) try { sessionStorage.setItem(anahtar(), JSON.stringify(gecmis.slice(-30))); } catch {} };
  const basliklar = () => ({ 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) });

  // ---- Gösterim ----
  const kac = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Kart işaretleri ve yazılmakta olan yarım işaret metinde görünmez
  const duz = (t) => String(t).replace(/[ \t]*\[\[[^\]\n]*\]\][ \t]*\n?/g, '').replace(/\[(\[[^\]\n]*\]?)?$/, '').replace(/\n{3,}/g, '\n\n').trim();
  const bicim = (t) => kac(duz(t)).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/^[*-] /gm, '• ');
  const asagi = () => { mesajlar.scrollTop = mesajlar.scrollHeight; };
  function el(tag, sinif, yazi) { const e = document.createElement(tag); if (sinif) e.className = sinif; if (yazi) e.textContent = yazi; return e; }
  function dugme(sinif, yazi, fn) { const b = el('button', sinif, yazi); b.type = 'button'; b.onclick = fn; return b; }

  // Cevaptaki düğmeler sayfanın kendi bölümlerini açar. Telefonda önce sohbet kapanır
  function git(fn) { if (matchMedia('(max-width:640px)').matches) kapat(); setTimeout(fn, 60); }
  const kaydir = (id) => () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  const GIT = {
    hava: ['🌤️ Hava durumuna bak', kaydir('hava')],
    rehber: ['📖 Muz rehberini aç', kaydir('rehber')],
    gubreleme: ['🧪 Gübreleme rehberini aç', () => { location.href = 'gubreleme.html'; }],
    tarih: ['🏛️ Muzun tarihi', kaydir('tarih')],
    duvar: ['📝 Üretici duvarına git', kaydir('duvar')],
    birlikler: ['🤝 Birliklere bak', kaydir('birlikler')],
    fikir: ['💡 Fikrimi yaz', () => goster('fikir')],
    grup: ['👥 WhatsApp grubu', () => goster('panel')],
    davet: ['📨 Arkadaşını davet et', () => goster('panel')],
  };
  function paylasimAc(id) {
    const kart = document.querySelector(`#akis [data-id="${CSS.escape(id)}"]`);
    if (!kart) { location.href = './?p=' + encodeURIComponent(id); return; }
    git(() => { kart.classList.add('vurgu'); kart.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  }
  function ekler(m) {
    const kutu = el('div', 'sor-ekler');
    (m.kartlar || []).forEach((k) => {
      const b = dugme('sor-kart', '', () => paylasimAc(k.id));
      if (/^https:\/\//.test(k.foto || '')) { const i = el('img'); i.src = k.foto; i.alt = ''; i.loading = 'lazy'; i.onerror = () => i.remove(); b.append(i); }
      const y = el('span');
      y.append(el('b', '', k.ad), el('small', '', k.metin || (k.video ? 'Video paylaştı' : 'Fotoğraf paylaştı')));
      b.append(y); kutu.append(b);
    });
    [...String(m.content).matchAll(/\[\[git:([a-z]+)\]\]/g)].map((x) => x[1]).filter((k) => Object.hasOwn(GIT, k)).slice(0, 2)
      .forEach((k) => kutu.append(dugme('sor-git', GIT[k][0], () => git(GIT[k][1]))));
    if (kutu.childNodes.length) mesajlar.append(kutu);
  }
  function balon(rol, yazi, ek) {
    const d = el('div', 'sor-balon ' + (rol === 'user' ? 'ben' : 'o') + (ek ? ' ' + ek : ''));
    if (rol === 'user') d.textContent = yazi; else d.innerHTML = bicim(yazi);
    mesajlar.append(d); asagi();
    return d;
  }
  function ciz() {
    mesajlar.innerHTML = '';
    balon('assistant', ayar.karsilama);
    gecmis.forEach((m) => { if (m.role === 'user' || duz(m.content)) balon(m.role, m.content); if (m.role === 'assistant') ekler(m); });
    if (!uye) {
      const k = el('div', 'sor-kapi');
      const s = el('div');
      const ac = (ekran) => () => { girisBekliyor = true; kapat(); goster(ekran); };
      s.append(dugme('sor-git ana', 'Ücretsiz üye ol', ac('kayit')), dugme('sor-git', 'Giriş yap', ac('giris')));
      k.append(el('b', '', 'Soru sormak için üye olun'), el('p', '', `Üyelik ücretsiz. Her gün ${ayar.ucretsiz} soru sorabilirsiniz.`), s);
      mesajlar.append(k);
    }
    form.hidden = !uye || ses.acik;
    oneriler.hidden = !uye || gecmis.length > 0 || ses.acik;
    hakCiz(); asagi();
  }
  function hakCiz() {
    hakSatiri.hidden = !uye || !hak;
    if (hak) hakSatiri.textContent = hak.kalan ? `Bugün ${hak.kalan} soru hakkınız var` : 'Bugünkü soru hakkınız bitti. Gece yarısı yenilenir.';
  }

  function kur() {
    if (pencere) return;
    pencere = el('div', 'sor-pencere');
    pencere.setAttribute('role', 'dialog'); pencere.setAttribute('aria-label', "Muzbir'e Sor");
    pencere.innerHTML = `
      <div class="sor-ust"><img src="sor.svg" alt="" width="42" height="42"><div><b>Muzbir'e Sor</b><small>Yapay zeka, yanılabilir. Konuşmalar kaydedilir.</small></div>
        <button type="button" data-yeni title="Yeni sohbet" aria-label="Yeni sohbet">↺</button><button type="button" data-kapat aria-label="Kapat">×</button></div>
      <div class="sor-mesajlar" aria-live="polite"></div>
      <div class="sor-oneriler"></div>
      <p class="sor-hak" hidden></p>
      <form class="sor-form"><button type="button" class="sor-mik" title="Konuşarak sor" aria-label="Konuşarak sor">${MIK}</button>
        <textarea rows="1" maxlength="1000" placeholder="Sorunuzu yazın…" aria-label="Sorunuz"></textarea><button type="submit" aria-label="Gönder">➤</button></form>
      <div class="sor-ses" hidden><p aria-live="polite"></p><div><button type="button" class="sor-git" data-yaz>Yazıya dön</button><button type="button" class="sor-konus">${MIK}</button><span></span></div></div>`;
    document.body.append(pencere);
    const q = (s) => pencere.querySelector(s);
    mesajlar = q('.sor-mesajlar'); oneriler = q('.sor-oneriler'); hakSatiri = q('.sor-hak'); form = q('form'); girdi = q('textarea'); gonder = q('[type=submit]');
    sesKutu = q('.sor-ses'); sesYazi = q('.sor-ses p'); sesDugme = q('.sor-konus');
    q('[data-kapat]').onclick = () => kapat();
    q('[data-yeni]').onclick = () => { if (mesgul) return; sesKapat(); gecmis = []; sakla(); ciz(); };
    q('.sor-mik').hidden = !ayar.sesli; q('.sor-mik').onclick = sesAc;
    q('[data-yaz]').onclick = sesKapat; sesDugme.onclick = sesDokun;
    form.onsubmit = (e) => { e.preventDefault(); sor(girdi.value); };
    girdi.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sor(girdi.value); } };
    girdi.oninput = () => { girdi.style.height = 'auto'; girdi.style.height = Math.min(girdi.scrollHeight, 120) + 'px'; };
    ayar.sorular.forEach((s) => oneriler.append(dugme('sor-oneri', s, () => sor(s))));
  }

  // Cevap satır satır gelir; her satır bir JSON'dur
  async function satirOku(govde, fn) {
    const r = govde.getReader(), dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await r.read();
      buf += dec.decode(value || new Uint8Array(), { stream: !done });
      const s = buf.split('\n'); buf = s.pop();
      for (const x of s) if (x.trim()) fn(JSON.parse(x));
      if (done) return;
    }
  }

  // ---- Soru sor. Cevap alındıysa true ----
  async function sor(yazi) {
    yazi = String(yazi || '').trim().slice(0, 1000);
    if (!yazi || mesgul || !uye) return false;
    const sesli = ses.acik;
    mesgul = true; gonder.disabled = true; oneriler.hidden = true;
    girdi.value = ''; girdi.style.height = '';
    gecmis.push({ role: 'user', content: yazi }); sakla();
    balon('user', yazi);
    const cikti = balon('assistant', '');
    const bekle = (t) => { cikti.innerHTML = '<span class="sor-nokta"><i></i><i></i><i></i></span>' + (t ? `<em>${kac(t)}</em>` : ''); asagi(); };
    bekle('');
    const benim = iptal = new AbortController();
    let tam = '', okunan = 0, hata = '', son = null, durum = 0;
    // Biten cümleleri sırayla okur, kalanı cevap bitince
    const oku = (bitti) => {
      if (!sesli || !ses.acik || benim.signal.aborted || document.hidden || !SES.canSpeak()) return;
      const kalan = tam.split('[[')[0].slice(okunan);
      let kes = bitti ? kalan.length : 0;
      if (!bitti) for (const m of kalan.matchAll(/[^\d\s][.!?…]+(?=\s)|\n/g)) kes = m.index + m[0].length;
      if (!kes) return;
      okunan += kes;
      if (SES.clean(kalan.slice(0, kes))) { SES.speak(kalan.slice(0, kes)); sesDurum('konusuyor'); }
    };
    try {
      const r = await fetch('api/sor', { method: 'POST', headers: basliklar(), signal: benim.signal, body: JSON.stringify({ mesajlar: gecmis.slice(-12).map((m) => ({ role: m.role, content: m.content })), sesli }) });
      durum = r.status;
      if (!r.ok || !r.body) hata = (await r.json().catch(() => ({}))).hata;
      else await satirOku(r.body, (m) => {
        if (m.d) { tam += m.d; cikti.innerHTML = bicim(tam); asagi(); oku(false); }
        else if (m.s) { if (!tam) bekle(m.s); }
        else if (m.hata) hata = m.hata;
        else if (m.son !== undefined) son = m;
      });
    } catch { hata = 'Bağlantı kurulamadı. İnternetinizi kontrol edip tekrar deneyin.'; }
    mesgul = false; gonder.disabled = false;
    if (!son) {
      // Cevapsız soru geçmişten çıkar, yazı kutusuna geri konur
      cikti.remove(); gecmis.pop(); sakla();
      if (!sesli && !girdi.value) girdi.value = yazi;
      if (durum === 402) { hak = { ...hak, kalan: 0 }; hakCiz(); }
      if (!benim.signal.aborted) balon('assistant', hata || 'Şu an cevap veremiyorum, biraz sonra tekrar deneyin.', 'hata');
      return false;
    }
    tam = son.son; hak = son.hak; hakCiz();
    const m = { role: 'assistant', content: tam, kartlar: son.kartlar || [] };
    gecmis.push(m); sakla();
    if (duz(tam)) cikti.innerHTML = bicim(tam); else cikti.remove();
    ekler(m); asagi(); oku(true);
    return true;
  }

  // ---- Sesli sohbet: dinle, sor, oku, yeniden dinle ----
  const ses = { acik: false, durum: '', sessiz: 0, tekrar: false };
  const DURUM = { dinliyor: ['Dinliyorum, konuşun…', 'Konuşmam bitti'], dusunuyor: ['Bakıyorum…', 'Durdur'], konusuyor: ['Sözümü kesmek için dokunun.', 'Sözünü kes'], bekliyor: ['Konuşmak için düğmeye dokunun.', 'Konuş'] };
  function sesDurum(d, yazi) { ses.durum = d; sesDugme.dataset.durum = d; sesDugme.setAttribute('aria-label', DURUM[d][1]); sesYazi.textContent = yazi || DURUM[d][0]; }
  function sesAc() {
    if (mesgul || ses.acik || !uye) return;
    if (!SES || !SES.canListen) { balon('assistant', 'Bu tarayıcı sesli sohbeti desteklemiyor. Chrome ya da Safari ile açabilir, klavyenizdeki mikrofonla da yazdırabilirsiniz.', 'hata'); return; }
    ses.acik = true; ses.sessiz = 0; girdi.blur();
    form.hidden = true; oneriler.hidden = true; sesKutu.hidden = false;
    SES.unlock(); dinle(); asagi();
  }
  const sesHata = (n) => /not-allowed|NotAllowed/.test(n) ? 'Mikrofona izin verilmemiş. Ayarlardan izin verip tekrar dokunun.' : n === 'audio-capture' ? 'Mikrofon bulunamadı.' : n === 'network' ? 'Ses yazıya çevrilemedi. İnternetinizi kontrol edin.' : 'Sizi duyamadım. Konuşmak için dokunun.';
  function dinle() {
    if (!ses.acik) return;
    sesDurum('dinliyor');
    SES.listen({ text: (t) => { sesYazi.textContent = t; }, done: duyuldu, fail: (n) => { if (ses.acik) sesDurum('bekliyor', sesHata(n)); } });
  }
  async function duyuldu(t) {
    if (!ses.acik) return;
    if (!t) return ++ses.sessiz < 2 ? dinle() : sesDurum('bekliyor', sesHata(''));
    ses.sessiz = 0; sesDurum('dusunuyor');
    const ok = await sor(t);
    if (!ses.acik) return;
    if (ses.tekrar) { ses.tekrar = false; return dinle(); }
    if (!ok || ses.durum === 'bekliyor') return sesDurum('bekliyor');
    if (!SES.canSpeak()) return sesDurum('bekliyor', 'Bu cihazda Türkçe ses yok, cevabı yazdım. Konuşmak için dokunun.');
    SES.whenQuiet(() => { if (ses.acik && ses.durum !== 'bekliyor') dinle(); });
  }
  function sesDokun() {
    ses.sessiz = 0;
    if (ses.durum === 'dinliyor') return SES.finish();
    const konusuyor = ses.durum === 'konusuyor';
    SES.hush();
    if (mesgul) { ses.tekrar = konusuyor; sesDurum('bekliyor'); iptal.abort(); return; }
    SES.unlock(); dinle();
  }
  function sesKapat() {
    if (!ses.acik) return;
    ses.acik = false; ses.tekrar = false;
    SES.deafen(); SES.hush();
    sesKutu.hidden = true; form.hidden = !uye; oneriler.hidden = !uye || gecmis.length > 0;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && ses.acik) { SES.deafen(); SES.hush(); sesDurum('bekliyor'); } });

  // ---- Aç / kapat ----
  const acikMi = () => !!pencere && pencere.classList.contains('acik');
  async function ayarCek() {
    const r = await fetch('api/sor/ayar', { headers: basliklar(), cache: 'no-store' });
    if (!r.ok) throw new Error('ayar');
    const v = await r.json();
    ayar = v; if (v.hak) hak = v.hak;
    acDugme.hidden = !v.acik;
    document.querySelectorAll('.serit [data-sor]').forEach((a) => { a.hidden = !v.acik; });
  }
  async function ac() {
    if (!ayar) { try { await ayarCek(); } catch { alert('Şu an açılamadı, internetinizi kontrol edip tekrar deneyin.'); return; } }
    if (!ayar.acik) return;
    if (!mesgul) uyeYukle();
    kur();
    if (!mesgul) ciz();
    ayarCek().then(hakCiz).catch(() => {});
    pencere.classList.add('acik'); document.body.classList.add('sor-acik');
    // Telefonun geri tuşu sohbeti kapatsın
    if (!(history.state && history.state.sor)) history.pushState({ sor: true }, '');
    setTimeout(() => { asagi(); if (uye && matchMedia('(min-width:641px)').matches) girdi.focus(); }, 60);
  }
  function kapat(geriden) {
    if (!acikMi()) return;
    sesKapat();
    pencere.classList.remove('acik'); document.body.classList.remove('sor-acik');
    if (!geriden && history.state && history.state.sor) history.back();
  }
  addEventListener('popstate', () => { if (acikMi()) kapat(true); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && acikMi()) kapat(); });

  acDugme.addEventListener('click', ac);
  document.querySelectorAll('[data-sor]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); ac(); }));

  // Giriş sohbetten istendiyse girişten sonra sohbete dönülür. Çıkışta sohbet kapanır
  const onceki = uyeGuncelle;
  uyeGuncelle = function (u) {
    onceki(u);
    if (!u) { if (iptal) iptal.abort(); kapat(); return; }
    if (girisBekliyor) { girisBekliyor = false; setTimeout(() => { document.getElementById('perde').classList.remove('acik'); ac(); }, 300); }
  };
  document.getElementById('kapat').addEventListener('click', () => { girisBekliyor = false; });

  // muzbir.com/sor ya da ?sor bağlantısıyla gelindiyse sohbet hemen açılır, adres ana sayfaya döner
  if (/\/sor\/?$/.test(location.pathname) || new URLSearchParams(location.search).has('sor')) {
    history.replaceState(null, '', location.pathname.replace(/sor\/?$/, '') + location.hash);
    ac();
  } else ayarCek().catch(() => {});
})();
