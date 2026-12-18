'use strict';
// Kâtibin Google Gemini bağlantısı (ücretsiz katman). Anahtar yönetim panelinden girilir.
// İlki yoğunsa ya da günlük ücretsiz sınırı dolduysa ikincisi denenir; ikisi de ücretsizdir, sınırları ayrıdır
const MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'];
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';

class GeminiError extends Error {
  constructor(status, body) {
    super(`Gemini ${status}: ${String(body).replace(/\s+/g, ' ').slice(0, 300)}`);
    this.status = status;
    this.daily = status === 429 && /PerDay/i.test(body);   // günlük ücretsiz sınır doldu
  }
}

// Anahtar çalışıyor mu? Sorun varsa açıklaması, yoksa '' döner. Soru hakkı harcamaz.
async function testKey(key, fetchFn = fetch) {
  try {
    const r = await fetchFn(BASE + MODELS[0], { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(15000) });
    if (r.ok) return '';
    return r.status === 404 ? 'Bu anahtarla Gemini modeli kullanılamıyor' : 'Anahtar çalışmadı. Google AI Studio sayfasından yeniden kopyalayın';
  } catch { return 'Google\'a ulaşılamadı, biraz sonra tekrar deneyin'; }
}

const declarations = tools => tools.map(t => ({
  name: t.name, description: t.description,
  ...(Object.keys(t.input_schema.properties).length ? { parametersJsonSchema: t.input_schema } : {}),
}));

// katip.js'teki soru-cevap döngüsünün beklediği motor: turn() bir tur konuşur, results() araç sonuçlarını ekler
// bekleme: cevabın başlaması için süre, enFazla: cevap uzunluğu (uzun liste isteyen işler artırır)
function engine({ key, system, messages, tools, fetchFn = fetch, bekleme = 7000, enFazla = 4000 }) {
  const contents = messages.filter(m => m.role !== 'system').map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{
    // Eski kart numaraları silinir: model onları görünce arama yapmadan benzerlerini uyduruyor
    text: m.role === 'assistant' ? m.content.replace(/[ \t]*\[\[[^\]\n]*\]\][ \t]*\n?/g, '').trim() || '(kartlar gösterildi)' : m.content,
  }] }));
  const instruction = [...system.map(s => s.text), ...messages.filter(m => m.role === 'system').map(m => m.content)].join('\n\n');

  let model = 0;
  async function open(useTools, signal, only) {
    const tries = MODELS.length * 2;
    let first;
    for (let attempt = 1; ; attempt++) {
      // Cevap bekleme süresinde başlamazsa diğer modele geçilir; son denemede sonuna kadar beklenir
      const slow = new AbortController();
      const timer = attempt < tries ? setTimeout(() => slow.abort(), bekleme) : null;
      let err;
      try {
        const r = await fetchFn(`${BASE}${MODELS[model]}:streamGenerateContent?alt=sse`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, signal: AbortSignal.any([signal, slow.signal]),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: instruction }] }, contents,
            tools: [{ functionDeclarations: declarations(tools) }],
            toolConfig: { functionCallingConfig: only ? { mode: 'ANY', allowedFunctionNames: [].concat(only) } : { mode: useTools ? 'AUTO' : 'NONE' } },
            generationConfig: { maxOutputTokens: enFazla, thinkingConfig: { thinkingLevel: 'MINIMAL' } },
          }),
        });
        if (r.ok) return r;
        err = new GeminiError(r.status, await r.text().catch(() => ''));
      } catch (e) {
        if (signal.aborted) throw e;
        err = new GeminiError(503, slow.signal.aborted ? 'cevap gecikti' : e.message);
      } finally { clearTimeout(timer); }
      first = first || err;
      if ((err.status !== 429 && err.status < 500) || attempt >= tries) throw first;
      model = (model + 1) % MODELS.length;
      if (attempt >= MODELS.length) await new Promise(done => setTimeout(done, 1000));
    }
  }

  return {
    async turn({ useTools, signal, onText, only }) {
      const limit = AbortSignal.any([signal, AbortSignal.timeout(60000)]);
      const r = await open(useTools, limit, only);
      const parts = [];            // düşünce imzaları da içinde; sonraki turda aynen geri gönderilir
      let finish = '', blocked = false, buf = '';
      const dec = new TextDecoder();
      const line = text => {
        if (!text.startsWith('data:')) return;
        const d = JSON.parse(text.slice(5));
        if (d.error) throw new GeminiError(d.error.code || 500, JSON.stringify(d.error));
        if (d.promptFeedback && d.promptFeedback.blockReason) blocked = true;
        const c = (d.candidates || [])[0];
        if (!c) return;
        if (c.finishReason) finish = c.finishReason;
        for (const p of (c.content && c.content.parts) || []) {
          parts.push(p);
          if (p.text && !p.thought) onText(p.text);
        }
      };
      for await (const chunk of r.body) {
        buf += dec.decode(chunk, { stream: true });
        const lines = buf.split(/\r?\n/);
        buf = lines.pop();
        lines.forEach(line);
      }
      if (buf.trim()) line(buf);
      if (blocked || /^(SAFETY|PROHIBITED_CONTENT|BLOCKLIST|SPII|RECITATION)$/.test(finish)) return { refused: true, calls: [] };
      const calls = useTools ? parts.filter(p => p.functionCall).map(p => ({ id: p.functionCall.id, name: p.functionCall.name, input: p.functionCall.args || {} })) : [];
      if (!calls.length && !parts.some(p => p.text && !p.thought)) throw new GeminiError(500, 'boş cevap ' + finish);
      if (calls.length) contents.push({ role: 'model', parts });
      return { calls };
    },
    // Yalnız verilen aracı çağırtır, yazı göstermez
    async zorla(name, signal) {
      return (await this.turn({ useTools: true, signal, onText() {}, only: name })).calls.find(x => x.name === name);
    },
    results(list) {
      contents.push({ role: 'user', parts: list.map(({ call, output, error }) => ({
        functionResponse: { ...(call.id ? { id: call.id } : {}), name: call.name, response: error ? { hata: error } : { sonuc: output } },
      })) });
    },
  };
}

module.exports = { GeminiError, testKey, engine };
