# NewHal Paylaş (Android)

Telefonda **Paylaş → "NewHal'e ilan gönder"** ile Facebook'tan ya da galeriden fotoğraf, yazı ve
gönderi linklerini NewHal yönetim paneline **onay bekleyen ilan** olarak gönderen küçük uygulama.

- İndirme: `https://newhal.com/indir/NewHal-Paylas.apk` (yönetim paneli → İlan Ajanı → "Telefondan gönder")
- Kimlik: İlan Ajanı'ndaki "Ücretsiz yol" şifresi (`nh_...`), uygulamaya bir kez girilir.
- Fotoğraflar telefonda küçültülür (uzun kenar 1600 px) ve doğrudan NewHal deposuna yüklenir.
- Yalnızca link paylaşılırsa sunucu fotoğrafları ve yazıyı Apify ile linkten okur.
- Sunucu tarafı: `server.js` → `/api/collector/upload-url`, `/api/collector/ad`.

## Derleme (Gradle gerekmez)

Android SDK'dan yalnızca `build-tools` (35+) ve `platforms/android-35` gerekir. JDK 17+.

```bash
ANDROID_BUILD_TOOLS=~/Android/Sdk/build-tools/35.0.1 \
ANDROID_JAR=~/Android/Sdk/platforms/android-35/android.jar \
KEYSTORE=/guvenli/yer/newhal-paylas.jks KEYSTORE_PASS='…' \
./build.sh
cp build/NewHal-Paylas.apk ../public/indir/
```

Güncelleme yaparken `AndroidManifest.xml`'deki `versionCode`'u bir artırın.

**İmzalama anahtarı (`newhal-paylas.jks`) depoda yoktur** ve olmamalıdır (depo herkese açık).
Android, güncellemeleri yalnızca aynı anahtarla imzalanmışsa kabul eder; anahtarı kaybederseniz
kullanıcıların uygulamayı silip yeniden kurması gerekir.
