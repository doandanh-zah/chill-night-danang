#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$HOME/Library/Caches/chillnight-gradle}"
signing_dir="${CHILLNIGHT_SIGNING_DIR:-$HOME/.local/share/chill-night-danang/android-signing}"
build_tools="$ANDROID_HOME/build-tools/36.0.0"
if [[ ! -x "$JAVA_HOME/bin/java" || ! -x "$build_tools/apksigner" ]]; then
  echo 'Java 21 and Android SDK Build Tools 36.0.0 are required. Set JAVA_HOME and ANDROID_HOME.' >&2
  exit 1
fi

umask 077
mkdir -p "$signing_dir"
if [[ ! -f "$signing_dir/release.jks" ]]; then
  # A unique persistent release key; never a shared Android debug key.
  if [[ ! -f "$signing_dir/store.pass" ]]; then
    python3 - "$signing_dir/store.pass" <<'PY'
import os, secrets, sys
with os.fdopen(os.open(sys.argv[1], os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as file:
    file.write(secrets.token_urlsafe(48))
PY
  fi
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$signing_dir/release.jks" \
    -storepass:file "$signing_dir/store.pass" -keypass:file "$signing_dir/store.pass" \
    -alias chillnight -keyalg RSA -keysize 3072 -validity 10000 \
    -dname 'CN=Chill Night Danang, OU=Games, O=TheZah, C=VN'
fi
umask 022
node scripts/generate-brand-assets.mjs
android/gradlew -p android assembleRelease lintRelease --no-daemon --console=plain
version=$(sed -n "s/.*versionName '\([^']*\)'.*/\1/p" android/app/build.gradle)
apk="public/android/chill-night-danang-$version.apk"
mkdir -p public/android
"$build_tools/zipalign" -f -p 4 android/app/build/outputs/apk/release/app-release-unsigned.apk android/app/build/outputs/apk/release/app-aligned.apk
"$build_tools/apksigner" sign --ks "$signing_dir/release.jks" --ks-key-alias chillnight \
  --ks-pass "file:$signing_dir/store.pass" \
  --out "$apk" android/app/build/outputs/apk/release/app-aligned.apk
"$build_tools/apksigner" verify --verbose --print-certs "$apk"
node scripts/write-android-release.mjs
echo "Signed APK: $apk"
echo "Keep a private backup of the signing directory: $signing_dir"
