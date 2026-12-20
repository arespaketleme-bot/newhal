// /music sayfasındaki "Canva'da klip hazırla" bölümü: şarkıya 30 saniyelik dikey klip planı çıkarır.
// Canva dışarıdan videoya ses yerleştirmeye izin vermiyor; şarkı, kapak ve plan hazır verilir, kullanıcı Canva'da birleştirir.
const { geminiJson, METIN, temiz } = require('./music-oneri');
const SURELER = ['0-5', '5-10', '10-15', '15-20', '20-25', '25-30'];

function hazirPlan({ baslik, soz }) {
  const satirlar = String(soz || '').split('\n').map((x) => temiz(x, 60)).filter((x) => x && !/^[\[(]/.test(x));
  const gorseller = ['city night lights', 'friends laughing', 'dancing crowd', 'close up face', 'colorful abstract', 'sunset people'];
  return SURELER.map((sure, i) => ({ sure, yazi: satirlar[i] || (i === 0 || i === 5 ? temiz(baslik, 60) : ''), arama: gorseller[i],
    sahne: i === 0 ? 'Kapak görseliyle aç, yazıyı büyük koy.' : i === 5 ? 'Şarkı adıyla bitir.' : 'Hareketli kısa bir video koy.' }));
}

module.exports = async function klipPlani({ key, sarki, fetchFn = fetch }) {
  if (key) {
    const istek = [
      'Bir şarkı için 30 saniyelik dikey klip planı yaz. Kullanıcı klibi Canva\'da hazır videolarla yapacak, yazılımcı ya da kurgucu değil.',
      `Şarkı adı: ${temiz(sarki.baslik, 100)}. Konu: ${temiz(sarki.konu, 300)}.`,
      sarki.soz ? `Sözler:\n${String(sarki.soz).slice(0, 2500)}` : 'Sözler elde yok. Söz uydurma, ekran yazılarını konudan çıkar.',
      'Tam 6 sahne olsun, her biri 5 saniye. İlk sahne izleyeni durdursun, son sahne yorum yazdırsın. Sahneler tek bir hikaye anlatsın.',
      'sahne: ne görüneceği, en fazla 90 harf. yazi: ekrandaki yazı, en fazla 6 kelime. arama: Canva\'da video aramak için 2 ya da 3 İngilizce kelime, hazır video arşivinde bulunabilecek sade bir şey.',
      'Gerçek kişi ve marka adı kullanma. Doğal Türkçe yaz.',
    ].join('\n');
    try {
      const l = await geminiJson({ key, istek, fetchFn, sema: { type: 'ARRAY', items: { type: 'OBJECT', required: ['sahne', 'yazi', 'arama'], properties: { sahne: METIN, yazi: METIN, arama: METIN } } } });
      if (l.length < 6) throw new Error('eksik plan');
      return { kaynak: 'yapay-zeka', sahneler: l.slice(0, 6).map((x, i) => ({ sure: SURELER[i], sahne: temiz(x.sahne, 160), yazi: temiz(x.yazi, 80), arama: temiz(x.arama, 50) })) };
    } catch (e) { console.error('Klip planı:', e.message); }
  }
  return { kaynak: 'hazir', sahneler: hazirPlan(sarki) };
};

// Paylaşım açıklaması ve etiketler. Videoya da yazıldığı için açıklama kısa tutulur.
const TARZ_ETIKET = { tiktok: 'pop', rap: 'türkçerap', arabesk: 'arabesk', dans: 'dans', akustik: 'akustik', komik: 'komik' };
const etiketle = (x) => { const t = String(x || '').toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 24); return t && '#' + t; };
module.exports.aciklama = async function aciklama({ key, sarki, fetchFn = fetch }) {
  if (key) {
    const istek = [
      'Bir şarkı klibinin Instagram hikayesi için açıklama ve etiket yaz. Tek öğe döndür.',
      `Şarkı adı: ${temiz(sarki.baslik, 100)}. Konu: ${temiz(sarki.konu, 300)}. Tarz: ${TARZ_ETIKET[sarki.tarz] || 'pop'}.`,
      'aciklama: izleyeni konuşturan tek cümle, en fazla 45 harf, etiket içermesin.',
      'etiketler: 6 tane, tek kelime ya da bitişik, # işareti olmadan. İlk 3 tanesi konuya en yakın olanlar, her biri en fazla 14 harf.',
      'Gerçek kişi, sanatçı ve marka adı kullanma. Doğal Türkçe yaz.',
    ].join('\n');
    try {
      const [x] = await geminiJson({ key, istek, fetchFn, sema: { type: 'ARRAY', items: { type: 'OBJECT', required: ['aciklama', 'etiketler'], properties: { aciklama: METIN, etiketler: { type: 'ARRAY', items: METIN } } } } });
      const etiketler = [...new Set((x.etiketler || []).map(etiketle).filter(Boolean))].slice(0, 6);
      if (!temiz(x.aciklama, 80) || !etiketler.length) throw new Error('eksik açıklama');
      return { kaynak: 'yapay-zeka', aciklama: temiz(x.aciklama, 80), etiketler };
    } catch (e) { console.error('Klip açıklaması:', e.message); }
  }
  return { kaynak: 'hazir', aciklama: 'Bunu kime gönderirdin?', etiketler: ['yenişarkı', TARZ_ETIKET[sarki.tarz] || 'pop', 'müzik', 'keşfet'].map(etiketle) };
};
