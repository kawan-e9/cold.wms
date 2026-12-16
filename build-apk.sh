#!/usr/bin/env bash
# Build a signed, installable APK without Gradle:
# aapt2 (resources+assets) -> javac -> d8 (dex) -> zipalign -> apksigner
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
TOOLCHAIN_ROOT="${TOOLCHAIN_ROOT:-$HOME/workspace/.build-kawan}"
TOOLCHAIN="$TOOLCHAIN_ROOT"
export JAVA_HOME="$TOOLCHAIN/jdk"
export PATH="$JAVA_HOME/bin:$PATH"
SDK="$TOOLCHAIN"
BT="$SDK/bt/android-15"
ANDROID_JAR="$SDK/plat/android-35/android.jar"
APP="$ROOT/app/src/main"
BUILD="$ROOT/build"
OUT_DIR="$ROOT/dist"
mkdir -p "$BUILD" "$OUT_DIR"

# Always ship the latest fixed HTML + PWA companions inside the APK
# Pemindai bawaan v4.0 dicabut di v4.1; jangan sampai salinan lama di assets ikut terkemas
rm -f "$APP/assets/scanner.js"
cp "$ROOT/index.html" "$ROOT/style.css" "$ROOT/app.js" "$ROOT/sky.js" "$ROOT/manifest.json" "$ROOT/sw.js" "$ROOT/icon-192.png" "$ROOT/icon-512.png" "$ROOT/favicon.ico" "$ROOT/tailwind-helpers.css" "$APP/assets/"

echo "== generate mipmap launcher dari icon-512.png =="
# Repo tidak menyimpan PNG mipmap (biner); ikon launcher dibuat dari
# icon-512.png sumber yang sama dengan ikon PWA agar tampilan tetap.
python3 - "$ROOT" <<'PYEOF'
import pathlib, sys
from PIL import Image, ImageDraw
root = pathlib.Path(sys.argv[1])
src = Image.open(root / "icon-512.png").convert("RGBA")
for folder, size in [("mipmap-mdpi",48),("mipmap-hdpi",72),
                     ("mipmap-xhdpi",96),("mipmap-xxhdpi",144),
                     ("mipmap-xxxhdpi",192)]:
    out = root / "app/src/main/res" / folder
    out.mkdir(parents=True, exist_ok=True)
    img = src.resize((size, size), Image.LANCZOS)
    img.save(out / "ic_launcher.png")
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size, size), fill=255)
    rnd = img.copy(); rnd.putalpha(mask)
    rnd.save(out / "ic_launcher_round.png")
print("mipmap launcher dibuat")
PYEOF

echo "== aapt2 compile resources =="
rm -rf "$BUILD/compiled" "$BUILD/gen" "$BUILD/classes" "$BUILD/dex"
mkdir -p "$BUILD/compiled" "$BUILD/gen" "$BUILD/classes" "$BUILD/dex"
"$BT/aapt2" compile --dir "$APP/res" -o "$BUILD/compiled/res.zip"

echo "== aapt2 link =="
"$BT/aapt2" link \
  -o "$BUILD/unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$APP/AndroidManifest.xml" \
  -A "$APP/assets" \
  -R "$BUILD/compiled/res.zip" \
  --java "$BUILD/gen" \
  --min-sdk-version 26 \
  --target-sdk-version 34 \
  --version-code 56 \
  --version-name "4.25" \
  --auto-add-overlay

echo "== javac =="
find "$BUILD/gen" "$APP/java" -name '*.java' > "$BUILD/sources.txt"
javac -encoding UTF-8 -source 8 -target 8 \
  -bootclasspath "$ANDROID_JAR" \
  -d "$BUILD/classes" \
  @"$BUILD/sources.txt"

echo "== d8 dex =="
# shellcheck disable=SC2046
"$BT/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$BUILD/dex" \
  $(find "$BUILD/classes" -name '*.class')

echo "== pack dex into apk =="
python3 - "$BUILD/unsigned.apk" "$BUILD/dex/classes.dex" <<'PY'
import sys, zipfile
apk, dex = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(apk, "a", compression=zipfile.ZIP_STORED) as z:
    z.write(dex, "classes.dex")
print("classes.dex added")
PY

echo "== zipalign =="
"$BT/zipalign" -f -p 4 "$BUILD/unsigned.apk" "$BUILD/aligned.apk"
"$BT/zipalign" -c -p 4 "$BUILD/aligned.apk" && echo "zipalign OK"

echo "== signing key =="
# Kunci tanda tangan bisa diarahkan lewat env (mis. kunci tetap Muse
# yang sama dengan aplikasi lain agar revisi berikutnya tinggal ditimpa);
# tanpa env, kunci lokal repo ini yang dipakai/dibuat. Kredensial tidak
# pernah ditulis di repo: hanya path file password yang dirujuk.
KEYSTORE="${KEYSTORE:-$HOME/workspace/github-update/eumseongbusradar/eumseong-bus-release.keystore}"
KEY_ALIAS="${KEY_ALIAS:-eumseongbus}"
KEYPASS_FILE="${KEYPASS_FILE:-$HOME/workspace/github-update/eumseongbusradar/.keystore-password}"
if [ ! -f "$KEYSTORE" ]; then
  if [ ! -f "$KEYPASS_FILE" ]; then
    python3 -c "import secrets,string; print(''.join(secrets.choice(string.ascii_letters+string.digits) for _ in range(24)))" > "$KEYPASS_FILE"
    chmod 600 "$KEYPASS_FILE"
  fi
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$(cat "$KEYPASS_FILE")" \
    -keypass "$(cat "$KEYPASS_FILE")" \
    -dname "CN=Cold WMS, O=Wahyu Rizki, C=ID"
fi

FINAL="$OUT_DIR/Cold-WMS-v4.25.apk"
echo "== apksigner sign =="
"$BT/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$(cat "$KEYPASS_FILE")" \
  --key-pass "pass:$(cat "$KEYPASS_FILE")" \
  --out "$FINAL" \
  "$BUILD/aligned.apk"

echo "== verify =="
"$BT/apksigner" verify --verbose "$FINAL"
"$BT/aapt2" dump badging "$FINAL" | head -20
ls -lh "$FINAL"
echo "APK OK: $FINAL"
