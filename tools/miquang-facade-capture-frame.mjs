// Actual Game render-only instrumentation; imported by the owned capture page.
export async function initializeFacadeCapture({threeUrl,cullUrl}) {
 const T=await import(threeUrl),{cullTiny}=await import(cullUrl),api=window.__cnd,g=api.game;
 if(!g?.started||!g.net.solo||g.destroyed)throw Error('Actual live solo Game required');
 g.input.keys.clear();
 const walls=[],awnings=[];g.world.group.traverse(o=>{if(o.name==='city-walls')walls.push(o);if(o.name==='city-awnings')awnings.push(o);});
 if(walls.length<100||!awnings.length)throw Error('Actual city shells missing');
 const ids=['infill/231/3595','infill/231/3597','infill/231/3598','infill/231/3599','infill/231/3600','infill/231/3601','infill/231/3596'];
 const targets=ids.map(id=>{const b=g.level.geography.buildings.find(b=>b.id===id),a=b.points[b.frontage.edge],c=b.points[b.frontage.edge+1];return{id,p:new T.Vector3((a[0]+c[0])/2,3,(a[1]+c[1])/2)};});
 const fixture=[[445.31992304273274,3.2,475.20499768031533],[445.2920769572673,3.2,481.66900231968464],[446.1420690703394,2.8,481.67266397439346],[446.16991515580486,2.8,475.20865933502415]];
 g.scene.updateMatrixWorld(true);let canopy;
 for(const mesh of awnings){const p=mesh.geometry.attributes.position;for(let i=0;i<p.count;i+=4)if(fixture.every((v,k)=>{const q=new T.Vector3().fromBufferAttribute(p,i+k).applyMatrix4(mesh.matrixWorld);return q.distanceTo(new T.Vector3(...v))<.0001;})){canopy={mesh,offset:i,points:fixture.map(p=>new T.Vector3(...p))};break;}if(canopy)break;}
 if(!canopy)throw Error('Approved3309 canopy geometry missing');
 const draw=()=>{g.flashPool.update({local:{on:true},remotes:[]});cullTiny(g.scene,g.camera,innerHeight,1.5);api.post.render(g.time,g.fear,g.hit,g.deadFx);};
 const pose=()=>({x:g.me.x,z:g.me.z,yaw:g.me.yaw,pitch:g.me.pitch,elapsed:g.elapsed,phase:g.run.phase,lives:g.run.teamLives,ai:g.ai.snapshot(),streetRevision:g.run.street.revision});
 window.__s01Facade={T,api,g,walls,targets,canopy,baseYaw:g.me.yaw,draw,pose,trace:[]};
 return{initialPose:pose(),canopyPresent:true,shellMeshes:walls.length};
}

export async function turnFacadeCapture({degrees}) {
 const s=window.__s01Facade,{g}=s,target=s.baseYaw+degrees*Math.PI/180,trace=[];
 for(let i=0;i<100;i++){
  const delta=Math.atan2(Math.sin(target-g.me.yaw),Math.cos(target-g.me.yaw));if(Math.abs(delta)<1e-7)break;
  if(g.finished||g.destroyed)throw Error('Normal gameplay ended during turn; no override');
  await new Promise(requestAnimationFrame);g.me.look(-Math.max(-.08,Math.min(.08,delta)),0);g.input.keys.clear();g.input.enabled=true;g.update(1/60,{});s.draw();
  const row={...s.pose(),camera:g.camera.matrixWorld.toArray()};trace.push(row);s.trace.push(row);
 }
 if(Math.abs(Math.atan2(Math.sin(target-g.me.yaw),Math.cos(target-g.me.yaw)))>1e-6)throw Error('Heading target not reached');
 return{degrees,frames:trace.length,trace};
}

export async function readFacadeCapture({mode,index,degrees}) {
 const s=window.__s01Facade,{T,g,api}=s;api.post.setAnalog({enabled:true,intensity:mode==='off'?0:.35,reducedMotion:false});api.post.resetAnalog();s.draw();g.scene.updateMatrixWorld(true);g.camera.updateMatrixWorld();
 const origin=g.camera.position.clone(),ray=target=>new T.Raycaster(origin,target.clone().sub(origin).normalize(),0,origin.distanceTo(target)+.03).intersectObjects(s.walls,false);
 const facade=s.targets.map(({id,p})=>{const hits=ray(p),v=p.clone().project(g.camera);return{id,hits:hits.length,point:hits[0]?.point.toArray()??null,normal:hits[0]?.face.normal.toArray()??null,inView:Math.abs(v.x)<=1&&Math.abs(v.y)<=1&&v.z>=-1&&v.z<=1,pixel:[(v.x+1)*500,(1-v.y)*350]};});
 const canopyPoints=s.canopy.points.map(p=>{const v=p.clone().project(g.camera);return{world:p.toArray(),pixel:[(v.x+1)*500,(1-v.y)*350],ndcZ:v.z};});
 const gl=g.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
 return{index,degrees,mode,pose:s.pose(),camera:{position:origin.toArray(),quaternion:g.camera.quaternion.toArray(),matrixWorld:g.camera.matrixWorld.toArray(),matrixWorldInverse:g.camera.matrixWorldInverse.toArray(),projection:g.camera.projectionMatrix.toArray(),projectionInverse:g.camera.projectionMatrixInverse.toArray(),fov:g.camera.fov,aspect:g.camera.aspect,near:g.camera.near,far:g.camera.far},facade,canopy:{id:'infill/216/3309',mesh:s.canopy.mesh.name,vertexOffset:s.canopy.offset,side:s.canopy.mesh.material.side,points:canopyPoints},renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),glError:gl.getError(),activeTorches:g.flashPool.lights.filter(l=>l.intensity>0).length};
}
