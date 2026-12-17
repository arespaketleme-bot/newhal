// DilKöprü arayüzü: tek sayfa, adres çubuğundaki # ile sayfa değişir.
const $ = s => document.querySelector(s);
const app = $('#app');
let ME = null, TPAY = 200, CANCELH = 12;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tl = n => new Intl.NumberFormat('tr-TR').format(n) + ' ₺';
const when = iso => new Date(iso).toLocaleString('tr-TR', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const dayOf = iso => new Date(iso).toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
const hourOf = iso => new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
const initials = n => esc(n.split(' ').map(x => x[0]).join('').slice(0, 2));
const avatar = (t, big) => t.photo ? `<img class="avatar ${big ? 'big' : ''}" src="${esc(t.photo)}" alt="">` : `<div class="avatar ${big ? 'big' : ''}">${initials(t.name)}</div>`;
const STATUS = { pending_payment: 'Ödeme bekliyor', paid: 'Ayrıldı', done: 'Tamamlandı' };

async function api(p, body) {
  const r = await fetch(p.replace(/^\//, ''), body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Hata oluştu.');
  return d;
}
const msg = (el, text, ok) => { el.innerHTML = `<div class="msg ${ok ? 'ok' : 'err'}">${esc(text)}</div>`; };

async function refreshMe() {
  const d = await api('/api/me'); ME = d.user; TPAY = d.teacherPay; CANCELH = d.cancelHours;
  $('#nav').innerHTML = `<a href="#/ogretmenler">Öğretmenler</a><a href="#/fiyatlar">Fiyatlar</a>` + (ME
    ? `${ME.role === 'teacher' ? '<a href="#/panel">Öğretmen paneli</a>' : ''}<a href="#/derslerim">Derslerim</a>
       <span class="mute">${esc(ME.name)}${ME.role === 'student' ? ` · <b>${ME.credits} ders hakkı</b>` : ''}</span><a href="#" id="out">Çıkış</a>`
    : `<a href="#/giris">Giriş</a><a class="btn sm" href="#/kayit">Ücretsiz kayıt</a>`);
  const o = $('#out'); if (o) o.onclick = async e => { e.preventDefault(); await api('/api/logout', {}); await refreshMe(); location.hash = '#/'; };
}

const teacherCard = t => `
      <div class="card t-card">
        <div class="t-head">${avatar(t)}<div><b>${esc(t.name)}</b>${t.demo ? ' <span class="tag">Örnek profil</span>' : ''}<div class="mute">${esc(t.country)}${t.rating ? ' · ⭐ ' + t.rating : ''} · ${t.lessons} ders</div></div></div>
        <div>${t.languages.split(',').map(l => `<span class="tag">${esc(l.trim())}</span>`).join('')}</div>
        <p class="mute" style="margin:0">${esc(t.bio.slice(0, 120))}${t.bio.length > 120 ? '…' : ''}</p>
        <div class="row sp"><span class="mute">50 dk birebir</span>
          <a class="btn sm" href="#/ogretmen?id=${t.id}">${t.nextSlot ? 'Saat seç' : 'Profili gör'}</a></div>
      </div>`;

const paketHTML = async () => {
  const { paketler, pesinIndirim } = await api('/api/packages');
  const [t, ...rest] = paketler;
  return `<div class="tanis"><div><b>${t.ad}</b><small>${t.ders} ders · bir kez alınır</small></div><div class="row"><span class="tp">${tl2(t.toplam)}</span><button class="btn sun sm" data-buy="${t.id}">Başla</button></div></div>
    <div class="paket-wrap"><div class="plan" id="plan"><button type="button" class="on" data-p="pesin">Peşin öde <em>%${Math.round(pesinIndirim * 100)} daha ucuz</em></button><button type="button" data-p="aylik">Aylık öde</button></div>
    ${rest.map((p, i) => `<label class="pk ${p.populer ? 'pop' : ''}"><input type="radio" name="pk" value="${p.id}" ${i === 0 ? 'checked' : ''}>
      <div class="pk-l"><b>${p.ad}</b> <span class="ay">${p.ay} aylık</span>${p.populer ? ' <span class="ay hot">En çok seçilen</span>' : ''}<small>${p.ders} birebir canlı ders · dilediğin öğretmenle</small></div>
      <div class="pk-r"><s>${tl(p.liste)}/ders</s><span class="u">${tl(p.birim)}<small>/ders</small></span></div></label>`).join('')}
    <div class="ozet"><span id="ozet-ad"></span><span class="tp" id="ozet-t"></span></div>
    <button class="btn warm big" id="satinal">Paketi al →</button>
    <p class="mute" style="text-align:center;margin:8px 0 0"><small>Ödeme şu an deneme modunda, gerçek para çekilmez.</small></p></div>`;
};
const tl2 = n => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: n % 1 ? 2 : 0 }).format(n) + ' ₺';
async function paketBagla(root) {
  const { paketler } = await api('/api/packages');
  let plan = 'pesin';
  const ciz = () => {
    const p = paketler.find(x => x.id === root.querySelector('[name=pk]:checked').value);
    root.querySelector('#ozet-ad').textContent = plan === 'pesin' ? `${p.ad} · tek seferde` : `${p.ad} · ${p.ay} ay boyunca aylık`;
    root.querySelector('#ozet-t').textContent = plan === 'pesin' ? tl(p.pesin.toplam) : tl(p.aylik.aylik) + ' /ay';
  };
  root.querySelectorAll('#plan button').forEach(b => b.onclick = () => { root.querySelectorAll('#plan button').forEach(x => x.classList.toggle('on', x === b)); plan = b.dataset.p; ciz(); });
  root.querySelectorAll('[name=pk]').forEach(r => r.onchange = ciz); ciz();
  const al = async (pkg, pl) => {
    if (!ME) return location.hash = '#/kayit';
    if (ME.role !== 'student') return alert('Paketleri öğrenci hesapları alabilir.');
    const p = paketler.find(x => x.id === pkg);
    if (!confirm(`${p.ad} alınsın mı? (Deneme modu, para çekilmez)`)) return;
    try { await api('/api/buy', { pkg, plan: pl }); await refreshMe(); alert(`${p.ders} ders hakkı hesabına eklendi. Şimdi öğretmenini seç.`); location.hash = '#/ogretmenler'; }
    catch (e) { alert(e.message); }
  };
  root.querySelector('[data-buy]').onclick = () => al('tanisma', 'pesin');
  root.querySelector('#satinal').onclick = () => al(root.querySelector('[name=pk]:checked').value, plan);
}

// ---- sayfalar ----
const pages = {
  '': async () => {
    app.innerHTML = `
    <section class="hero"><div class="wrap">
      <div>
        <span class="pill">🌍 Dünyanın dört bir yanından öğretmenler</span>
        <h1>Dili, o dili <u>yaşayan</u> öğretmenden öğren</h1>
        <p class="lead">Londra'dan, Berlin'den, Madrid'den öğretmenlerle evinden birebir görüntülü ders. Saatini sen seç, tek tıkla bağlan.</p>
        <form class="picker" id="pick">
          <h3>Hangi dili öğrenmek istiyorsun?</h3><small>Seç, sana uygun öğretmenleri gösterelim.</small>
          <div class="chips">${['İngilizce', 'Almanca', 'İspanyolca', 'Fransızca', 'İtalyanca', 'Rusça', 'Arapça', 'Japonca'].map((l, i) => `<button type="button" class="chip ${i ? '' : 'on'}" data-l="${l}">${l}</button>`).join('')}</div>
          <button class="btn sun big">Öğretmenleri göster →</button>
        </form>
      </div>
      <div class="stage">
        <div class="screen"><div class="cam">👩‍🏫<div class="me">🧑‍🎓</div></div>
          <div class="ctrl"><span>🎤</span><span>📷</span><span>💬</span><span class="end">✕</span></div></div>
        <div class="bub a">Hello! 👋</div><div class="bub c">¡Hola!</div><div class="bub b">Ich kann das!</div>
      </div>
    </div></section>

    <section class="s"><div class="wrap">
      <div class="sh"><span class="kicker">Diller</span><h2>Hangi dili akıcı konuşmak istersin?</h2><p>Her dili, o dilin konuşulduğu ülkede yaşayan öğretmenden öğren.</p></div>
      <div class="langs">
        <div class="lang en"><span class="say">Hello!</span><div class="flag">🎡</div><h3>İngilizce</h3><p>Dünyanın ortak dili. İş, okul ve seyahat için.</p>
          <ul><li>Konuşma odaklı dersler</li><li>IELTS ve TOEFL hazırlığı</li><li>İş İngilizcesi</li></ul><a class="btn" href="#/ogretmenler?dil=İngilizce">Öğretmenleri gör →</a></div>
        <div class="lang de"><span class="say">Hallo!</span><div class="flag">🥨</div><h3>Almanca</h3><p>Almanya'da okumak ve çalışmak için ilk adım.</p>
          <ul><li>Goethe sınav hazırlığı</li><li>Günlük konuşma pratiği</li><li>Seviyeye göre ilerleme</li></ul><a class="btn" href="#/ogretmenler?dil=Almanca">Öğretmenleri gör →</a></div>
        <div class="lang es"><span class="say">¡Hola!</span><div class="flag">💃</div><h3>İspanyolca</h3><p>500 milyondan fazla kişinin konuştuğu dil.</p>
          <ul><li>Eğlenceli, konuşma odaklı</li><li>Kültür ve seyahat</li><li>Sıfırdan başlangıç</li></ul><a class="btn" href="#/ogretmenler?dil=İspanyolca">Öğretmenleri gör →</a></div>
      </div>
    </div></section>

    <section class="s tint"><div class="wrap">
      <div class="sh"><span class="kicker">Nasıl çalışır?</span><h2>4 adımda derse başla</h2><p>Öğretmenini seç, saatini ayır, evinden bağlan.</p></div>
      <div class="steps4">
        <div class="step"><div class="n">1</div><h3>Dilini seç</h3><p>Öğrenmek istediğin dili seç, öğretmenleri gör.</p></div>
        <div class="step"><div class="n">2</div><h3>Öğretmenini bul</h3><p>Profillere, fiyata ve öğrenci puanlarına bak.</p></div>
        <div class="step"><div class="n">3</div><h3>Saatini ayır</h3><p>Boş saatler otomatik olarak senin saatinle görünür.</p></div>
        <div class="step"><div class="n">4</div><h3>Derse katıl</h3><p>Ders saatinde görüntülü odaya tek tıkla gir.</p></div>
      </div>
    </div></section>

    <section class="s"><div class="wrap">
      <div class="sh"><span class="kicker">Öğretmenler</span><h2>Seni bekleyen öğretmenler</h2></div>
      <div class="grid" id="feat"></div>
      <p style="text-align:center;margin-top:24px"><a class="btn alt" href="#/ogretmenler">Tüm öğretmenler →</a></p>
    </div></section>

    <section class="s tint"><div class="wrap">
      <div class="sh"><span class="kicker">Neden DilKöprü?</span><h2>Ders kitabından değil, hayattan öğren</h2></div>
      <div class="why">
        <div><div class="ic">🗣️</div><h3>Ana dili konuşan öğretmen</h3><p>Doğru telaffuz ve güncel, gerçek hayattan bir dil.</p></div>
        <div><div class="ic">🎯</div><h3>Tamamen birebir</h3><p>Ders sadece sana göre ilerler. Kalabalık sınıf yok.</p></div>
        <div><div class="ic">🕒</div><h3>Esnek saatler</h3><p>Sabah, akşam ya da hafta sonu. Saati sen seçersin.</p></div>
        <div><div class="ic">💳</div><h3>Paketle daha ucuz</h3><p>Ders sayısı arttıkça ders başı fiyat düşer. 279 ₺'ye kadar.</p></div>
        <div><div class="ic">⭐</div><h3>Gerçek öğrenci puanları</h3><p>Her ders sonrası öğrenciler öğretmeni puanlar.</p></div>
        <div><div class="ic">🏠</div><h3>Evinden çık(ma)</h3><p>Bilgisayar ya da telefonla, program yüklemeden bağlan.</p></div>
      </div>
    </div></section>

    <section class="s" id="fiyat"><div class="wrap">
      <div class="sh"><span class="kicker">Fiyatlar</span><h2>Ders sayısını seç</h2><p>Ders başı 279 ₺'den başlayan fiyatlar. Önce 4 derslik tanışma paketiyle dene.</p></div>
      <div id="paketler"></div>
    </div></section>

    <section class="s faq"><div class="wrap">
      <div class="sh"><span class="kicker">Sık sorulanlar</span><h2>Aklına takılanlar</h2></div>
      <details><summary>Dersler nasıl yapılıyor?</summary><p>Ders saatinde "Derslerim" sayfasında "Derse katıl" düğmesi açılır. Tıklayınca görüntülü odaya girersin. Ek bir program gerekmez.</p></details>
      <details><summary>Paketim ne kadar geçerli?</summary><p>Tanışma paketi 1 hafta, 24, 48 ve 72 derslik paketler 6 ay, 96 ve 144 derslik paketler 12 ay geçerlidir. Dersleri istediğin öğretmenle kullanabilirsin.</p></details>
      <details><summary>Dersi iptal edebilir miyim?</summary><p>Dersten en geç 12 saat önce iptal edersen ders hakkın geri gelir.</p></details>
      <details><summary>Bir ders ne kadar sürüyor?</summary><p>Her ders 50 dakikadır ve tamamen birebirdir.</p></details>
      <details><summary>Öğretmen başka ülkedeyse saat karışmaz mı?</summary><p>Karışmaz. Öğretmenin boş saatleri sana otomatik olarak kendi saatinle gösterilir.</p></details>
      <details><summary>Öğretmen olarak nasıl katılırım?</summary><p>"Öğretmen olarak katıl" ile kayıt ol, profilini ve boş saatlerini ekle. Öğrenciler seni hemen görmeye başlar.</p></details>
    </div></section>

    <section class="s"><div class="wrap"><div class="cta">
      <h2>İlk dersin bir tık uzağında</h2><p>Ücretsiz kayıt ol, öğretmenini seç, bu hafta konuşmaya başla.</p>
      <div class="row" style="justify-content:center"><a class="btn sun" href="#/kayit">Ücretsiz kayıt ol →</a><a class="btn alt" href="#/kayit?rol=teacher">Öğretmen olarak katıl</a></div>
    </div></div></section>`;
    let lang = 'İngilizce';
    app.querySelectorAll('.chip').forEach(c => c.onclick = () => { app.querySelectorAll('.chip').forEach(x => x.classList.remove('on')); c.classList.add('on'); lang = c.dataset.l; });
    $('#pick').onsubmit = e => { e.preventDefault(); location.hash = '#/ogretmenler?dil=' + encodeURIComponent(lang); };
    const list = (await api('/api/teachers')).slice(0, 3);
    if (list.length) $('#feat').innerHTML = list.map(teacherCard).join(''); else $('#feat').closest('section').remove();
    $('#paketler').innerHTML = await paketHTML(); paketBagla($('#paketler'));
  },

  fiyatlar: async () => {
    app.innerHTML = `<div class="sh"><span class="kicker">Fiyatlar</span><h2>Ders sayısını seç</h2><p>Ne kadar çok ders, o kadar ucuz. Dersleri dilediğin öğretmenle, dilediğin saatte kullan.</p></div>${await paketHTML()}`;
    paketBagla(app);
  },

  ogretmenler: async q => {
    app.innerHTML = `<div class="row sp"><h2>Öğretmenler</h2>
      <select id="lang"><option value="">Tüm diller</option>${['İngilizce', 'Almanca', 'İspanyolca', 'Fransızca', 'İtalyanca', 'Rusça', 'Arapça', 'Japonca'].map(l => `<option ${q.get('dil') === l ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div id="list" class="grid"><p class="mute">Yükleniyor…</p></div>`;
    $('#lang').onchange = e => location.hash = '#/ogretmenler' + (e.target.value ? '?dil=' + encodeURIComponent(e.target.value) : '');
    const list = await api('/api/teachers?lang=' + encodeURIComponent(q.get('dil') || ''));
    $('#list').innerHTML = list.length ? list.map(teacherCard).join('') : `<div class="card" style="grid-column:1/-1;text-align:center;padding:36px"><div style="font-size:44px">🌱</div><h3>${q.get('dil') ? 'Bu dilde öğretmenler çok yakında' : 'Öğretmenlerimiz çok yakında'}</h3><p class="mute">Yurt dışında yaşayan öğretmenlerimiz katılmaya başlıyor. Sen de öğretmensen hemen yerini al.</p><a class="btn sun" href="#/kayit?rol=teacher">Öğretmen olarak katıl →</a></div>`;
  },

  ogretmen: async q => {
    const t = await api('/api/teacher?id=' + q.get('id'));
    const byDay = {}; t.slots.forEach(s => (byDay[dayOf(s.starts_at)] ||= []).push(s));
    app.innerHTML = `
      <div class="card"><div class="t-head">${avatar(t, true)}<div><h2 style="margin:0">${esc(t.name)}</h2>
        <div class="mute">${esc(t.country)}${t.rating ? ' · ⭐ ' + t.rating : ''} · ${t.lessons} ders</div>
        <div>${t.languages.split(',').map(l => `<span class="tag">${esc(l.trim())}</span>`).join('')}</div></div></div>
        <p style="white-space:pre-line">${esc(t.bio)}</p><div class="mute">50 dakikalık birebir ders · paketindeki 1 ders hakkı kullanılır</div></div>
      <h3>Boş saatler <small class="mute">(senin saatinle)</small></h3><div id="m"></div>
      ${Object.keys(byDay).length ? Object.entries(byDay).map(([d, ss]) => `<div class="day">${d}</div><div class="slots">${ss.map(s => `<button class="slot" data-id="${s.id}">${hourOf(s.starts_at)}</button>`).join('')}</div>`).join('') : '<p class="mute">Şu an boş saat yok.</p>'}`;
    app.querySelectorAll('.slot').forEach(b => b.onclick = async () => {
      if (!ME) return location.hash = '#/giris';
      if (ME.role === 'student' && !ME.credits) { alert('Ders hakkın yok. Önce bir paket seç.'); return location.hash = '#/fiyatlar'; }
      if (!confirm(`${t.name} ile ${b.closest('.slots').previousElementSibling.textContent} ${b.textContent} dersi ayrılsın mı? 1 ders hakkın kullanılacak.`)) return;
      try { await api('/api/book', { slot_id: +b.dataset.id }); await refreshMe(); location.hash = '#/derslerim'; }
      catch (e) { msg($('#m'), e.message); }
    });
  },

  kayit: q => {
    app.innerHTML = `<h2>Kayıt ol</h2><form class="f card" id="f">
      <label>Ben bir…<select name="role"><option value="student">Öğrenciyim, ders almak istiyorum</option><option value="teacher" ${q.get('rol') === 'teacher' ? 'selected' : ''}>Öğretmenim, ders vermek istiyorum</option></select></label>
      <label>Ad soyad<input name="name" required></label>
      <label>E-posta<input name="email" type="email" required></label>
      <label>Şifre<input name="password" type="password" minlength="6" required></label>
      <button class="btn">Kayıt ol</button><div id="m"></div>
      <span class="mute">Hesabın var mı? <a href="#/giris">Giriş yap</a></span></form>`;
    $('#f').onsubmit = async e => {
      e.preventDefault();
      try { await api('/api/register', Object.fromEntries(new FormData(e.target))); await refreshMe(); location.hash = ME.role === 'teacher' ? '#/panel' : '#/ogretmenler'; }
      catch (err) { msg($('#m'), err.message); }
    };
  },

  giris: () => {
    app.innerHTML = `<h2>Giriş yap</h2><form class="f card" id="f">
      <label>E-posta<input name="email" type="email" required></label>
      <label>Şifre<input name="password" type="password" required></label>
      <button class="btn">Giriş</button><div id="m"></div>
      </form>`;
    $('#f').onsubmit = async e => {
      e.preventDefault();
      try { await api('/api/login', Object.fromEntries(new FormData(e.target))); await refreshMe(); location.hash = '#/derslerim'; }
      catch (err) { msg($('#m'), err.message); }
    };
  },

  panel: async () => {
    if (ME?.role !== 'teacher') return location.hash = '#/giris';
    const { profile: p } = await api('/api/me');
    app.innerHTML = `<h2>Öğretmen paneli</h2>
      <div class="grid" style="grid-template-columns:1fr 1fr;align-items:start">
      <form class="f card" id="pf"><h3 style="margin:0">Profilim</h3>
        <label>Yaşadığın ülke<input name="country" value="${esc(p.country)}" placeholder="Örn. İngiltere"></label>
        <label>Öğrettiğin diller (virgülle)<input name="languages" value="${esc(p.languages)}" placeholder="İngilizce, Almanca"></label>
        <label>Kendini anlat<textarea name="bio">${esc(p.bio)}</textarea></label>
                <label>Fotoğraf bağlantısı (isteğe bağlı)<input name="photo" value="${esc(p.photo)}"></label>
        <small class="mute" id="earn"></small>
        <button class="btn">Kaydet</button><div id="pm"></div></form>
      <div class="card"><h3 style="margin-top:0">Boş saatlerim</h3>
        <form class="row" id="sf"><input type="datetime-local" name="t" required><button class="btn sm">Ekle</button></form>
        <small class="mute">Saati kendi ülkenin saatiyle gir. Öğrenciler kendi saatleriyle görür.</small><div id="sm"></div>
        <div id="sl" style="margin-top:10px"></div></div></div>`;
    $('#earn').textContent = `Verdiğin her 50 dakikalık ders için eline geçecek: ${tl(TPAY)}`;
    if (!p.languages) msg($('#pm'), 'Listede görünmek için dillerini yaz ve kaydet.');
    $('#pf').onsubmit = async e => { e.preventDefault(); try { await api('/api/profile', Object.fromEntries(new FormData(e.target))); msg($('#pm'), 'Kaydedildi.', true); } catch (err) { msg($('#pm'), err.message); } };
    const load = async () => {
      const ss = await api('/api/my-slots');
      $('#sl').innerHTML = ss.length ? ss.map(s => `<div class="row sp" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>${when(s.starts_at)}</span>
        ${s.booked ? '<span class="st paid">Dolu</span>' : `<button class="btn sm alt" data-id="${s.id}">Sil</button>`}</div>`).join('') : '<p class="mute">Henüz saat eklemedin.</p>';
      $('#sl').querySelectorAll('button').forEach(b => b.onclick = async () => { await api('/api/slots/delete', { id: +b.dataset.id }); load(); });
    };
    $('#sf').onsubmit = async e => { e.preventDefault(); try { await api('/api/slots', { starts_at: new Date(e.target.t.value).toISOString() }); $('#sm').innerHTML = ''; load(); } catch (err) { msg($('#sm'), err.message); } };
    load();
  },

  derslerim: async () => {
    if (!ME) return location.hash = '#/giris';
    const ls = await api('/api/lessons'), now = Date.now(), teacher = ME.role === 'teacher';
    const row = l => {
      const start = new Date(l.starts_at).getTime(), end = start + l.minutes * 60000;
      const open = now > start - 10 * 60000 && now < end;
      let act = '';
      if (open) act = `<a class="btn sm" target="_blank" rel="noopener" href="https://meet.jit.si/${l.room}">Derse katıl</a>`;
      else if (now < start) act = '<span class="mute">10 dk önce açılır</span>' + (!teacher && start - now > CANCELH * 3600e3 ? ` <button class="btn sm alt" data-cancel="${l.id}">İptal</button>` : '');
      else if (!teacher && now >= end && !l.rating) act = `<select data-rate="${l.id}"><option value="">Puan ver</option>${[5, 4, 3, 2, 1].map(n => `<option>${n}</option>`).join('')}</select>`;
      else if (l.rating) act = '⭐ ' + l.rating;
      return `<tr><td>${when(l.starts_at)}</td><td>${esc(teacher ? l.student : l.teacher)}</td>
        ${teacher ? `<td>${tl(l.teacher_pay || 0)}</td>` : ''}<td><span class="st ${l.status}">${STATUS[l.status]}</span></td><td>${act}</td></tr>`;
    };
    const earned = ls.reduce((a, l) => a + (l.teacher_pay || 0), 0);
    app.innerHTML = `<div class="row sp"><h2>Derslerim</h2>${teacher ? `<span class="price">Toplam kazanç: ${tl(earned)}</span>` : `<span class="row"><b>${ME.credits} ders hakkın var</b><a class="btn sm sun" href="#/fiyatlar">Paket al</a><a class="btn sm" href="#/ogretmenler">Ders ayır</a></span>`}</div><div id="m"></div>
      ${ls.length ? `<table><tr><th>Zaman</th><th>${teacher ? 'Öğrenci' : 'Öğretmen'}</th>${teacher ? '<th>Kazancın</th>' : ''}<th>Durum</th><th></th></tr>${ls.map(row).join('')}</table>` : '<p class="mute">Henüz dersin yok.</p>'}
      ${!teacher ? `<p class="mute"><small>Dersi en geç ${CANCELH} saat önce iptal edersen ders hakkın geri gelir.</small></p>` : ''}`;
    const act = async (fn) => { try { await fn(); pages.derslerim(); } catch (e) { msg($('#m'), e.message); } };
    app.querySelectorAll('[data-cancel]').forEach(b => b.onclick = () => confirm('Ders iptal edilsin mi? Ders hakkın geri gelir.') && act(async () => { await api('/api/cancel', { id: +b.dataset.cancel }); await refreshMe(); }));
    app.querySelectorAll('[data-rate]').forEach(s => s.onchange = () => s.value && act(() => api('/api/rate', { id: +s.dataset.rate, rating: +s.value })));
  },
};

async function route() {
  const [p, qs] = location.hash.replace(/^#\/?/, '').split('?');
  const page = pages[p] || pages[''];
  app.className = page === pages[''] ? 'home' : '';
  try { await page(new URLSearchParams(qs)); } catch (e) { app.innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
  window.scrollTo(0, 0);
}
window.onhashchange = route;
refreshMe().then(route);
