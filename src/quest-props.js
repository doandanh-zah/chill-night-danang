import { inFootprint } from './interiors.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAP } from './config.js';
import { BIKE } from './bike.js';
import { SITE_SIZE, BIKE_SLOTS } from './quest-sites.js';

// Procedural models for the quest: rental bikes, rack, vending machine, wet bag,
// ghostly ferry landing with three searchable containers, hairpin and paper lantern.
// Everything is attached under world.group via world.add(), so World.dispose()
// frees it with the rest of the round. Materials come from world.mat() so they
// share A's lightmap. No lights, timers or listeners are created here.
//
// Hook for A (optional): world.questAnchors?.shrineOffering -> {x, y, z} lets the
// placed hairpin sit on the real altar model instead of the fallback height.

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function label(lines, w, h, bg, fg, font = 'bold 34px Arial') {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  c.fillStyle = fg;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  lines.forEach((l, i) => {
    c.font = l.font || font;
    c.fillText(l.text ?? l, w / 2, ((i + 0.5) * h) / lines.length);
  });
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function machineFace() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const c = canvas.getContext('2d');
  c.fillStyle = '#1b2830';
  c.fillRect(0, 0, 256, 512);
  c.fillStyle = '#0c1418';
  c.fillRect(18, 28, 160, 330);
  const cans = ['#c8302b', '#e0b33a', '#2e7fc1', '#3d9a5b', '#f2f2ea', '#a24db3'];
  for (let r = 0; r < 5; r++)
    for (let k = 0; k < 4; k++) {
      c.fillStyle = cans[(r * 4 + k) % cans.length];
      c.fillRect(30 + k * 37, 44 + r * 62, 26, 46);
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fillRect(33 + k * 37, 47 + r * 62, 5, 40);
    }
  c.fillStyle = '#9fb7c0';
  for (let i = 0; i < 8; i++) c.fillRect(196, 50 + i * 30, 40, 16);
  c.fillStyle = '#d7e6c2';
  c.fillRect(196, 310, 40, 40);
  c.fillStyle = '#0a0f12';
  c.fillRect(205, 322, 22, 6); // coin slot
  c.fillStyle = '#0a0f12';
  c.fillRect(30, 400, 150, 60); // dispensing flap
  c.font = 'bold 22px Arial';
  c.fillStyle = '#e9f1f3';
  c.textAlign = 'center';
  c.fillText('NƯỚC MÁT', 98, 384);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Merge a group's direct mesh children that share a material into one mesh, so a
// bike or the rack costs a handful of draw calls instead of dozens. Nested groups
// (wheels, steering, lids, doors) stay separate because they animate.
function mergeStatic(group) {
  const byMat = new Map();
  for (const o of group.children) if (o.isMesh && !o.isInstancedMesh) (byMat.get(o.material) || byMat.set(o.material, []).get(o.material)).push(o);
  for (const [mat, meshes] of byMat) {
    if (meshes.length < 2) continue;
    const geos = meshes.map((m) => {
      m.updateMatrix();
      const g = m.geometry.clone();
      g.applyMatrix4(m.matrix);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      return g;
    });
    const merged = mergeGeometries(geos, false);
    // Sources were never rendered, so they hold no GPU buffers.
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    for (const m of meshes) group.remove(m);
    group.add(new THREE.Mesh(merged, mat));
  }
}

export class QuestProps {
  constructor(world, quest) {
    this.world = world;
    this.L = world.level;
    this.quest = quest;
    const low = world.quality === 'low';
    this.low = low;
    const root = new THREE.Group();
    root.name = 'quest-props';
    world.add(root);
    this.root = root;
    const m = (p) => world.mat(p);
    this.mats = {
      // Fleet colour is light and slightly self-lit (reflective paint) so bikes read at night.
      frame: m({ color: 0x4cc2b0, roughness: 0.4, metalness: 0.25, emissive: 0x0d3a33, emissiveIntensity: 0.6 }),
      steel: m({ color: 0x9aa3a6, roughness: 0.35, metalness: 0.8 }),
      rubber: m({ color: 0x151515, roughness: 0.9 }),
      seat: m({ color: 0x2a2320, roughness: 0.7 }),
      basket: m({ color: 0x3a4044, roughness: 0.6, metalness: 0.5, wireframe: true }),
      wood: m({ color: 0x5b3b25, roughness: 0.9 }),
      oldWood: m({ color: 0x4a4038, roughness: 0.95 }),
      tar: m({ color: 0x1d1a16, roughness: 0.6 }),
      tin: m({ color: 0x6d7570, roughness: 0.7, metalness: 0.4, side: THREE.DoubleSide }),
      cloth: m({ color: 0x5a6a62, roughness: 0.35 }),
      paper: m({ color: 0xd8c7a5, roughness: 0.9 }),
      silver: m({ color: 0xd9dde0, roughness: 0.2, metalness: 1 }),
      puddle: m({ color: 0x05080b, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.75 }),
      lantern: m({ color: 0xd9786d, roughness: 0.8, emissive: 0x000000, side: THREE.DoubleSide }),
      lanternLit: m({ color: 0xffb36b, roughness: 0.8, emissive: 0xff8a3a, emissiveIntensity: 1.2, side: THREE.DoubleSide }),
      lamp: new THREE.MeshBasicMaterial({ color: 0xfff1c4 }),
    };
    this.spokeMat = new THREE.MeshBasicMaterial({ color: 0x5d6567, wireframe: true, transparent: true, opacity: 0.35 });
    this.glow = new THREE.SpriteMaterial({ map: world.tex.glowWarm, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.bikeParts = this.bikeGeometry();
    this.bikes = quest.bikes.map(() => this.buildBike());
    this.buildInteriors();
    this.machines = [];
    quest.sites.machines.forEach((s) => this.buildMachine(s));
    quest.sites.stations.forEach((s) => this.buildStation(s));
    this.buildHome(quest.sites.home);
    this.buildBag(quest.sites.bag);
    this.buildFerry(quest.sites.ferry);
    this.hairpin = this.buildHairpin();
    this.brassKey = this.add(new THREE.Group());
    this.brassKey.name = 'dropped-brass-key';
    const keyMat = world.mat({ color: 0xd5b452, metalness: 0.65, roughness: 0.4, emissive: 0x342600, emissiveIntensity: 0.5 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 5, 12), keyMat);
    ring.rotation.x = Math.PI / 2;
    this.brassKey.add(ring);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.25), keyMat);
    stem.position.z = 0.18;
    this.brassKey.add(stem);
    for (const z of [0.23, 0.29]) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.035, 0.03), keyMat);
      tooth.position.set(0.04, 0, z);
      this.brassKey.add(tooth);
    }
    this.brassKey.visible = false;
    this.lantern = this.buildLantern();
    this.floater = this.buildLantern(true);
    this.floater.visible = false;
    this.floatT = 0;
  }

  buildInteriors() {
    const houses = this.L.interiors;
    // Compatibility with main's merged OSM city meshes. C can skip these OSM
    // IDs at source using level.interiors; only city chunks are filtered here.
    this.carvedTriangles = 0;
    for (const chunk of this.world.cityChunks || [])
      chunk.group.traverse((o) => {
        if (!o.isMesh || !o.geometry?.index) return;
        const g = o.geometry,
          p = g.attributes.position,
          indices = g.index.array,
          keep = [];
        for (let i = 0; i < indices.length; i += 3) {
          const a = indices[i],
            b = indices[i + 1],
            c = indices[i + 2];
          const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3,
            z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3;
          if (houses.some((h) => inFootprint(h, x, z, 0.35))) {
            this.carvedTriangles++;
            continue;
          }
          keep.push(a, b, c);
        }
        if (keep.length !== indices.length) {
          g.setIndex(keep);
          g.computeBoundingSphere();
        }
      });
    const plaster = this.world.mat({ color: 0x716c5d, roughness: 1, side: THREE.DoubleSide });
    const floor = this.world.mat({ color: 0x46403b, roughness: 1, side: THREE.DoubleSide });
    const box = (x, y, z, w, h, d, mat, parent) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };
    this.interiorViews = [];
    for (const h of houses) {
      const group = this.add(new THREE.Group());
      group.name = `interior-${h.osmId}`;
      const shape = new THREE.Shape(h.footprint.slice(0, -1).map(([x, z]) => new THREE.Vector2(x, -z)));
      for (const y of [0.02, 3.2]) {
        const geo = new THREE.ShapeGeometry(shape);
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, floor);
        mesh.position.y = y;
        group.add(mesh);
      }
      for (const w of h.walls) {
        const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
        const mesh = box((w.a[0] + w.b[0]) / 2, 1.6, (w.a[1] + w.b[1]) / 2, len, 3.2, 0.2, plaster, group);
        mesh.rotation.y = -Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]);
      }
      const d = h.door;
      const door = box(d.x, 1.35, d.z, d.width, 2.7, 0.18, this.mats.oldWood, group);
      door.rotation.y = -Math.atan2(d.uz, d.ux);
      box(d.x, 2.95, d.z, d.width, 0.5, 0.22, plaster, group).rotation.y = door.rotation.y;
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.3, 0.35),
        new THREE.MeshBasicMaterial({ map: label([`NHÀ / HOUSE ${h.id + 1}`], 384, 96, '#25241e', '#dbc793'), side: THREE.DoubleSide }),
      );
      sign.position.set(d.x + d.nx * 0.25, 2.65, d.z + d.nz * 0.25);
      sign.rotation.y = Math.atan2(d.nx, d.nz);
      group.add(sign);
      const cabinets = h.searches.map((p) => box(p.x, 0.43, p.z, 0.5, 0.85, 0.4, this.mats.wood, group));
      for (const p of h.pads) {
        const cord = box(p.x, 1.7, p.z, 0.06, 2.4, 0.06, this.mats.silver, group);
        box(p.x, 0.55, p.z, 0.15, 0.15, 0.15, this.mats.lamp, group);
        cord.name = 'bell-cord';
      }
      box(h.desk.x, 0.65, h.desk.z, 0.8, 0.12, 0.55, this.mats.paper, group);
      group.remove(door);
      door.geometry.dispose();
      mergeStatic(group);
      // Keep the door separate so its disappearance cannot remove other walls.
      const movingDoor = box(d.x, 1.35, d.z, d.width, 2.7, 0.18, this.mats.oldWood, group);
      movingDoor.rotation.y = -Math.atan2(d.uz, d.ux);
      // Remove the duplicate before merging by avoiding the first door below.
      this.interiorViews.push({ house: h, group, door: movingDoor, cabinets });
    }
  }

  add(obj, parent = this.root) {
    parent.add(obj);
    return obj;
  }

  rod(a, b, r, mat, parent, geoCache) {
    const len = a.distanceTo(b);
    const geo = geoCache ?? new THREE.CylinderGeometry(r, r, len, 6);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    parent.add(mesh);
    return mesh;
  }

  // Shared geometry for the rental fleet (forward = local -Z, matching yaw).
  bikeGeometry() {
    const seg = this.low ? 14 : 22;
    return {
      tyre: new THREE.TorusGeometry(0.33, 0.028, 6, seg).rotateY(Math.PI / 2),
      rim: new THREE.TorusGeometry(0.3, 0.008, 4, seg).rotateY(Math.PI / 2),
      spokes: new THREE.CircleGeometry(0.3, this.low ? 8 : 12).rotateY(Math.PI / 2),
      hub: new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8).rotateZ(Math.PI / 2),
      seat: new THREE.BoxGeometry(0.15, 0.06, 0.27),
      basket: new THREE.BoxGeometry(0.38, 0.24, 0.3, 3, 2, 3),
      lamp: new THREE.CylinderGeometry(0.045, 0.04, 0.07, 10).rotateX(Math.PI / 2),
      fender: new THREE.CylinderGeometry(0.36, 0.36, 0.06, 12, 1, true, 0, Math.PI * 0.75).rotateZ(Math.PI / 2),
      plate: new THREE.BoxGeometry(0.16, 0.1, 0.01),
      chainring: new THREE.TorusGeometry(0.09, 0.009, 4, seg).rotateY(Math.PI / 2),
      crankArm: new THREE.BoxGeometry(0.018, 0.17, 0.028),
      pedal: new THREE.BoxGeometry(0.1, 0.022, 0.065),
    };
  }

  buildBike() {
    const g = new THREE.Group();
    g.name = 'rental-bike';
    const P = this.bikeParts,
      M = this.mats;
    const wheel = (z) => {
      const w = new THREE.Group();
      w.position.set(0, 0.35, z);
      w.add(new THREE.Mesh(P.tyre, M.rubber), new THREE.Mesh(P.rim, M.steel), new THREE.Mesh(P.hub, M.steel));
      const spokes = new THREE.Mesh(P.spokes, this.spokeMat);
      w.add(spokes);
      g.add(w);
      return w;
    };
    const rear = wheel(0.55);
    const steerGroup = new THREE.Group();
    steerGroup.position.set(0, 0, -0.42);
    g.add(steerGroup);
    const front = wheel(0);
    steerGroup.add(front);
    front.position.set(0, 0.35, -0.13);
    const bb = V(0, 0.33, 0.12),
      seatTop = V(0, 0.92, 0.2),
      head = V(0, 0.9, -0.4),
      headLow = V(0, 0.72, -0.42);
    this.rod(bb, seatTop, 0.022, M.frame, g);
    this.rod(bb, headLow, 0.026, M.frame, g); // step-through down tube
    this.rod(V(0, 0.55, 0.16), V(0, 0.8, -0.41), 0.02, M.frame, g);
    this.rod(bb, V(0, 0.35, 0.55), 0.016, M.frame, g);
    this.rod(V(0, 0.86, 0.19), V(0, 0.35, 0.55), 0.014, M.frame, g);
    this.rod(V(0, 0.35, 0.55), V(0.06, 0.35, 0.55), 0.01, M.steel, g);
    // Fork, stem and swept-back city handlebar turn with the front wheel.
    this.rod(V(0, 0.95, 0.02), V(0, 0.35, -0.13), 0.018, M.steel, steerGroup);
    this.rod(V(0, 0.95, 0.02), V(0, 1.06, 0.05), 0.016, M.steel, steerGroup);
    this.rod(V(-0.3, 1.08, 0.14), V(0.3, 1.08, 0.14), 0.014, M.steel, steerGroup);
    this.rod(V(-0.3, 1.08, 0.14), V(-0.3, 1.08, 0.24), 0.02, M.rubber, steerGroup);
    this.rod(V(0.3, 1.08, 0.14), V(0.3, 1.08, 0.24), 0.02, M.rubber, steerGroup);
    const basket = new THREE.Mesh(P.basket, M.basket);
    basket.position.set(0, 0.98, -0.2);
    steerGroup.add(basket);
    const lamp = new THREE.Mesh(P.lamp, M.lamp);
    lamp.position.set(0, 0.92, -0.36);
    steerGroup.add(lamp);
    const glow = new THREE.Sprite(this.glow);
    glow.scale.setScalar(0.35);
    glow.position.set(0, 0.92, -0.42);
    steerGroup.add(glow);
    const fender = new THREE.Mesh(P.fender, M.frame);
    fender.position.set(0, 0.35, 0.55);
    fender.rotation.x = -0.4;
    g.add(fender);
    const seat = new THREE.Mesh(P.seat, M.seat);
    seat.position.set(0, 0.96, 0.22);
    g.add(seat);
    const plate = new THREE.Mesh(P.plate, M.paper);
    plate.position.set(0, 0.62, 0.74);
    g.add(plate);
    // Cranks turn with the wheels; pedals stay level under the rider's feet.
    const crank = new THREE.Group();
    crank.position.copy(bb);
    g.add(crank);
    const ring = new THREE.Mesh(P.chainring, M.steel);
    ring.position.x = 0.045;
    crank.add(ring);
    const pedals = [-1, 1].map((side) => {
      const arm = new THREE.Group();
      arm.rotation.x = side < 0 ? 0 : Math.PI;
      crank.add(arm);
      const rod = new THREE.Mesh(P.crankArm, M.steel);
      rod.position.set(side * 0.07, -0.085, 0);
      arm.add(rod);
      const pedal = new THREE.Group();
      pedal.position.set(side * 0.125, -0.17, 0);
      pedal.add(new THREE.Mesh(P.pedal, M.rubber));
      arm.add(pedal);
      return { arm, pedal };
    });
    // Anchors for the rider pose (PlayerView.ride). Bike-left (-x) is the
    // rider's left; the lamp anchor's +z looks down the road.
    const mark = (parent, x, y, z) => {
      const o = new THREE.Object3D();
      o.position.set(x, y, z);
      parent.add(o);
      return o;
    };
    const lampMark = mark(steerGroup, 0, 0.92, -0.37);
    lampMark.rotation.y = Math.PI;
    const marks = {
      seat: mark(g, 0, 0.99, 0.22),
      gripL: mark(steerGroup, -0.29, 1.08, 0.2),
      gripR: mark(steerGroup, 0.29, 1.08, 0.2),
      pedalL: pedals[0].pedal,
      pedalR: pedals[1].pedal,
      lamp: lampMark,
    };
    for (const part of [g, steerGroup, front, rear]) mergeStatic(part);
    this.add(g);
    return { group: g, front, rear, steer: steerGroup, glow, crank, pedals, marks, spin: 0, lastX: 0, lastZ: 0, steerAngle: 0 };
  }

  // Rendered bike of the given rider, for PlayerView.ride; null when on foot.
  bikeViewOf(id) {
    const i = this.quest.bikes.findIndex((b) => b.rider === id);
    return i < 0 ? null : this.bikes[i];
  }

  buildMachine(s) {
    const g = new THREE.Group();
    g.name = 'vending-machine';
    const { w, d } = SITE_SIZE.machine;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, 1.85, d), this.world.mat({ color: 0xb8322c, roughness: 0.5, metalness: 0.3 }));
    body.position.y = 0.95;
    g.add(body);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.9, 1.7),
      new THREE.MeshStandardMaterial({ map: machineFace(), emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0.0, roughness: 0.3 }),
    );
    face.material.emissiveMap = face.material.map;
    face.material.emissiveIntensity = 0.55;
    face.position.set(0, 0.97, d / 2 + 0.006);
    g.add(face);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.06, d + 0.12), this.mats.steel);
    roof.position.y = 1.9;
    g.add(roof);
    // Scattered coins appear in front once it has been shaken.
    const coins = new THREE.Group();
    const coinGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.006, 10);
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(coinGeo, this.mats.steel);
      c.position.set(-0.25 + i * 0.09, 0.004, d / 2 + 0.25 + (i % 3) * 0.07);
      coins.add(c);
    }
    mergeStatic(coins);
    coins.visible = false;
    g.add(coins);
    g.position.set(s.x, this.L.heightAt(s.x, s.z), s.z);
    g.rotation.y = s.rot;
    this.machines.push({ group: g, face, coins });
    this.add(g);
  }

  buildHome(s) {
    const g = new THREE.Group();
    g.name = 'rented-house-door';
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.25, 0.08), this.mats.oldWood);
    door.position.y = 1.125;
    g.add(door);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.45), new THREE.MeshBasicMaterial({ map: label([
      { text: 'NHÀ VEN SÔNG', font: 'bold 40px Arial' },
      { text: '17', font: 'bold 38px Arial' },
    ], 512, 192, '#d5ccb5', '#252820') }));
    sign.position.set(0, 2.55, 0.08);
    g.add(sign);
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.1), this.mats.steel);
    lock.position.set(0.4, 1, 0.1);
    g.add(lock);
    g.position.set(s.x, this.L.heightAt(s.x, s.z), s.z);
    g.rotation.y = s.rot;
    this.add(g);
  }

  buildStation(s) {
    const g = new THREE.Group();
    g.name = 'bike-rental-rack';
    const { w, d } = SITE_SIZE.station;
    const back = -d / 2 + 0.2;
    // Rack rail with wheel slots, against the back of the footprint.
    this.rod(V(-w / 2, 0.55, back), V(w / 2, 0.55, back), 0.03, this.mats.steel, g);
    this.rod(V(-w / 2, 0.25, back), V(w / 2, 0.25, back), 0.025, this.mats.steel, g);
    for (const x of [-w / 2, w / 2]) this.rod(V(x, 0, back), V(x, 0.6, back), 0.035, this.mats.steel, g);
    for (const o of BIKE_SLOTS) {
      this.rod(V(o - 0.06, 0.05, back), V(o - 0.06, 0.5, back + 0.25), 0.012, this.mats.steel, g);
      this.rod(V(o + 0.06, 0.05, back), V(o + 0.06, 0.5, back + 0.25), 0.012, this.mats.steel, g);
    }
    // Post with sign and an honesty cash box (fictional private rental, not the city system).
    const px = w / 2 + 0.25;
    this.rod(V(px, 0, back), V(px, 2.1, back), 0.04, this.mats.steel, g);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.62),
      new THREE.MeshStandardMaterial({
        map: label(
          [
            { text: 'CHO THUÊ XE ĐẠP', font: 'bold 40px Arial' },
            { text: '10.000đ / lượt', font: 'bold 46px Arial' },
            { text: 'Bỏ tiền vào hộp · tự lấy xe', font: '30px Arial' },
            { text: 'Trả xe: hoàn 5.000đ', font: '30px Arial' },
          ],
          512,
          352,
          '#e8e1c8',
          '#1d3b36',
        ),
        roughness: 0.8,
        emissive: 0xffffff,
        emissiveIntensity: 0.28, // small solar-charged backlight
      }),
    );
    sign.material.emissiveMap = sign.material.map;
    sign.position.set(px, 1.75, back + 0.05);
    g.add(sign);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.2), this.world.mat({ color: 0x2b5d55, roughness: 0.5, metalness: 0.5 }));
    box.position.set(px, 1.05, back + 0.13);
    g.add(box);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.01), new THREE.MeshBasicMaterial({ color: 0x050505 }));
    slot.position.set(px, 1.15, back + 0.235);
    g.add(slot);
    mergeStatic(g);
    g.position.set(s.x, this.L.heightAt(s.x, s.z), s.z);
    g.rotation.y = s.rot;
    this.add(g);
  }

  buildBag(s) {
    const g = new THREE.Group();
    g.name = 'wet-bag';
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.55, 18), this.mats.puddle);
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.y = 0.012;
    puddle.scale.set(1, 0.7, 1);
    g.add(puddle);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), this.mats.cloth);
    body.scale.set(1.3, 0.55, 0.85);
    body.position.y = 0.12;
    g.add(body);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.26), this.mats.cloth);
    flap.position.set(0, 0.22, -0.04);
    g.add(flap);
    this.rod(V(-0.2, 0.18, 0), V(0.05, 0.05, 0.3), 0.012, this.mats.cloth, g);
    const ticket = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.06), this.mats.paper);
    ticket.rotation.x = -Math.PI / 2;
    ticket.position.set(0.24, 0.015, 0.12);
    g.add(ticket);
    g.position.set(s.x, this.L.heightAt(s.x, s.z), s.z);
    g.rotation.y = s.rot;
    this.bag = { group: g, flap, body, ticket };
    this.add(g);
  }

  buildFerry(f) {
    const g = new THREE.Group();
    g.name = 'old-ferry-landing';
    const { w, d } = SITE_SIZE.hut;
    // Open waiting shelter: four posts, a sagging corrugated roof and a bench.
    for (const [x, z] of [
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [-w / 2, d / 2],
      [w / 2, d / 2],
    ])
      this.rod(V(x, 0, z), V(x, z < 0 ? 2.3 : 2.55, z), 0.06, this.mats.oldWood, g);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.04, d + 0.7, 8, 1, 4), this.mats.tin);
    roof.position.set(0, 2.45, 0);
    roof.rotation.x = 0.12;
    roof.rotation.z = 0.03;
    g.add(roof);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.06, 0.4), this.mats.oldWood);
    bench.position.set(0, 0.45, d / 2 - 0.35);
    g.add(bench);
    for (const x of [-(w - 0.8) / 2, (w - 0.8) / 2]) this.rod(V(x, 0, d / 2 - 0.35), V(x, 0.45, d / 2 - 0.35), 0.03, this.mats.oldWood, g);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, 0.36),
      new THREE.MeshStandardMaterial({ map: label([{ text: 'BẾN ĐÒ', font: 'bold 70px serif' }], 384, 115, '#5a4a3a', '#d7cfb8'), roughness: 1 }),
    );
    // Faces the promenade, where people arrive; hangs a little crooked.
    sign.position.set(0, 2.05, -d / 2 + 0.06);
    sign.rotation.z = -0.06;
    g.add(sign);
    // A short plank jetty out over the water (visual only; water stays solid).
    const jetty = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 4.2), this.mats.oldWood);
    jetty.position.set(0.6, -0.15, -d / 2 - 3.6);
    g.add(jetty);
    for (const z of [-2.2, -4.4]) for (const x of [0, 1.2]) this.rod(V(x, -2.6, -d / 2 + z), V(x, -0.1, -d / 2 + z), 0.07, this.mats.tar, g);
    // Own material: its opacity flickers independently of the bike lamps.
    const lampGlow = new THREE.Sprite(this.glow.clone());
    lampGlow.scale.setScalar(0.7);
    lampGlow.position.set(-w / 2 + 0.2, 2.1, -d / 2 + 0.1);
    g.add(lampGlow);
    this.ferryLamp = lampGlow;
    mergeStatic(g);
    g.position.set(f.x, this.L.heightAt(f.x, f.z), f.z);
    g.rotation.y = f.rot;
    this.add(g);
    this.containers = f.containers.map((c) => this.buildContainer(c));
  }

  buildContainer(c) {
    const g = new THREE.Group();
    g.name = `ferry-${c.shape}`;
    const M = this.mats;
    let open;
    if (c.shape === 'crate') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.62, 0.7), M.wood);
      box.position.y = 0.31;
      g.add(box);
      const lid = new THREE.Group();
      lid.position.set(0, 0.63, -0.35);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.05, 0.72), M.oldWood);
      plank.position.z = 0.36;
      lid.add(plank);
      g.add(lid);
      open = (t) => (lid.rotation.x = -1.9 * t);
    } else if (c.shape === 'boat') {
      // Overturned thuyền thúng: a woven basket boat coated in black tar.
      const hull = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.tar);
      hull.scale.set(0.9, 0.55, 0.65);
      hull.position.y = 0.02;
      g.add(hull);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.03, 4, 18), M.oldWood);
      rim.rotation.x = Math.PI / 2;
      rim.scale.set(0.9, 0.65, 1);
      rim.position.y = 0.03;
      g.add(rim);
      open = (t) => {
        hull.rotation.z = 0.5 * t;
        hull.position.y = 0.02 + 0.18 * t;
        rim.rotation.y = 0.5 * t;
        rim.position.y = 0.03 + 0.25 * t;
      };
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3, 0.6), M.oldWood);
      body.position.y = 0.65;
      g.add(body);
      const doors = [-1, 1].map((sx) => {
        const hinge = new THREE.Group();
        hinge.position.set(sx * 0.45, 0.65, 0.31);
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.2, 0.03), M.wood);
        leaf.position.x = -sx * 0.22;
        hinge.add(leaf);
        g.add(hinge);
        return { hinge, sx };
      });
      open = (t) => doors.forEach(({ hinge, sx }) => (hinge.rotation.y = sx * 1.6 * t));
    }
    g.position.set(c.x, this.L.heightAt(c.x, c.z), c.z);
    g.rotation.y = c.rot;
    this.add(g);
    return { group: g, open, t: 0 };
  }

  buildHairpin() {
    const g = new THREE.Group();
    g.name = 'silver-hairpin';
    this.rod(V(-0.07, 0.02, 0), V(0.07, 0.02, 0), 0.006, this.mats.silver, g);
    const flower = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), this.mats.silver);
    flower.position.set(0.075, 0.025, 0);
    g.add(flower);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.23, 20),
      new THREE.MeshBasicMaterial({ color: 0xc8d4dc, transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    g.add(ring);
    this.add(g);
    g.visible = false;
    return { group: g, ring };
  }

  buildLantern(floating = false) {
    // Lotus paper lantern: a candle cup inside two rings of petals.
    const g = new THREE.Group();
    g.name = floating ? 'released-lantern' : 'paper-lantern';
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.05, 12), this.mats.paper);
    base.position.y = 0.025;
    g.add(base);
    const petalGroup = new THREE.Group();
    g.add(petalGroup);
    for (let ring = 0; ring < 2; ring++)
      for (let i = 0; i < 8; i++) {
        const p = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16 - ring * 0.03, 4, 1, true), this.mats.lantern);
        const a = (i / 8) * Math.PI * 2 + ring * 0.4;
        const r = 0.09 - ring * 0.035;
        p.position.set(Math.cos(a) * r, 0.1 + ring * 0.02, Math.sin(a) * r);
        p.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
        petalGroup.add(p);
      }
    mergeStatic(petalGroup);
    const petals = petalGroup.children;
    const flame = new THREE.Sprite(this.glow.clone());
    flame.scale.setScalar(0.5);
    flame.position.y = 0.16;
    flame.visible = false;
    g.add(flame);
    this.add(g);
    g.visible = false;
    return { group: g, petals, flame, lit: false };
  }

  setLit(l, lit) {
    if (l.lit === lit) return;
    l.lit = lit;
    for (const p of l.petals) p.material = lit ? this.mats.lanternLit : this.mats.lantern;
    l.flame.visible = lit;
  }

  // players: Map id -> {x, z, yaw, alive, escaped, hidden}; me = local id, my = local
  // pose for the bike I ride. Called every frame after the quest state is current.
  update(time, dt, players, me, my) {
    for (const v of this.interiorViews) v.door.visible = !this.quest.unlocked.includes(v.house.id);
    const q = this.quest,
      L = this.L;
    // Bikes: parked, ridden by me (local sim pose) or by others (interpolated pose).
    q.bikes.forEach((b, i) => {
      const v = this.bikes[i];
      let x = b.x,
        z = b.z,
        yaw = b.yaw,
        steer = 0;
      if (b.rider === me && my) ({ x, z, yaw, steer } = my);
      else if (b.rider !== null) {
        const p = players.get(b.rider);
        if (p) {
          x = p.x;
          z = p.z;
          yaw = p.bikeYaw ?? b.yaw;
        }
      }
      // Ground by continuity (level.surfaceAt): odd placements under the deck stay on the street.
      v.y = b.rider === me && my?.y !== undefined ? my.y : L.surfaceAt(x, z, v.y);
      const dist = Math.hypot(x - v.lastX, z - v.lastZ);
      if (dist < 3) v.spin += dist / 0.33;
      v.lastX = x;
      v.lastZ = z;
      v.group.position.set(x, v.y, z);
      v.group.rotation.y = yaw;
      // Lean into a turn when ridden; parked bikes stand on their kickstand.
      v.steerAngle += ((b.rider === null ? 0.35 : steer * 0.35) - v.steerAngle) * Math.min(1, dt * 8);
      v.group.rotation.z = b.rider === null ? 0.08 : -v.steerAngle * 0.25;
      v.steer.rotation.y = v.steerAngle;
      v.front.rotation.x = -v.spin;
      v.rear.rotation.x = -v.spin;
      // City-bike gearing: the cranks turn a little under half as fast.
      v.crank.rotation.x = -v.spin / 2.2;
      for (const p of v.pedals) p.pedal.rotation.x = -(v.crank.rotation.x + p.arm.rotation.x);
      // The lamp glow would blind the rider's own first-person view.
      v.glow.visible = b.rider !== null && b.rider !== me;
    });
    // Bag opened: flap folded back, ticket gone.
    const opened = q.stage !== 'arrive';
    this.bag.flap.rotation.x = opened ? -2.4 : 0;
    this.bag.flap.position.y = opened ? 0.25 : 0.22;
    this.bag.ticket.visible = !opened;
    this.machines.forEach((m, i) => {
      m.coins.visible = false;
      m.face.material.emissiveIntensity = q.shakenMachines.includes(i) ? 0.12 : 0.5;
    });
    this.ferryLamp.material.opacity = 0.65 + Math.sin(time * 9 + Math.sin(time * 3.1)) * 0.25;
    this.containers.forEach((c, i) => {
      const target = q.searched.includes(i) ? 1 : 0;
      c.t += (target - c.t) * Math.min(1, dt * 4);
      c.open(c.t);
    });
    this.brassKey.visible = q.items.key.ground;
    if (q.items.key.ground) this.brassKey.position.set(q.items.key.x, L.heightAt(q.items.key.x, q.items.key.z) + 0.05, q.items.key.z);
    // Hairpin: on the ground, on the altar, or with a carrier (hidden).
    const hp = q.items.hairpin;
    const anchor = this.world.questAnchors?.shrineOffering;
    const s = q.sites.shrine;
    if (q.placed) {
      this.hairpin.group.visible = true;
      this.hairpin.ring.visible = false;
      const ax = anchor?.x ?? s.x + s.nx * 0.12,
        az = anchor?.z ?? s.z + s.nz * 0.12;
      this.hairpin.group.position.set(ax, anchor?.y ?? L.heightAt(s.x, s.z) + 1.1, az);
    } else {
      this.hairpin.group.visible = hp.ground;
      this.hairpin.ring.visible = true;
      if (hp.ground) this.hairpin.group.position.set(hp.x, L.heightAt(hp.x, hp.z) + 0.01, hp.z);
    }
    // Lantern: on the ground, carried by someone else (held in front), or floating away.
    const ln = q.items.lantern;
    this.setLit(this.lantern, ln.lit);
    this.setLit(this.floater, true);
    const holder = ln.holder !== null && ln.holder !== me ? players.get(ln.holder) : null;
    if (ln.ground) {
      this.lantern.group.visible = true;
      this.lantern.group.position.set(ln.x, L.heightAt(ln.x, ln.z), ln.z);
    } else if (holder && holder.alive && !holder.escaped && holder.hidden === null) {
      this.lantern.group.visible = true;
      const fx = -Math.sin(holder.yaw),
        fz = -Math.cos(holder.yaw);
      this.lantern.group.position.set(holder.x + fx * 0.45, (holder.gy ?? L.heightAt(holder.x, holder.z)) + 1.0, holder.z + fz * 0.45);
    } else this.lantern.group.visible = false;
    if (ln.lit) this.lantern.flame.material.opacity = 0.75 + Math.sin(time * 13) * 0.15;
    if (q.stage === 'dawn' && q.releasedAt >= 0) {
      const r = q.sites.release[q.releasedAt];
      this.floatT += dt;
      const out = 1.5 + this.floatT * 0.45;
      this.floater.group.visible = true;
      this.floater.group.position.set(
        r.x - r.nx * out + Math.sin(this.floatT * 0.7) * 0.4,
        MAP.waterY + 0.05 + Math.sin(this.floatT * 1.9) * 0.03,
        r.z - r.nz * out,
      );
      this.floater.group.rotation.y = this.floatT * 0.2;
    }
  }
}

export const BIKE_EYE = BIKE.eye;
