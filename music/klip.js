// "Klibi yap": kapak, sahne yazıları ve şarkıdan 30 saniyelik dikey video üretir.
// Her şey kullanıcının tarayıcısında olur; sunucu yalnız biten dosyayı düzgün mp4 yapar.
(() => {
  const EN = 720, BOY = 1280, SURE = 30, SAHNE = 5;
  const TURLER = ['video/mp4;codecs=avc1.4D401F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.4D401F,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  const YAZI_TIPI = 'system-ui,"Segoe UI",Roboto,sans-serif';
  const gonder = (yol, veri) => api(yol, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(veri) });
  let calisan = false;

  async function dosya(ses, tur) {
    const r = await gonder('/dosya', { ses, tur });
    if (!r.ok) throw new Error((await r.json()).hata || 'Dosya alınamadı');
    return r.blob();
  }

  // Şarkının en hareketli 30 saniyesinin başı
  function hareketliYer(ses) {
    const veri = ses.getChannelData(0), hiz = ses.sampleRate, n = Math.floor(ses.duration), enerji = [];
    for (let s = 0; s < n; s++) { let t = 0; for (let i = s * hiz; i < (s + 1) * hiz; i += 50) t += veri[i] * veri[i]; enerji.push(t); }
    let bas = 0, eniyi = -1;
    for (let b = 0; b + SURE <= n; b++) { let t = 0; for (let i = b; i < b + SURE; i++) t += enerji[i]; if (t > eniyi) { eniyi = t; bas = b; } }
    return bas;
  }

  function satirla(c, yazi, en) {
    const satirlar = []; let s = '';
    for (const k of yazi.split(/\s+/)) { const d = s ? s + ' ' + k : k; if (s && c.measureText(d).width > en) { satirlar.push(s); s = k; } else s = d; }
    return s ? [...satirlar, s] : satirlar;
  }

  function cizici(tuval, resim, yazilar, ad) {
    const c = tuval.getContext('2d');
    // Bulanık arka plan: küçültülüp büyütülen kapak (her tarayıcıda çalışır)
    const kucuk = document.createElement('canvas'); kucuk.width = 18; kucuk.height = 32;
    const k = kucuk.getContext('2d');
    if (resim) k.drawImage(resim, resim.width * 0.22, 0, resim.width * 0.56, resim.height, 0, 0, 18, 32);
    else { const g = k.createLinearGradient(0, 0, 18, 32); g.addColorStop(0, '#ff3d8b'); g.addColorStop(1, '#3a1fa8'); k.fillStyle = g; k.fillRect(0, 0, 18, 32); }
    const toz = Array.from({ length: 40 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 4, v: 0.02 + Math.random() * 0.06 }));
    const kapla = (r, buyut, dx, dy) => {
      const o = Math.max(EN / r.width, BOY / r.height) * buyut, w = r.width * o, h = r.height * o;
      c.drawImage(r, (EN - w) / 2 + dx * (w - EN) / 2, (BOY - h) / 2 + dy * (h - BOY) / 2, w, h);
    };
    let vurus = 0;
    return (t, bantlar) => {
      const no = Math.min(Math.floor(t / SAHNE), 5), ic = (t - no * SAHNE) / SAHNE, sn = t - no * SAHNE;
      let bas = 0; for (let i = 0; i < 6; i++) bas += bantlar[i]; bas /= 6 * 255;
      vurus = Math.max(bas, vurus * 0.88);
      const tam = resim && no % 2 === 1; // sahneler sırayla: kapak kartı, tam ekran kapak
      c.globalAlpha = 1; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
      if (tam) { const yon = no % 4 === 1 ? 1 : -1; kapla(resim, 1.08 + ic * 0.16 + vurus * 0.03, yon * (ic * 1.2 - 0.6), 0); }
      else kapla(kucuk, 1.15 + 0.05 * Math.sin(t / 2), 0, 0);
      const g = c.createLinearGradient(0, 0, 0, BOY);
      g.addColorStop(0, 'rgba(8,5,16,.45)'); g.addColorStop(0.4, tam ? 'rgba(8,5,16,.1)' : 'rgba(8,5,16,.35)'); g.addColorStop(1, 'rgba(8,5,16,.9)');
      c.fillStyle = g; c.fillRect(0, 0, EN, BOY);
      c.fillStyle = '#fff';
      for (const p of toz) { const y = (((p.y - t * p.v) % 1) + 1) % 1; c.globalAlpha = 0.12 + vurus * 0.35; c.beginPath(); c.arc(p.x * EN, y * BOY, p.r * (1 + vurus), 0, 7); c.fill(); }
      c.globalAlpha = 1;

      if (resim && !tam) {
        const b = 440 * (1 + vurus * 0.07);
        c.save(); c.translate(EN / 2, 400); c.rotate(Math.sin(t * 0.8) * 0.025);
        c.shadowColor = 'rgba(255,61,139,.7)'; c.shadowBlur = 30 + vurus * 60; c.fillStyle = '#181425';
        c.beginPath(); c.roundRect(-b / 2, -b / 2, b, b, 36); c.fill(); c.shadowBlur = 0; c.clip();
        const o = Math.max(b / resim.width, b / resim.height); c.drawImage(resim, -resim.width * o / 2, -resim.height * o / 2, resim.width * o, resim.height * o);
        c.restore();
      }

      const yazi = yazilar[no] || '';
      if (yazi) {
        let punto = no === 0 || no === 5 ? 82 : 72, satirlar;
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
        for (;; punto -= 6) { c.font = `800 ${punto}px ${YAZI_TIPI}`; satirlar = satirla(c, yazi, EN - 110); if (punto <= 40 || (satirlar.length <= 3 && satirlar.every((s) => c.measureText(s).width <= EN - 80))) break; }
        const gir = Math.min(sn / 0.35, 1), cik = Math.min(Math.max((SAHNE - sn) / 0.25, 0), 1);
        const yay = 1 + 2.2 * Math.pow(gir - 1, 3) + 1.2 * Math.pow(gir - 1, 2);
        const orta = tam ? 820 : 835, ara = punto * 1.18;
        c.save(); c.globalAlpha = Math.min(gir * 1.5, 1) * cik; c.translate(EN / 2, orta); c.scale(Math.max(yay, 0.01), Math.max(yay, 0.01));
        satirlar.forEach((s, i) => {
          const y = (i - (satirlar.length - 1) / 2) * ara;
          c.lineWidth = punto * 0.2; c.strokeStyle = 'rgba(8,5,16,.85)'; c.strokeText(s, 0, y);
          c.fillStyle = i === satirlar.length - 1 ? '#ffd84d' : '#fff'; c.fillText(s, 0, y);
        });
        c.restore();
      }

      const adet = 32, en = 14;
      for (let i = 0; i < adet; i++) { // müzikle oynayan çubuklar
        const h = 8 + Math.pow(bantlar[2 + i * 2] / 255, 1.6) * 110, x = (EN - adet * 19) / 2 + i * 19;
        c.fillStyle = `hsl(${330 - i * 2.4},100%,${62 + vurus * 12}%)`; c.beginPath(); c.roundRect(x, 1075 - h, en, h, 6); c.fill();
      }
      c.globalAlpha = 0.95; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `700 32px ${YAZI_TIPI}`; c.fillText('♪ ' + (ad.length > 32 ? ad.slice(0, 31) + '…' : ad), EN / 2, 1120);
      c.globalAlpha = 1;
      if (t > SURE - 0.5) { c.fillStyle = `rgba(0,0,0,${(t - SURE + 0.5) * 2})`; c.fillRect(0, 0, EN, BOY); }
    };
  }

  async function kaydet({ baglam, ses, bas, resim, yazilar, ad, tuval, ilerle }) {
    const tur = window.MediaRecorder && tuval.captureStream && TURLER.find((x) => MediaRecorder.isTypeSupported(x));
    if (!tur) throw new Error('Bu tarayıcı video yapamıyor. Sayfayı güncel Chrome ile aç.');
    tuval.width = EN; tuval.height = BOY;
    const ciz = cizici(tuval, resim, yazilar, ad);
    const kaynak = baglam.createBufferSource(), olcer = baglam.createAnalyser(), kisik = baglam.createGain(), cikis = baglam.createMediaStreamDestination();
    kaynak.buffer = ses; olcer.fftSize = 256; olcer.smoothingTimeConstant = 0.75;
    kaynak.connect(olcer); olcer.connect(kisik); kisik.connect(cikis);
    const bantlar = new Uint8Array(olcer.frequencyBinCount);
    ciz(0, bantlar);
    const akis = tuval.captureStream(30); cikis.stream.getAudioTracks().forEach((x) => akis.addTrack(x));
    const kayit = new MediaRecorder(akis, { mimeType: tur, videoBitsPerSecond: 5e6, audioBitsPerSecond: 192000 }), parcalar = [];
    kayit.ondataavailable = (e) => e.data.size && parcalar.push(e.data);
    const bitti = new Promise((ok, red) => { kayit.onstop = ok; kayit.onerror = () => red(new Error('Video kaydı durdu, tekrar dene.')); });
    let sorun = null;
    const gizli = () => { if (document.hidden) sorun = new Error('Klip yapılırken sayfadan çıkıldı. Sayfayı açık tutup tekrar dene.'); };
    document.addEventListener('visibilitychange', gizli); gizli();
    try {
      kayit.start(1000);
      const t0 = baglam.currentTime + 0.05;
      kisik.gain.setValueAtTime(1, t0); kisik.gain.setValueAtTime(1, t0 + SURE - 1.2); kisik.gain.linearRampToValueAtTime(0, t0 + SURE);
      kaynak.start(t0, bas, SURE);
      await new Promise((ok) => {
        const kare = () => {
          const t = Math.max(baglam.currentTime - t0, 0);
          if (sorun || t >= SURE || kayit.state === 'inactive') return ok();
          olcer.getByteFrequencyData(bantlar); ciz(t, bantlar); ilerle(t / SURE); requestAnimationFrame(kare);
        };
        kare();
        // Sayfa gizlenince çizim durur; beklemede kalmasın
        const bekci = setInterval(() => { if (sorun || baglam.currentTime - t0 > SURE + 3) { clearInterval(bekci); ok(); } }, 500);
      });
    } finally {
      document.removeEventListener('visibilitychange', gizli);
      if (kayit.state !== 'inactive') kayit.stop();
      try { kaynak.stop(); } catch {}
    }
    await bitti; akis.getTracks().forEach((x) => x.stop());
    if (sorun) throw sorun;
    return new Blob(parcalar, { type: tur.split(';')[0] });
  }

  async function yap(kutu, k) {
    if (calisan) { k.bilgi('Başka bir klip yapılıyor, önce o bitsin.'); return; }
    calisan = true; k.dugme(true);
    const baglam = k.baglam = k.baglam || new (window.AudioContext || window.webkitAudioContext)();
    const devam = baglam.resume(); // dokunuş anında açılmalı, yoksa telefonda ses çalışmaz
    let kilit = null;
    try {
      await devam;
      try { kilit = await navigator.wakeLock?.request('screen'); } catch {}
      k.bilgi('Şarkı ve yazılar hazırlanıyor...');
      const isler = [];
      if (!k.sesVerisi) isler.push(dosya(k.ses).then((b) => b.arrayBuffer()).then((b) => baglam.decodeAudioData(b)).then((x) => { k.sesVerisi = x; }));
      if (k.kapak && !k.resim) isler.push(dosya(k.ses, 'kapak').then((b) => createImageBitmap(b)).then((x) => { k.resim = x; }).catch(() => {})); // kapaksız da klip olur
      if (!k.yazilar) isler.push(gonder('/klip', { ses: k.ses }).then((r) => r.json()).then((d) => { k.yazilar = (d.sahneler || []).map((x) => x.yazi); }).catch(() => { k.yazilar = [k.ad]; }));
      await Promise.all(isler);
      if (k.sesVerisi.duration < SURE) throw new Error('Şarkı 30 saniyeden kısa, klip yapılamıyor.');
      const tuval = kutu.querySelector('canvas'), video = kutu.querySelector('video');
      video.pause(); video.style.display = 'none'; tuval.style.display = 'block';
      const ham = await kaydet({ baglam, ses: k.sesVerisi, bas: k.hareketli() ? hareketliYer(k.sesVerisi) : 0, resim: k.resim, yazilar: k.yazilar, ad: k.ad, tuval,
        ilerle: (x) => k.bilgi(`Klip yapılıyor: %${Math.round(x * 100)}. Bu sayfadan çıkma.`) });
      k.bilgi('Video dosyası tamamlanıyor...');
      let son = ham;
      try { const r = await api('/video', { method: 'POST', headers: { 'Content-Type': ham.type }, body: ham }); if (r.ok) son = await r.blob(); } catch {}
      if (k.adres) URL.revokeObjectURL(k.adres);
      k.adres = URL.createObjectURL(son); k.uzanti = /mp4/.test(son.type) ? 'mp4' : 'webm';
      video.src = k.adres; video.style.display = 'block'; tuval.style.display = 'none';
      k.hazir();
      k.bilgi(k.uzanti === 'mp4' ? 'Klibin hazır! 🎉' : 'Klibin hazır. Bu tarayıcının video türünü bazı uygulamalar kabul etmez, sorun olursa Chrome ile yap.');
    } catch (e) { k.bilgi('Olmadı: ' + (e.message || 'bilinmeyen hata')); kutu.querySelector('canvas').style.display = 'none'; }
    finally { calisan = false; k.dugme(false); try { kilit?.release(); } catch {} }
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('.klipYap'); if (!b) return;
    const parca = b.closest('.parca'), eski = parca.parentNode.querySelector(`.video[data-ses="${CSS.escape(b.dataset.ses)}"]`);
    if (eski) { if (!calisan) eski.remove(); return; }
    const kutu = document.createElement('div'); kutu.className = 'klip video'; kutu.dataset.ses = b.dataset.ses;
    kutu.innerHTML = `<b>30 saniyelik klip</b><p class="soluk klipDurum" style="margin:6px 0"></p><canvas style="display:none"></canvas><video controls playsinline style="display:none"></video>
<button class="ana" data-is="indir" style="display:none">Klibi indir</button>
<div class="ayar" style="display:none"><label>Ekrandaki yazılar</label><div class="yazilar"></div><label class="kutu"><input type="checkbox" class="hareketli"> Şarkının en hareketli yerini kullan</label>
<div class="sec"><button data-is="yeniden">🔄 Yeniden yap</button></div></div>`;
    parca.after(kutu);
    const sec = (s) => kutu.querySelector(s);
    const k = { ses: b.dataset.ses, ad: b.dataset.ad, kapak: !!b.dataset.kapak, bilgi: (x) => { sec('.klipDurum').textContent = x; },
      hareketli: () => sec('.hareketli').checked, dugme: (x) => { sec('[data-is=yeniden]').disabled = x; },
      hazir: () => { sec('[data-is=indir]').style.display = 'block'; sec('.ayar').style.display = 'block';
        sec('.yazilar').innerHTML = Array.from({ length: 6 }, (_, i) => `<input maxlength="80" aria-label="${i + 1}. yazı" value="${esc(k.yazilar[i] || '')}">`).join(''); } };
    kutu.onclick = (o) => {
      const is = o.target.closest('button')?.dataset.is;
      if (is === 'indir') { const a = document.createElement('a'); a.href = k.adres; a.download = `${k.ad.replace(/[\\/:*?"<>|]/g, ' ').trim()} klip.${k.uzanti}`; a.click(); }
      if (is === 'yeniden') { k.yazilar = [...kutu.querySelectorAll('.yazilar input')].map((x) => x.value.trim()); yap(kutu, k); }
    };
    yap(kutu, k);
  });
})();
