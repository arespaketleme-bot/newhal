'use strict';
// Kâtibin canlı veri araçları: ilan, işletme, ihale arar, hava durumuna bakar, ilan taslağı hazırlar.
// Bulunan her kayıt bir "kart" olur. Kâtip cevabında [[ilan:2167]] gibi bir işaret bırakırsa ekranda o kart görünür.

const normalize = t => String(t || '').toLocaleLowerCase('tr-TR')
  .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
  .replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u')
  .replace(/[^a-z0-9]+/g, ' ').trim();

// Kelime başından eşleşir ("limonlar" da sayılır). Kısa kelimeler yalnız tam ya da çoğul ekiyle ("nar" ama "narin" değil)
function matcher(word) {
  const w = normalize(word);
  if (!w) return null;
  return new RegExp(w.length <= 3 ? `(^| )${w}(lar|ler|i|u|in)?( |$)` : `(^| )${w}`);
}
// Aynı ürünün halde kullanılan başka adları ve sık yazım hataları; biri sorulunca hepsi aranır
const ES_ANLAM = [
  ['salatalık', 'hıyar', 'salatalik'], ['brokoli', 'burokoli', 'burokolin'], ['mandalina', 'mandarin', 'mandalin'], ['greyfurt', 'greyfurut', 'altıntop'],
  ['patates', 'patetes'], ['domates', 'domat'], ['karnabahar', 'karnıbahar'], ['ıspanak', 'ispanak'], ['maydanoz', 'maydonoz'], ['avokado', 'avakado'],
].map(g => g.map(normalize));
const genislet = list => list.flatMap(w => [w, ...(ES_ANLAM.find(g => g.some(x => normalize(w).startsWith(x))) || [])]);
const matchers = list => genislet((Array.isArray(list) ? list : []).slice(0, 8).map(String)).map(matcher).filter(Boolean);
const countHits = (rxs, text) => rxs.reduce((n, rx) => n + (rx.test(text) ? 1 : 0), 0);
const oneLine = (s, n) => String(s || '').replace(/[​\s]+/g, ' ').trim().slice(0, n);
const dateTr = d => {
  const t = new Date(d);
  return isNaN(t) ? '' : t.toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
};

const words = description => ({ type: 'array', items: { type: 'string' }, description });
const tool = (name, description, properties) => ({
  name, description, strict: true,
  input_schema: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false },
});

const TOOLS = [
  tool('ilan_ara', 'NewHal\'de şu an yayında olan ilanlarda arar (satılık ve aranan ürün, nakliye, iş, dükkan, makine). Kim satıyor, kim alıyor, fiyatı ne gibi her soruda kullan. En yeni ilanlar önce gelir.', {
    kelimeler: words('Aranan ürün ya da iş. Eş anlamlıları ve sık yapılan yazım hatalarını da ekle, herhangi biri yeter. Örnek: ["brokoli","burokoli"]. Yalnız son ilanlar isteniyorsa boş dizi.'),
    yer: words('Şehir ya da ilçe istendiyse. İstenmediyse boş dizi.'),
    son_gun: { type: 'integer', description: 'Her zaman 0 yaz. Yalnız kullanıcı açıkça "bugün", "bu hafta", "son ilanlar" dediyse gün sayısı (bugün için 1). "Var mı", "şu an", "halde" süre sınırı değildir, 0 yaz.' },
  }),
  tool('isletme_ara', 'Hal rehberindeki onaylı işletmelerde arar (komisyoncu, soğuk hava deposu, forklift, nakliye, yemek, manav). Ad, tür, ürün ya da adresle bulur.', {
    kelimeler: words('İşletme adı, türü ya da sattığı ürün. Herhangi biri yeter.'),
  }),
  tool('ihale_ara', 'Son teklif tarihi geçmemiş kamu sebze, meyve ve gıda alım ihalelerinde arar.', {
    kelimeler: words('Ürün ya da kurum. Hepsi isteniyorsa boş dizi.'),
    sehir: words('Şehir istendiyse. İstenmediyse boş dizi.'),
  }),
  tool('hava_durumu', 'Mersin için bugünün hava durumu.', {}),
  tool('ilan_taslagi', 'Kullanıcının anlattığı ilanı yazar ve ilan formuna hazır koyar. Kullanıcı kontrol edip kendisi yayınlar. Ürün belliyse kullan; eksik bilgiyi uydurma, yazma.', {
    metin: { type: 'string', description: 'İlanın tam metni: ilk satır kısa başlık, altında miktar, fiyat, yer, telefon gibi yalnız kullanıcının söylediği bilgiler. Söylenmeyen yeri ya da bilgiyi ekleme, "telefon ekleyin" gibi hatırlatma satırı da yazma.' },
  }),
];

const STATUS = {
  ilan_ara: 'İlanlara bakıyorum…', isletme_ara: 'İşletmelere bakıyorum…', ihale_ara: 'İhalelere bakıyorum…',
  hava_durumu: 'Havaya bakıyorum…', ilan_taslagi: 'İlanınızı yazıyorum…',
};

module.exports = function katipAraclari({ getAds, getPins, getIhaleler, getWeather, phonesIn }) {
  // Aramanın kendisi; Kâtip de başka yapay zekalara açılan kapı da (yapay-zeka.js) bunu kullanır
  const bul = {
    async ilan({ kelimeler, yer, son_gun }) {
      const want = matchers(kelimeler), place = matchers(yer);
      const since = son_gun > 0 ? Date.now() - son_gun * 86400000 : 0;
      const seen = new Set();
      const all = (await getAds())
        .map(a => ({ a, text: normalize(`${a.title} ${a.body}`), bas: normalize(String(a.title || a.body || '').slice(0, 120)) }))
        .filter(x => !want.length || countHits(want, x.text))
        .sort((x, y) => String(y.a.created_at).localeCompare(String(x.a.created_at)))
        .filter(x => !seen.has(x.text) && seen.add(x.text));   // aynı ilan iki kez verildiyse yenisi kalır
      // Süre ya da yer yüzünden hiç ilan kalmazsa "yok" demek yerine eldekiler, durumu anlatan notla verilir
      let found = all.filter(x => new Date(x.a.created_at).getTime() >= since && (!place.length || countHits(place, x.text)));
      let gevsek = '';
      if (!found.length && all.length && (since || place.length)) {
        found = all.filter(x => !place.length || countHits(place, x.text));
        gevsek = 'sure';
        if (!found.length) { found = all; gevsek = 'yer'; }
      }
      // Ürünün adı başlıkta geçenler önce; yalnız metnin içinde geçenler (ör. fiyat listesi) sonra
      if (want.length) {
        const asil = found.filter(x => countHits(want, x.bas)), yan = found.filter(x => !countHits(want, x.bas));
        found = [...asil.slice(0, 8), ...yan, ...asil.slice(8)];
      }
      return { found: found.map(x => x.a), gevsek };
    },
    async isletme({ kelimeler }) {
      const want = matchers(kelimeler);
      return (await getPins()).map(p => {
        const rest = normalize(`${p.category} ${(p.sells || []).join(' ')} ${(p.seeks || []).join(' ')} ${p.address}`);
        return { p, score: want.length ? countHits(want, normalize(p.title)) * 3 + countHits(want, rest) : 1 };
      }).filter(x => x.score).sort((x, y) => y.score - x.score).map(x => x.p);
    },
    async ihale({ kelimeler, sehir }) {
      const want = matchers(kelimeler), place = matchers(sehir);
      return (await getIhaleler())
        .filter(i => i.date && new Date(i.date).getTime() > Date.now())
        .filter(i => (!want.length || countHits(want, normalize(`${i.title} ${i.about} ${i.org}`))) && (!place.length || countHits(place, normalize(`${i.city} ${i.org}`))))
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    },
  };
  const run = {
    async ilan_ara({ kelimeler, yer, son_gun }, cards) {
      const { found, gevsek } = await bul.ilan({ kelimeler, yer, son_gun });
      const not = { sure: `Son ${son_gun} günde yok; bunlar daha eski ama hala yayında olan ilanlar. Kartlarını göster.`, yer: 'İstenen yerde yok; bunlar başka yerlerdeki ilanlar. Bunu söyle ve kartlarını göster.' }[gevsek];
      return {
        toplam: found.length, ...(not ? { not } : {}),
        ilanlar: found.slice(0, 10).map(a => {
          const full = [a.title, a.body].filter(Boolean).join('\n');
          const ref = `ilan:${a.no}`;
          cards.set(ref, {
            ref, tur: 'ilan', id: a.id, baslik: oneLine(a.title || a.body, 110) || 'İlan', alt: dateTr(a.created_at),
            telefon: phonesIn(full)[0] || '', resim: (a.images || []).find(u => typeof u === 'string') || '',
          });
          return { isaret: `[[${ref}]]`, metin: oneLine(full, 400), tarih: dateTr(a.created_at), telefon_var: phonesIn(full).length > 0 };
        }),
      };
    },

    async isletme_ara({ kelimeler }, cards) {
      const found = await bul.isletme({ kelimeler });
      return {
        toplam: found.length,
        isletmeler: found.slice(0, 8).map(p => {
          const ref = `isletme:${p.id}`;
          cards.set(ref, {
            ref, tur: 'isletme', id: p.id, baslik: oneLine(p.title, 110), alt: oneLine([p.category, p.address].filter(Boolean).join(' · '), 110),
            telefon: String(p.phone || '').replace(/[^\d+]/g, ''), resim: (p.images || []).find(u => typeof u === 'string') || '',
          });
          return { isaret: `[[${ref}]]`, ad: oneLine(p.title, 110), tur: p.category || '', adres: oneLine(p.address, 120), sattiklari: (p.sells || []).slice(0, 10), telefon_var: !!p.phone };
        }),
      };
    },

    async ihale_ara({ kelimeler, sehir }, cards) {
      const found = await bul.ihale({ kelimeler, sehir });
      return {
        toplam: found.length,
        ihaleler: found.slice(0, 6).map(i => {
          const ref = `ihale:${i.id}`;
          cards.set(ref, { ref, tur: 'ihale', baslik: oneLine(i.title, 110), alt: oneLine(`${i.city} · Son teklif ${dateTr(i.date)}`, 110), link: i.link });
          return { isaret: `[[${ref}]]`, konu: oneLine(i.title, 220), kurum: i.org, sehir: i.city, son_teklif: dateTr(i.date) };
        }),
      };
    },

    async hava_durumu() {
      const w = (await getWeather() || {}).weather;
      return w ? { tarih: w.formattedDate, durum: w.description, en_yuksek: w.high, en_dusuk: w.low, ruzgar_km_sa: w.wind, uyari: 'Bu yalnız bugünün bilgisi. Yarın ya da sonrası sorulduysa bilmediğini söyle, tahmin etme.' } : { hata: 'Hava durumu şu an alınamıyor.' };
    },

    async ilan_taslagi({ metin }, cards) {
      // Modelin kendi hatırlatmaları ("telefon bilginizi ekleyin") ilanda yayınlanmasın
      const text = String(metin || '').split('\n').filter((l, i) => !i || !/ekle(yin|yebilir|yece|meyi|necek)|belirtilme|lütfen/i.test(l)).join('\n').trim().slice(0, 2000);
      if (!text) return { hata: 'İlan metni boş.' };
      cards.set('taslak:1', { ref: 'taslak:1', tur: 'taslak', metin: text });
      return { isaret: '[[taslak:1]]', durum: 'Taslak hazır, henüz yayınlanmadı. Kullanıcı karttaki düğmeye basıp formda kontrol edecek ve kendisi yayınlayacak.' };
    },
  };

  return {
    TOOLS, bul,
    status: name => STATUS[name] || 'Bakıyorum…',
    async call(name, input, cards) {
      if (!Object.hasOwn(run, name)) return { hata: 'Böyle bir araç yok.' };
      return run[name](input && typeof input === 'object' ? input : {}, cards);
    },
  };
};
module.exports.TOOLS = TOOLS;
