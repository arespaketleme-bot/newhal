// Klip sırası: işler sunucuda tek tek yapılır, sayfa kapansa da sürer, bitince özel depoya kaydedilir.
// Sunucu yeniden başlarsa yarım kalan iş baştan yapılır (en çok 3 deneme).
const { fork } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const LISTE = 'music-klipler.json', EN_COK = 20, SURE_SINIRI = 45 * 60e3;
const tarih = () => new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short' });

module.exports = function klipIsleri({ db, hazirla, bekleme = process.env.RENDER ? 90000 : 0 }) {
  let liste = null, yukleme = null, calisan = false, simdiki = null;
  const ilerleme = {};
  // Depo okunamazsa hata verir; boş sanılıp eski kliplerin üzerine yazılmaz
  const oku = () => liste ? Promise.resolve(liste) : (yukleme = yukleme || db.getPrivateJson(LISTE).then((l) => (liste = l || [])).finally(() => { yukleme = null; }));
  const yaz = () => db.savePrivateJson(LISTE, liste);
  const dosyaAdi = (id) => `${id}.mp4`;

  async function indir(adres, hedef) {
    const r = await fetch(adres, { signal: AbortSignal.timeout(90000) });
    if (!r.ok) throw new Error(String(r.status));
    await fs.promises.writeFile(hedef, Buffer.from(await r.arrayBuffer()));
  }

  const uret = (is, id) => new Promise((ok, red) => {
    const p = fork(path.join(__dirname, 'music-klip-yap.js'), { execArgv: ['--expose-gc', '--max-old-space-size=64', '--max-semi-space-size=1'] });
    let bitti = false;
    const son = (f, x) => { if (bitti) return; bitti = true; clearTimeout(sure); f(x); };
    const sure = setTimeout(() => { son(red, new Error('Klip çok uzun sürdü, tekrar dene.')); p.disconnect(); }, SURE_SINIRI);
    p.on('message', (m) => { if (m.tamam) son(ok); else if (m.hata) son(red, new Error(m.hata)); else ilerleme[id] = m.ilerleme; });
    p.on('error', () => son(red, new Error('Klip başlatılamadı.')));
    p.on('exit', () => son(red, new Error('Klip yarıda kesildi, tekrar dene.')));
    p.send(is);
  });

  async function isle(k) {
    const ad = path.join(os.tmpdir(), `klip_${crypto.randomUUID()}`), ses = ad + '.mp3', kapak = ad + '.img', cikti = ad + '.mp4';
    // Ücretsiz sunucu 15 dakika ziyaretçi gelmezse uyur; iş sürerken kendine uğrar
    const uyanik = process.env.RENDER_EXTERNAL_URL && setInterval(() => fetch(`${process.env.RENDER_EXTERNAL_URL}/music/`).catch(() => {}), 5 * 60e3);
    simdiki = k;
    try {
      k.durum = 'yapiliyor'; k.deneme = (k.deneme || 0) + 1; ilerleme[k.id] = 0; await yaz();
      if (!k.yazilar || !k.paylasim) { const h = await hazirla(k); k.yazilar = k.yazilar || h.yazilar; k.paylasim = k.paylasim || h.paylasim; }
      await indir(k.ses, ses).catch(() => { throw new Error('Şarkı dosyası alınamadı. 14 günü geçen şarkılar silinmiş olabilir.'); });
      const kapakVar = k.kapak && await indir(k.kapak, kapak).then(() => true, () => false);
      await uret({ ses, kapak: kapakVar ? kapak : null, cikti, yazilar: k.yazilar, ad: k.ad, hareketli: k.hareketli,
        alt: k.yazili ? { aciklama: k.paylasim.aciklama, etiketler: k.paylasim.etiketler.split(/\s+/).slice(0, 3).join(' ') } : null }, k.id);
      const yeni = crypto.randomUUID(), eski = k.dosya;
      if (!(await db.savePrivateFile(dosyaAdi(yeni), await fs.promises.readFile(cikti), 'video/mp4'))) throw new Error('Klip yapıldı ama kaydedilemedi, tekrar dene.');
      Object.assign(k, { durum: 'hazir', dosya: yeni, hata: null, tarih: tarih() });
      if (eski) await db.deletePrivateFile(dosyaAdi(eski));
    } catch (e) { console.error('Klip:', e.message); Object.assign(k, { durum: 'hata', hata: e.message }); }
    finally {
      clearInterval(uyanik); simdiki = null; delete ilerleme[k.id];
      for (const d of [ses, kapak, cikti]) fs.rm(d, { force: true }, () => {});
      await yaz().catch(() => {});
    }
  }

  async function sirayiYurut() {
    if (calisan) return;
    calisan = true;
    try { for (let k; (k = (await oku()).find((x) => x.durum === 'sirada'));) await isle(k); }
    catch (e) { console.error('Klip sırası:', e.message); }
    finally { calisan = false; }
  }

  async function devamEt() {
    try {
      // Yalnız önceki sunucudan yarım kalanlar; bu sunucuda şu an yapılana dokunma
      for (const k of await oku()) if (k.durum === 'yapiliyor' && k !== simdiki) Object.assign(k, k.deneme >= 3 ? { durum: 'hata', hata: 'Klip birkaç kez yarıda kaldı, tekrar dene.' } : { durum: 'sirada' });
      sirayiYurut();
    } catch (e) { console.error('Klip sırası okunamadı:', e.message); }
  }
  // Yayın değişirken eski sunucu kısa süre daha çalışır; aynı işi iki kez yapmamak için beklenir
  setTimeout(devamEt, bekleme).unref();

  const goster = (k) => ({ id: k.id, ses: k.ses, ad: k.ad, durum: k.durum, hata: k.hata, tarih: k.tarih, ilerleme: ilerleme[k.id] ?? 0, video: k.dosya || null,
    yazilar: k.yazilar || null, paylasim: k.paylasim || null, hareketli: !!k.hareketli, yazili: k.yazili !== false });
  return {
    listele: async () => (await oku()).map(goster).reverse(),
    async baslat(sarki, ayar) {
      await oku();
      let k = liste.find((x) => x.ses === sarki.ses);
      if (k && (k.durum === 'sirada' || k.durum === 'yapiliyor')) return goster(k);
      if (!k) { k = { id: crypto.randomUUID(), ses: sarki.ses }; }
      else liste.splice(liste.indexOf(k), 1);
      Object.assign(k, { ad: sarki.baslik || 'Şarkı', kapak: sarki.kapak || null, konu: sarki.konu, tarz: sarki.tarz, soz: sarki.soz || '', durum: 'sirada', hata: null, deneme: 0, tarih: tarih(),
        hareketli: !!ayar.hareketli, yazili: ayar.yazili !== false, yazilar: ayar.yazilar || k.yazilar || null, paylasim: ayar.paylasim || k.paylasim || null });
      liste.push(k);
      while (liste.length > EN_COK) { const e = liste.find((x) => x.durum === 'hazir' || x.durum === 'hata'); if (!e || e === k) break; liste.splice(liste.indexOf(e), 1); if (e.dosya) db.deletePrivateFile(dosyaAdi(e.dosya)).catch(() => {}); }
      if (!(await yaz())) { k.durum = 'hata'; k.hata = 'Kayıt yapılamadı, tekrar dene.'; throw new Error(k.hata); }
      sirayiYurut();
      return goster(k);
    },
    async video(id) { const k = (await oku()).find((x) => x.id === id); return k && k.dosya ? db.getPrivateFile(dosyaAdi(k.dosya)) : null; },
    async sil(id) {
      const k = (await oku()).find((x) => x.id === id);
      if (!k || k.durum === 'yapiliyor') return false;
      liste.splice(liste.indexOf(k), 1); await yaz();
      if (k.dosya) await db.deletePrivateFile(dosyaAdi(k.dosya));
      return true;
    },
  };
};
