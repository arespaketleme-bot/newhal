// Haftalık giriş kartı: üye siteyi açtığı gün kartı işaretlenir, 7. günde 1.000 Para Puan verilir.
module.exports = function girisKarti(app, { db, requireAuth, today, getEconomyRules }) {
  // Herkese açık: profildeki "nasıl seviye atlarım" tavsiyeleri yöneticinin belirlediği puanları gösterir
  app.get('/api/puan-kurallari', async (req, res) => {
    try { res.set('Cache-Control', 'public, max-age=300').json({ ...(await getEconomyRules()), referral: 100 }); }
    catch { res.status(500).set('Cache-Control', 'no-store').json({ error: 'Puan kuralları alınamadı' }); }
  });
  app.post('/api/giris-karti', requireAuth, async (req, res) => {
    if (req.user.role !== 'user' || !req.user.id) return res.status(403).json({ error: 'Kullanıcı girişi gerekli' });
    const day = today();
    const { data, error } = await db.supabase.rpc('newhal_haftalik_giris', { p_user_id: req.user.id, p_day: day });
    if (error || !data) {
      console.error('Haftalık giriş kartı işlenemedi:', error && error.message);
      return res.status(500).json({ error: 'Haftalık kart açılamadı' });
    }
    res.set('Cache-Control', 'no-store').json({ ...data, tarih: day, hedef: 7, toplamOdul: 1000 });
  });
};
