import fs from 'node:fs/promises';import {inspect} from './inspect.mjs';
const assets=[];for(const lod of ['high','low']){const a=await inspect(`public/assets/miquang/actors/pursuer-${lod}.glb`);assets.push({id:`pursuer-${lod}`,url:`assets/miquang/actors/${a.file}`,bytes:a.bytes,sha256:a.sha256,triangles:a.triangles,skinJoints:a.skins[0].joints,clips:a.animations.map(x=>x.name),embeddedImages:a.images,decodedTextureBytesEstimateWithMips:Math.ceil(a.images.reduce((n,i)=>n+i.width*i.height*4,0)*4/3)});}
const manifest={version:1,selectedGhost:{title:'Ghost (3d-inktober2019)',author:'rocco_caprio',source:'https://sketchfab.com/3d-models/ghost-3d-inktober2019-58e1d961afb34cc2bd438526435c216b',licence:'CC BY 4.0',originalBytes:56081920,originalSha256:'23213d93c92fc4dd56796d91f89497964c3af0e48a0b965cf5794a7d61d323ed',sourceRig:false,sourceAnimationCount:0,locomotion:'restrained robed-ghost glide; host pursuit/root unchanged',islandCorrection:'bounded cloth-only cuff/waist islands retargeted from skirt to forearm; no geometry deleted'},assets,player:{status:'development fallback; newly selected player missing',url:'assets/models/realism/player.glb',licenceFile:'assets/models/realism/player.licence.json'},vehicle:{implementation:'src/miquang/actors/vehicle.js',licence:'CC0-1.0 for authored additions',style:'original authored stylized, art review required',highTriangles:16744,lowTriangles:6496,drawCalls:22,signTexture:'512x160 RGBA canvas',convoyHighTriangles:10556,convoyLowTriangles:5360,includes:['underbone frame','spoked wheels','front fork and rear shocks','seat','leg shield','engine','exhaust','mirrors','headlight and taillight','rider and helmet','rear rack','two stainless steamer tiers and lid','side handles and fasteners','cargo box','horn speaker','rear Vietnamese sign','convoy carriage prop']},integration:{selectedPlayerMissing:true,requiresOnscreenGhostAttribution:true,gameplayAndS05WiringOwnedElsewhere:true,physicalDeviceTested:false,firstPersonSelfModelHidden:true,appearanceAcceptancePassed:false,currentAssetVisualCaptured:false,visualReview:'current asset hashes await a fresh isolated visual capture; CPU correction is not appearance acceptance'}};
try {
 const gate=JSON.parse(await fs.readFile('docs/miquang-v2/S06-GPU-DONE.json','utf8'));
 for(const name of ['robe-low-verification.json','robe-studio-verification.json','studio-verification.json']){
  let studio;try{studio=JSON.parse(await fs.readFile('docs/miquang-v2/s06-evidence/'+name,'utf8'));}catch(error){if(error.code==='ENOENT')continue;throw error;}
  if(!studio.manifestHashesMatched||!assets.every(a=>studio.assetHashes?.['/'+a.url]===a.sha256&&gate.assetHashes?.['/'+a.url]===a.sha256))continue;
  manifest.integration.visualReview=gate.targetedRobeCuffRegressionPassed?'isolated targeted robe/cuff regression passed; overall release acceptance separate':'isolated studio captured and reviewed; open visual findings';
  manifest.integration.visualEvidence='docs/miquang-v2/s06-evidence/'+name;
  manifest.integration.currentAssetVisualCaptured=gate.currentAssetVisualCaptured===true;
  manifest.integration.selectedGhostTargetedAppearancePassed=gate.selectedGhostTargetedAppearancePassed===true;
  manifest.integration.targetedRobeCuffRegressionPassed=gate.targetedRobeCuffRegressionPassed===true;
  manifest.integration.appearanceAcceptancePassed=gate.appearanceAcceptancePassed===true;
  manifest.integration.appearanceAcceptanceScope=gate.overallAppearanceAcceptanceScope||'overall art and integrated gameplay acceptance';
  manifest.integration.remainingLimits=gate.remainingVisualFindings||[];
  break;
 }
} catch(error) { if(error.code!=='ENOENT')throw error; }
await fs.writeFile('public/assets/miquang/actors/manifest.json',JSON.stringify(manifest,null,2)+'\n');console.log(assets.map(a=>({id:a.id,bytes:a.bytes,triangles:a.triangles,textureMiB:a.decodedTextureBytesEstimateWithMips/1048576})));
