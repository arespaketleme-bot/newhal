// Online tavaf: aynı alandaki kişilerin yerini birbirine iletir. Hiçbir şey kaydetmez, yazışma yoktur.
//   const online = require('./online')(['/ws']); online.bagla(httpSunucusu);
// Aynısı newhal/tavaf-online.js olarak durur.
let ws; try { ws = require('ws'); } catch {} if (!ws?.WebSocketServer) ws = require('../newhal/node_modules/ws'); // yerelde newhal kopyası yeter
const KISI = 24, ODA = 12, IP = 16, ARA = 200, BOS = 180000;
// d: [bolum, x, y, yon, hiz, el, egilme, diz, kol, savt]
const SINIR = [[0, 2], [-140, 140], [-140, 140], [-10, 10], [0, 6], [0, 1], [0, 2.5], [0, 1], [0, 4], [0, 7]], BASAMAK = [1, 100, 100, 100, 10, 100, 100, 100, 100, 1];
const KOK = ['orospu', 'yarrak', 'yarak', 'siktir', 'sikey', 'sikis', 'amcik', 'pezevenk', 'kahpe', 'gavat', 'ibne', 'fuck', 'bitch', 'nigger', 'whore', 'porno'], TAM = ['am', 'amk', 'aq', 'sik', 'got', 'pic', 'oc', 'sex', 'seks', 'shit', 'dick', 'cock', 'allah', 'god', 'seytan', 'satan'];
function adTemizle(s) {
  const a = String(s ?? '').normalize('NFC').replace(/[^\p{L}\p{M} ]/gu, '').replace(/\p{M}{2,}/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14).trim();
  const d = a.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i'), bitisik = d.replace(/ /g, '');
  return KOK.some(k => bitisik.includes(k)) || TAM.includes(bitisik) || d.split(' ').some(k => TAM.includes(k)) ? '' : a;
}
module.exports = function onlineKur(yollar, uygun = () => true) {
  const wss = new ws.WebSocketServer({ noServer: true, maxPayload: 512 }), odalar = new Set(), ipler = new Map(); let no = 0;
  const yolla = (k, m) => { if (k.ws.readyState === 1 && k.ws.bufferedAmount < 32768) k.ws.send(m); }, herkese = (o, m, haric) => { const s = JSON.stringify(m); for (const k of o.kisi.values()) if (k !== haric) yolla(k, s); };
  wss.on('connection', (w, ip) => {
    let ben = null, oda = null, pen = 0, n = 0; w.canli = true; w.son = Date.now(); w.on('pong', () => { w.canli = true; }); w.on('error', () => {});
    w.on('message', (v, ikili) => {
      const s = Date.now(); if (s - pen > 1000) { pen = s; n = 0; } if (ikili || ++n > 25) return w.close(); let m; try { m = JSON.parse(v); } catch { return; } if (!m || typeof m !== 'object') return; w.son = s;
      if (m.t === 'gir' && !oda) {
        for (const o of odalar) if (o.kisi.size < KISI) { oda = o; break; }
        if (!oda) { if (odalar.size >= ODA) { w.send('{"t":"dolu"}'); return w.close(); } odalar.add(oda = { kisi: new Map() }); }
        ben = { ws: w, id: no = no % 9999 + 1, ad: adTemizle(m.ad), kad: m.kad ? 1 : 0, d: null, yeni: false };
        const bilgi = k => [k.id, k.ad, k.kad]; w.send(JSON.stringify({ t: 'tamam', id: ben.id, k: [...oda.kisi.values()].map(bilgi), d: [...oda.kisi.values()].filter(k => k.d).map(k => [k.id, ...k.d]) }));
        oda.kisi.set(ben.id, ben); herkese(oda, { t: 'geldi', k: bilgi(ben) }, ben);
      } else if (m.t === 'd' && ben && Array.isArray(m.d) && m.d.length === SINIR.length && m.d.every(Number.isFinite)) {
        const d = m.d.map((x, i) => Math.round(Math.max(SINIR[i][0], Math.min(SINIR[i][1], x)) * BASAMAK[i]) / BASAMAK[i]); if (!ben.d || d.some((x, i) => x !== ben.d[i])) { ben.d = d; ben.yeni = true; }
      }
    });
    w.on('close', () => { const k = ipler.get(ip) - 1; if (k > 0) ipler.set(ip, k); else ipler.delete(ip); if (!ben) return; oda.kisi.delete(ben.id); if (oda.kisi.size) herkese(oda, { t: 'gitti', id: ben.id }); else odalar.delete(oda); });
  });
  setInterval(() => { for (const o of odalar) { const y = [...o.kisi.values()].filter(k => k.yeni); if (!y.length) continue; if (o.kisi.size > 1) herkese(o, { t: 'd', d: y.map(k => [k.id, ...k.d]) }); for (const k of y) k.yeni = false; } }, ARA).unref();
  setInterval(() => { const s = Date.now(); for (const w of wss.clients) { if (!w.canli || s - w.son > BOS) { w.terminate(); continue; } w.canli = false; w.ping(); } }, 20000).unref();
  const bizim = q => yollar.includes(q.url.split('?')[0]) && uygun(q);
  return { bizim, adTemizle, bagla(sunucu) {
    sunucu.on('upgrade', (q, soket, bas) => {
      if (!bizim(q)) return; let ayni = false; try { ayni = new URL(q.headers.origin).host === q.headers.host; } catch {} const ip = String(q.headers['x-forwarded-for'] || q.socket.remoteAddress).split(',')[0].trim();
      if (!ayni || (ipler.get(ip) || 0) >= IP) return soket.destroy();
      wss.handleUpgrade(q, soket, bas, w => { ipler.set(ip, (ipler.get(ip) || 0) + 1); wss.emit('connection', w, ip); });
    });
  } };
};
