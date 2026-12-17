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

const SEG = {
  bireysel: { ad: 'Bireysel', h: 'Doğru öğretmenle <em>yabancı dil</em> öğren', p: 'Yurt dışında yaşayan öğretmenlerle birebir canlı ders. Akıllı eşleştirmemiz sana en uygun öğretmeni bulsun.', goal: 'Konuşma' },
  cocuk: { ad: 'Çocuklar', h: 'Çocuğun dili <em>oyunla</em> öğrensin', p: 'Çocuklarla çalışmayı bilen, ana dili konuşan öğretmenlerle birebir, eğlenceli dersler.', goal: 'Çocuk' },
  is: { ad: 'İş', h: 'İş hayatı için <em>akıcı</em> konuş', p: 'Toplantı, sunum, mülakat ve yazışma pratiği. Sektörünü bilen öğretmenlerle birebir.', goal: 'İş' },
  sinav: { ad: 'Sınav', h: 'Sınava <em>hazır</em> gir', p: 'IELTS, TOEFL, YDS, Goethe ve DELE için birebir hazırlık. Eksiklerine odaklanan dersler.', goal: 'Sınav' },
};
async function refreshMe() {
  const d = await api('/api/me'); ME = d.user; TPAY = d.teacherPay; CANCELH = d.cancelHours;
  const seg = new URLSearchParams(location.hash.split('?')[1]).get('b') || (location.hash.replace(/^#\/?/, '') === '' ? 'bireysel' : '');
  $('#nav').innerHTML = Object.entries(SEG).map(([k, v]) => `<a class="hide-m ${seg === k ? 'on' : ''}" href="#/?b=${k}">${v.ad}</a>`).join('') +
    `<a href="#/ogretmenler">Öğretmenler</a><a href="#/fiyatlar">Fiyatlar</a><span class="sep hide-m"></span>` + (ME
    ? `${ME.role === 'teacher' ? '<a href="#/panel">Panelim</a>' : ''}<a href="#/derslerim">Derslerim</a>
       <span class="mute" style="font-size:13px">${esc(ME.name)}${ME.role === 'student' ? ` · <b>${ME.credits} ders</b>` : ''}</span><a href="#" id="out">Çıkış</a>`
    : `<a class="btn sm alt" href="#/giris">Giriş</a><a class="btn sm green" href="#/eslestir">Başla</a>`);
  const o = $('#out'); if (o) o.onclick = async e => { e.preventDefault(); await api('/api/logout', {}); await refreshMe(); location.hash = '#/'; };
}

const ytId = u => (/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/.exec(u || '') || [])[1];
function videoAc(u) {
  const id = ytId(u); if (!id) return window.open(u, '_blank', 'noopener');
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div><iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1" allow="autoplay; encrypted-media" allowfullscreen></iframe></div>`;
  m.onclick = () => m.remove(); document.body.append(m);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-video]'); if (b) { e.preventDefault(); videoAc(b.dataset.video); } });
const teacherCard = t => `
  <div class="tc">
    <div class="ph">${t.photo ? `<img src="${esc(t.photo)}" alt="" loading="lazy">` : initials(t.name)}${t.match ? `<span class="match">%${t.match} uyum</span>` : ''}</div>
    <div class="body">
      <div><h3>${esc(t.name)}</h3><div class="c">${esc(t.country)}${t.rating ? ' · ⭐ ' + t.rating : ''}${t.lessons ? ` · ${t.lessons} ders` : ''}</div></div>
      <div class="spec"><span>Dil</span><b>${esc(t.languages)}</b>${t.experience ? `<span>Deneyim</span><b>${t.experience}+ yıl</b>` : ''}${t.accent ? `<span>Aksan</span><b>${esc(t.accent)}</b>` : ''}${t.certificate ? `<span>Sertifika</span><b>${esc(t.certificate)}</b>` : ''}</div>
      ${t.nextSlot ? `<div class="c">İlk boş saat: <b>${when(t.nextSlot)}</b></div>` : ''}
      <div class="act">${t.video ? `<button class="btn sm ghost" data-video="${esc(t.video)}">▶ İzle</button>` : ''}<a class="btn sm" href="#/ogretmen?id=${t.id}">Saat seç</a></div>
    </div>
  </div>`;
const bosOgretmen = baslik => `<div class="card" style="grid-column:1/-1;text-align:center;padding:40px"><div style="font-size:44px">🌱</div><h3>${baslik}</h3><p class="mute">Yurt dışında yaşayan öğretmenlerimiz katılmaya başlıyor. Bilgi formunu bırak, ilk öğretmenler gelince haber verelim. Öğretmensen hemen yerini al.</p><div class="row" style="justify-content:center"><a class="btn" href="#/">Bilgi al</a><a class="btn alt" href="#/kayit?rol=teacher">Öğretmen olarak katıl</a></div></div>`;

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
  '': async q => {
    const segK = SEG[q.get('b')] ? q.get('b') : 'bireysel', seg = SEG[segK];
    app.innerHTML = `
    <section class="hero"><div class="wrap">
      <div>
        <h1>${seg.h}</h1>
        <p class="lead">${seg.p}</p>
        <div class="blob"><div class="phone"><div class="cam">👩‍🏫</div><div class="ctrl"><span>🎤</span><span>📷</span><span class="end">✕</span></div></div>
          <div class="feat f1"><i>🎯</i>Akıllı eşleştirme</div><div class="feat f2"><i>🌍</i>Yurt dışından öğretmenler</div>
          <div class="feat f3"><i>🕒</i>Saatini sen seç</div><div class="feat f4"><i>💬</i>%100 birebir canlı</div></div>
      </div>
      <div class="leadbox"><h3>Formu doldur, eğitim danışmanımız seni arasın</h3>
        <form id="lf">
          <input name="name" placeholder="Adın" required maxlength="80">
          <input name="email" type="email" placeholder="E-postan">
          <input name="phone" type="tel" placeholder="Telefonun (05xx xxx xx xx)">
          <label class="chk"><input type="checkbox" name="consent" required>Bilgilerimin yalnızca benimle iletişim kurmak için kullanılmasını kabul ediyorum.</label>
          <label class="chk"><input type="checkbox" name="marketing">Kampanya ve yeniliklerden haberdar olmak istiyorum.</label>
          <button class="btn big">Bilgi al</button><div id="lm"></div>
          <a class="btn big alt" href="#/eslestir?hedef=${encodeURIComponent(seg.goal)}">Ya da öğretmenini şimdi bul →</a>
        </form></div>
    </div></section>

    <section class="s"><div class="wrap split">
      <div><span class="kicker">Öğretmenler</span><h2>Seçilmiş, <em>ana dili konuşan</em> öğretmenlerle tanış</h2>
        <p class="mute">Akıllı eşleştirmemiz hedefine, seviyene ve sana uyan saate göre doğru öğretmeni bulur.</p>
        <a class="btn" href="#/eslestir?hedef=${encodeURIComponent(seg.goal)}">Akıllı eşleştirmeyi dene</a></div>
      <div class="grid" id="feat"></div>
    </div></section>

    <section class="s tint"><div class="wrap">
      <div class="sh"><span class="kicker">Neden DilKöprü?</span><h2>Fark yaratan <em>özelliklerimiz</em></h2></div>
      <div class="bento">
        <div class="big"><div class="ic">🌍</div><h3>Dili, o dilin içinde yaşayan öğretmenden öğren</h3><p>Londra'dan, Berlin'den, Madrid'den öğretmenler. Doğru telaffuz, güncel ve gerçek hayattan bir dil.</p><div class="bignum" style="margin-top:30px">50 dk</div><p>tamamen birebir canlı ders</p></div>
        <div><div class="ic">🎯</div><h3>Akıllı eşleştirme</h3><p>Hedefin, dilin ve saatine göre sana en uygun öğretmenler sıralanır.</p></div>
        <div class="navy"><div class="ic">🕒</div><h3>Saatler otomatik çevrilir</h3><p>Öğretmen hangi ülkede olursa olsun, saatleri hep kendi saatinle görürsün.</p></div>
        <div><div class="ic">▶️</div><h3>Önce izle, sonra seç</h3><p>Öğretmenin tanıtım videosunu izle, deneyimini ve aksanını gör.</p></div>
        <div><div class="ic">🔁</div><h3>Esnek iptal</h3><p>Dersten ${CANCELH} saat öncesine kadar iptal et, ders hakkın geri gelsin.</p></div>
      </div>
    </div></section>

    <section class="s"><div class="wrap">
      <div class="sh"><span class="kicker">Herkese göre</span><h2>Hedefine uygun <em>programı</em> seç</h2></div>
      <div class="segs">${Object.entries(SEG).map(([k, v], i) => `<a class="seg" href="#/?b=${k}"><div class="ic">${['🙋', '🧸', '💼', '📝'][i]}</div><h3>${v.ad}</h3><p>${v.p.split('.')[0]}.</p></a>`).join('')}</div>
    </div></section>

    <section class="s tint"><div class="wrap">
      <div class="sh"><span class="kicker">1, 2, 3, 4</span><h2>DilKöprü'de <em>nasıl başlanır?</em></h2></div>
      <div class="steps4">
        <div class="step"><div class="n">1</div><h3>Ücretsiz kayıt ol</h3><p>Bir dakikada hesabını aç.</p></div>
        <div class="step"><div class="n">2</div><h3>Öğretmenini bul</h3><p>Akıllı eşleştirmeyle ya da listeden seç.</p></div>
        <div class="step"><div class="n">3</div><h3>Paketini seç</h3><p>4 derslik tanışma paketiyle başla.</p></div>
        <div class="step"><div class="n">4</div><h3>Derse katıl</h3><p>Ders saatinde tek tıkla görüntülü odaya gir.</p></div>
      </div>
    </div></section>

    <section class="s" id="fiyat"><div class="wrap">
      <div class="sh"><span class="kicker">Fiyatlar</span><h2>Ders sayısını <em>seç</em></h2><p>Ders başı 279 ₺'den başlayan fiyatlar. Önce 4 derslik tanışma paketiyle dene.</p></div>
      <div id="paketler"></div>
    </div></section>

    <section class="s tint faq"><div class="wrap">
      <div class="sh"><span class="kicker">Sık sorulanlar</span><h2>Aklına takılanlar</h2></div>
      <details><summary>Akıllı eşleştirme nasıl çalışıyor?</summary><p>Öğrenmek istediğin dili, hedefini ve uygun saatini soruyoruz. Öğretmenleri bu bilgilere, deneyimlerine ve öğrenci puanlarına göre sıralıyoruz.</p></details>
      <details><summary>Dersler nasıl yapılıyor?</summary><p>Ders saatinde "Derslerim" sayfasında "Derse katıl" düğmesi açılır. Tıklayınca görüntülü odaya girersin. Ek bir program gerekmez.</p></details>
      <details><summary>Paketim ne kadar geçerli?</summary><p>Tanışma paketi 1 hafta, 24, 48 ve 72 derslik paketler 6 ay, 96 ve 144 derslik paketler 12 ay geçerlidir.</p></details>
      <details><summary>Dersi iptal edebilir miyim?</summary><p>Dersten en geç ${CANCELH} saat önce iptal edersen ders hakkın geri gelir.</p></details>
      <details><summary>Öğretmen olarak nasıl katılırım?</summary><p>"Öğretmen olarak katıl" ile kayıt ol. Profilini, deneyimini, tanıtım videonu ve boş saatlerini ekle.</p></details>
    </div></section>

    <section class="s"><div class="wrap"><div class="cta">
      <div><h2>Sen de öğretmen misin?</h2><p>Yurt dışında yaşıyorsan Türkiye'deki öğrencilere evinden ders ver.</p></div>
      <a class="btn green" href="#/kayit?rol=teacher">Öğretmen olarak katıl →</a>
    </div></div></section>`;
    $('#lf').onsubmit = async e => {
      e.preventDefault(); const f = e.target;
      try { await api('/api/lead', { name: f.name.value, email: f.email.value, phone: f.phone.value, consent: f.consent.checked, marketing: f.marketing.checked, segment: segK }); f.reset(); msg($('#lm'), 'Teşekkürler! En kısa sürede seninle iletişime geçeceğiz.', true); }
      catch (err) { msg($('#lm'), err.message); }
    };
    $('#paketler').innerHTML = await paketHTML(); paketBagla($('#paketler'));
    const list = (await api('/api/match?goal=' + encodeURIComponent(seg.goal))).slice(0, 4);
    $('#feat').innerHTML = list.length ? list.map(t => teacherCard({ ...t, match: 0 })).join('') : bosOgretmen('Öğretmenlerimiz çok yakında');
  },

  eslestir: async q => {
    const A = { hedef: q.get('hedef') || '' };
    const sorular = [
      ['dil', 'Hangi dili öğrenmek istiyorsun?', [['İngilizce', '🇬🇧'], ['Almanca', '🇩🇪'], ['İspanyolca', '🇪🇸'], ['Fransızca', '🇫🇷'], ['İtalyanca', '🇮🇹'], ['Rusça', '🇷🇺']]],
      ['hedef', 'En çok neye ihtiyacın var?', [['Konuşma', '💬'], ['İş', '💼'], ['Sınav', '📝'], ['Çocuk', '🧸'], ['Başlangıç', '🌱']]],
      ['seviye', 'Seviyen nasıl?', [['Hiç bilmiyorum', '0️⃣'], ['Biraz anlıyorum', '1️⃣'], ['Konuşabiliyorum', '2️⃣'], ['İleri seviye', '3️⃣']]],
      ['zaman', 'Hangi saatler sana uygun?', [['Sabah (07-12)', '🌅', 'sabah'], ['Öğle (12-17)', '☀️', 'ogle'], ['Akşam (17-24)', '🌙', 'aksam'], ['Fark etmez', '🕒', '']]],
    ];
    const adimlar = sorular.filter(x => !(x[0] === 'hedef' && A.hedef));
    let i = 0;
    const ciz = () => {
      if (i >= adimlar.length) return sonuc();
      const [k, soru, ops] = adimlar[i];
      app.innerHTML = `<div class="quiz"><div class="prog"><i style="width:${(i + 1) / (adimlar.length + 1) * 100}%"></i></div>
        <span class="kicker">Adım ${i + 1} / ${adimlar.length}</span><h2>${soru}</h2>
        <div class="opts">${ops.map(([ad, ic, v]) => `<button class="opt" data-v="${v ?? ad}"><i>${ic}</i>${ad}</button>`).join('')}</div>
        ${i ? '<p style="margin:18px 0 0"><a href="#" id="geri">← Geri</a></p>' : ''}</div>`;
      app.querySelectorAll('.opt').forEach(b => b.onclick = () => { A[k] = b.dataset.v; i++; ciz(); });
      const g = $('#geri'); if (g) g.onclick = e => { e.preventDefault(); i--; ciz(); };
    };
    const sonuc = async () => {
      app.innerHTML = '<p class="mute" style="text-align:center">Sana uygun öğretmenler aranıyor…</p>';
      const list = await api(`/api/match?lang=${encodeURIComponent(A.dil)}&goal=${encodeURIComponent(A.hedef)}&time=${A.zaman || ''}`);
      app.innerHTML = `<div class="sh"><span class="kicker">Akıllı eşleştirme</span><h2>Sana en uygun <em>${esc(A.dil)}</em> öğretmenleri</h2>
        <p>Hedef: ${esc(A.hedef)} · Seviye: ${esc(A.seviye)}</p><p style="margin-top:10px"><a href="#/eslestir?r=${Date.now()}">Yeniden başla</a></p></div>
        <div class="grid">${list.length ? list.map(teacherCard).join('') : bosOgretmen(`${esc(A.dil)} öğretmenlerimiz çok yakında`)}</div>`;
    };
    ciz();
  },

  fiyatlar: async () => {
    app.innerHTML = `<div class="sh"><span class="kicker">Fiyatlar</span><h2>Ders sayısını seç</h2><p>Ne kadar çok ders, o kadar ucuz. Dersleri dilediğin öğretmenle, dilediğin saatte kullan.</p></div>${await paketHTML()}`;
    paketBagla(app);
  },

  ogretmenler: async q => {
    app.innerHTML = `<div class="row sp"><h2>Öğretmenler</h2><a class="btn sm ghost" href="#/eslestir">🎯 Bana uygun olanı bul</a>
      <select id="lang"><option value="">Tüm diller</option>${['İngilizce', 'Almanca', 'İspanyolca', 'Fransızca', 'İtalyanca', 'Rusça', 'Arapça', 'Japonca'].map(l => `<option ${q.get('dil') === l ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div id="list" class="grid"><p class="mute">Yükleniyor…</p></div>`;
    $('#lang').onchange = e => location.hash = '#/ogretmenler' + (e.target.value ? '?dil=' + encodeURIComponent(e.target.value) : '');
    const list = await api('/api/teachers?lang=' + encodeURIComponent(q.get('dil') || ''));
    $('#list').innerHTML = list.length ? list.map(teacherCard).join('') : bosOgretmen(q.get('dil') ? 'Bu dilde öğretmenler çok yakında' : 'Öğretmenlerimiz çok yakında');
  },

  ogretmen: async q => {
    const t = await api('/api/teacher?id=' + q.get('id'));
    const byDay = {}; t.slots.forEach(s => (byDay[dayOf(s.starts_at)] ||= []).push(s));
    app.innerHTML = `
      <div class="card"><div class="t-head">${avatar(t, true)}<div><h2 style="margin:0">${esc(t.name)}</h2>
        <div class="mute">${esc(t.country)}${t.rating ? ' · ⭐ ' + t.rating : ''} · ${t.lessons} ders</div>
        <div class="spec" style="margin:6px 0">${t.experience ? `<span>Deneyim</span><b>${t.experience}+ yıl</b>` : ''}${t.accent ? `<span>Aksan</span><b>${esc(t.accent)}</b>` : ''}${t.certificate ? `<span>Sertifika</span><b>${esc(t.certificate)}</b>` : ''}</div>
        ${t.video ? `<button class="btn sm ghost" data-video="${esc(t.video)}">▶ Tanıtım videosunu izle</button>` : ''}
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
        <div class="row"><label style="flex:1">Deneyim (yıl)<input name="experience" type="number" min="0" max="50" value="${p.experience || ''}"></label>
          <label style="flex:2">Aksan<input name="accent" value="${esc(p.accent || '')}" placeholder="Örn. İngiliz aksanı"></label></div>
        <label>Sertifika<input name="certificate" value="${esc(p.certificate || '')}" placeholder="Örn. TEFL, CELTA, DaF"></label>
        <label>Neleri öğretirsin?</label><div class="goals">${['Konuşma', 'İş', 'Sınav', 'Çocuk', 'Başlangıç'].map(g => `<label><input type="checkbox" name="goals" value="${g}" ${(p.goals || []).includes(g) ? 'checked' : ''}>${g}</label>`).join('')}</div>
        <label>Tanıtım videosu (YouTube bağlantısı)<input name="video" value="${esc(p.video || '')}" placeholder="https://youtu.be/..."></label>
        <label>Fotoğraf bağlantısı<input name="photo" value="${esc(p.photo)}" placeholder="https://..."></label>
        <small class="mute" id="earn"></small>
        <button class="btn">Kaydet</button><div id="pm"></div></form>
      <div class="card"><h3 style="margin-top:0">Boş saatlerim</h3>
        <form class="row" id="sf"><input type="datetime-local" name="t" required><button class="btn sm">Ekle</button></form>
        <small class="mute">Saati kendi ülkenin saatiyle gir. Öğrenciler kendi saatleriyle görür.</small><div id="sm"></div>
        <div id="sl" style="margin-top:10px"></div></div></div>`;
    $('#earn').textContent = `Verdiğin her 50 dakikalık ders için eline geçecek: ${tl(TPAY)}`;
    if (!p.languages) msg($('#pm'), 'Listede görünmek için dillerini yaz ve kaydet.');
    $('#pf').onsubmit = async e => { e.preventDefault(); try { const fd = new FormData(e.target); await api('/api/profile', { ...Object.fromEntries(fd), goals: fd.getAll('goals') }); msg($('#pm'), 'Kaydedildi.', true); } catch (err) { msg($('#pm'), err.message); } };
    const load = async () => {
      const ss = await api('/api/my-slots');
      $('#sl').innerHTML = ss.length ? ss.map(s => `<div class="row sp" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>${when(s.starts_at)}</span>
        ${s.booked ? '<span class="st paid">Dolu</span>' : `<button class="btn sm alt" data-id="${s.id}">Sil</button>`}</div>`).join('') : '<p class="mute">Henüz saat eklemedin.</p>';
      $('#sl').querySelectorAll('button').forEach(b => b.onclick = async () => { await api('/api/slots/delete', { id: +b.dataset.id }); load(); });
    };
    $('#sf').onsubmit = async e => { e.preventDefault(); try { await api('/api/slots', { starts_at: new Date(e.target.t.value).toISOString() }); $('#sm').innerHTML = ''; load(); } catch (err) { msg($('#sm'), err.message); } };
    load();
  },

  yonetim: async () => {
    app.innerHTML = `<h2>Yönetim</h2><form class="f card" id="yf"><label>Şifre<input type="password" name="s" required></label><button class="btn">Gir</button><div id="ym"></div></form><div id="yl"></div>`;
    $('#yf').onsubmit = async e => {
      e.preventDefault();
      const r = await fetch('api/leads', { headers: { 'x-sifre': e.target.s.value } }); const d = await r.json();
      if (!r.ok) return msg($('#ym'), d.error);
      $('#yf').remove();
      $('#yl').innerHTML = `<p><b>${d.ogrenci}</b> öğrenci · <b>${d.ogretmen}</b> öğretmen · <b>${d.ders}</b> ders · <b>${d.leads.length}</b> bilgi formu</p>
        <table><tr><th>Tarih</th><th>Ad</th><th>E-posta</th><th>Telefon</th><th>Bölüm</th><th>Kampanya izni</th></tr>
        ${d.leads.map(l => `<tr><td>${when(l.tarih)}</td><td>${esc(l.name)}</td><td>${esc(l.email)}</td><td>${esc(l.phone)}</td><td>${esc(SEG[l.segment]?.ad || '')}</td><td>${l.marketing ? 'Evet' : 'Hayır'}</td></tr>`).join('')}</table>`;
    };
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
window.onhashchange = () => { refreshMe(); route(); };
refreshMe().then(route);
