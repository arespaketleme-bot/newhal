/* NewHal — içerik şikayeti ve kullanıcı engelleme
   Üyeler ilanı, yorumu, sohbeti ve profili şikayet edebilir, istemediği üyeyi engelleyebilir.
   Engellenen üyenin ilanları, yorumları ve mesajları o kişiye gösterilmez. */
(function () {
  'use strict';
  const HIDDEN_KEY = 'newhalSikayetEdilen';
  const BLOCKED_KEY = 'newhalEngellenen';
  const REASONS = [['spam', 'Spam ya da dolandırıcılık'], ['hakaret', 'Hakaret, nefret ya da taciz'], ['yasadisi', 'Yasa dışı ürün ya da içerik'],
    ['mustehcen', 'Müstehcen ya da şiddet içeren'], ['yaniltici', 'Yanlış ya da yanıltıcı bilgi'], ['diger', 'Diğer']];
  const read = k => { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v.slice(-500))); } catch {} };
  let hidden = new Set(read(HIDDEN_KEY));
  let blocked = read(BLOCKED_KEY);   // [{ id, name }]
  const token = () => { const t = readToken('userToken'); return t && t.token; };
  const myId = () => Number(readToken('userToken')?.payload.id) || 0;

  const isBlocked = id => blocked.some(b => Number(b.id) === Number(id));
  // Yorum ve sohbette üye numarası yok, yalnız ad var
  const nameBlocked = name => blocked.some(b => b.name && b.name === name);
  const key = (type, ref) => `${type}:${ref}`;
  const adVisible = ad => !hidden.has(key('ad', ad.id)) && !(ad.owner_id && isBlocked(ad.owner_id));
  const textVisible = (type, ref, name) => !hidden.has(key(type, ref)) && !nameBlocked(name);

  async function call(path, opts = {}) {
    const res = await fetch(path, { ...opts, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'İşlem yapılamadı');
    return data;
  }
  function needLogin() {
    if (token()) return false;
    if (typeof closePublicProfile === 'function') closePublicProfile();
    openAuthModal();
    return true;
  }
  function refreshAll() {
    if (typeof loadAds === 'function') loadAds();
    if (typeof loadChatMessages === 'function') loadChatMessages();
  }

  function dialog(title, inner) {
    document.getElementById('nhSafeDialog')?.remove();
    const d = document.createElement('dialog');
    d.id = 'nhSafeDialog';
    d.className = 'nh-safe-dialog';
    d.innerHTML = `<h3>${escHtml(title)}</h3>${inner}`;
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => d.remove());
    // İlan penceresinin ok/Esc tuşları bu pencereyi etkilemesin
    d.addEventListener('keydown', e => e.stopPropagation());
    document.body.appendChild(d);
    d.showModal();
    return d;
  }

  // o: { type, ref, excerpt, ownerId, ownerName, done }
  function report(o) {
    if (needLogin()) return;
    const d = dialog('Şikayet et', `
      <form>
        <p>Neden şikayet ediyorsunuz? Ekibimiz 24 saat içinde inceler.</p>
        ${REASONS.map(([v, l]) => `<label><input type="radio" name="reason" value="${v}" required> ${l}</label>`).join('')}
        <textarea name="note" maxlength="500" rows="2" placeholder="Eklemek istediğiniz not (isteğe bağlı)" aria-label="Not"></textarea>
        <div class="nh-safe-actions"><button type="button" class="btn-ghost" data-close>Vazgeç</button><button type="submit" class="btn-primary">Gönder</button></div>
      </form>`);
    d.querySelector('[data-close]').onclick = () => d.close();
    d.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const f = e.currentTarget, send = f.querySelector('[type=submit]');
      send.disabled = true;
      try {
        await call('/api/content-reports', { method: 'POST', body: JSON.stringify({ type: o.type, ref: String(o.ref), excerpt: o.excerpt || '', reason: f.reason.value, note: f.note.value }) });
        if (o.type !== 'user' && o.type !== 'message' && o.type !== 'pin') { hidden.add(key(o.type, o.ref)); write(HIDDEN_KEY, [...hidden]); }
        d.close();
        showToast('Şikayetiniz alındı. Teşekkür ederiz.', 'success');
        if (o.done) o.done();
        refreshAll();
      } catch (err) { showToast(err.message, 'error'); send.disabled = false; }
    };
  }

  async function block(id, name, done) {
    if (needLogin()) return;
    if (!confirm(`${name || 'Bu üye'} engellensin mi?\n\nİlanlarını ve yorumlarını görmezsiniz, birbirinize mesaj atamazsınız.`)) return;
    try {
      const person = await call(`/api/blocks/${Number(id)}`, { method: 'PUT' });
      blocked = [...blocked.filter(b => Number(b.id) !== Number(id)), person];
      write(BLOCKED_KEY, blocked);
      showToast('Üye engellendi', 'success');
      if (done) done();
      refreshAll();
    } catch (err) { showToast(err.message, 'error'); }
  }
  async function unblock(id, done) {
    try {
      await call(`/api/blocks/${Number(id)}`, { method: 'DELETE' });
      blocked = blocked.filter(b => Number(b.id) !== Number(id));
      write(BLOCKED_KEY, blocked);
      showToast('Engel kaldırıldı', 'success');
      if (done) done();
      refreshAll();
    } catch (err) { showToast(err.message, 'error'); }
  }

  function openBlockedList() {
    if (needLogin()) return;
    const d = dialog('Engellenen üyeler', `<div class="nh-safe-list">${blocked.length
      ? blocked.map(b => `<div><span>${escHtml(b.name)}</span><button type="button" class="btn-outline" data-id="${Number(b.id)}">Engeli kaldır</button></div>`).join('')
      : '<p>Engellediğiniz üye yok.</p>'}</div><div class="nh-safe-actions"><button type="button" class="btn-ghost" data-close>Kapat</button></div>`);
    d.querySelector('[data-close]').onclick = () => d.close();
    d.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => unblock(b.dataset.id, openBlockedList); });
  }

  function link(label, fn) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nh-report';
    b.textContent = label;
    b.onclick = e => { e.stopPropagation(); fn(); };
    return b;
  }
  // İlan altındaki şikayet/engelle satırı
  function adLinks(ad, done) {
    const row = document.createElement('div');
    row.className = 'nh-report-row';
    if (ad.owner_id && Number(ad.owner_id) === myId()) return row;
    row.appendChild(link('⚑ İlanı şikayet et', () => report({ type: 'ad', ref: ad.id, excerpt: `#${ad.no || ''} ${ad.title || ad.body || ''}`, done })));
    if (ad.owner_id) row.appendChild(link('🚫 Üyeyi engelle', () => block(ad.owner_id, ad.owner_name, done)));
    return row;
  }
  const userLinks = (id, name, type, done) => {
    const row = document.createElement('div');
    row.className = 'nh-report-row';
    row.appendChild(link('⚑ Şikayet et', () => report({ type, ref: `üye #${id}`, excerpt: name })));
    row.appendChild(isBlocked(id) ? link('Engeli kaldır', () => unblock(id, done)) : link('🚫 Engelle', () => block(id, name, done)));
    return row;
  };
  const textLink = (type, ref, name, text, done) => link('⚑ Şikayet et', () => report({ type, ref, excerpt: `${name}: ${text}`, done }));

  // Engel listesi hesapta saklanır, başka cihazda da geçerlidir
  async function sync() {
    if (!token()) { if (blocked.length) { blocked = []; write(BLOCKED_KEY, blocked); } return; }
    try {
      const next = await call('/api/blocks');
      const changed = JSON.stringify(next) !== JSON.stringify(blocked);
      blocked = next;
      write(BLOCKED_KEY, blocked);
      if (changed) refreshAll();
    } catch {}
  }
  document.addEventListener('DOMContentLoaded', () => setTimeout(sync, 1500));

  window.NHGuvenlik = { adVisible, textVisible, adLinks, userLinks, textLink, openBlockedList, sync };
})();
