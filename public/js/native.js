/* ═══════════════════════════════════════════════════════════════
   NewHal — iPhone uygulaması köprüsü
   Site, App Store'daki NewHal uygulamasının içinde açıldığında
   (Capacitor) iPhone'un kendi özelliklerini kullanır. Normal tarayıcıda
   hiçbir şey yapmaz.
   - Google girişi Safari penceresinde yapılır (Google, uygulama içi
     tarayıcıdan girişi engeller) ve tek kullanımlık kodla geri dönülür.
   - Bildirimler iPhone bildirimi (APNs) olarak gelir; dokununca ilgili
     sayfa açılır.
   - Paylaş düğmeleri iPhone paylaşım menüsünü açar.
   - Android APK ve "ana ekrana ekle" kartları gizlenir.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const Cap = window.Capacitor;
  if (!Cap || typeof Cap.isNativePlatform !== 'function' || !Cap.isNativePlatform()) return;

  const P = Cap.Plugins || {};
  const SITE = location.origin;
  window.NEWHAL_NATIVE = true;
  document.documentElement.classList.add('native-app');

  // Çerez kutusu ve Google ölçümü uygulamada çalışmaz
  try { localStorage.setItem('newhal_cerez', 'reddedildi'); } catch {}

  // Uygulamada gereksiz olan kurulum/indirme ve uygulama dışı ödeme alanları
  const style = document.createElement('style');
  style.textContent = `
    .native-app .install-nav-link, .native-app .apk-dl, .native-app #appPromo,
    .native-app #installBanner, .native-app .ads-install-btn,
    .native-app .pf-buy-row, .native-app #ppPicker, .native-app #ofRail { display: none !important; }
    /* Saat ve kamera alanı: sayfa altından başlar, kaydırınca yazılar saatin altına girmez */
    .native-app body:not(.has-trends) { padding-top: env(safe-area-inset-top); }
    .native-app::before { content: ''; position: fixed; top: 0; left: 0; right: 0; height: env(safe-area-inset-top); z-index: 102; background: #080c16; pointer-events: none; }
    .native-app[data-theme="light"]::before { background: #f4f7f5; }`;
  document.head.appendChild(style);

  const ready = fn => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn());
  const toast = (msg, type) => (typeof showToast === 'function' ? showToast(msg, type) : alert(msg));
  const authHeader = () => {
    try { const t = localStorage.getItem('userToken'); return t ? { Authorization: 'Bearer ' + t } : {}; } catch { return {}; }
  };

  // ── Paylaş: iPhone paylaşım menüsü ──────────────────────────
  if (P.Share) {
    navigator.share = data => P.Share.share({
      title: data && data.title, text: data && data.text, url: data && data.url, dialogTitle: 'Paylaş',
    });
  }

  // ── Üst çubuk rengi temaya uysun ────────────────────────────
  function syncStatusBar() {
    if (!P.StatusBar) return;
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    P.StatusBar.setStyle({ style: dark ? 'DARK' : 'LIGHT' }).catch(() => {});
  }
  syncStatusBar();
  new MutationObserver(syncStatusBar).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // ── Google girişi: Safari penceresinde ──────────────────────
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    let url;
    try { url = new URL(a.getAttribute('href'), location.href); } catch { return; }
    if (url.origin !== SITE || url.pathname !== '/auth/google') return;
    e.preventDefault();
    e.stopPropagation();
    url.searchParams.set('app', 'ios');
    if (P.Browser) P.Browser.open({ url: url.href, presentationStyle: 'popover' });
    else location.href = url.href;
  }, true);

  // ── Apple ile giriş ─────────────────────────────────────────
  // Sitenin mevcut Google dönüş akışı kullanılır (puan, hoş geldin kartı vb.)
  function finishLogin(d) {
    const q = new URLSearchParams({ googleAuth: 'success', token: d.token, name: d.name || '' });
    if (d.points) q.set('points', String(d.points));
    if (d.welcome) q.set('welcome', String(d.welcome));
    location.href = '/?' + q.toString();
  }
  async function appleLogin(button) {
    button.disabled = true;
    try {
      const cred = await P.AppleSignIn.signIn();
      const r = await fetch('/api/auth/apple', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cred),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.token) throw new Error(d.error || 'Giriş tamamlanamadı');
      finishLogin(d);
    } catch (err) {
      if (!err || err.code !== 'CANCELED') toast('❌ ' + ((err && err.message) || 'Apple ile giriş tamamlanamadı'), 'error');
      button.disabled = false;
    }
  }
  ready(() => {
    const google = document.getElementById('googleAuthLink');
    if (!google || !P.AppleSignIn) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'appleAuthBtn';
    b.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:48px;margin-bottom:10px;border:0;border-radius:12px;background:#000;color:#fff;font:600 16px -apple-system,system-ui,sans-serif';
    b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.05 12.54c-.03-2.85 2.33-4.22 2.43-4.29-1.32-1.94-3.39-2.2-4.12-2.23-1.75-.18-3.42 1.03-4.31 1.03-.89 0-2.26-1.01-3.72-.98-1.91.03-3.68 1.11-4.66 2.82-1.99 3.45-.51 8.56 1.43 11.36.95 1.37 2.08 2.91 3.56 2.85 1.43-.06 1.97-.92 3.7-.92 1.72 0 2.21.92 3.72.89 1.54-.03 2.51-1.4 3.45-2.78 1.09-1.59 1.54-3.13 1.56-3.21-.03-.01-2.99-1.15-3.04-4.54zM14.2 4.17c.79-.96 1.32-2.28 1.18-3.6-1.14.05-2.51.76-3.33 1.71-.73.85-1.37 2.2-1.2 3.5 1.27.1 2.56-.65 3.35-1.61z"/></svg>Apple ile Devam Et';
    b.onclick = () => appleLogin(b);
    google.before(b);
  });

  // Safari penceresinden "newhal://giris?code=..." ile dönülür
  async function handleAppUrl(raw) {
    let u;
    try { u = new URL(raw); } catch { return; }
    if (u.protocol !== 'newhal:') return;
    if (P.Browser) P.Browser.close().catch(() => {});
    const host = u.host || u.pathname.replace(/^\/+/, '');
    if (!/^giris/.test(host)) return;
    if (u.searchParams.get('error')) { toast('❌ Google ile giriş tamamlanamadı. Lütfen tekrar deneyin.', 'error'); return; }
    const code = u.searchParams.get('code');
    if (!code) return;
    try {
      const r = await fetch('/api/auth/app-code', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.token) throw new Error(d.error || 'Giriş kodu geçersiz');
      finishLogin(d);
    } catch (err) {
      toast('❌ ' + (err.message || 'Giriş tamamlanamadı'), 'error');
    }
  }
  if (P.App) {
    P.App.addListener('appUrlOpen', ev => handleAppUrl(ev && ev.url));
    // Uygulama kapalıyken bağlantıyla açıldıysa
    if (P.App.getLaunchUrl) P.App.getLaunchUrl().then(r => r && r.url && handleAppUrl(r.url)).catch(() => {});
  }

  // ── iPhone bildirimleri ─────────────────────────────────────
  const PN = P.PushNotifications;
  const TOKEN_KEY = 'newhalIosPushToken';
  const savedToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };

  async function sendToken(token) {
    if (!authHeader().Authorization) return false;
    const r = await fetch('/api/push/ios', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeader() }, body: JSON.stringify({ token }),
    });
    if (!r.ok) throw new Error('Bildirim kaydı yapılamadı');
    try { localStorage.setItem(TOKEN_KEY, token); } catch {}
    return true;
  }

  let registerResolve = null;
  if (PN) {
    PN.addListener('registration', t => {
      const token = t && t.value;
      if (!token) return;
      sendToken(token).catch(() => {});
      if (registerResolve) { registerResolve(token); registerResolve = null; }
    });
    PN.addListener('registrationError', () => { if (registerResolve) { registerResolve(null); registerResolve = null; } });
    // Bildirime dokununca ilgili sayfa açılır
    PN.addListener('pushNotificationActionPerformed', action => {
      const data = (action && action.notification && action.notification.data) || {};
      const url = data.url || '/?openNotifications=1';
      try {
        const target = new URL(url, SITE);
        if (target.origin === SITE) location.href = target.pathname + target.search + target.hash;
      } catch {}
    });
  }

  const registerOnce = () => new Promise(resolve => {
    registerResolve = resolve;
    PN.register().catch(() => resolve(null));
    setTimeout(() => { if (registerResolve === resolve) { registerResolve = null; resolve(null); } }, 15000);
  });

  // Sitenin bildirim düğmesi uygulamada iPhone bildirimini yönetir
  async function nativeRefreshButton() {
    const button = document.getElementById('browserNotificationButton');
    const status = document.getElementById('browserNotificationStatus');
    if (!button || !status || !PN) return;
    const perm = await PN.checkPermissions().catch(() => ({ receive: 'prompt' }));
    if (perm.receive === 'denied') {
      button.disabled = true;
      status.textContent = 'Bildirim izni kapalı. iPhone Ayarlar → NewHal → Bildirimler bölümünden açabilirsiniz.';
      return;
    }
    button.disabled = false;
    const on = perm.receive === 'granted' && !!savedToken();
    button.textContent = on ? 'Bildirimleri kapat' : 'Bildirimleri aç';
    status.textContent = on
      ? 'Açık. Yeni takip, mesaj ve duyurular iPhone bildirimi olarak gelir.'
      : 'Uygulama kapalıyken de takip, mesaj ve duyuru bildirimi alın.';
  }

  async function nativeToggle() {
    const button = document.getElementById('browserNotificationButton');
    if (button) button.disabled = true;
    try {
      if (!PN) throw new Error('Bildirimler bu sürümde desteklenmiyor');
      const token = savedToken();
      if (token) {   // kapat
        await fetch('/api/push/ios', {
          method: 'DELETE', headers: { 'Content-Type': 'application/json', ...authHeader() }, body: JSON.stringify({ token }),
        }).catch(() => {});
        try { localStorage.removeItem(TOKEN_KEY); } catch {}
        await PN.unregister().catch(() => {});
        toast('Bildirimler kapatıldı', 'success');
        return;
      }
      let perm = await PN.checkPermissions();
      if (perm.receive !== 'granted') perm = await PN.requestPermissions();
      if (perm.receive !== 'granted') throw new Error('Bildirim izni verilmedi');
      const t = await registerOnce();
      if (!t) throw new Error('iPhone bildirim kaydı yapılamadı');
      toast('Bildirimler açıldı', 'success');
    } catch (err) {
      toast(err.message || 'Bildirimler açılamadı', 'error');
    } finally {
      if (button) button.disabled = false;
      nativeRefreshButton();
    }
  }

  ready(() => {
    // main.js'teki tarayıcı bildirimi işlevlerinin yerine geçer
    window.refreshBrowserNotificationButton = nativeRefreshButton;
    window.enableBrowserNotifications = nativeToggle;
    window.isStandaloneApp = () => true;
    // Uygulama içinde satın alma yok; puan kullanarak kazanılır
    window.buyParaPuan = window.openParaPuanPicker = () =>
      toast('Para Puan\'ı 7 gün üst üste giriş yaparak, ilan vererek ve arkadaş davet ederek kazanabilirsiniz.', 'success');
    // İzin daha önce verildiyse cihaz kimliği her açılışta tazelenir (değişebilir)
    if (PN && authHeader().Authorization) {
      PN.checkPermissions().then(p => { if (p.receive === 'granted') PN.register().catch(() => {}); }).catch(() => {});
    }
  });
})();
