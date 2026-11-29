#!/usr/bin/env bash
# NewHal Paylaş APK derlemesi — Gradle gerekmez, yalnızca Android SDK araçları.
# Kullanım: ANDROID_BUILD_TOOLS=.../build-tools/35.0.1 ANDROID_JAR=.../platforms/android-35/android.jar \
#           KEYSTORE=newhal-paylas.jks KEYSTORE_PASS=... ./build.sh
set -euo pipefail
cd "$(dirname "$0")"
BT="${ANDROID_BUILD_TOOLS:?build-tools klasörü}"
JAR="${ANDROID_JAR:?android.jar yolu}"
KS="${KEYSTORE:?imzalama anahtarı (.jks)}"
OUT=build
rm -rf "$OUT" && mkdir -p "$OUT/res" "$OUT/gen" "$OUT/classes" "$OUT/dex"

echo "1/6 Kaynaklar derleniyor"
"$BT/aapt2" compile --dir res -o "$OUT/res/res.zip"
echo "2/6 Bağlanıyor"
"$BT/aapt2" link -o "$OUT/unsigned.apk" -I "$JAR" --manifest AndroidManifest.xml \
  --java "$OUT/gen" --min-sdk-version 24 --target-sdk-version 35 "$OUT/res/res.zip"
echo "3/6 Java derleniyor"
javac -encoding UTF-8 --release 8 -nowarn -cp "$JAR" -d "$OUT/classes" $(find src "$OUT/gen" -name '*.java') 2>&1 | grep -v "^warning\|^Picked up\|bootstrap\|^1 warning" || true
echo "4/6 Dex'e çevriliyor"
"$BT/d8" --min-api 24 --release --lib "$JAR" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
cp "$OUT/unsigned.apk" "$OUT/with-dex.apk"
(cd "$OUT/dex" && zip -q -j ../with-dex.apk classes.dex)
echo "5/6 Hizalanıyor"
"$BT/zipalign" -f -p 4 "$OUT/with-dex.apk" "$OUT/aligned.apk"
echo "6/6 İmzalanıyor"
"$BT/apksigner" sign --ks "$KS" --ks-pass "env:KEYSTORE_PASS" --out "$OUT/NewHal-Paylas.apk" "$OUT/aligned.apk"
"$BT/apksigner" verify "$OUT/NewHal-Paylas.apk"
ls -la "$OUT/NewHal-Paylas.apk"
