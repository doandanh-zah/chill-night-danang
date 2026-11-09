import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import sharp from 'sharp';
export async function inspect(path) {
 const b=await fs.readFile(path);if(b.readUInt32LE(0)!==0x46546c67||b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length)throw Error('Invalid GLB '+path);
 const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());const binStart=20+b.readUInt32LE(12)+8;
 const images=await Promise.all((j.images||[]).map(async im=>{const v=j.bufferViews[im.bufferView];const bytes=b.subarray(binStart+(v.byteOffset||0),binStart+(v.byteOffset||0)+v.byteLength);const m=await sharp(bytes).metadata();return {mimeType:im.mimeType,width:m.width,height:m.height,bytes:bytes.length};}));
 return {file:path.split('/').pop(),bytes:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex'),asset:j.asset,extensionsRequired:j.extensionsRequired||[],nodes:j.nodes,skins:(j.skins||[]).map(s=>({name:s.name,joints:s.joints.length})),animations:(j.animations||[]).map(a=>({name:a.name,channels:a.channels.length,duration:Math.max(...a.samplers.map(s=>j.accessors[s.input].max?.[0]||0))})),materials:j.materials,images,meshes:(j.meshes||[]).map(m=>({name:m.name,primitives:m.primitives.map(p=>({vertices:j.accessors[p.attributes.POSITION].count,triangles:(j.accessors[p.indices]?.count||j.accessors[p.attributes.POSITION].count)/3,attributes:Object.keys(p.attributes),material:p.material}))})),triangles:(j.meshes||[]).flatMap(m=>m.primitives).reduce((n,p)=>n+(j.accessors[p.indices]?.count||j.accessors[p.attributes.POSITION].count)/3,0)};
}
if(process.argv[1]?.endsWith('inspect.mjs'))for(const p of process.argv.slice(2))console.log(JSON.stringify(await inspect(p),null,2));
