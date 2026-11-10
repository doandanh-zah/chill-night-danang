import fs from 'node:fs/promises';
import { join } from 'node:path';
import { RAW, req } from './bundle.mjs';
const sharp = req('sharp');
export async function pack(input, output, size) {
  const b = await fs.readFile(input), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl)), start = 28 + jl;
  const imageViews = new Map((j.images || []).map(im => [im.bufferView, im])), pieces = []; let offset = 0; const report = [];
  for (let i = 0; i < j.bufferViews.length; i++) {
    const v = j.bufferViews[i]; let data = b.subarray(start + (v.byteOffset || 0), start + (v.byteOffset || 0) + v.byteLength);
    if (imageViews.has(i)) {
      const im = imageViews.get(i), meta = await sharp(data).stats(), alpha = meta.channels.length === 4 && meta.channels[3].min < 250;
      const s = sharp(data).resize(size, size, { fit: 'inside', withoutEnlargement: true });
      if (alpha) { data = await s.png({ compressionLevel: 9, palette: true, quality: 90 }).toBuffer(); im.mimeType = 'image/png'; }
      else { data = await s.removeAlpha().jpeg({ quality: 86, chromaSubsampling: '4:4:4' }).toBuffer(); im.mimeType = 'image/jpeg'; }
      report.push({ alpha, bytes: data.length, mime: im.mimeType });
    }
    v.byteOffset = offset; v.byteLength = data.length; pieces.push(data); offset += data.length;
    const pad = (4 - offset % 4) % 4; if (pad) { pieces.push(Buffer.alloc(pad)); offset += pad; }
  }
  j.buffers = [{ byteLength: offset }];
  j.asset.extras = { character: 'Zombiegirl W Kurniawan', motions: 'Mixamo', source: 'https://www.mixamo.com', licence: 'Adobe Mixamo terms: royalty-free use in projects; not for redistribution as a standalone asset' };
  const json = Buffer.from(JSON.stringify(j)), jp = Buffer.alloc((4 - json.length % 4) % 4, 0x20), jb = Buffer.concat([json, jp]), bin = Buffer.concat(pieces), h = Buffer.alloc(20), bh = Buffer.alloc(8);
  h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + jb.length + bin.length, 8); h.writeUInt32LE(jb.length, 12); h.writeUInt32LE(0x4e4f534a, 16); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const out = Buffer.concat([h, jb, bh, bin]); await fs.writeFile(output, out); return { output, bytes: out.length, images: report };
}
for (const [lod, size] of [['high', 1024], ['low', 512]]) console.log(lod, JSON.stringify(await pack(join(RAW, 'build/ghost-source.glb'), `public/assets/miquang/actors/pursuer-${lod}.glb`, size)));
