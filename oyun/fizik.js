// Hareket kuralları. Hem sunucu hem tarayıcı aynı dosyayı kullanır, böylece hareket iki yerde de aynı çıkar.
(function (kok, kur) {
  if (typeof module === 'object' && module.exports) module.exports = kur();
  else kok.Fizik = kur();
})(typeof self !== 'undefined' ? self : this, function () {
  const DT = 1 / 30, N = 14, KARO = 2;
  const HIZ = 6.2, YER_IVME = 48, HAVA_IVME = 18, SERSEM_IVME = 9, YERCEKIMI = 24, ZIPLAMA = 8.6;

  // 'x' = kare var. Her harita 14x14.
  const dolu = (f) => Array.from({ length: N * N }, (_, i) => (f(i % N, Math.floor(i / N)) ? 0 : 2));
  const HARITALAR = [
    { ad: 'Kızkalesi', yer: 'Erdemli', karolar: () => dolu((x, z) => x > 0 && x < 13 && z > 0 && z < 13) },
    { ad: 'Mersin Sahili', yer: 'Yenişehir', karolar: () => dolu((x, z) => z > 1 && z < 12) },
    { ad: 'Muz Bahçesi', yer: 'Anamur', karolar: () => dolu((x, z) => Math.hypot(x - 6.5, z - 6.5) < 7.1) },
  ];

  const merkez = (i) => ({ x: ((i % N) - N / 2 + 0.5) * KARO, z: (Math.floor(i / N) - N / 2 + 0.5) * KARO });
  function karoNo(x, z) {
    const a = Math.floor(x / KARO + N / 2), b = Math.floor(z / KARO + N / 2);
    return a < 0 || b < 0 || a >= N || b >= N ? -1 : b * N + a;
  }
  const varMi = (k, x, z) => { const i = karoNo(x, z); return i >= 0 && k[i] < 2; };
  const zemin = (k, x, z) => varMi(k, x, z) || varMi(k, x + 0.3, z) || varMi(k, x - 0.3, z) || varMi(k, x, z + 0.3) || varMi(k, x, z - 0.3);

  // g = { x, z, zip }  yön -1..1
  function adim(p, g, k) {
    let gx = g.x, gz = g.z;
    const b = Math.hypot(gx, gz);
    if (b > 1) { gx /= b; gz /= b; }
    if (b > 0.15 && p.sersem <= 0) p.yon = Math.atan2(gx, gz);
    const h = HIZ * (p.hizli > 0 ? 1.5 : 1);
    const ivme = (p.sersem > 0 ? SERSEM_IVME : p.yer ? YER_IVME : HAVA_IVME) * DT;
    let dx = gx * h - p.vx, dz = gz * h - p.vz;
    const d = Math.hypot(dx, dz);
    if (d > ivme) { dx *= ivme / d; dz *= ivme / d; }
    p.vx += dx; p.vz += dz;
    if (g.zip && p.yer && p.sersem <= 0) { p.vy = ZIPLAMA; p.yer = false; }
    p.vy -= YERCEKIMI * DT;
    const eskiY = p.y;
    p.x += p.vx * DT; p.y += p.vy * DT; p.z += p.vz * DT;
    if (p.vy <= 0 && p.y <= 0 && eskiY >= -0.05 && zemin(k, p.x, p.z)) { p.y = 0; p.vy = 0; p.yer = true; }
    else p.yer = false;
    p.sersem = Math.max(0, p.sersem - DT);
    p.hizli = Math.max(0, p.hizli - DT);
  }
  return { DT, N, KARO, HARITALAR, merkez, karoNo, varMi, zemin, adim };
});
