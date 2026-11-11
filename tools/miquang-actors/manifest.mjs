import fs from 'node:fs/promises';
import {inspect} from './inspect.mjs';
const MANIFEST='public/assets/miquang/actors/manifest.json';
const previous=JSON.parse(await fs.readFile(MANIFEST,'utf8')),assets=[];
for(const lod of ['high','low']){
 const a=await inspect(`public/assets/miquang/actors/pursuer-${lod}.glb`);
 assets.push({id:`pursuer-${lod}`,url:`assets/miquang/actors/${a.file}`,bytes:a.bytes,sha256:a.sha256,triangles:a.triangles,skinJoints:a.skins[0].joints,clips:a.animations.map(c=>c.name??c).sort(),embeddedImages:a.images,materials:a.materials});
}
const manifest={...previous,selectedGhost:{title:'Zombiegirl W Kurniawan',source:'https://www.mixamo.com',licence:'Adobe Mixamo terms',motions:{idle:'Zombie Idle (twitching)',walk:'Walking (zombie), played 2.2x',run:'Zombie Run, played 1.3x',chase:'Zombie Run, played 1.3x',scream:'Zombie Scream, 0.55-2.35 s',capture:'Zombie Headbutt',death:'Zombie Death',turn:'Zombie Turn'},pipeline:'tools/miquang-actors/mixamo'},assets,integration:{...previous.integration,requiresOnscreenGhostAttribution:false,visualReview:'contact sheets of every clip were reviewed; physical phones and overall art acceptance remain separate'}};
for(const stale of ['targetedRobeCuffRegressionPassed','selectedGhostTargetedAppearancePassed','currentAssetVisualCaptured','appearanceAcceptancePassed'])delete manifest.integration[stale];
await fs.writeFile(MANIFEST,JSON.stringify(manifest,null,2)+'\n');console.log(assets.map(a=>({id:a.id,bytes:a.bytes,triangles:a.triangles,skinJoints:a.skinJoints,clips:a.clips})));
