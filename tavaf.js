// newhal.com/tavaf: Tavaf oyunu. Kaynak proje: ANTIGRAVITY/Projeler/Tavaf_Oyunu, sayfalar tavaf/ klasöründe.
// Yalnız dosya sunar, veri tutmaz.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.mp3': 'audio/mpeg' };
module.exports = function tavafKur(taban = '/tavaf') {
  const dosya = new Map(), kok = path.join(__dirname, 'tavaf');
  (function tara(k) {
    for (const d of fs.readdirSync(k, { withFileTypes: true })) {
      const y = path.join(k, d.name); if (d.isDirectory()) { tara(y); continue; }
      const ham = fs.readFileSync(y);
      dosya.set('/' + path.relative(kok, y).replace(/\\/g, '/'), { ham, gz: zlib.gzipSync(ham), tur: TUR[path.extname(y)] || 'application/octet-stream', kalici: k.endsWith('lib') });
    }
  })(kok);
  return function sayfa(q, r) {
    if (q.method !== 'GET' && q.method !== 'HEAD') return false;
    const [yol, sorgu] = q.url.split('?');
    if (yol === taban) { r.writeHead(302, { Location: taban + '/' + (sorgu ? '?' + sorgu : '') }); r.end(); return true; }
    if (!yol.startsWith(taban + '/')) return false;
    const ic = yol.slice(taban.length), d = dosya.get(ic === '/' ? '/index.html' : ic); if (!d) return false;
    const gz = /\bgzip\b/.test(q.headers['accept-encoding'] || ''), b = { 'Content-Type': d.tur, 'Cache-Control': d.kalici ? 'public, max-age=604800' : 'no-cache', 'X-Content-Type-Options': 'nosniff', Vary: 'Accept-Encoding' };
    if (gz) b['Content-Encoding'] = 'gzip';
    r.writeHead(200, b); r.end(q.method === 'HEAD' ? undefined : gz ? d.gz : d.ham); return true;
  };
};
