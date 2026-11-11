// Repack embedded images in a GLB copy, retaining all geometry/skin/motion buffers.
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { inspect } from './inspect.mjs';
import { repairLowCalf } from './repair-low-calf.mjs';
export async function packageGhost(input,output,size) {
 const b=await fs.readFile(input),jsonLength=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+jsonLength)),start=28+jsonLength;
 const imageViews=new Map(j.images.map(im=>[im.bufferView,im]));const baseColors=new Set(j.materials.map(m=>j.textures[m.pbrMetallicRoughness.baseColorTexture.index].source));
 const pieces=[];let offset=0;
 for(let i=0;i<j.bufferViews.length;i++){
  const v=j.bufferViews[i];let data=b.subarray(start+(v.byteOffset||0),start+(v.byteOffset||0)+v.byteLength);
  if(imageViews.has(i)){
   const im=imageViews.get(i),index=j.images.indexOf(im),s=sharp(data).resize(size,size,{fit:'inside',withoutEnlargement:true});
   if(baseColors.has(index)){data=await s.removeAlpha().jpeg({quality:90,chromaSubsampling:'4:4:4'}).toBuffer();im.mimeType='image/jpeg';}
   else{data=await s.png({compressionLevel:9}).toBuffer();im.mimeType='image/png';}
  }
  v.byteOffset=offset;v.byteLength=data.length;pieces.push(data);offset+=data.length;
  const pad=(4-offset%4)%4;if(pad){pieces.push(Buffer.alloc(pad));offset+=pad;}
 }
 j.buffers=[{byteLength:offset}];j.asset.extras={author:'rocco_caprio (https://sketchfab.com/rocco_caprio)',license:'CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/)',source:'https://sketchfab.com/3d-models/ghost-3d-inktober2019-58e1d961afb34cc2bd438526435c216b',title:'Ghost (3d-inktober2019)',changes:'S06: metre scale, 21-joint geometric skin, seven authored motions with restrained robed-ghost glide locomotion, bounded detached cuff islands retargeted to forearm, decimated geometry, opaque materials, reduced embedded textures.'};
 const json=Buffer.from(JSON.stringify(j));const jsonPad=Buffer.alloc((4-json.length%4)%4,0x20);const jb=Buffer.concat([json,jsonPad]),bin=Buffer.concat(pieces),header=Buffer.alloc(20),bh=Buffer.alloc(8);
 header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+jb.length+bin.length,8);header.writeUInt32LE(jb.length,12);header.writeUInt32LE(0x4e4f534a,16);bh.writeUInt32LE(bin.length,0);bh.writeUInt32LE(0x004e4942,4);
 await fs.writeFile(output,Buffer.concat([header,jb,bh,bin]));return inspect(output);
}
if(process.argv[1]?.endsWith('package.mjs')){
 const out='public/assets/miquang/actors';const reports=[];
 for(const [lod,size] of [['high',1024],['low',512]])reports.push(await packageGhost(`raw/miquang-actors/ghost-built/pursuer-${lod}.glb`,`${out}/pursuer-${lod}.glb`,size));
 const calf=await repairLowCalf();reports[1]=await inspect(`${out}/pursuer-low.glb`);
 if(calf.changedBytes)await fs.writeFile('docs/miquang-v2/s06-evidence/low-calf-repair.json',JSON.stringify(calf,null,2)+'\n');
 await fs.writeFile('docs/miquang-v2/s06-evidence/runtime-inventory.json',JSON.stringify(reports,null,2)+'\n');
 console.log(reports.map(r=>({file:r.file,bytes:r.bytes,triangles:r.triangles,sha256:r.sha256})));
}
