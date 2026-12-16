// Kâtibin kulağı ve sesi: tarayıcının kendi konuşma tanıma ve seslendirme özelliklerini kullanır.
// Ses NewHal'e gönderilmez; yazıya çevirmeyi telefonun/tarayıcının kendi hizmeti (Google, Apple) yapar.
window.KatipSes = (function () {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  let rec = null;
  let queue = 0;          // okunmayı bekleyen cümle sayısı
  let onQuiet = null;     // hepsi okununca bir kez çağrılır
  let round = 0;          // susturulunca eski cümlelerin olayları yok sayılır
  let watchdog = null;
  const held = new Set(); // Chrome, okunan cümleyi bellekten silip bitiş olayını kaçırmasın

  function turkishVoice() {
    const tr = ((synth && synth.getVoices()) || []).filter(v => /^tr([-_]|$)/i.test(v.lang));
    return tr.find(v => /natural|google|premium|enhanced|online/i.test(v.name)) || tr[0] || null;
  }
  if (synth) synth.getVoices(); // ses listesi arkada yüklenmeye başlasın

  // Ses listesi yüklendi ve içinde Türkçe yoksa okumayız: yabancı ses Türkçeyi anlaşılmaz okur
  const canSpeak = () => !!synth && (!synth.getVoices().length || !!turkishVoice());

  function settle() {
    if (queue > 0) return;
    clearTimeout(watchdog);
    const done = onQuiet; onQuiet = null;
    if (done) done();
  }

  // Okunmayacak şeyler: kart işaretleri, bağlantılar, süsleme işaretleri, emojiler
  function clean(text) {
    return String(text).replace(/\[\[[^\]]*\]?\]?/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/[*_#`>•]/g, ' ')
      .replace(/[\p{Extended_Pictographic}️‍]/gu, '').replace(/\s+/g, ' ').trim();
  }

  return {
    canListen: !!Rec,
    canSpeak,
    clean,

    // iPhone sesi yalnız dokunuş anında açar: sessiz bir cümleyle hazırlanır
    unlock() {
      if (!synth) return;
      try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'tr-TR'; synth.speak(u); } catch {}
    },

    speak(text) {
      text = clean(text);
      if (!text || !canSpeak()) return;
      const mine = round;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'tr-TR'; u.rate = 1.05;
      const v = turkishVoice(); if (v) u.voice = v;
      held.add(u);
      let ended = false;
      const end = () => {
        held.delete(u);
        if (ended || mine !== round) return;
        ended = true; queue--; settle();
      };
      u.onend = end; u.onerror = end;
      queue++;
      synth.speak(u);
    },

    // Okuma bitince haber verir. Bitiş olayı hiç gelmezse (bazı telefonlar) takılıp kalmaz
    whenQuiet(fn) {
      onQuiet = fn;
      if (queue <= 0) return settle();
      const mine = round;
      let idle = 0;
      const check = () => {
        if (mine !== round) return;
        idle = synth.speaking || synth.pending ? 0 : idle + 1;
        if (idle >= 3) { queue = 0; return settle(); }
        watchdog = setTimeout(check, 500);
      };
      watchdog = setTimeout(check, 1500);
    },

    hush() {
      round++; queue = 0; onQuiet = null;
      clearTimeout(watchdog); held.clear();
      if (synth) synth.cancel();
    },

    // Bir cümle dinler. cb.text(yazı): söylenen anlık görünür. cb.done(yazı): konuşma bitti. cb.fail(sebep)
    listen(cb) {
      this.deafen();
      const r = new Rec();
      rec = r;
      r.lang = 'tr-TR'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
      let heard = '', failed = '';
      r.onresult = e => {
        if (rec !== r) return;
        heard = [...e.results].map(x => x[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
        cb.text(heard);
      };
      r.onerror = e => { failed = e.error || 'hata'; };
      r.onend = () => {
        if (rec !== r) return;
        rec = null;
        if (heard) cb.done(heard);
        else if (failed && failed !== 'no-speech' && failed !== 'aborted') cb.fail(failed);
        else cb.done('');
      };
      try { r.start(); } catch (err) { rec = null; cb.fail(err.name || 'hata'); }
    },
    finish() { if (rec) try { rec.stop(); } catch {} },
    deafen() { const r = rec; rec = null; if (r) try { r.abort(); } catch {} },
  };
})();
