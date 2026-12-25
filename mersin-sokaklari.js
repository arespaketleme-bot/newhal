// newhal.com/mersin: Mersin Sokakları. Kaynak proje: ANTIGRAVITY/Projeler/Mersin_Sokaklari, sayfalar mersin-sokaklari/ klasöründe.
// Sunucu: dosyaları verir, aynı odadakilerin yerini birbirine iletir. Mevcut siteye takma şekli README'de.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { randomInt } = require('crypto');
const { WebSocketServer } = require('ws');
const EN_COK = 8, EN_COK_ODA = 20, IP_SINIRI = 16, HARF = 'ABCDEFGHJKLMNPRSTUVYZ';
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const ad = (s) => String(s || '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 14) || 'Misafir';
const say = (n, a, b) => (Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : 0);
module.exports = function oyunKur(taban = '') {
  const odalar = new Map(), ipler = new Map(), dosya = new Map(), kok = path.join(__dirname, 'mersin-sokaklari');
  (function tara(k) { for (const d of fs.readdirSync(k, { withFileTypes: true })) { const y = path.join(k, d.name); if (d.isDirectory()) { tara(y); continue; } const ham = fs.readFileSync(y), uz = path.extname(y); dosya.set('/' + path.relative(kok, y).replace(/\\/g, '/'), { ham, tur: TUR[uz] || 'application/octet-stream', gz: uz === '.woff2' ? null : zlib.gzipSync(ham), kalici: k.endsWith('lib') }); } })(kok);
  function sayfa(q, r) {
    if (q.method !== 'GET' && q.method !== 'HEAD') return false; const [yol, sorgu] = q.url.split('?');
    if (taban && yol === taban) { r.writeHead(302, { Location: taban + '/' + (sorgu ? '?' + sorgu : '') }); r.end(); return true; }
    if (!yol.startsWith(taban + '/')) return false; const ic = yol.slice(taban.length), d = dosya.get(ic === '/' ? '/index.html' : ic); if (!d) return false; if (process.env.GELISTIR) { d.ham = fs.readFileSync(path.join(kok, ic === '/' ? 'index.html' : ic)); d.gz = null; }
    const gz = d.gz && /\bgzip\b/.test(q.headers['accept-encoding'] || ''), b = { 'Content-Type': d.tur, 'Cache-Control': d.kalici ? 'public, max-age=604800' : 'no-cache', 'X-Content-Type-Options': 'nosniff', Vary: 'Accept-Encoding' }; if (gz) b['Content-Encoding'] = 'gzip';
    r.writeHead(200, b); r.end(q.method === 'HEAD' ? undefined : gz ? d.gz : d.ham); return true;
  }
  const wss = new WebSocketServer({ noServer: true, maxPayload: 512 });
  const herkese = (o, m) => { const s = JSON.stringify(m); for (const p of o.kisi) if (p.ws.readyState === 1 && p.ws.bufferedAmount < 65536) p.ws.send(s); };
  const liste = (o) => herkese(o, { t: 'liste', o: o.kisi.map((p) => ({ id: p.id, ad: p.ad, para: p.para, tohum: p.tohum })) });
  const yayin = setInterval(() => { for (const o of odalar.values()) if (o.kisi.length > 1 && o.kirli) { o.kirli = false; herkese(o, { t: 'd', o: o.kisi.filter((p) => p.d).map((p) => [p.id, ...p.d]) }); } }, 100); yayin.unref();
  wss.on('connection', (ws, req, ip) => {
    let oda = null, ben = null, n = 0, pen = Date.now(), sonPara = 0; ws.canli = true; ws.on('pong', () => { ws.canli = true; }); ws.on('error', () => {});
    const kati = setTimeout(() => { if (!oda) ws.close(); }, 10000);
    ws.on('close', () => { clearTimeout(kati); const k = ipler.get(ip) - 1; k > 0 ? ipler.set(ip, k) : ipler.delete(ip); if (!oda) return; oda.kisi = oda.kisi.filter((p) => p !== ben); if (oda.kisi.length) liste(oda); else { const o = oda; setTimeout(() => { if (!o.kisi.length) odalar.delete(o.kod); }, 60000).unref(); } });
    ws.on('message', (v) => {
      const s = Date.now(); if (s - pen > 1000) { pen = s; n = 0; } if (++n > 40) return ws.close(); let m; try { m = JSON.parse(v); } catch { return; } if (!m || typeof m !== 'object') return;
      if (!oda) {
        if (m.t !== 'katil') return; let kod = String(m.kod || '').toUpperCase().slice(0, 4), o = odalar.get(kod); const hata = (h) => { ws.send(JSON.stringify({ t: 'hata', h })); ws.close(); };
        if (kod && !o) return hata('Bu oda bulunamadı. Kapanmış olabilir, yeni oda kur.'); if (o && o.kisi.length >= EN_COK) return hata('Bu oda dolu. En fazla 8 kişi girebilir.');
        if (!o) { if (odalar.size >= EN_COK_ODA) return hata('Şu an bütün odalar dolu. Birazdan tekrar dene.'); do kod = Array.from({ length: 4 }, () => HARF[randomInt(HARF.length)]).join(''); while (odalar.has(kod)); odalar.set(kod, o = { kod, kisi: [], no: 0 }); }
        oda = o; ben = { ws, id: ++o.no, ad: ad(m.ad), para: 0, tohum: randomInt(1e6), d: null }; o.kisi.push(ben); ws.send(JSON.stringify({ t: 'hosgeldin', id: ben.id, kod, tohum: ben.tohum })); liste(o);
      } else if (m.t === 'd' && Array.isArray(m.d) && m.d.length === 6 && m.d.every(Number.isFinite)) { const d = m.d; ben.d = [say(d[0], -3000, 3000), say(d[1], 0, 20), say(d[2], -3000, 3000), say(d[3], -10, 10), say(d[4], -20, 40), say(d[5], 0, 15) | 0]; oda.kirli = true; }
      else if (m.t === 'para' && s - sonPara > 4000) { sonPara = s; ben.para += Math.round(say(m.n, 0, 500)); liste(oda); }
    });
  });
  setInterval(() => { for (const w of wss.clients) { if (!w.canli) { w.terminate(); continue; } w.canli = false; w.ping(); } }, 15000).unref();
  function bagla(sunucu) { // aynı sunucuda başka oyun da olabilir: yalnız kendi adresine bakar
    sunucu.on('upgrade', (q, soket, bas) => { if (q.url.split('?')[0] !== taban + '/ws') { if (sunucu.listenerCount('upgrade') === 1) soket.destroy(); return; } let ayni = true; try { if (q.headers.origin) ayni = new URL(q.headers.origin).host === q.headers.host; } catch { ayni = false; } const ip = String(q.headers['x-forwarded-for'] || q.socket.remoteAddress).split(',')[0].trim(); if (!ayni || (ipler.get(ip) || 0) >= IP_SINIRI) return soket.destroy(); wss.handleUpgrade(q, soket, bas, (ws) => { ipler.set(ip, (ipler.get(ip) || 0) + 1); wss.emit('connection', ws, q, ip); }); });
  }
  return { sayfa, bagla, odalar };
};
