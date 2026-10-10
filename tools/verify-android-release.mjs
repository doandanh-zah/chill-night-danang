import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { Voice } from '../src/voice.js';

const release = JSON.parse(await readFile('public/android/release.json', 'utf8'));
const apkPath = `public/android/${release.file}`;
const apk = await readFile(apkPath);
assert.equal(apk.readUInt32LE(0), 0x04034b50);
assert.equal(apk.length, release.bytes);
assert.equal(createHash('sha256').update(apk).digest('hex'), release.sha256);
assert.equal(release.gameUrl, 'https://chillnight.thezah.space/');
for (const size of [16, 32, 48, 180, 192, 512]) {
  const info = await sharp(`public/brand/icon-${size}.png`).metadata();
  assert.equal(info.width, size); assert.equal(info.height, size);
}
const capture = JSON.parse(await readFile('design/brand/capture.json', 'utf8'));
assert.equal(capture.icon.source, 'QuestProps.buildLantern()');
assert.equal(capture.share.seed, 48271);
assert.deepEqual(capture.errors, []);
const cover = await sharp('public/brand/share-gameplay-v2.jpg').metadata();
assert.equal(cover.width, 1200); assert.equal(cover.height, 630);
const ico = await readFile('public/favicon.ico');
assert.equal(ico.readUInt16LE(2), 1); assert.equal(ico.readUInt16LE(4), 3);
const manifest = JSON.parse(await readFile('public/site.webmanifest', 'utf8'));
assert(manifest.icons.some(icon => icon.purpose === 'maskable'));
for (const icon of manifest.icons) await readFile(`public${icon.src.split("?")[0]}`);
for (const file of ['index.html', 'public/android/index.html']) {
  const html = await readFile(file, 'utf8');
  assert(html.includes('https://chillnight.thezah.space/brand/share-gameplay-v2.jpg'));
  assert(html.includes('summary_large_image'));
  assert(!html.includes('data:,'));
}

const track = { enabled: true };
const voice = new Voice({}, null, 'local');
voice.stream = { getAudioTracks: () => [track] };
voice.setForeground(false); assert.equal(track.enabled, false);
voice.setMuted(false); assert.equal(track.enabled, false, 'Background stays silent when mute preference changes');
voice.setForeground(true); assert.equal(track.enabled, true);
voice.setMuted(true); voice.setForeground(false); voice.setForeground(true);
assert.equal(track.enabled, false, 'Explicit mute survives app resume');
voice.setMuted(false); assert.equal(track.enabled, true);

const javaHome = process.env.JAVA_HOME || '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home';
const sdk = process.env.ANDROID_HOME || '/opt/homebrew/share/android-commandlinetools';
await mkdir('raw/verification/android-origin', { recursive: true });
const testSource = `package space.thezah.chillnight;
public class OriginCheck {
  public static void main(String[] args) {
    for (String url : new String[]{"https://chillnight.thezah.space/", "https://chillnight.thezah.space:443/android/", "https://CHILLNIGHT.THEZAH.SPACE/?room=AB123"})
      if (!OriginPolicy.isGame(url)) throw new AssertionError(url);
    for (String url : new String[]{null, "", "http://chillnight.thezah.space/", "https://chillnight.thezah.space.evil.test/", "https://evil.test@chillnight.thezah.space/", "https://chillnight.thezah.space:444/", "javascript:alert(1)", "file:///sdcard/game.html", "https://chillnight.thezah.space\\\\@evil.test/", "intent://test"})
      if (OriginPolicy.isGame(url)) throw new AssertionError(url);
    if (!OriginPolicy.isExternalWeb("https://www.openstreetmap.org/copyright")) throw new AssertionError("credit");
    if (OriginPolicy.isExternalWeb("intent://test") || OriginPolicy.isExternalWeb("javascript:alert(1)")) throw new AssertionError("scheme");
  }
}`;
await writeFile('raw/verification/android-origin/OriginCheck.java', testSource);
execFileSync(`${javaHome}/bin/javac`, ['-d', 'raw/verification/android-origin', 'android/app/src/main/java/space/thezah/chillnight/OriginPolicy.java', 'raw/verification/android-origin/OriginCheck.java']);
execFileSync(`${javaHome}/bin/java`, ['-cp', 'raw/verification/android-origin', 'space.thezah.chillnight.OriginCheck']);
const signature = execFileSync(`${sdk}/build-tools/36.0.0/apksigner`, ['verify', '--verbose', '--print-certs', apkPath], { encoding: 'utf8', env: { ...process.env, JAVA_HOME: javaHome } });
assert(signature.includes('Verified using v2 scheme (APK Signature Scheme v2): true'));
assert(!signature.includes('Android Debug'));
const badging = execFileSync(`${sdk}/build-tools/36.0.0/aapt`, ['dump', 'badging', apkPath], { encoding: 'utf8' });
assert(badging.includes(`name='${release.packageName}'`));
assert(badging.includes(`versionName='${release.version}'`));
assert(badging.includes("sdkVersion:'26'"));
assert(badging.includes("targetSdkVersion:'36'"));
assert(!badging.includes('application-debuggable'));
assert(badging.includes('android.permission.RECORD_AUDIO'));
assert(!badging.includes('android.permission.CAMERA'));
console.log('PASS: signed release APK, origin boundaries, microphone lifecycle, favicon/manifest/share assets, package metadata.');
console.log(JSON.stringify(release, null, 2));
