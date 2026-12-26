// newhal.com/tavaf: Tavaf oyunu. Kaynak proje: ANTIGRAVITY/Projeler/Tavaf_Oyunu, sayfalar tavaf/ klasöründe.
// Dosya sunar; kalıcı olarak yalnız toplam ziyaretçi sayısını tutar (tavaf-sayac.js).
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.mp3': 'audio/mpeg', '.xml': 'application/xml; charset=utf-8', '.png': 'image/png' };
module.exports = function tavafKur(taban = '/tavaf', { db, getIp } = {}) {
  const KAYIT = 'tavaf-sayac.json', sayac = db && require('./tavaf-sayac')({ ipAl: getIp, oku: async () => (await db.getPrivateJson(KAYIT))?.toplam || 0, yaz: n => db.savePrivateJson(KAYIT, { toplam: n }) });
  const dosya = new Map(), kok = path.join(__dirname, 'tavaf');
  (function tara(k) {
    for (const d of fs.readdirSync(k, { withFileTypes: true })) {
      const y = path.join(k, d.name); if (d.isDirectory()) { tara(y); continue; }
      const ham = fs.readFileSync(y);
      dosya.set('/' + path.relative(kok, y).replace(/\\/g, '/'), { ham, gz: zlib.gzipSync(ham), tur: TUR[path.extname(y)] || 'application/octet-stream', kalici: k.endsWith('lib') });
    }
  })(kok);
  return function sayfa(q, r) {
    if (sayac && q.method === 'POST' && q.url.split('?')[0] === taban + '/sayac') {
      sayac(q, q.body).then(c => r.status(c ? 200 : 400).set('Cache-Control', 'no-store').json(c || {})).catch(() => r.status(503).json({})); return true;
    }
    if (q.method !== 'GET' && q.method !== 'HEAD') return false;
    const [yol, sorgu] = q.url.split('?');
    if (yol === taban) { r.writeHead(302, { Location: taban + '/' + (sorgu ? '?' + sorgu : '') }); r.end(); return true; }
    if (!yol.startsWith(taban + '/')) return false;
    const ic = yol.slice(taban.length); if (ic === '/en') { r.writeHead(301, { Location: 'en/' }); r.end(); return true; }
    const d = dosya.get(ic.endsWith('/') ? ic + 'index.html' : ic); if (!d) return false;
    const gz = /\bgzip\b/.test(q.headers['accept-encoding'] || ''), b = { 'Content-Type': d.tur, 'Cache-Control': d.kalici ? 'public, max-age=604800' : 'no-cache', 'X-Content-Type-Options': 'nosniff', Vary: 'Accept-Encoding' };
    if (gz) b['Content-Encoding'] = 'gzip';
    r.writeHead(200, b); r.end(q.method === 'HEAD' ? undefined : gz ? d.gz : d.ham); return true;
  };
};
