// "Kâtibe Sor": yazılı ve sesli yardım sohbeti. Sorular /api/katip'e gider, cevabı yapay zeka yazar.
// Sohbet geçmişi yalnızca bu sekmede (sessionStorage) tutulur. Ses işleri katip-ses.js'tedir.
(function () {
  const STORE = 'newhal-katip';
  // Karşılama, örnek sorular ve aç/kapat yönetim panelinden gelir
  let ayar = { acik: true, sesli: true, karsilama: 'Merhaba, ben NewHal Kâtibi 👋\nSize nasıl yardımcı olabilirim?', sorular: [] };
  const VOICE = window.KatipSes;
  const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/></svg>';
  let history = [];
  let busy = false;
  let abort = null;
  let panel, msgs, input, sendBtn, chips, form, voiceBar, voiceText, voiceOrb, hakBar;

  // Yalnız üyeler sorabilir. Her üyenin sohbeti ayrı tutulur
  let uye = null;                 // { token, id }
  let hak = null;                 // { ucretsiz, ek, gunluk, bakiye, paketler }
  const storeKey = () => STORE + '-' + uye.id;
  function loadMember() {
    const t = readToken('userToken');
    const next = t ? { token: t.token, id: t.payload.id } : null;
    if ((uye && uye.id) !== (next && next.id)) { history = []; hak = null; }
    uye = next;
    if (!uye || history.length) return;
    try { history = JSON.parse(sessionStorage.getItem(storeKey()) || '[]'); if (!Array.isArray(history)) history = []; } catch { history = []; }
  }
  function save() { if (uye) try { sessionStorage.setItem(storeKey(), JSON.stringify(history.slice(-30))); } catch {} }
  function api(path, body) {
    return fetch(path, {
      method: body ? 'POST' : 'GET', cache: 'no-store',
      headers: { Authorization: 'Bearer ' + uye.token, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
    });
  }

  // ── Gösterim ──────────────────────────────────────────────
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  // Kalın yazı ve site bağlantıları dışında her şey düz metin olarak gösterilir
  function format(text) {
    return esc(text)
      .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[\s(])((?:https?:\/\/)?(?:www\.)?newhal\.com(?:\/[^\s)<]*)?)/g, (m, pre, url) => {
        const href = /^https?:/.test(url) ? url : 'https://' + url;
        return `${pre}<a href="${href}" target="_blank" rel="noopener">${url}</a>`;
      });
  }
  // [[ilan:12]] gibi kart işaretleri ve yazılmakta olan yarım işaret metinde görünmez
  const plain = text => String(text).replace(/[ \t]*\[\[[^\]\n]*\]\][ \t]*\n?/g, '').replace(/\[(\[[^\]\n]*\]?)?$/, '').replace(/\n{3,}/g, '\n\n').trim();
  const scrollDown = () => { msgs.scrollTop = msgs.scrollHeight; };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function btn(cls, text, fn) { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }

  // Kartlardan ve düğmelerden sitenin kendi ekranları açılır; önce sohbet kapanır
  function go(fn) { close(); setTimeout(fn, 80); }
  const GO = {
    'ilan-ver': ['📢 İlan Ver', () => openUserAdModal()],
    'uye-ol': ['👤 Üye ol ya da giriş yap', () => { openAuthModal(); setAuthTab('register'); }],
    ilanlar: ['📢 İlanları aç', () => showAds()],
    harita: ['🗺 Haritayı aç', () => scrollToMap()],
    'isletme-ekle': ['📍 İşletme Ekle', () => openAddPinModal()],
    'ilan-takibi': ['🔔 İlan Takibi', () => openAdAlerts()],
    favoriler: ['❤️ Favorilerim', () => openFavorites()],
    mesajlar: ['💬 Mesajlarım', () => openMessages()],
    profil: ['👤 Profilim', () => openProfileModal()],
    'canli-sohbet': ['💬 Canlı sohbet', () => setChatOpen(true)],
    ihaleler: ['🏛️ Tüm ihaleler', () => { location.href = '/ihaleler'; }],
    'hasat-takvimi': ['🌾 Hasat takvimi', () => { location.href = '/hasat-takvimi'; }],
    bulten: ['📰 Haftalık bülten', () => { location.href = '/bulten'; }],
  };

  function openAd(card) {
    const ad = allAds.find(a => a.id === card.id);
    if (ad) openAdViewer(ad, 0); else location.href = '/?ilan=' + encodeURIComponent(card.id);
  }
  function openPin(card) {
    if (!allPins.some(p => p.id === card.id)) { location.href = '/?isletme=' + encodeURIComponent(card.id); return; }
    scrollToMap(); focusPin(card.id); setTimeout(() => showPinDetail(card.id), 600);
  }
  function openDraft(card) {
    openUserAdModal();
    // Üye değilse form yerine giriş açılır; girişten sonra kart sohbette durur
    if (!document.getElementById('userAdModal').classList.contains('open')) return;
    const body = document.getElementById('userAdBody');
    if (body.value.trim() && body.value.trim() !== card.metin && !confirm('Formda yazılı bir ilan var. Yerine Kâtibin yazdığı ilan konsun mu?')) return;
    body.value = card.metin;
    body.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function link(cls, text, href, outside) {
    const a = el('a', cls, text);
    a.href = href;
    if (outside) { a.target = '_blank'; a.rel = 'noopener'; }
    return a;
  }
  function cardEl(c) {
    const box = el('div', 'katip-card' + (c.tur === 'taslak' ? ' taslak' : ''));
    const row = el('div', 'katip-card-row');
    if (c.tur === 'taslak') {
      row.append(btn('katip-act main', 'Formu aç ve yayınla', () => go(() => openDraft(c))));
      box.append(el('small', '', '📝 İlan taslağı, henüz yayınlanmadı'), el('p', 'katip-draft', c.metin), row);
      return box;
    }
    const head = el('div', 'katip-card-head');
    if (/^https:\/\//.test(c.resim || '')) {
      const img = el('img'); img.src = c.resim; img.alt = ''; img.loading = 'lazy'; img.onerror = () => img.remove();
      head.append(img);
    }
    const info = el('div', 'katip-card-info');
    info.append(el('b', '', c.baslik), el('small', '', c.alt));
    head.append(info);
    const phone = String(c.telefon || '').replace(/[^\d+]/g, '');
    if (phone) row.append(link('katip-act main', '📞 Ara', 'tel:' + phone));
    if (c.tur === 'ilan') row.append(btn('katip-act', 'İlanı aç', () => go(() => openAd(c))));
    if (c.tur === 'isletme') row.append(btn('katip-act', 'Haritada gör', () => go(() => openPin(c))));
    if (c.tur === 'ihale' && /^https?:\/\//.test(c.link || '')) row.append(link('katip-act', 'İhaleyi aç', c.link, true));
    box.append(head, row);
    return box;
  }

  function attachExtras(m) {
    const cards = (m.cards || []).slice(0, 6);
    const actions = [...String(m.content).matchAll(/\[\[git:([a-z-]+)\]\]/g)].map(x => x[1]).filter(k => Object.hasOwn(GO, k)).slice(0, 2);
    if (!cards.length && !actions.length) return;
    const wrap = el('div', 'katip-extras');
    cards.forEach(c => wrap.append(cardEl(c)));
    actions.forEach(k => wrap.append(btn('katip-act go', GO[k][0], () => go(GO[k][1]))));
    msgs.append(wrap);
  }

  function bubble(role, text, extraClass) {
    const div = el('div', 'katip-msg ' + (role === 'user' ? 'me' : 'bot') + (extraClass ? ' ' + extraClass : ''));
    if (role === 'user') div.textContent = text; else div.innerHTML = format(plain(text));
    msgs.appendChild(div);
    scrollDown();
    return div;
  }

  function render() {
    msgs.innerHTML = '';
    bubble('assistant', ayar.karsilama);
    history.forEach(m => {
      if (m.role === 'user' || plain(m.content)) bubble(m.role, m.content);
      if (m.role === 'assistant') attachExtras(m);
    });
    chips.hidden = !uye || history.length > 0;
    form.hidden = !uye || voice.on;
    if (!uye) memberGate();
    showHak();
    scrollDown();
  }

  // ── Üyelik ve soru hakkı ──────────────────────────────────
  function memberGate() {
    const box = el('div', 'katip-card katip-kapi');
    const row = el('div', 'katip-card-row');
    const auth = tab => go(() => { openAuthModal(); setAuthTab(tab); });
    row.append(btn('katip-act main', 'Ücretsiz üye ol', () => auth('register')), btn('katip-act', 'Giriş yap', () => auth('login')));
    box.append(el('b', '', 'Kâtibe yalnız üyeler sorabilir'),
      el('p', 'katip-draft', ayar.ucretsiz ? `Üyelik ücretsiz. Her gün ${ayar.ucretsiz} soru hediye.` : 'Üyelik ücretsiz.'), row);
    msgs.append(box);
  }

  function showHak() {
    hakBar.hidden = !uye || !hak;
    if (hakBar.hidden) return;
    const left = hak.ucretsiz + hak.ek;
    hakBar.querySelector('span').textContent = !left ? 'Bugünkü soru hakkınız bitti'
      : [hak.ucretsiz && `Bugün ${hak.ucretsiz} ücretsiz`, hak.ek && `${hak.ek} yüklenmiş`].filter(Boolean).join(' + ') + ' soru hakkınız var';
    hakBar.classList.toggle('bitti', !left);
    hakBar.querySelector('button').hidden = !(hak.paketler || []).length;
  }
  async function loadHak() {
    if (!uye) return;
    try {
      const r = await api('/api/katip/hak');
      if (r.status === 401) return sessionOver();
      if (r.ok) { hak = await r.json(); showHak(); }
    } catch {}
  }
  // Oturum süresi dolmuşsa giriş istenir
  function sessionOver() { stopVoice(); uye = null; hak = null; history = []; render(); }

  async function showPacks() {
    stopVoice();
    await loadHak();
    if (!uye || !hak) return;
    msgs.querySelector('.katip-paketler')?.remove();
    const box = el('div', 'katip-card katip-paketler');
    const sayi = n => Number(n).toLocaleString('tr-TR');
    box.append(el('b', '', 'Soru hakkı yükle'));
    if (!hak.paketler.length) box.append(el('p', 'katip-draft', 'Ücretsiz soru hakkınız gece yarısı yenilenir.'));
    else {
      box.append(el('p', 'katip-draft', `Bakiyeniz: ${sayi(hak.bakiye)} Para Puan. Yüklediğiniz haklar bitene kadar durur.`));
      hak.paketler.forEach(p => {
        const b = btn('katip-paket', '', () => buy(p, box));
        b.append(el('b', '', `${sayi(p.soru)} soru`), el('span', '', `${sayi(p.puan)} Para Puan`));
        b.disabled = hak.bakiye < p.puan;
        box.append(b);
      });
      if (hak.paketler.some(p => hak.bakiye < p.puan)) {
        box.append(el('small', '', '7 gün üst üste giriş yaparak, ilan vererek ve arkadaş davet ederek Para Puan kazanırsınız.'));
        if (!window.NEWHAL_NATIVE) { const row = el('div', 'katip-card-row'); row.append(btn('katip-act', '💰 Para Puan yükle', () => go(() => openParaPuanPicker()))); box.append(row); }
      }
    }
    msgs.append(box);
    scrollDown();
  }
  const istekler = {};            // yarıda kalan alış tekrarlanırsa puan iki kez düşmesin
  async function buy(p, box) {
    if (!confirm(`${p.soru} soru hakkı için ${p.puan.toLocaleString('tr-TR')} Para Puan düşülecek. Onaylıyor musunuz?`)) return;
    const key = p.soru + ':' + p.puan;
    const istek = istekler[key] = istekler[key] || Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
    box.querySelectorAll('button').forEach(b => { b.disabled = true; });
    try {
      const r = await api('/api/katip/hak', { soru: p.soru, puan: p.puan, istek });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) return sessionOver();
      if (!r.ok) { showToast(d.error || 'İşlem yapılamadı', 'error'); return showPacks(); }
      delete istekler[key];
      hak = d; showHak(); applyNewBalance(d.bakiye);
      box.remove();
      bubble('assistant', `${p.soru} soru hakkınız yüklendi. Sorunuzu yazabilirsiniz.`);
    } catch { showToast('İnternet bağlantınızı kontrol edip tekrar deneyin', 'error'); showPacks(); }
  }

  function build() {
    if (panel) return;
    panel = document.createElement('div');
    panel.className = 'katip-panel';
    panel.id = 'katipPanel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Kâtibe Sor');
    panel.innerHTML = `
      <div class="katip-head">
        <img class="katip-avatar" src="/img/katip.svg" alt="" aria-hidden="true" width="42" height="42">
        <div class="katip-title"><b>Kâtip</b><small>Yapay zeka, yanılabilir. Konuşmalar kaydedilir</small></div>
        <button type="button" class="katip-clear" title="Yeni sohbet" aria-label="Yeni sohbet">🗑️</button>
        <button type="button" class="katip-close" aria-label="Kapat">✕</button>
      </div>
      <div class="katip-msgs"></div>
      <div class="katip-chips"></div>
      <div class="katip-hak" hidden><span role="status"></span><button type="button">+ Soru yükle</button></div>
      <form class="katip-form">
        <button type="button" class="katip-mic" aria-label="Konuşarak sohbet et" title="Konuşarak sohbet et">${MIC}</button>
        <textarea rows="1" maxlength="1000" placeholder="Sorunuzu yazın…" aria-label="Kâtibe sorunuz"></textarea>
        <button type="submit" aria-label="Gönder">➤</button>
      </form>
      <div class="katip-voice" hidden>
        <p class="katip-voice-text" aria-live="polite"></p>
        <div class="katip-voice-row">
          <button type="button" class="katip-voice-end">Yazıya dön</button>
          <button type="button" class="katip-orb">${MIC}</button>
          <span></span>
        </div>
      </div>`;
    document.body.appendChild(panel);
    msgs = panel.querySelector('.katip-msgs');
    form = panel.querySelector('form');
    input = panel.querySelector('textarea');
    sendBtn = panel.querySelector('.katip-form button[type=submit]');
    chips = panel.querySelector('.katip-chips');
    hakBar = panel.querySelector('.katip-hak');
    hakBar.querySelector('button').onclick = showPacks;
    voiceBar = panel.querySelector('.katip-voice');
    voiceText = panel.querySelector('.katip-voice-text');
    voiceOrb = panel.querySelector('.katip-orb');
    panel.querySelector('.katip-close').onclick = () => close();
    panel.querySelector('.katip-clear').onclick = () => {
      if (busy) return;
      stopVoice(); history = []; save(); render();
    };
    panel.querySelector('.katip-mic').onclick = startVoice;
    panel.querySelector('.katip-voice-end').onclick = stopVoice;
    voiceOrb.onclick = tapOrb;
    form.onsubmit = e => { e.preventDefault(); ask(input.value); };
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input.value); } });
    applyAyar();
    input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; });
    render();
  }

  function applyAyar() {
    document.body.classList.toggle('katip-kapali', !ayar.acik);
    if (!ayar.acik) close();
    if (!panel) return;
    if (!ayar.sesli) stopVoice();
    panel.querySelector('.katip-mic').hidden = !ayar.sesli;
    chips.innerHTML = '';
    if (ayar.sesli && VOICE.canListen) chips.append(btn('katip-chip voice', '🎙️ Konuşarak sor', startVoice));
    ayar.sorular.forEach(q => chips.append(btn('katip-chip', q, () => ask(q))));
    if (!history.length) render();
  }
  fetch('/api/katip/ayar', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(a => { if (a) { ayar = a; applyAyar(); } }).catch(() => {});

  // Cevap satır satır gelir; her satır bir JSON'dur
  async function readLines(body, onLine) {
    const reader = body.getReader(), dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      buf += dec.decode(value || new Uint8Array(), { stream: !done });
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines) if (line.trim()) onLine(JSON.parse(line));
      if (done) return;
    }
  }

  // ── Soru sor, cevabı geldikçe yaz (sesli sohbette cümle cümle oku). Cevap alındıysa true ──
  async function ask(text) {
    text = String(text || '').trim().slice(0, 1000);
    if (!text || busy || !uye) return false;
    if (hak && !(hak.ucretsiz + hak.ek)) { await showPacks(); return false; }
    const spoken = voice.on;
    busy = true; sendBtn.disabled = true;
    input.value = ''; input.style.height = '';
    chips.hidden = true;
    history.push({ role: 'user', content: text });
    save();
    bubble('user', text);
    const out = bubble('assistant', '');
    const typing = label => {
      out.innerHTML = '<span class="katip-typing"><i></i><i></i><i></i></span>' + (label ? `<em class="katip-status">${esc(label)}</em>` : '');
      scrollDown();
    };
    typing();
    const mine = abort = new AbortController();
    let full = '', said = 0, error = '', final = null, status = 0;

    // Biten cümleleri sırayla okur; kalan parça cevap tamamlanınca okunur
    const sayReady = last => {
      if (!spoken || !voice.on || mine.signal.aborted || document.hidden) return;
      const rest = full.split('[[')[0].slice(said);
      let cut = last ? rest.length : 0;
      if (!last) for (const m of rest.matchAll(/[^\d\s][.!?…]+(?=\s)|\n/g)) cut = m.index + m[0].length;
      if (!cut) return;
      said += cut;
      if (VOICE.canSpeak() && VOICE.clean(rest.slice(0, cut))) { VOICE.speak(rest.slice(0, cut)); setVoice('konusuyor'); }
    };

    // Arama sürerken sessizlik olmasın: "İlanlara bakıyorum" der
    const sayWaiting = label => {
      if (!spoken || !voice.on || said || mine.signal.aborted || document.hidden || !VOICE.canSpeak()) return;
      VOICE.speak(label); voiceText.textContent = label;
    };

    try {
      const r = await fetch('/api/katip', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + uye.token }, signal: mine.signal,
        body: JSON.stringify({
          messages: history.slice(-12).map(m => ({ role: m.role, content: m.content })),
          stream: true, voice: spoken, ios: !!window.NEWHAL_NATIVE,
        }),
      });
      status = r.status;
      if (!r.ok || !r.body) error = (await r.json().catch(() => ({}))).error;
      else await readLines(r.body, m => {
        if (m.d) { full += m.d; out.innerHTML = format(plain(full)); scrollDown(); sayReady(false); }
        else if (m.s) { if (!full) typing(m.s); sayWaiting(m.s); }
        else if (m.hata) error = m.hata;
        else if (m.son !== undefined) final = m;
      });
    } catch {
      error = 'İnternet bağlantısı yok gibi görünüyor. Bağlantınızı kontrol edip tekrar deneyin.';
    }
    busy = false; sendBtn.disabled = false;

    if (!final) {
      // Cevap alınamayan soru geçmişten çıkarılır; kullanıcı tekrar sorabilir
      out.remove(); history.pop(); save();
      if (status === 401) { sessionOver(); return false; }
      if (status === 402) { input.value = text; await showPacks(); return false; }
      loadHak();
      if (!mine.signal.aborted) bubble('assistant', error || 'Şu an cevap veremiyorum, biraz sonra tekrar deneyin.', 'err');
      return false;
    }
    full = final.son;
    if (final.hak) { hak = { ...hak, ...final.hak }; showHak(); } else loadHak();
    const msg = { role: 'assistant', content: full, cards: final.kartlar || [] };
    history.push(msg); save();
    if (plain(full)) out.innerHTML = format(plain(full)); else out.remove();
    attachExtras(msg);
    scrollDown();
    sayReady(true);
    return true;
  }

  // ── Sesli sohbet: dinle → sor → oku → yeniden dinle ─────────
  const voice = { on: false, state: '', silent: 0 };
  const STATES = {
    dinliyor: ['Dinliyorum, konuşun…', 'Konuşmam bitti'],
    dusunuyor: ['Bakıyorum…', 'Durdur'],
    konusuyor: ['Sözümü kesmek için dokunun.', 'Sözünü kes ve konuş'],
    bekliyor: ['Konuşmak için düğmeye dokunun.', 'Konuş'],
  };
  function setVoice(state, text) {
    voice.state = state;
    voiceOrb.dataset.state = state;
    voiceOrb.setAttribute('aria-label', STATES[state][1]);
    voiceText.textContent = text || STATES[state][0];
  }

  function startVoice() {
    if (busy || voice.on || !uye) return;
    if (hak && !(hak.ucretsiz + hak.ek)) return showPacks();
    if (!VOICE.canListen) {
      bubble('assistant', 'Bu tarayıcı sesli sohbeti desteklemiyor. Chrome ya da Safari ile açabilir, klavyenizdeki mikrofonla da soru yazdırabilirsiniz.', 'err');
      return;
    }
    voice.on = true; voice.silent = 0;
    input.blur();
    form.hidden = true; chips.hidden = true; voiceBar.hidden = false;
    VOICE.unlock();
    listen();
    scrollDown();
  }

  function failText(why) {
    if (/not-allowed|NotAllowed/.test(why)) return 'Mikrofona izin verilmemiş. Ayarlardan mikrofon izni verip tekrar dokunun.';
    if (why === 'audio-capture') return 'Mikrofon bulunamadı.';
    if (why === 'network') return 'Ses yazıya çevrilemedi. İnternetinizi kontrol edip tekrar dokunun.';
    return 'Sizi duyamadım. Konuşmak için düğmeye dokunun.';
  }

  function listen() {
    if (!voice.on) return;
    setVoice('dinliyor');
    VOICE.listen({
      text: t => { voiceText.textContent = t; },
      done: heard,
      fail: why => { if (voice.on) setVoice('bekliyor', failText(why)); },
    });
  }

  async function heard(text) {
    if (!voice.on) return;
    if (!text) {
      // Art arda sessizlikte mikrofon açık kalmaz
      if (++voice.silent < 2) return listen();
      return setVoice('bekliyor', failText(''));
    }
    voice.silent = 0;
    setVoice('dusunuyor');
    const ok = await ask(text);
    if (!voice.on) return;
    if (voice.again) { voice.again = false; return listen(); }
    if (!ok || voice.state === 'bekliyor') return setVoice('bekliyor');
    if (!VOICE.canSpeak()) return setVoice('bekliyor', 'Bu cihazda Türkçe ses yok, cevabı yazdım. Konuşmak için dokunun.');
    VOICE.whenQuiet(() => { if (voice.on && voice.state !== 'bekliyor') listen(); });
  }

  function tapOrb() {
    voice.silent = 0;
    if (voice.state === 'dinliyor') return VOICE.finish();
    const talking = voice.state === 'konusuyor';
    VOICE.hush();
    if (busy) {
      // Cevap hala geliyorsa durdurulur. Katip konuşurken kesildiyse hemen yeniden dinlenir
      voice.again = talking;
      setVoice('bekliyor');
      abort.abort();
      return;
    }
    VOICE.unlock();
    listen();
  }

  function stopVoice() {
    if (!voice.on) return;
    voice.on = false; voice.again = false; voice.state = '';
    VOICE.deafen(); VOICE.hush();
    voiceBar.hidden = true; form.hidden = !uye;
    chips.hidden = !uye || history.length > 0;
  }
  // Sayfa arkaya atılınca mikrofon ve ses kapanır
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && voice.on) { VOICE.deafen(); VOICE.hush(); setVoice('bekliyor'); }
  });

  // ── Aç / kapat ─────────────────────────────────────────────
  function isOpen() { return !!panel && panel.classList.contains('open'); }

  function open() {
    if (!ayar.acik) return;
    if (!busy) loadMember();
    build();
    if (!busy) render();
    loadHak();
    if (typeof setChatOpen === 'function') setChatOpen(false);
    panel.classList.add('open');
    document.body.classList.add('katip-open');
    document.querySelector('.bottom-nav-item[data-tab="katip"]')?.classList.add('active');
    // Telefonun geri tuşu sohbeti kapatsın
    try { history_push(); } catch {}
    setTimeout(scrollDown, 50);
  }

  function close(fromBack) {
    if (!isOpen()) return;
    stopVoice();
    panel.classList.remove('open');
    document.body.classList.remove('katip-open');
    document.querySelector('.bottom-nav-item[data-tab="katip"]')?.classList.remove('active');
    input.blur();
    if (!fromBack && window.history.state && window.history.state.katip) window.history.back();
  }

  function history_push() {
    if (!(window.history.state && window.history.state.katip)) window.history.pushState({ katip: true }, '');
  }
  window.addEventListener('popstate', () => { if (isOpen()) close(true); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) close(); });

  window.openKatip = open;
  window.closeKatip = () => close();

  // Günlük "Kâtibe sorun" bildirimine dokunulunca sayfa /?katip=1 ile açılır
  try {
    const u = new URL(location.href);
    if (u.searchParams.has('katip')) {
      u.searchParams.delete('katip');
      window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
      setTimeout(open, 400);
    }
  } catch {}
})();
