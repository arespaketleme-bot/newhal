// /music sayfasındaki "Bana konu öner" tuşu. Kâtibin ücretsiz Gemini anahtarını kullanır, Kie AI kredisi harcamaz.
// Gemini cevap veremezse aşağıdaki hazır konulardan seçer.
const MODELLER = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'];
const TARZ_ADI = { tiktok: 'TikTok pop', rap: 'Türkçe rap', arabesk: 'arabesk trap', dans: 'dans müziği', akustik: 'akustik pop', komik: 'komik şarkı' };

const HAZIR = [
  ['tiktok', 'Mesajı görüp cevap yazmayan sevgiliye nispet yapan biri', 'Görüldü atılmak herkesin başına gelir', 'Gördün ama yazmadın'],
  ['tiktok', 'Eski sevgilisi hikayesine bakınca özgüveni tavan yapan biri', 'Hikayeye konacak bir nispet şarkısı', 'Bak bak, iyi bak'],
  ['tiktok', 'Maaş yatınca zengin, üç gün sonra yine beş parasız', 'Her ay başı yeniden paylaşılır', 'Üç günlük kral'],
  ['rap', 'Sıfırdan başlayıp kimse inanmazken kendi işini kuran genç', 'Başarı videolarının arkasına uyar', 'Kimse yokken ben vardım'],
  ['rap', 'Gece vardiyasında çalışıp hayalinden vazgeçmeyen biri', 'Çalışan herkes kendini bulur', 'Şehir uyur ben uyumam'],
  ['rap', 'Mahalleden çıkıp annesine ev alan çocuk', 'Duygusal ve gururlu, paylaşması kolay', 'Anahtar annemin elinde'],
  ['arabesk', 'Düğününe davet edilen eski sevgili', 'Güçlü bir hikaye, yorum yazdırır', 'Davetiyen geldi bana'],
  ['arabesk', 'Gurbetten memlekete dönemeyen baba', 'Gurbetçiler birbirine gönderir', 'Yollar bana dar'],
  ['arabesk', 'Numarasını silen ama ezberinden silemeyen aşık', 'Tek cümlede anlaşılan bir acı', 'Sildim ama ezberimde'],
  ['dans', 'Ayrılığın ertesi günü arkadaşlarıyla dansa çıkan kız', 'Kolay bir dans akımına uygun', 'Bu gece ağlamak yok'],
  ['dans', 'Düğünde oturan herkesi piste kaldıran teyze', 'Düğün videolarında kullanılır', 'Kalk kalk oturma'],
  ['dans', 'Cuma akşamı işten çıkınca bambaşka birine dönüşen çalışan', 'Her cuma yeniden paylaşılır', 'Mesai bitti, ben başladım'],
  ['akustik', 'Çocukluk arkadaşına yıllar sonra yazılan mektup', 'Eski fotoğraflı videolara uyar', 'Bizim sokak duruyor mu'],
  ['akustik', 'Annesinin sesini özleyen, uzakta okuyan öğrenci', 'Aile videolarının arkasına uyar', 'Bir alo de yeter'],
  ['akustik', 'Uzak mesafe ilişkisinde kavuşmaya gün sayan çift', 'Çiftler birbirini etiketler', 'Bir gün daha eksildi'],
  ['komik', 'Pazartesiden beri diyete başlayacak olan biri', 'Herkesin verdiği ve tutmadığı söz', 'Pazartesi başlıyorum'],
  ['komik', 'Markete ekmek almaya girip üç poşetle çıkan adam', 'Günlük hayattan, canlandırması kolay', 'Bir ekmek alacaktım'],
  ['komik', 'Evin asıl sahibi olduğunu düşünen kedi', 'Kedi videoları çok paylaşılır', 'Bu ev benim'],
].map(([tarz, konu, neden, nakarat]) => ({ tarz, konu, neden, nakarat }));

const temiz = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// tarz boşsa her tarzdan karışık seçer; görülenler tekrar çıkmaz (hepsi görüldüyse baştan başlar)
function hazirdan(tarz, gorulen = [], adet = 5) {
  const uygun = HAZIR.filter((x) => !tarz || x.tarz === tarz);
  const yeni = uygun.filter((x) => !gorulen.includes(x.konu));
  const liste = (yeni.length ? yeni : uygun).slice();
  for (let i = liste.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [liste[i], liste[j]] = [liste[j], liste[i]]; }
  return liste.slice(0, adet);
}

const METIN = { type: 'STRING' };
// Verilen şemaya uyan dolu bir liste döndürür; ilk model cevap vermezse ikincisini dener
async function geminiJson({ key, istek, sema, sicaklik = 0.9, fetchFn = fetch }) {
  let sonHata;
  for (const model of MODELLER) {
    try {
      const r = await fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: istek }] }],
          generationConfig: { temperature: sicaklik, maxOutputTokens: 2000, thinkingConfig: { thinkingLevel: 'MINIMAL' }, responseMimeType: 'application/json', responseSchema: sema } }),
      });
      if (!r.ok) throw new Error(`Gemini ${r.status}: ${(await r.text()).replace(/\s+/g, ' ').slice(0, 200)}`);
      const d = await r.json();
      const liste = JSON.parse((d.candidates?.[0]?.content?.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join(''));
      if (!Array.isArray(liste) || !liste.length) throw new Error('boş cevap');
      return liste;
    } catch (e) { sonHata = e; }
  }
  throw sonHata;
}

async function geminiden({ key, tarz, ipucu, gorulen, fetchFn }) {
  const bugun = new Date().toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', weekday: 'long' });
  const istek = [
    'Türkiye\'de kısa videolarda yayılabilecek 5 özgün şarkı konusu öner.',
    `Bugün ${bugun}. Mevsime ya da yaklaşan özel güne uyan en fazla 2 konu olsun, gerisi her zaman geçerli olsun.`,
    tarz ? `Hepsi şu tarza uysun: ${TARZ_ADI[tarz]} (tarz alanı: ${tarz}).` : 'Her konu için en uygun tarzı seç, tarzlar birbirinden farklı olsun.',
    ipucu ? `Kullanıcının aklındaki fikir: "${ipucu}". Konular bu fikirden yola çıksın.` : '',
    gorulen.length ? `Bunları zaten gördü, benzerini yazma: ${gorulen.join(' | ')}` : '',
    'İyi konu: herkesin yaşadığı somut tek bir an, tek cümlede anlaşılır, insan arkadaşını etiketlemek ister, videoda canlandırması kolaydır.',
    'Gerçek kişi, sanatçı, marka ya da var olan şarkı adı kullanma. Siyaset, din, küfür, cinsellik ve şiddet olmasın.',
    'konu: en fazla 100 harf. neden: neden tutabileceği, en fazla 60 harf, garanti verme. nakarat: dile dolanan özgün bir söz, 2 ila 5 kelime. Doğal Türkçe yaz.',
  ].filter(Boolean).join('\n');
  const liste = await geminiJson({ key, istek, fetchFn, sicaklik: 1.1, sema: { type: 'ARRAY', items: { type: 'OBJECT', required: ['konu', 'neden', 'nakarat', 'tarz'],
    properties: { konu: METIN, neden: METIN, nakarat: METIN, tarz: { type: 'STRING', enum: Object.keys(TARZ_ADI) } } } } });
  return liste.map((x) => ({ konu: temiz(x.konu, 200), neden: temiz(x.neden, 120), nakarat: temiz(x.nakarat, 60), tarz: tarz || (TARZ_ADI[x.tarz] ? x.tarz : 'tiktok') }))
    .filter((x) => x.konu).slice(0, 5);
}

module.exports = async function oner({ key, tarz, ipucu, gorulen, fetchFn = fetch }) {
  tarz = TARZ_ADI[tarz] ? tarz : '';
  ipucu = temiz(ipucu, 300);
  gorulen = (Array.isArray(gorulen) ? gorulen : []).slice(-30).map((x) => temiz(x, 200)).filter(Boolean);
  if (key) {
    try { return { kaynak: 'yapay-zeka', oneriler: await geminiden({ key, tarz, ipucu, gorulen, fetchFn }) }; }
    catch (e) { console.error('Müzik önerisi:', e.message); }
  }
  return { kaynak: 'hazir', oneriler: hazirdan(tarz, gorulen) };
};
Object.assign(module.exports, { geminiJson, METIN, temiz });
