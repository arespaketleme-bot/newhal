// "Kliplerim": klip sunucuda yapılır (sayfa kapansa da sürer), burada durumu izlenir, seyredilir ve paylaşılır.
const klipleriYukle = (() => {
  const alan = document.getElementById('klipler'), kart = document.getElementById('klipKart');
  const gonder = (yol, veri) => api(yol, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(veri) });
  const kutular = new Map(); // klip no -> { kutu, k, video (Blob), adres }
  let zaman = null;

  const TELEFON = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
  const dosyaAdi = (x) => `${x.k.ad.replace(/[\\/:*?"<>|]/g, ' ').trim()} klip.mp4`;
  const indir = (x) => { const a = document.createElement('a'); a.href = x.adres; a.download = dosyaAdi(x); a.click(); };

  // Hikayeye doğrudan gönderme yalnız telefonun paylaşma ekranıyla olur. Instagram hazır açıklama almadığı için yazı panoya da kopyalanır.
  async function paylas(x, metin, not) {
    const kopya = navigator.clipboard?.writeText(metin).then(() => true, () => false) ?? false; // paylaşma ekranı dokunuş anında açılmalı, beklenmez
    const dosya = new File([x.video], dosyaAdi(x), { type: 'video/mp4' });
    if (TELEFON && navigator.canShare?.({ files: [dosya] })) {
      try { await navigator.share({ files: [dosya] }); not((await kopya) ? 'Açıklama ve etiketler kopyalandı. İstersen Instagram\'da yapıştırabilirsin.' : ''); }
      catch (e) { not(e.name === 'AbortError' ? 'Paylaşmaktan vazgeçtin.' : 'Paylaşma ekranı açılmadı. Klibi indirip Instagram\'dan ekle.'); }
      return;
    }
    indir(x);
    not(`Klip indirildi${(await kopya) ? ', açıklama ve etiketler kopyalandı' : ''}. ${TELEFON ? 'Instagram\'ı aç, hikayene bu videoyu ekle.' : 'Instagram bilgisayardan hikaye paylaştırmıyor. Videoyu telefonuna gönderip hikayene ekle ya da bu sayfayı telefonda aç.'}`);
  }

  function durumYazisi(k) {
    if (k.durum === 'sirada') return 'Sırada bekliyor. Sayfayı kapatabilirsin.';
    if (k.durum === 'yapiliyor') return `Hazırlanıyor: %${Math.round(k.ilerleme * 100)}. Birkaç dakika sürer, sayfayı kapatabilirsin.`;
    if (k.durum === 'hata') return 'Olmadı: ' + k.hata + (k.video ? ' Önceki klibin duruyor.' : '');
    return `Hazır · ${k.tarih}`;
  }

  function kur(k) {
    const kutu = document.createElement('div'); kutu.className = 'klip video';
    kutu.innerHTML = `<b class="ad"></b><p class="soluk klipDurum" style="margin:6px 0"></p><div class="sec"><button data-is="ac">▶️ Klibi aç</button><button data-is="tekrar">🔄 Tekrar dene</button><button data-is="sil">Sil</button></div>
<div class="acik" style="display:none"><video controls playsinline></video>
<button class="ana" data-is="paylas" disabled>📲 Instagram'da hikaye paylaş</button><p class="soluk paylasNot" style="margin:6px 0 0"></p>
<button class="oner" data-is="indir" disabled>Klibi indir</button>
<div class="ayar"><label>Ekrandaki yazılar</label><div class="yazilar">${Array.from({ length: 6 }, (_, i) => `<input maxlength="80" aria-label="${i + 1}. yazı">`).join('')}</div><label>Açıklama ve etiketler</label><input class="aciklama" maxlength="80" aria-label="Açıklama" style="margin-bottom:6px"><input class="etiketler" maxlength="160" aria-label="Etiketler">
<label class="kutu"><input type="checkbox" class="yazili"> Açıklama ve ilk 3 etiket videoda görünsün</label><label class="kutu"><input type="checkbox" class="hareketli"> Şarkının en hareketli yerini kullan</label>
<div class="sec"><button data-is="yeniden">🔄 Yeniden yap</button></div></div></div>`;
    const x = { kutu, k, video: null, adres: null }, sec = (s) => kutu.querySelector(s), not = (m) => { sec('.paylasNot').textContent = m; };
    x.sec = sec;
    kutu.onclick = async (o) => {
      const b = o.target.closest('button'), is = b?.dataset.is; if (!is) return;
      const acik = sec('.acik');
      if (is === 'ac') {
        if (acik.style.display !== 'none') { acik.style.display = 'none'; sec('video').pause(); b.textContent = '▶️ Klibi aç'; return; }
        acik.style.display = 'block'; b.textContent = 'Kapat';
        if (x.video) return;
        not('Klip yükleniyor...');
        sec('.yazilar').querySelectorAll('input').forEach((y, i) => { y.value = x.k.yazilar?.[i] || ''; });
        sec('.aciklama').value = x.k.paylasim?.aciklama || ''; sec('.etiketler').value = x.k.paylasim?.etiketler || '';
        sec('.yazili').checked = x.k.yazili; sec('.hareketli').checked = x.k.hareketli;
        const surum = x.k.video;
        try {
          const r = await api('/klip-video/' + x.k.id); if (!r.ok) throw 0;
          const v = new Blob([await r.arrayBuffer()], { type: 'video/mp4' });
          if (surum !== x.k.video) return;
          x.video = v; x.adres = URL.createObjectURL(v); sec('video').src = x.adres; not('');
          for (const y of ['paylas', 'indir']) sec(`[data-is=${y}]`).disabled = false;
        } catch { not('Klip yüklenemedi. Kapatıp tekrar aç.'); }
      }
      if (is === 'indir') indir(x);
      if (is === 'paylas') paylas(x, `${sec('.aciklama').value.trim()}\n${sec('.etiketler').value.trim()}`, not);
      if (is === 'tekrar') baslat({ ses: x.k.ses, hareketli: x.k.hareketli, yazili: x.k.yazili });
      if (is === 'yeniden') baslat({ ses: x.k.ses, hareketli: sec('.hareketli').checked, yazili: sec('.yazili').checked, yazilar: [...kutu.querySelectorAll('.yazilar input')].map((y) => y.value.trim()),
        paylasim: { aciklama: sec('.aciklama').value.trim(), etiketler: sec('.etiketler').value.trim() } });
      if (is === 'sil') {
        if (!confirm('Bu klip silinsin mi? Geri getirilemez.')) return;
        const r = await gonder('/klip-sil', { id: x.k.id }).catch(() => null);
        if (r?.ok) yukle(); else sec('.klipDurum').textContent = 'Silinemedi, biraz sonra tekrar dene.';
      }
    };
    return x;
  }

  function ciz(liste) {
    kart.style.display = liste.length ? 'block' : 'none';
    for (const [id, x] of kutular) if (!liste.some((k) => k.id === id)) { x.kutu.remove(); if (x.adres) URL.revokeObjectURL(x.adres); kutular.delete(id); }
    liste.forEach((k, i) => {
      let x = kutular.get(k.id); if (!x) kutular.set(k.id, x = kur(k));
      if (x.k.video !== k.video) { // yeni klip geldi: eskisini bırak
        if (x.adres) URL.revokeObjectURL(x.adres); x.video = x.adres = null; x.sec('video').removeAttribute('src'); x.sec('.acik').style.display = 'none'; x.sec('[data-is=ac]').textContent = '▶️ Klibi aç';
        for (const y of ['paylas', 'indir']) x.sec(`[data-is=${y}]`).disabled = true;
      }
      x.k = k;
      const suruyor = k.durum === 'sirada' || k.durum === 'yapiliyor';
      x.sec('.ad').textContent = '🎬 ' + k.ad; x.sec('.klipDurum').textContent = durumYazisi(k);
      x.sec('[data-is=ac]').style.display = k.video ? '' : 'none'; x.sec('[data-is=tekrar]').style.display = k.durum === 'hata' ? '' : 'none';
      x.sec('[data-is=sil]').style.display = k.durum === 'yapiliyor' ? 'none' : ''; x.sec('[data-is=yeniden]').disabled = suruyor;
      if (alan.children[i] !== x.kutu) alan.insertBefore(x.kutu, alan.children[i] || null);
    });
    clearTimeout(zaman);
    if (liste.some((k) => k.durum === 'sirada' || k.durum === 'yapiliyor')) zaman = setTimeout(yukle, 5000);
  }

  async function yukle() {
    clearTimeout(zaman);
    try { const r = await api('/klipler'); if (!r.ok) throw 0; ciz(await r.json()); } catch (e) { if (e?.message !== 'sifre') zaman = setTimeout(yukle, 15000); }
  }

  async function baslat(veri) {
    let hata = null;
    try { const r = await gonder('/klip-baslat', veri); if (!r.ok) hata = (await r.json()).hata; } catch { hata = 'Bağlantı kurulamadı.'; }
    await yukle();
    const x = [...kutular.values()].find((y) => y.k.ses === veri.ses);
    if (x) { if (hata) x.sec('.klipDurum').textContent = 'Olmadı: ' + hata; x.kutu.scrollIntoView({ behavior: 'smooth', block: 'center' }); } else if (hata) alert('Klip başlamadı: ' + hata);
  }

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('.klipYap'); if (!b) return;
    const var_ = [...kutular.values()].find((x) => x.k.ses === b.dataset.ses);
    if (var_ && var_.k.durum !== 'hata') return var_.kutu.scrollIntoView({ behavior: 'smooth', block: 'center' }); // zaten yapılmış ya da yapılıyor
    b.disabled = true; await baslat({ ses: b.dataset.ses, hareketli: var_?.k.hareketli, yazili: var_?.k.yazili }); b.disabled = false;
  });
  return yukle;
})();
