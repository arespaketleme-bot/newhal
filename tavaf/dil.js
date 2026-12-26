// Ekran yazılarının İngilizcesi. Anahtar, koddaki Türkçe yazıdır; C() yalnız /en/ sayfasında çevirir.
export const EN = document.documentElement.lang === 'en';
const S = {
  // Ayetler: Latin okunuş, anlam, kaynak
  'Rabbena tekabbel minna inneke entes-semiul-alim': 'Rabbana taqabbal minna innaka antas-Sami\'ul-\'Alim',
  'Rabbimiz! Bizden kabul buyur. Şüphesiz sen işitensin, bilensin.': 'Our Lord, accept this from us. You are the All-Hearing, the All-Knowing.',
  'Bakara 127, Kabe yapılırken edilen dua': 'Al-Baqarah 127, the prayer said while the Kaaba was being built',
  'Rabbena zalemna enfüsena ve in lem tağfir lena ve terhamna lenekunenne minel-hasirin': 'Rabbana zalamna anfusana wa in lam taghfir lana wa tarhamna lanakunanna minal-khasirin',
  'Rabbimiz! Kendimize zulmettik. Bizi bağışlamaz ve bize acımazsan kaybedenlerden oluruz.': 'Our Lord, we have wronged ourselves. If You do not forgive us and have mercy on us, we will be among the losers.',
  'Araf 23': 'Al-A\'raf 23',
  'Rabbena la tüziğ kulubena bade iz hedeytena veheb lena min ledünke rahmeh, inneke entel-vehhab': 'Rabbana la tuzigh qulubana ba\'da idh hadaytana wa hab lana min ladunka rahmah, innaka antal-Wahhab',
  'Rabbimiz! Bizi doğru yola ilettikten sonra kalplerimizi kaydırma, bize katından rahmet ver. Şüphesiz sen çok bağışta bulunansın.': 'Our Lord, do not let our hearts stray after You have guided us, and grant us mercy from Yourself. You are the Ever-Giving.',
  'Al-i İmran 8': 'Al Imran 8',
  'Rabbic-alni mukimes-salati ve min zürriyyeti, rabbena ve tekabbel dua': 'Rabbij\'alni muqimas-salati wa min dhurriyyati, Rabbana wa taqabbal du\'a',
  'Rabbim! Beni ve soyumdan gelenleri namazı kılanlardan eyle. Duamı kabul et.': 'My Lord, make me and my descendants people who keep up the prayer. Our Lord, accept my prayer.',
  'İbrahim 40': 'Ibrahim 40',
  'Rabbenağfir li ve li-valideyye ve lil-müminine yevme yekumül-hisab': 'Rabbanaghfir li wa li-walidayya wa lil-mu\'minina yawma yaqumul-hisab',
  'Rabbimiz! Hesap günü beni, anamı, babamı ve müminleri bağışla.': 'Our Lord, forgive me, my parents and the believers on the Day of Reckoning.',
  'İbrahim 41': 'Ibrahim 41',
  'Rabbena heb lena min ezvacina ve zürriyyatina kurrete ayünin vecalna lil-müttekine imama': 'Rabbana hab lana min azwajina wa dhurriyyatina qurrata a\'yunin waj\'alna lil-muttaqina imama',
  'Rabbimiz! Bize gözümüzün nuru eşler ve çocuklar ver. Bizi takva sahiplerine önder eyle.': 'Our Lord, grant us spouses and children who are the joy of our eyes, and make us an example for the God-conscious.',
  'Furkan 74': 'Al-Furqan 74',
  'Rabbi zidni ilma': 'Rabbi zidni \'ilma', 'Rabbim! İlmimi artır.': 'My Lord, increase me in knowledge.', 'Taha 114': 'Ta-Ha 114',
  'Rabbena atina fid-dünya haseneten ve fil-ahireti haseneten ve kına azaben-nar': 'Rabbana atina fid-dunya hasanatan wa fil-akhirati hasanatan wa qina \'adhaban-nar',
  'Rabbimiz! Bize dünyada da iyilik ver, ahirette de iyilik ver. Bizi ateş azabından koru.': 'Our Lord, give us good in this world and good in the Hereafter, and protect us from the punishment of the Fire.',
  'Bakara 201, Rüknü Yemani ile Hacerülesved arasında okunur': 'Al-Baqarah 201, recited between the Yemeni Corner and the Black Stone',
  'İnnes-safa vel-mervete min şeairillah': 'Innas-Safa wal-Marwata min sha\'a\'irillah',
  'Şüphesiz Safa ile Merve, Allah\'ın nişanelerindendir.': 'Safa and Marwa are among the symbols of Allah.', 'Bakara 158': 'Al-Baqarah 158',
  'La ilahe illallahü vahdehu la şerike leh, lehül-mülkü ve lehül-hamdü ve hüve ala külli şeyin kadir': 'La ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamdu wa huwa \'ala kulli shay\'in qadir',
  'Allah\'tan başka ilah yoktur, tektir, ortağı yoktur. Mülk onundur, hamd onadır, her şeye gücü yeter.': 'There is no god but Allah, alone, without partner. His is the dominion, His is the praise, and He has power over all things.',
  'Safa ve Merve tepelerinde okunur': 'Recited on the hills of Safa and Marwa',
  'Rabbiğfir verham, inneke entel-eazzül-ekrem': 'Rabbighfir warham, innaka antal-a\'azzul-akram',
  'Rabbim! Bağışla ve merhamet et. Sen en güçlü ve en cömert olansın.': 'My Lord, forgive and have mercy. You are the Most Mighty, the Most Generous.',
  'Yeşil ışıklar arasında okunur': 'Recited between the green lights',
  'Lebbeyk Allahümme lebbeyk, lebbeyke la şerike leke lebbeyk, innel-hamde ven-nimete leke vel-mülk, la şerike lek': 'Labbayk Allahumma labbayk, labbayka la sharika laka labbayk, innal-hamda wan-ni\'mata laka wal-mulk, la sharika lak',
  'Buyur Allah\'ım, buyur! Buyur, senin hiçbir ortağın yoktur, buyur! Hamd de nimet de mülk de senindir. Senin ortağın yoktur.': 'Here I am, O Allah, here I am. Here I am, You have no partner, here I am. All praise, blessing and dominion are Yours. You have no partner.',
  'Telbiye, ihrama girince okunur': 'The Talbiyah, recited once in ihram',
  // Yerler
  'Safa': 'Safa', 'Merve': 'Marwa', 'Yeşil ışıklar': 'Green lights', 'Taş toplama': 'Collecting stones', 'Küçük Cemre': 'Small Jamrah', 'Orta Cemre': 'Middle Jamrah', 'Büyük Cemre': 'Large Jamrah', 'Küçük': 'Small', 'Orta': 'Middle', 'Büyük': 'Large',
  'Sa\'y bu tepede başlar. Hz. Hacer, oğlu İsmail\'e su ararken iki tepe arasında yedi kez gidip geldi.': 'Sa\'i begins on this hill. Hajar went between the two hills seven times, looking for water for her son Ismail.',
  'Hz. Hacer\'in koştuğu yer. Erkekler burada hızlanır, kadınlar normal yürür.': 'Where Hajar ran. Men speed up here, women walk at their normal pace.',
  'Yedinci şavt burada biter. İki tepe arası gerçekte 400 metreye yakındır, oyunda yarıya indirildi.': 'The seventh round ends here. The hills are really almost 400 metres apart, halved in this game.',
  'Hacılar taşları çoğunlukla Müzdelife\'de toplar. Taşlar nohut büyüklüğünde olur.': 'Pilgrims usually collect the stones at Muzdalifah. Each is about the size of a chickpea.',
  'Bayramın ikinci günü ilk burası taşlanır. Yedi taş tek tek atılır, sonra kıbleye dönüp dua edilir.': 'From the second day of Eid, this one comes first. Seven stones are thrown one by one, then you face the qibla and pray.',
  'Taşlama, Hz. İbrahim\'in kendisini vazgeçirmek isteyen şeytanı taşlamasını hatırlatır.': 'The stoning recalls how Ibrahim threw stones at the devil who tried to turn him away.',
  'Akabe Cemresi de denir. Bayramın ilk günü yalnız burası taşlanır. Buradan sonra durup dua edilmez.': 'Also called Jamrat al-Aqabah. On the first day of Eid only this one is stoned. You do not stop to pray after it.',
  'Hacerülesved': 'Black Stone', 'Siyah taş, gümüş çerçeve içindedir. Her şavt bu köşenin hizasında başlar ve biter.': 'Al-Hajar al-Aswad, set in a silver frame. Every round starts and ends in line with this corner.',
  'Mültezem': 'Multazam', 'Hacerülesved ile kapı arasındaki duvar. Burada dua edilir.': 'The wall between the Black Stone and the door. A place for prayer.',
  'Kabe kapısı': 'Door of the Kaaba', 'Altın kaplama kapı yerden 2 metreden fazla yüksektedir.': 'The gold-plated door is more than 2 metres above the ground.',
  'Makam-ı İbrahim': 'Maqam Ibrahim', 'Hz. İbrahim\'in Kabe\'yi yaparken üstünde durduğu taş bu mahfazanın içindedir.': 'This case holds the stone Ibrahim stood on while building the Kaaba.',
  'Hatim': 'Hatim (Hijr Ismail)', 'Kabe\'nin içinden sayılır. Bu yüzden tavaf duvarın dışından yapılır.': 'It counts as part of the Kaaba. That is why you walk around the outside of this wall.',
  'Altınoluk': 'Golden Spout', 'Damdaki yağmur suyunu Hatim\'e akıtan altın oluk. Yukarı bak.': 'It carries rainwater from the roof into the Hatim. Look up.',
  'Rüknü Yemani': 'Yemeni Corner', 'Yemen yönüne bakan köşe. Buradan sonra Rabbena duası okunur.': 'The corner facing Yemen. From here on, the Rabbana prayer is recited.',
  // Görevler
  'Başlangıç çizgisine yürü': 'Walk to the starting line', 'Yeşil çizgi Hacerülesved hizasını gösterir.': 'The green line is level with the Black Stone.',
  'Tavaf namazı kıl': 'Pray the tawaf prayer', 'Makam-ı İbrahim\'in arkasındaki yeşil halkaya git.': 'Go to the green ring behind Maqam Ibrahim.',
  'Zemzem iç': 'Drink Zamzam', 'Dış taraftaki zemzem bidonlarının önüne git.': 'Go to the Zamzam containers on the outer side.',
  'Safa\'ya geç': 'Go to Safa', 'Yeşil halkaya yürü. Sa\'y alanının girişi orada.': 'Walk to the green ring. The sa\'i area starts there.',
  'Taş topla': 'Collect stones', 'Üç yığından toplam 27 taş al. 21\'i gerekli, 6\'sı yedek.': 'Take 27 stones from three piles. You need 21, 6 are spare.',
  'Şimdi kıbleye dönüp dua edilir.': 'Now face the qibla and pray.', 'Safa tepesindesin': 'You are on Safa', 'Kabe\'ye dön, niyet et ve sa\'ya başla.': 'Face the Kaaba, make your intention and begin sa\'i.',
  'Saçını kısalt': 'Trim your hair', 'Sa\'y bitti. Saç kısaltılınca ihramdan çıkılır.': 'Sa\'i is done. Trimming the hair ends the state of ihram.',
  'Serbest gezi': 'Free walk', 'Harem-i Şerif\'te dilediğin gibi dolaş.': 'Explore the Sacred Mosque as you like.',
  'Tavaf namazı': 'Tawaf prayer', 'İki rekat kılınıyor.': 'Praying two rak\'ahs.', 'Zemzem': 'Zamzam', 'Kabe\'ye dönüp dua ederek içilir.': 'Drunk facing the Kaaba, with a prayer.',
  'Taşlama bitti': 'Stoning is done', 'Büyük Cemre\'den sonra durulmaz, yola devam edilir.': 'You do not stop after the Large Jamrah, you walk on.',
  'Duvara dön ve taşı at. Yukarı ya da aşağı bakınca atış mesafesi değişir.': 'Face the wall and throw. Looking up or down changes the distance.',
  'Yeşil ışıklar arası. Kadınlar normal yürür.': 'Between the green lights. Women walk normally.', 'Yeşil ışıklar arası, hızlan. Çubuğu sonuna kadar it.': 'Between the green lights, speed up. Push the stick all the way.', 'Yeşil ışıklar arası, hızlan. Shift tuşuna bas.': 'Between the green lights, speed up. Hold Shift.',
  'Yolun sağından git, dilediğin duayı et.': 'Keep to the right and pray as you wish.', 'Ters yöne gidiyorsun': 'You are going the wrong way', 'Kabe hep solunda kalmalı.': 'Keep the Kaaba on your left.',
  'Bu şavt sayılmayacak': 'This round will not count', 'Hatim duvarının dışından yürü.': 'Walk outside the Hatim wall.', 'Kabe solunda kalsın, Hatim\'in dışından dön.': 'Keep the Kaaba on your left and go around the Hatim.',
  'İlk üç şavtta erkekler sa\'y yapacaksa çalımlı yürür. Çubuğu sonuna kadar it.': 'If sa\'i follows, men walk briskly in the first three rounds. Push the stick all the way.', 'İlk üç şavtta erkekler sa\'y yapacaksa çalımlı yürür. Shift ile dene.': 'If sa\'i follows, men walk briskly in the first three rounds. Try it with Shift.',
  // Düğmeler
  'Sa\'y alanına gir': 'Enter the sa\'i area', 'Niyet et ve başla': 'Intend and begin', 'Taş at': 'Throw a stone', 'Kıbleye dönüp dua et': 'Face the qibla and pray', 'Kabe\'ye dönüp dua et': 'Face the Kaaba and pray', 'Hacerülesved\'i selamla': 'Greet the Black Stone', 'İki rekat namaz kıl': 'Pray two rak\'ahs',
  'Akıştan çık': 'Leave the flow', 'Akışa katıl': 'Join the flow', 'Fon açık': 'Music on', 'Fon kapalı': 'Music off', 'Ses açık': 'Sound on', 'Ses kapalı': 'Sound off', 'Kapat': 'Close', 'Ayarlar': 'Settings', 'Dışarıdan bak': 'Outside view', 'Kendi gözünden': 'Your own eyes', 'Sabah': 'Morning', 'Öğle': 'Noon', 'Akşam': 'Evening', 'Gece': 'Night', 'Başla': 'Start',
  // Duyurular
  'Bismillahi Allahü ekber': 'Bismillahi Allahu akbar', 'Allahü ekber': 'Allahu akbar', 'Saçın kısaltıldı': 'Your hair is trimmed', 'Üç cemre de taşlandı': 'All three jamarat are done', 'Taş havuza düşmedi, bu atış sayılmadı': 'The stone missed the basin, this throw did not count', 'Yanındaki hacı sana 7 taş verdi': 'The pilgrim next to you gave you 7 stones', 'Yedi şavt tamamlandı': 'Seven rounds completed', 'Hatim Kabe\'den sayılır. Bu şavt yeniden yapılacak.': 'The Hatim is part of the Kaaba. This round must be repeated.', 'Namaz tamamlandı': 'Prayer completed', 'Önce sıradaki adımı tamamla': 'Finish the current step first',
  'Lütfen yaklaşmayın, tavafa devam edin': 'Please keep back and continue your tawaf', 'Bu çizgiden içeri geçilmiyor': 'You cannot go past this line', 'Lütfen geride durun': 'Please stay back',
  // Bitiş
  'Taşlama tamamlandı': 'Stoning completed', 'Sa\'yın tamamlandı': 'Your sa\'i is complete', 'Tavafın tamamlandı': 'Your tawaf is complete', 'Allah kabul etsin.': 'May Allah accept it.', 'Allah kabul etsin. Umrenin son adımı da bitti. Şeytan taşlama yalnız hacda yapılır.': 'May Allah accept it. That was the last step of umrah. The stoning is done only in hajj.', 'Allah kabul etsin. Sırada Safa ile Merve var.': 'May Allah accept it. Safa and Marwa come next.',
  'Mina\'ya geç': 'Go to Mina', 'Sa\'ya geç': 'Go to sa\'i', 'Harem\'de gez': 'Explore the mosque', 'Gezmeye devam et': 'Keep exploring', 'Atılan taş': 'Stones thrown', 'Tepede dua': 'Prayers on the hills', 'Selamlama': 'Greetings', 'taş': 'stones', 'Misafir': 'Guest', 'Selamün aleyküm': 'Assalamu alaykum', 'Aleyküm selam': 'Wa alaykum assalam', 'Allah kabul etsin': 'May Allah accept it', 'Amin': 'Ameen', 'Beni takip et': 'Follow me', 'Beni bekle': 'Wait for me', 'Biraz bekle': 'Wait a moment', 'Kopyalandı': 'Copied', 'Kopyalanamadı': 'Could not copy', 'Bağlantıyı kopyala': 'Copy the link', 'Arkadaşın seni birlikte tavafa çağırdı. Adını yaz, onun yanında başla.': 'Your friend invited you to do tawaf together. Type your name and start next to them.', 'Gir': 'Enter', 'Bağlanıyor': 'Connecting', 'Yeniden bağlandın': 'You are connected again', 'Bağlantı koptu, yeniden bağlanılıyor': 'Connection lost, reconnecting', 'Şu an yer kalmadı. Birazdan tekrar dene.': 'There is no room right now. Try again shortly.', 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.': 'Could not connect. Check your internet and try again.', '/ 7 şavt': '/ 7 rounds' };
const KALIP = [
  [/^(.+) yanına geldi$/, m => `${m[1]} is here with you`], [/^(.+) yanında$/, m => `You are next to ${m[1]}`], [/^(.+: .+)$/, m => /^(Küçük|Orta|Büyük) Cemre|^\d\. şavt/.test(m[1]) ? undefined : m[1]],
  [/^(.+) katıldı$/, m => `${m[1]} joined`],
  [/^(.+ Cemre) tamamlandı$/, m => `${C(m[1])} completed`], [/^(.+ Cemre): (\d) \/ 7$/, m => `${C(m[1])}: ${m[2]} / 7`], [/^(.+ Cemre)'ye yürü\.$/, m => `Walk to the ${C(m[1])}.`],
  [/^(\d+) taşın var$/, m => `You have ${m[1]} stones`], [/^(\d)\. şavt tamamlandı$/, m => `Round ${m[1]} completed`], [/^(\d)\. şavta yeniden başlıyorsun$/, m => `Starting round ${m[1]} again`], [/^(\d)\. şavt$/, m => `Round ${m[1]}`], [/^(\d)\. şavt: (Safa|Merve)'y[ae] yürü$/, m => `Round ${m[1]}: walk to ${C(m[2])}`],
  [/^(\d+) dk (\d+) sn$/, m => `${m[1]} min ${m[2]} s`], [/^(\d+) metre$/, m => `${m[1]} metres`], [/^(\d+) adet$/, m => m[1]], [/^(\d+) kez$/, m => m[1] === '1' ? 'once' : `${m[1]} times`]];
export function C(s) {
  if (!EN || !s) return s; const k = s.trim(); let e = S[k];
  if (e === undefined) for (const [r, f] of KALIP) { const m = k.match(r); if (m && (e = f(m)) !== undefined) break; }
  if (e === undefined) { (window.__eksik ||= new Set()).add(k); return s; } return s.startsWith(' ') ? ' ' + e : e;
}
export const ANAHTARLAR = S;
