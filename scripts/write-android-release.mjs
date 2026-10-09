import { readFile, writeFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const gradle = await readFile('android/app/build.gradle', 'utf8');
const version = gradle.match(/versionName '([^']+)'/)[1];
const file = `chill-night-danang-${version}.apk`;
const apk = await readFile(`public/android/${file}`);
const metadata = {
  name: 'Chill Night Danang', version,
  versionCode: Number(gradle.match(/versionCode (\d+)/)[1]),
  packageName: gradle.match(/applicationId '([^']+)'/)[1],
  gameUrl: 'https://chillnight.thezah.space/',
  minAndroid: '8.0', minSdk: 26, targetSdk: 36,
  signing: 'release', file, bytes: (await stat(`public/android/${file}`)).size,
  sha256: createHash('sha256').update(apk).digest('hex'),
};
await writeFile('public/android/release.json', JSON.stringify(metadata, null, 2) + '\n');
console.log(JSON.stringify(metadata, null, 2));
