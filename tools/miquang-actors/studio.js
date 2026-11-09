import * as T from 'three';
import {createMiquangActor,loadMiquangCharacterAssets} from '../../src/miquang/actors/index.js';
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(1);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1;document.body.appendChild(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color('#182126');const camera=new T.PerspectiveCamera(34,innerWidth/innerHeight,.1,50);camera.position.set(4.8,2.7,7.6);camera.lookAt(0,.9,0);
const floor=new T.Mesh(new T.PlaneGeometry(40,40),new T.MeshStandardMaterial({color:0x555955,roughness:.9}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
const hemi=new T.HemisphereLight(0xd7e6ec,0x28221a,1.5);scene.add(hemi);const key=new T.DirectionalLight(0xffe4c4,3);key.position.set(2,5,4);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-5;key.shadow.camera.right=5;key.shadow.camera.top=5;key.shadow.camera.bottom=-5;scene.add(key);const rim=new T.DirectionalLight(0x8bafc9,1.6);rim.position.set(-3,3,-4);scene.add(rim);
const profile=new URLSearchParams(location.search).get('profile')||'full';
const assets=await loadMiquangCharacterAssets({baseUrl:'/'});const kinds=profile==='robe'?['pursuer']:['pursuer','vendor_rider','rowdy_rider','player'];
const actors=kinds.map(kind=>createMiquangActor({kind,id:`review-${kind}`,assets}));actors.forEach(a=>scene.add(a.root));
const defaults=[{x:-2,yaw:.25},{x:0,yaw:.7},{x:2,yaw:-.5},{x:4,yaw:-.2}];
function render({kind,state='idle',quality='high',time=.4,night=false,firstPerson=false,heading=.15,closeup=false,resetPose=false}={}){
 if(resetPose&&kind){const i=actors.findIndex(a=>a.kind===kind);if(i>=0){actors[i].dispose();actors[i]=createMiquangActor({kind,id:`review-${kind}`,assets});scene.add(actors[i].root);}}
 actors.forEach((a,i)=>a.root.visible=kind?kind===a.kind:true);
 const chosen=actors.find(a=>a.kind===kind);
 for(let i=0;i<actors.length;i++){const a=actors[i];const pose={...defaults[i],x:kind?0:defaults[i].x,state,yaw:heading,cameraDistance:quality==='low'?30:3,firstPerson:a===chosen&&firstPerson,speed:state==='run'?5:state==='walk'?1.4:0};for(let n=0;n<Math.ceil(time*24);n++)a.update(pose,1/24);a.root.visible=(!kind||kind===a.kind)&&!firstPerson;}
 camera.fov=34;
 if(kind==='vendor_rider'||kind==='rowdy_rider'){camera.position.set(3.1,1.95,4.0);camera.lookAt(0,.88,-.18);}else if(kind){camera.position.set(2.35,1.65,3.3);camera.lookAt(0,.95,0);}else{camera.position.set(5,3,9);camera.lookAt(.8,.9,0);}
 if(closeup&&chosen){const dir=chosen.lightDir.clone();dir.y=0;dir.normalize();camera.position.copy(chosen.revealAnchor).addScaledVector(dir,chosen.cameraClearance);camera.lookAt(chosen.revealAnchor);camera.fov=44;}
 camera.updateProjectionMatrix();
 hemi.intensity=night?.28:1.5;key.intensity=night?.12:3;rim.intensity=night?.25:1.6;scene.background.set(night?0x070d13:0x182126);
 let spot=scene.getObjectByName('review-torch');if(spot){scene.remove(spot);scene.remove(spot.target);spot.dispose();}
 if(night){spot=new T.SpotLight(0xffe5bd,80,15,.45,.45,1.1);spot.name='review-torch';spot.position.set(.8,1.4,3);spot.target.position.set(0,1.1,0);scene.add(spot,spot.target);}
 document.querySelector('#caption').textContent=`${profile==='robe'?'ROBE/CUFF RETEST · ':''}${kind||'All actors'} · ${state} · ${quality}${night?' · isolated torch test':''} | Ghost selected; human is development fallback; rider is original stylized art`;
 renderer.render(scene,camera);
 let cameraMinimumSurfaceDistance=null;
 if(closeup&&chosen){
  cameraMinimumSurfaceDistance=Infinity;const triangle=new T.Triangle(),closest=new T.Vector3();
  chosen.root.traverse(o=>{if(!o.isMesh)return;for(let parent=o;parent&&parent!==chosen.root;parent=parent.parent)if(!parent.visible)return;
   if(o.isSkinnedMesh)o.skeleton.update();const index=o.geometry.index,count=index?.count||o.geometry.attributes.position.count;
   for(let n=0;n<count;n+=3){for(const [k,target]of [[0,triangle.a],[1,triangle.b],[2,triangle.c]]){o.getVertexPosition(index?index.getX(n+k):n+k,target);target.applyMatrix4(o.matrixWorld);}triangle.closestPointToPoint(camera.position,closest);cameraMinimumSurfaceDistance=Math.min(cameraMinimumSurfaceDistance,camera.position.distanceTo(closest));}
  });
 }
 return {cameraStandOff:closeup&&chosen?camera.position.distanceTo(chosen.revealAnchor):null,cameraMinimumSurfaceDistance,cameraNearClipPlane:camera.near,assetStatus:assets.status,actors:actors.map(a=>({kind:a.kind,visible:a.root.visible,status:a.assetStatus})),triangles:renderer.info.render.triangles,calls:renderer.info.render.calls};
}
window.s06={render,assets,actors,renderer,scene,camera,dispose(){actors.forEach(a=>a.dispose());assets.dispose();renderer.dispose();}};render(profile==='robe'?{kind:'pursuer',time:0}:{});window.s06Ready=true;
