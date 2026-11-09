import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { BRIDGE_MODEL } from './config.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DRAGON_SHOW, dragonShowAt } from './dragon-show.js';
import { DragonWater } from './dragon-water.js';
import { DRAGON_AXIS } from './geography.js';
import { buildDragonHead, DRAGON_HEAD_START, maskDragonEmissionAboveDeck } from './dragon-head.js';
import { DragonNightEffects } from './web-demo/map/dragon-night.js';

// The Dragon Bridge (Cầu Rồng) from the "SMS CAU RONG" model by lenhnvl (CC BY 4.0),
// Yellow paint stays fixed; subtle LEDs above the roadway cycle independently
// of the fire show at the head (east end).
export const LED_PALETTE = [
  [1.0, 0.84, 0.38],
  [0.12, 1.0, 0.25],
  [0.08, 0.8, 1.0],
  [0.12, 0.38, 1.0],
  [0.55, 0.18, 1.0], [1.0, 0.22, 0.62], [0.9, 0.93, 1.0],
];
export const LED_HOLD_SECONDS = 7;
export const LED_FADE_SECONDS = 2.5;

export async function loadBridgeModel(onProgress) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(BRIDGE_MODEL.url, (e) => e.total && onProgress?.(e.loaded / e.total));
  return gltf.scene;
}

// The source model uses CAD layer colours; map each layer to a believable material.
const GOLD = /^(than_rong|vay_rong|material)$/;
const CONCRETE = /^(be_tong_cau_to|be_tong_chan_rong|be_tong_chan_cau|bo_via)$/;

export class DragonBridge {
  constructor(world) {
    this.world = world;
    const level = world.level;
    const f = level.frame;
    this.ledColor = new THREE.Color(...LED_PALETTE[0]);
    this.fire = false;
    this.fireLevel = 0;
    this.waterLevel = 0;
    this.showStartTime = null;
    this.show = dragonShowAt(-1);
    this.pendingShow = false;
    this.group = new THREE.Group();
    world.add(this.group);

    const t = world.tex;
    this.mat = new THREE.MeshStandardMaterial({ color: 0xe8b72c, metalness: 0.25, roughness: 0.55, emissive: this.ledColor.clone(), emissiveIntensity: 0.14, side: THREE.DoubleSide });
    // The CAD dragon curves below the road. Mask emission by deck clearance,
    // including fragments of triangles that cross the roadway height.
    maskDragonEmissionAboveDeck(this.mat);
    const mats = {
      gold: this.mat,
      concrete: world.mat({ map: t.concrete_color, normalMap: t.concrete_normal, color: 0xa29e96, side: THREE.DoubleSide }),
      asphalt: world.mat({ map: t.road_color, color: 0x6a6a6a, side: THREE.DoubleSide }),
      marking: world.mat({ color: 0xcfcfc5, roughness: 0.8, side: THREE.DoubleSide }),
      tile: world.mat({ color: 0x8a5040, roughness: 0.85, side: THREE.DoubleSide }),
      steel: world.mat({ color: 0x8c9196, metalness: 0.8, roughness: 0.4, side: THREE.DoubleSide }),
    };
    const pick = (name) => {
      if (GOLD.test(name)) return mats.gold;
      if (CONCRETE.test(name)) return mats.concrete;
      if (name === 'nhua_duong') return mats.asphalt;
      if (name === 'vach_ke_duong') return mats.marking;
      if (name === 'ach_do_lat_ngai_troi') return mats.tile;
      return mats.steel;
    };

    const model = t.bridgeModel.clone(true);
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.material = pick(o.material?.name || '');
      o.frustumCulled = true;
    });
    // Centimetres → real metres, aligned to the two OSM carriageways.
    model.scale.set(f.k * 0.01, f.k * 0.01, BRIDGE_MODEL.kz * 0.01);
    model.rotation.z = f.theta;
    model.rotation.y = f.angle;
    model.position.set(f.offX, f.offY, f.offZ);
    this.group.add(model);
    model.updateMatrixWorld(true);

    const originalHeadBounds = new THREE.Box3();
    let archClearance=0,tailPeak=-Infinity,tailDeck=0;
    const scan=new THREE.Vector3();
    model.traverse(o=>{
      if(!o.isMesh||o.material!==this.mat)return;
      const p=o.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        scan.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
        const s=f.local(scan.x,scan.z).s,deck=f.world(THREE.MathUtils.clamp(s,f.start,f.end));
        const y=f.heightAt(deck.x,deck.z);
        if(s>-190&&s<240)archClearance=Math.max(archClearance,scan.y-y);
        if(s<-220&&scan.y>tailPeak){tailPeak=scan.y;tailDeck=y;}
      }
    });
    const endHeightRatio=.5;
    const tailLift=Math.max(0,tailDeck+archClearance*endHeightRatio-tailPeak);
    this.elevation={archClearance,tailLift,tailOriginalPeak:tailPeak,tailDeck};
    // Own the extra attribute per World; leave the cached GLB intact for replay.
    model.traverse((o) => {
      if (!o.isMesh || o.material !== this.mat) return;
      o.geometry = o.geometry.clone();
      // Meshopt/KHR_mesh_quantization stores positions as normalised integers.
      // Moving tail vertices outside that range would wrap them to the other
      // end of the bridge, creating giant flat triangles. Edit float positions.
      const sourcePos=o.geometry.attributes.position;
      const floatPositions=new Float32Array(sourcePos.count*3);
      for(let i=0;i<sourcePos.count;i++){
        floatPositions[i*3]=sourcePos.getX(i);floatPositions[i*3+1]=sourcePos.getY(i);floatPositions[i*3+2]=sourcePos.getZ(i);
      }
      const pos=new THREE.BufferAttribute(floatPositions,3);
      o.geometry.setAttribute('position',pos);
      const clearance = new Float32Array(pos.count);
      const along = new Float32Array(pos.count);
      const vertex = new THREE.Vector3(), inverse=o.matrixWorld.clone().invert();
      for (let i = 0; i < pos.count; i++) {
        vertex.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        along[i] = f.local(vertex.x, vertex.z).s;
        const s = THREE.MathUtils.clamp(along[i], f.start, f.end);
        const deck = f.world(s);
        const deckY=f.heightAt(deck.x, deck.z);
        const originalClearance=vertex.y-deckY;
        // Lift only the western tail with a smooth join; keep its feet and
        // under-deck steel in place. Road, supports and body arches stay fixed.
        const weight=1-THREE.MathUtils.smoothstep(along[i],-220,-192);
        const tailCurve=THREE.MathUtils.smoothstep(originalClearance,.3,tailPeak-tailDeck);
        vertex.y+=tailLift*weight*tailCurve;
        // Roll the tip outward gradually instead of stretching the low tail
        // straight up. Both displacement and slope ease to zero at its feet.
        const tailLean=2.8*weight*tailCurve*tailCurve;
        vertex.x-=DRAGON_AXIS.ux*tailLean;vertex.z-=DRAGON_AXIS.uz*tailLean;
        const warped=f.local(vertex.x,vertex.z),warpedDeck=f.world(THREE.MathUtils.clamp(warped.s,f.start,f.end));
        clearance[i] = vertex.y-f.heightAt(warpedDeck.x,warpedDeck.z);
        vertex.applyMatrix4(inverse);pos.setXYZ(i,vertex.x,vertex.y,vertex.z);
      }
      pos.needsUpdate=true;o.geometry.computeVertexNormals();o.geometry.computeBoundingSphere();
      o.geometry.setAttribute('dragonDeckClearance', new THREE.BufferAttribute(clearance, 1));
      // The CAD head is a separate island beyond 268.388 m. Remove only its
      // triangles from this World-owned clone; keep the original neck/body.
      const index = o.geometry.index;
      const kept = [];
      let removed = 0;
      for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
        const a = index ? index.getX(i) : i;
        const b = index ? index.getX(i + 1) : i + 1;
        const c = index ? index.getX(i + 2) : i + 2;
        if (Math.min(along[a], along[b], along[c]) >= DRAGON_HEAD_START) {
          removed++;
          for (const j of [a,b,c]) {
            vertex.fromBufferAttribute(pos,j).applyMatrix4(o.matrixWorld);
            const local=f.local(vertex.x,vertex.z);
            originalHeadBounds.expandByPoint(new THREE.Vector3(local.s,vertex.y,local.d));
          }
        }
        else kept.push(a, b, c);
      }
      if (removed) o.geometry.setIndex(kept);
      o.geometry.userData.replacedHeadTriangles = removed;
    });

    const headDeckPoint=f.world(originalHeadBounds.getCenter(new THREE.Vector3()).x);
    const headDeck=f.heightAt(headDeckPoint.x,headDeckPoint.z);
    const headCentre=originalHeadBounds.min.y+originalHeadBounds.getSize(new THREE.Vector3()).y*.72/2;
    const headLift=Math.max(0,headDeck+archClearance*endHeightRatio-headCentre);
    const headAdvance=10;
    this.elevation.headLift=headLift;this.elevation.headDeck=headDeck;this.elevation.headAdvance=headAdvance;
    this.head = buildDragonHead(f, this.ledColor, originalHeadBounds,headLift,headAdvance);
    this.group.add(this.head.group);
    this.mouth = this.head.mouth;
    // Sweep continuously forward from the original feet to the overhanging
    // head. A low diagonal shoulder rounds out below the mane, never curling
    // backwards into the upright hook seen in the previous version.
    const risers=[];
    this.neckCurves=[];
    for(const [i,root] of this.head.roots.entries()){
      // Two tube rows need two separate feet. Sharing one foot per lateral
      // column collapsed each pair into a single thin section at the pedestal.
      const baseStation=originalHeadBounds.min.x+1+(i%2===0?2.6:0);
      const local=f.local(root.x,root.z),base=f.world(baseStation,local.d);
      const a=new THREE.Vector3(base.x,originalHeadBounds.min.y+.15,base.z);
      const rise=root.y-a.y;
      const run=local.s-baseStation;
      const b=a.clone().add(new THREE.Vector3(DRAGON_AXIS.ux*run*.27,rise*.42,DRAGON_AXIS.uz*run*.27));
      const c=root.clone().add(new THREE.Vector3(-DRAGON_AXIS.ux*run*.38,-rise*.12,-DRAGON_AXIS.uz*run*.38));
      const curve=new THREE.CubicBezierCurve3(a,b,c,root);
      this.neckCurves.push(curve);
      risers.push(new THREE.TubeGeometry(curve,28,.5,16,false));
      const cap=new THREE.CircleGeometry(.5,16);
      cap.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),curve.getTangent(0).negate()));
      cap.translate(a.x,a.y,a.z);risers.push(cap);
    }
    const neckGeometry=mergeGeometries(risers);risers.forEach(g=>g.dispose());
    const neckPositions=neckGeometry.attributes.position,neckClearance=new Float32Array(neckPositions.count);
    for(let i=0;i<neckPositions.count;i++)neckClearance[i]=neckPositions.getY(i)-f.heightAt(neckPositions.getX(i),neckPositions.getZ(i));
    neckGeometry.setAttribute('dragonDeckClearance',new THREE.BufferAttribute(neckClearance,1));
    const neck=new THREE.Mesh(neckGeometry,this.mat);neck.name='Cổ rồng nâng — nối bệ cũ';this.group.add(neck);
    this.water=new DragonWater(this.group,world.quality);

    // Fire: pooled additive sprites + a light that only burns when lit.
    this.fireLight = new THREE.PointLight(0xff7a20, 0, 30, 1.4);
    this.fireLight.position.copy(this.mouth);
    this.group.add(this.fireLight);
    this.particles = [];
    this.fireBudget=0;
    this.fireRate=world.quality==='low'?50:80;
    const fireMat = new THREE.SpriteMaterial({ map: t.glowWarm, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
    for (let i = 0; i < 120; i++) {
      const s = new THREE.Sprite(fireMat.clone());
      s.visible = false;
      this.group.add(s);
      this.particles.push({ s, life: 0, v: new THREE.Vector3() });
    }
    this.lastT = 0;
    if (level.night1) this.nightEffects = new DragonNightEffects(this);
  }

  // Compatibility with World.setPower: request one show, never continuous fire.
  setFire(on) {
    if(on&&!this.fire)this.pendingShow=true;
    if(!on){this.pendingShow=false;this.showStartTime=this.lastT+DRAGON_SHOW.firstDelay;}
    this.fire = on;
  }
  startShow(t=this.lastT) { this.showStartTime=t;this.pendingShow=false; }

  update(t, camPos) {
    const dt = Math.max(0,Math.min(0.05, t - this.lastT));
    this.lastT = t;
    const duration = LED_HOLD_SECONDS + LED_FADE_SECONDS;
    const cycle = duration * LED_PALETTE.length;
    const phase = ((t % cycle) + cycle) % cycle;
    const i = Math.floor(phase / duration);
    const blend = THREE.MathUtils.smoothstep(phase % duration, LED_HOLD_SECONDS, duration);
    const a = LED_PALETTE[i], b = LED_PALETTE[(i + 1) % LED_PALETTE.length];
    this.ledColor.setRGB(...a.map((c, channel) => c + (b[channel] - c) * blend));
    this.mat.emissive.copy(this.ledColor);
    for(const m of this.head.ledMaterials)m.emissive.copy(this.ledColor);
    // Per-fragment sweep follows the actual east-west span. Keep the original
    // deck-clearance mask, including triangles crossing the roadway.
    const state = this.night1State;
    for (const mat of [this.mat, ...this.head.ledMaterials]) {
      const led = mat.userData.dragonLED;
      if (!led) continue;
      led.uDragonLedA.value.setRGB(...a); led.uDragonLedB.value.setRGB(...b);
      led.uDragonLedSweep.value = blend;
      led.uDragonLedCut.value = state?.ledCut ?? 1e6;
      mat.emissive.setRGB(...a);
    }

    if(this.showStartTime==null)this.showStartTime=t+DRAGON_SHOW.firstDelay;
    if(this.pendingShow)this.startShow(t);
    this.show=dragonShowAt(t-this.showStartTime);
    if (state) this.show = { mode: state.fire > 0 ? 'fire' : 'idle', pulse: state.fire, cycle: 0, key: 'night1' };
    const burst=this.show.mode==='fire',water=!state && this.show.mode==='water';
    this.waterLevel+=((water?1:0)-this.waterLevel)*Math.min(1,dt*6);
    this.water.update(dt,water,this.mouth);
    this.fireLevel += ((state ? state.fire : burst ? 1 : 0) - this.fireLevel) * Math.min(1, dt * 6);
    this.fireLight.intensity = this.fireLevel * (90 + Math.random() * 40) + (state?.ember ? 30 : 0);
    this.nightEffects?.update(t, dt, state || { smoke: false, ember: false }, camPos);
    this.fireBudget=burst?Math.min(4,this.fireBudget+dt*this.fireRate):0;
    for (const p of this.particles) {
      if (p.life <= 0) {
        if (this.fireBudget>=1) {
          this.fireBudget--;
          p.life = 0.9 + Math.random() * 0.4;
          p.s.position.copy(this.mouth);
          const speed = 13 + Math.random() * 7, spread = (Math.random() - 0.5) * 2.2;
          p.v.set(DRAGON_AXIS.ux * speed - DRAGON_AXIS.uz * spread, 0.5 + Math.random() * 1.5, DRAGON_AXIS.uz * speed + DRAGON_AXIS.ux * spread);
          p.s.visible = true;
        } else {
          p.s.visible = false;
          continue;
        }
      }
      p.life -= dt;
      p.s.position.addScaledVector(p.v, dt);
      p.v.y += dt * 2.5;
      const k = 1 - p.life / 1.3;
      p.s.scale.setScalar(0.35 + k * 2.6);
      p.s.material.opacity = Math.max(0, 1 - k) * 0.9;
      p.s.material.color.setRGB(1, 0.85 - k * 0.6, 0.4 - k * 0.4);
    }
  }
}
