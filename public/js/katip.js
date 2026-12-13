// "Kâtibe Sor": telefon alt menüsündeki yardım sohbeti. Sorular /api/katip'e gider, cevabı yapay zeka yazar.
// Sohbet geçmişi yalnızca bu sekmede (sessionStorage) tutulur.
(function () {
  const STORE = 'newhal-katip';
  const GREETING = 'Merhaba, ben NewHal Kâtibi 👋\nSize nasıl yardımcı olabilirim?';
  const SUGGESTIONS = ['Nasıl ilan veririm?', 'Nasıl üye olurum?', 'Para Puan nedir?', 'İşletmemi haritaya nasıl eklerim?', 'Aradığım ürünü nasıl bulurum?'];
  let history = [];
  let busy = false;
  let panel, msgs, input, sendBtn, chips;

  try { history = JSON.parse(sessionStorage.getItem(STORE) || '[]'); if (!Array.isArray(history)) history = []; } catch { history = []; }
  function save() { try { sessionStorage.setItem(STORE, JSON.stringify(history.slice(-30))); } catch {} }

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

  function bubble(role, text, extraClass) {
    const div = document.createElement('div');
    div.className = 'katip-msg ' + (role === 'user' ? 'me' : 'bot') + (extraClass ? ' ' + extraClass : '');
    if (role === 'user') div.textContent = text; else div.innerHTML = format(text);
    msgs.appendChild(div);
    msgs.scrollTop = msgs.scrollHeight;
    return div;
  }

  function render() {
    msgs.innerHTML = '';
    bubble('assistant', GREETING);
    history.forEach(m => bubble(m.role, m.content));
    chips.hidden = history.length > 0;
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
        <div class="katip-avatar" aria-hidden="true">📜</div>
        <div class="katip-title"><b>Kâtip</b><small>NewHal yardım asistanı · yapay zeka</small></div>
        <button type="button" class="katip-clear" title="Yeni sohbet" aria-label="Yeni sohbet">🗑️</button>
        <button type="button" class="katip-close" aria-label="Kapat">✕</button>
      </div>
      <div class="katip-msgs" aria-live="polite"></div>
      <div class="katip-chips"></div>
      <form class="katip-form">
        <textarea rows="1" maxlength="1000" placeholder="Sorunuzu yazın…" aria-label="Kâtibe sorunuz"></textarea>
        <button type="submit" aria-label="Gönder">➤</button>
      </form>`;
    document.body.appendChild(panel);
    msgs = panel.querySelector('.katip-msgs');
    input = panel.querySelector('textarea');
    sendBtn = panel.querySelector('.katip-form button');
    chips = panel.querySelector('.katip-chips');
    SUGGESTIONS.forEach(q => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'katip-chip'; b.textContent = q;
      b.onclick = () => ask(q);
      chips.appendChild(b);
    });
    panel.querySelector('.katip-close').onclick = () => close();
    panel.querySelector('.katip-clear').onclick = () => { if (busy) return; history = []; save(); render(); input.focus(); };
    panel.querySelector('form').onsubmit = e => { e.preventDefault(); ask(input.value); };
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input.value); } });
    input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; });
    render();
  }

  async function ask(text) {
    text = String(text || '').trim();
    if (!text || busy) return;
    busy = true; sendBtn.disabled = true;
    input.value = ''; input.style.height = '';
    chips.hidden = true;
    history.push({ role: 'user', content: text });
    save();
    bubble('user', text);
    const typing = bubble('assistant', '');
    typing.innerHTML = '<span class="katip-typing" aria-label="Yazıyor"><i></i><i></i><i></i></span>';
    try {
      const r = await fetch('/api/katip', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history.slice(-12) }),
      });
      const data = await r.json().catch(() => ({}));
      typing.remove();
      if (!r.ok || !data.reply) {
        // Cevap alınamayan soru geçmişten çıkarılır; kullanıcı tekrar sorabilir
        history.pop(); save();
        bubble('assistant', data.error || 'Şu an cevap veremiyorum, biraz sonra tekrar deneyin.', 'err');
      } else {
        history.push({ role: 'assistant', content: data.reply });
        save();
        bubble('assistant', data.reply);
      }
    } catch {
      typing.remove();
      history.pop(); save();
      bubble('assistant', 'İnternet bağlantısı yok gibi görünüyor. Bağlantınızı kontrol edip tekrar deneyin.', 'err');
    } finally {
      busy = false; sendBtn.disabled = false;
    }
  }

  function isOpen() { return !!panel && panel.classList.contains('open'); }

  function open() {
    build();
    if (typeof setChatOpen === 'function') setChatOpen(false);
    panel.classList.add('open');
    document.body.classList.add('katip-open');
    document.querySelector('.bottom-nav-item[data-tab="katip"]')?.classList.add('active');
    // Telefonun geri tuşu sohbeti kapatsın
    try { history_push(); } catch {}
    setTimeout(() => { msgs.scrollTop = msgs.scrollHeight; }, 50);
  }

  function close(fromBack) {
    if (!isOpen()) return;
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

  window.openKatip = open;
  window.closeKatip = () => close();
})();
