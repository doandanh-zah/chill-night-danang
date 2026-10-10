import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const icon = path.join(root, 'design/brand/icon-master.png');
const share = path.join(root, 'design/brand/share-master.png');
const output = path.join(root, 'public/brand');
const res = path.join(root, 'android/app/src/main/res');
await mkdir(output, { recursive: true });
for (const size of [16, 32, 48, 180, 192, 512]) {
  await sharp(icon).resize(size, size).png().toFile(path.join(output, `icon-${size}.png`));
}
// Keep the actual quest lantern comfortably inside launcher mask safe zones.
await sharp(icon).resize(400, 400).extend({ top: 56, bottom: 56, left: 56, right: 56, background: '#070a12' })
  .png().toFile(path.join(output, 'icon-maskable-512.png'));
const cover = await sharp(share).resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
await writeFile(path.join(output, 'share-gameplay-v2.jpg'), cover);
// Old shared URLs should also resolve to real game artwork.
await writeFile(path.join(output, 'share-chill-night.jpg'), cover);

// ICO embeds standard PNG frames; no platform-specific icon encoder needed.
const frames = await Promise.all([16, 32, 48].map(size => sharp(icon).resize(size, size).png().toBuffer()));
const header = Buffer.alloc(6 + 16 * frames.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(frames.length, 4);
let offset = header.length;
frames.forEach((frame, index) => {
  const entry = 6 + index * 16;
  header[entry] = header[entry + 1] = [16, 32, 48][index];
  header.writeUInt16LE(1, entry + 4);
  header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(frame.length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  offset += frame.length;
});
await writeFile(path.join(root, 'public/favicon.ico'), Buffer.concat([header, ...frames]));

for (const [density, size] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  const dir = path.join(res, `mipmap-${density}`);
  await mkdir(dir, { recursive: true });
  for (const round of [false, true]) {
    const shape = round
      ? `<circle cx="${size / 2}" cy="${size / 2}" r="${size * .47}" fill="white"/>`
      : `<rect x="${size * .03}" y="${size * .03}" width="${size * .94}" height="${size * .94}" rx="${size * .2}" fill="white"/>`;
    const mask = Buffer.from(`<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">${shape}</svg>`);
    await sharp(icon).resize(size, size).composite([{ input: mask, blend: 'dest-in' }]).png()
      .toFile(path.join(dir, round ? 'ic_launcher_round.png' : 'ic_launcher.png'));
  }
}
await mkdir(path.join(res, 'drawable-nodpi'), { recursive: true });
await sharp(icon).resize(432, 432).png().toFile(path.join(res, 'drawable-nodpi/launcher_art.png'));
console.log('Brand assets generated: favicon, Apple/PWA icons, social cover, Android launchers.');
