import { placeInteriors, collideInteriors, interiorLOS } from './interiors.js';
import { CELL, MAP } from './config.js';
import { mulberry32 } from './rng.js';
import { CITY, DRAGON_AXIS, dragonFrame, bounds, inside, closestSegment } from './geography.js';
import { APEC, APEC_SUPPORTS, MUSEUM_FOOTPRINTS, rectangle } from './landmark-data.js';
import { STREET_DETAILS } from './street-layout.js';
import { BIKE_SIZE, navigationClear, wallSite } from './object-placement.js';
import { placeQuestSites, SITE_SIZE } from './quest-sites.js';
import { inCarriageway, onFootway, isWalkingStreet, riversidePark, inParkLawn, bankDistance, PARK_WALK } from './street-space.js';

export const BUILDING = 0,
  STREET = 1,
  ALLEY = 2,
  PROMENADE = 3,
  WATER = 4,
  BRIDGE = 5,
  PIER = 6;
export const LIGHT_OFF = 0,
  LIGHT_ON = 1,
  LIGHT_FLICKER = 2;
const LOCKER = { w: 0.9, d: 0.55, h: 1.9 },
  DESK = { w: 1.2, d: 0.7, h: 0.72 };
export const PROPS = { LOCKER, DESK };
const OPEN_KINDS = new Set([STREET, ALLEY, PROMENADE, BRIDGE, PIER]);
export const bridgeFrame = dragonFrame;

// Real geography is static. Seed only controls objectives, hiding and blackout.
export function generateLevel(seed) {
  const rng = mulberry32(seed),
    L = new Level(MAP.W, MAP.H, seed),
    K = L.kind;
  L.geography = CITY;
  L.frame = dragonFrame();
  const f = L.frame;
  // Unmapped land is ground, never invented rows of tube houses.
  K.fill(ALLEY);
  function polygon(points, kind, solid = false) {
    const b = bounds(points);
    for (let z = Math.max(0, Math.floor(b.z0 / CELL)); z <= Math.min(L.H - 1, Math.ceil(b.z1 / CELL)); z++)
      for (let x = Math.max(0, Math.floor(b.x0 / CELL)); x <= Math.min(L.W - 1, Math.ceil(b.x1 / CELL)); x++)
        if (inside((x + 0.5) * CELL, (z + 0.5) * CELL, points)) {
          K[z * L.W + x] = kind;
          if (solid) L.polyCell[z * L.W + x] = 1;
        }
  }
  for (const w of CITY.waters) {
    polygon(w.points, WATER);
    for (const h of w.holes || []) polygon(h, ALLEY);
  }
  for (const p of CITY.piers) polygon(p.points, PIER);
  for (const p of CITY.parks) polygon(p.points, PROMENADE);
  function corridor(a, b, width, kind, landOnly = false) {
    const r = width / 2,
      x0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - r) / CELL)),
      x1 = Math.min(L.W - 1, Math.ceil((Math.max(a[0], b[0]) + r) / CELL));
    const z0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - r) / CELL)),
      z1 = Math.min(L.H - 1, Math.ceil((Math.max(a[1], b[1]) + r) / CELL));
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const c = z * L.W + x;
        if (landOnly && (K[c] === WATER || K[c] === PIER)) continue;
        if (closestSegment((x + 0.5) * CELL, (z + 0.5) * CELL, a, b).d <= r + CELL * 0.15) K[c] = kind;
      }
  }
  const foot = (r) => ['footway', 'path', 'pedestrian', 'steps', 'cycleway'].includes(r.kind);
  for (const road of CITY.roads) {
    if (road.bridge) continue;
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1],
        b = road.points[i];
      corridor(a, b, road.width + 6, PROMENADE, true);
      corridor(a, b, road.width, foot(road) ? PROMENADE : STREET, true);
    }
  }
  // Buildings stay in the 4 m navigation grid for pathing, but collide and block
  // sight with their real outlines (indexSolids), as they are drawn.
  const solids = [];
  for (const b of CITY.buildings) if (b.id !== APEC.id) solids.push({ points: b.points, id: b.id });
  // Open pavilion: only its supports obstruct navigation. Museum rooms use
  // the same curated footprints in rendering and collision before placing props.
  solids.push(...MUSEUM_FOOTPRINTS);
  for (const [x, z] of APEC_SUPPORTS) solids.push(rectangle(x, z, 4, 4));
  for (const p of solids) polygon(p.points || p, BUILDING, true);
  // True-scale deck and accessible approaches; the central dragon median is solid.
  const a = f.world(f.start - f.rampWest),
    b = f.world(f.end + f.rampEast);
  corridor([a.x, a.z], [b.x, b.z], 38, BRIDGE);
  // The dragon's spine down the middle of the deck.
  // Exact footprint for collision; the cells it touches leave the grid. (A
  // round-capped corridor used to leave 4 m invisible blocks past both ends.)
  {
    const a0 = f.world(f.start + 4, -1.7),
      a1 = f.world(f.end - 4, -1.7),
      b1 = f.world(f.end - 4, 1.7),
      b0 = f.world(f.start + 4, 1.7);
    solids.push({ points: [a0, a1, b1, b0].map((p) => [p.x, p.z]), bridge: true });
    for (let u = f.start + 4; u <= f.end - 4; u += 0.5)
      for (let d = -1.7; d <= 1.7; d += 0.85) {
        const p = f.world(u, d),
          c = L.cellAt(p.x, p.z);
        K[c] = BUILDING;
        L.polyCell[c] = 1;
      }
  }
  // Where the deck is above the street (the east end crosses the riverside
  // streets about 7 m up), its sides are solid for everyone: a parapet on the
  // deck, an embankment or fenced-off ground below (city.js draws the fence).
  // Nobody steps metres up or down sideways, and the one-level navigation grid
  // and the physics agree. Its cells leave the grid along both edges.
  for (let s = f.start - f.rampWest; s < f.end + f.rampEast; s += 2) {
    const e = Math.min(f.end + f.rampEast, s + 2),
      a = f.world(s),
      b = f.world(e);
    if (Math.max(f.heightAt(a.x, a.z), f.heightAt(b.x, b.z)) < 0.45) continue;
    for (const side of [-1, 1]) {
      const d0 = side * (f.halfW + 0.15),
        d1 = side * (f.halfW + 3);
      const band = [f.world(s, d0), f.world(e, d0), f.world(e, d1), f.world(s, d1)].map((p) => [p.x, p.z]);
      solids.push({ points: band, bridge: true });
      for (let u = s; u <= e; u += 1) {
        const p = f.world(u, side * (f.halfW + 0.3)),
          c = L.cellAt(p.x, p.z);
        if (K[c] !== WATER) {
          K[c] = BUILDING;
          L.polyCell[c] = 1;
        }
      }
    }
  }
  L.indexSolids(solids);
  L.bridge = { x0: f.deckX0, x1: f.deckX1, z0: f.zc - 19, z1: f.zc + 19 };
  const head = f.world(f.end - 8, 10);
  L.exit = { ...head, nx: -DRAGON_AXIS.ux, nz: -DRAGON_AXIS.uz, cell: L.cellAt(head.x, head.z) };
  const statue = CITY.landmarks.find((l) => /Ca Chep Hoa Rong|Cá Chép/i.test(l.name));
  if (!statue) throw new Error('OSM extract is missing the carp statue');
  L.statue = { x: statue.point[0], z: statue.point[1] };
  // Love pier footprint is supplied by the river bank outline, adjacent to the statue.
  L.pier = null;
  for (let z = 0; z < L.H; z++)
    for (let x = 0; x < L.W; x++) {
      const c = z * L.W + x;
      if (x < 2 || z < 2 || x > L.W - 3 || z > L.H - 3) K[c] = BUILDING;
    }
  // Only the component reachable from the bridge is playable; don't let AI wake on
  // isolated terraces/islands or peers choose an unreachable objective.
  const reachable = L.bfs(L.exit.cell);
  L.walkable = [];
  for (let c = 0; c < K.length; c++)
    if (L.isOpen(c)) {
      if (reachable[c] >= 1e9) {
        K[c] = BUILDING;
        L.polyCell[c] = 0; // sealed pockets are solid as whole cells
      }
      else L.walkable.push(c);
    }
  const bank = (c) => (L.center(c)[0] < DRAGON_AXIS.cx ? 'w' : 'e');
  const anchor = f.world(f.start - f.rampWest + 35, 55);
  let spawn = L.walkable
    .filter((c) => bank(c) === 'w' && K[c] !== BRIDGE)
    .sort((a, b) => {
      const da = L.center(a),
        db = L.center(b);
      return Math.hypot(da[0] - anchor.x, da[1] - anchor.z) - Math.hypot(db[0] - anchor.x, db[1] - anchor.z);
    });
  const doorsteps = spawn.filter((c) => L.solidSides(c).some(([nx, nz]) => L.kindAt((c % L.W) - nx, Math.floor(c / L.W) - nz) === BUILDING) && navigationClear(L, ...L.center(c), 2.8, 2.8));
  if (doorsteps.length) spawn = doorsteps;
  L.spawnCell = spawn[rng.int(Math.min(8, spawn.length))];
  const used = new Set([L.spawnCell, L.exit.cell]);
  const signals = new Set();
  for (const s of STREET_DETAILS.filter((s) => s.kind === 'traffic_signals')) {
    for (const side of [1, -1]) {
      const x = s.x - s.uz * (s.width / 2 + 1.25) * side,
        z = s.z + s.ux * (s.width / 2 + 1.25) * side,
        c = L.cellAt(x, z);
      if (!L.isOpen(c) || K[c] === BRIDGE || signals.has(c) || L.cellDist(c, L.spawnCell) < 3) continue;
      signals.add(c);
      used.add(c);
      L.props.push({ type: 'signal', x, z, ux: s.ux * side, uz: s.uz * side, r: 0.12, id: s.id });
      break;
    }
  }
  const cand = L.walkable.filter(
    (c) =>
      c % L.W > 10 &&
      c % L.W < L.W - 11 &&
      Math.floor(c / L.W) > 10 &&
      Math.floor(c / L.W) < L.H - 11 &&
      K[c] !== BRIDGE &&
      K[c] !== WATER &&
      L.solidSides(c).some(([nx, nz]) => L.kindAt((c % L.W) - nx, Math.floor(c / L.W) - nz) === BUILDING),
  );
  const spawnRoutes = L.bfs(L.spawnCell);
  // One story instead of six identical altars: bag, cash, rental rack, the old
  // ferry landing, the mother's shrine and river release points (quest-sites.js).
  L.quest = placeQuestSites(L, rng, used, spawnRoutes);
  placeInteriors(L, used);
  // Enterable houses collide through their own walls and doorway (interiors.js).
  for (const h of L.interiors) L.disableSolid(h.osmId);
  const sh = L.quest.shrine;
  // World still renders ritual sites from L.fuses; keep that contract for A.
  L.fuses.push({ id: 0, cell: sh.cell, x: sh.x, z: sh.z, nx: sh.nx, nz: sh.nz, rot: sh.rot, style: 'shrine', role: 'mother-shrine' });
  addQuestProps(L);
  // Preserve hiding and local street furniture, sparse enough for a kilometre map.
  let lockers = 0,
    desks = 0,
    bikes = 0;
  for (const c of rng.shuffle([...cand])) {
    if (used.has(c) || L.cellDist(c, L.spawnCell) < 3) continue;
    const sides = L.solidSides(c).filter(([nx, nz]) => L.kindAt((c % L.W) - nx, Math.floor(c / L.W) - nz) === BUILDING);
    if (!sides.length) continue;
    const [nx, nz] = rng.pick(sides),
      [cx, cz] = L.center(c),
      r = rng();
    if ((lockers < 30 || desks < 20) && r < 0.1) {
      const type = lockers < 30 && (r < 0.06 || desks >= 20) ? 'locker' : 'desk',
        p = PROPS[type === 'locker' ? 'LOCKER' : 'DESK'];
      const site = wallSite(L, c, nx, nz, p.w, p.d);
      if (!site) continue;
      const { x, z } = site;
      L.hides.push({
        id: L.hides.length,
        type,
        cell: c,
        x,
        z,
        nx,
        nz,
        exitX: x + nx * (p.d / 2 + 0.7),
        exitZ: z + nz * (p.d / 2 + 0.7),
      });
      used.add(c);
      if (type === 'locker') lockers++;
      else desks++;
    } else if (r < 0.15 && K[c] !== PROMENADE && bikes < 120) {
      // Park parallel to the frontage. Check mirrors, both wheels and the whole
      // body against actual building outlines and navigation, not only its centre.
      const rot = Math.atan2(nz, -nx),
        x = cx - nx * 0.65,
        z = cz - nz * 0.65;
      if (!navigationClear(L, x, z, BIKE_SIZE.width, BIKE_SIZE.depth, rot)) continue;
      const w = Math.abs(Math.cos(rot)) * BIKE_SIZE.width + Math.abs(Math.sin(rot)) * BIKE_SIZE.depth;
      const d = Math.abs(Math.sin(rot)) * BIKE_SIZE.width + Math.abs(Math.cos(rot)) * BIKE_SIZE.depth;
      if (L.props.some((p) => Math.hypot(p.x - x, p.z - z) < 1.8)) continue;
      L.props.push({ type: 'bike', x, z, rot, color: rng.int(5), w, d });
      used.add(c);
      bikes++;
    }
  }
  // Sample the actual roads, not arbitrary grid columns.
  const lampCells = new Set();
  for (const road of CITY.roads) {
    if (foot(road) || road.bridge) continue;
    const riverside = /Bạch Đằng|Trần Hưng Đạo|Chương Dương/.test(road.name);
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1],
        b = road.points[i],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]),
        ux = (b[0] - a[0]) / len,
        uz = (b[1] - a[1]) / len;
      for (let d = 12; d < len; d += 30)
        for (const side of [-1, 1]) {
          const edge = road.width / 2 + 1.5,
            x = a[0] + ux * d - uz * edge * side,
            z = a[1] + uz * d + ux * edge * side;
          if (x < 12 || z < 12 || x > L.size.x - 12 || z > L.size.z - 12) continue;
          const c = L.cellAt(x, z);
          if (!L.isOpen(c) || used.has(c) || lampCells.has(c)) continue;
          // At junctions the kerb line of one road runs through the next one:
          // nothing stands in another carriageway or on the bridge approach.
          if (inCarriageway(x, z, 0.5)) continue;
          lampCells.add(c);
          L.props.push({ type: 'lamp', x, z, rot: Math.atan2(uz * side, -ux * side), r: 0.12 });
          if (riverside) {
            const tx = x - uz * 3 * side,
              tz = z + ux * 3 * side;
            if (L.isOpen(L.cellAt(tx, tz)) && !inCarriageway(tx, tz, 1) && !onFootway(tx, tz, 0.8) && !inParkLawn(tx, tz))
              L.props.push({ type: 'tree', x: tx, z: tz, r: 0.28 });
          }
        }
    }
  }
  // Full-scale bridge lamps, located on its outer sidewalks and deck elevation.
  for (let s = f.start + 12; s < f.end; s += 28)
    for (const d of [-17, 17]) {
      const p = f.world(s, d);
      L.props.push({ type: 'lamp', ...p, rot: 0, r: 0.12 });
      lampCells.add(L.cellAt(p.x, p.z));
    }
  addRiversidePark(L, used, lampCells);
  L.props.push({ type: 'statue', ...L.statue, r: 1.6 });
  for (const c of L.walkable) {
    const k = K[c];
    L.light[c] = k === BRIDGE || k === PIER ? LIGHT_ON : lampCells.has(c) ? (rng() < 0.4 ? LIGHT_ON : rng() < 0.3 ? LIGHT_FLICKER : LIGHT_OFF) : LIGHT_OFF;
    if (L.cellDist(c, L.spawnCell) < 3) L.light[c] = LIGHT_ON;
  }
  // The vending machine panel still glows; the ghostly landing has a weak lamp.
  for (const m of L.quest.machines) L.light[m.cell] = LIGHT_ON;
  L.light[L.quest.ferry.cell] = LIGHT_FLICKER;
  for (const h of L.interiors) for (const c of h.cells) L.light[c] = LIGHT_OFF;
  L.lampCells = [...lampCells];
  // A normal night first. Opening the bag, not loading the map, starts the blackout.
  for (const c of L.lampCells) L.light[c] = LIGHT_ON;
  L.buildColliders();
  // Keep pickups off the lantern release points: their prompt would win there.
  for (const r of L.quest.release)
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) used.add(r.cell + dz * L.W + dx);
  const dropSites = L.walkable.filter((c) => !used.has(c) && K[c] !== BRIDGE && K[c] !== PIER);
  const clearDrop = (c) => {
    const [x, z] = L.center(c),
      p = { x, z };
    if (!navigationClear(L, x, z, 0.7, 0.7)) return false;
    L.collide(p, 0.7);
    return Math.hypot(x - p.x, z - p.z) < 0.01 && L.hides.every((h) => Math.hypot(h.exitX - x, h.exitZ - z) > 2);
  };
  const drop = (cell, type, value) => {
    const [x, z] = L.center(cell);
    L.drops.push({ id: L.drops.length, cell, x, z, type, ...(value ? { value } : {}) });
    used.add(cell);
  };
  // The group brought cash in their wallets; no money pile around the spawn.
  const anchors = [L.quest.home, L.quest.bag, ...L.quest.machines, ...L.quest.stations, L.quest.ferry, L.quest.shrine, ...L.quest.release].map((q) => L.cellAt(q.x, q.z));
  // A first map is close to spawn, not hidden randomly hundreds of metres away.
  const first = dropSites
    .filter((c) => L.cellDist(c, L.spawnCell) >= 2 && L.cellDist(c, L.spawnCell) < 6 && clearDrop(c))
    .sort((a, b) => L.cellDist(a, L.spawnCell) - L.cellDist(b, L.spawnCell))[0];
  if (first !== undefined) drop(first, 'map');
  for (const side of ['w', 'e']) {
    let n = 0;
    for (const c of rng.shuffle(dropSites.filter((c) => bank(c) === side))) {
      if (n >= 8) break;
      if (used.has(c) || !clearDrop(c) || L.drops.some((d) => L.cellDist(d.cell, c) < 14)) continue;
      if (!anchors.some((a) => L.cellDist(a, c) < 45)) continue;
      drop(c, n % 4 === 3 ? 'map' : 'water');
      n++;
    }
  }
  return L;
}

// West-bank riverside park and the Bạch Đằng walking street (street-space.js):
// lawns with shade trees and palms, benches facing the river and low lamps on
// the riverside walk, bollards and food kiosks on the walking street. The
// geography is static, so the layout is too (a fixed rng); quest sites, hiding
// exits and the spawn keep their clearance.
const PARK_SEED = 0x5ba7d4;
// Every placed story object (house, bag, machines, racks, ferry containers,
// release points, ...), however the quest schema nests them.
function questPoints(o, out = []) {
  if (Array.isArray(o)) for (const v of o) questPoints(v, out);
  else if (o && typeof o === 'object') {
    if (Number.isFinite(o.x) && Number.isFinite(o.z)) out.push(o);
    for (const v of Object.values(o)) if (v && typeof v === 'object') questPoints(v, out);
  }
  return out;
}
function addRiversidePark(L, used, lampCells) {
  const rng = mulberry32(PARK_SEED);
  const [sx, sz] = L.center(L.spawnCell);
  const q = L.quest;
  const keep = [
    [sx, sz, 4],
    ...questPoints(q).map((p) => [p.x, p.z, 3.2]),
    ...L.hides.flatMap((h) => [
      [h.x, h.z, 2],
      [h.exitX, h.exitZ, 1.6],
    ]),
    ...L.fuses.map((f) => [f.x, f.z, 3]),
  ];
  // Existing props by 8 m bucket; nothing here is wider than 3 m.
  const buckets = new Map(),
    key = (x, z) => Math.floor(x / 8) * 4096 + Math.floor(z / 8);
  const index = (p) => {
    const k = key(p.x, p.z);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(p);
  };
  L.props.forEach(index);
  const crowded = (x, z, r) => {
    for (let dz = -8; dz <= 8; dz += 8)
      for (let dx = -8; dx <= 8; dx += 8)
        for (const p of buckets.get(key(x + dx, z + dz)) || []) if (Math.hypot(p.x - x, p.z - z) < (p.r ?? 0.6) + r + 0.9) return true;
    return false;
  };
  const clear = (x, z, r, w = r * 2, d = w, rot = 0) => {
    const c = L.cellAt(x, z);
    if (!L.isOpen(c) || used.has(c)) return false;
    if (keep.some(([kx, kz, kr]) => Math.hypot(kx - x, kz - z) < kr + r)) return false;
    if (crowded(x, z, r)) return false;
    return navigationClear(L, x, z, w, d, rot);
  };
  const add = (p, r) => {
    if (!clear(p.x, p.z, r, p.w, p.d, p.rot)) return false;
    L.props.push({ ...p, r });
    index(L.props.at(-1));
    return true;
  };
  const rows = riversidePark();
  // Trees: a loose double row through the lawns, never on a path.
  for (let i = 0; i < rows.length; i += 7) {
    const row = rows[i];
    if (!row) continue;
    for (const [a, b] of row.runs) {
      const width = b - a;
      if (width < 3) continue;
      const n = Math.max(1, Math.round(width / 9));
      for (let k = 0; k < n; k++) {
        const x = a + ((k + 0.5) / n) * width + (rng() - 0.5) * 2.4,
          z = row.z0 + 0.5 + (rng() - 0.5) * 3;
        if (!inParkLawn(x, z, 1.1) || onFootway(x, z, 1) || inCarriageway(x, z, 1.5)) continue;
        // Palms along the river, broad shade trees further inland.
        const palm = row.xr - x < 14 ? rng() < 0.75 : rng() < 0.3;
        add({ type: palm ? 'palm' : 'tree', x, z }, palm ? 0.2 : 0.28);
      }
    }
  }
  // Riverside walk: benches facing the water with their backs to the lawn,
  // low lamps between them. (The walk is often an OSM path as well.)
  for (let i = 0, n = 0; i < rows.length; i += 8) {
    const row = rows[i];
    if (!row || !row.runs.length || row.xr - row.inland < PARK_WALK + 2) continue;
    const z = row.z0 + 0.5;
    let x = row.runs.at(-1)[1];
    while (x < row.xr && bankDistance(x, z) > PARK_WALK - 0.6) x += 0.1;
    if (inCarriageway(x, z, 1) || onFootway(x, z, 0.2)) continue;
    n++;
    if (n % 3 === 0) {
      const c = L.cellAt(x, z);
      if (!lampCells.has(c) && add({ type: 'lamp', x, z, rot: 0 }, 0.12)) lampCells.add(c);
    } else add({ type: 'bench', x: x + 0.1, z, rot: 0, w: 0.5, d: 1.6 }, 0.4);
  }
  // Walking street: bollards across each end inside the play area, kiosks and
  // food carts along alternate edges.
  for (const road of CITY.roads.filter(isWalkingStreet)) {
    const pts = road.points;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1],
        b = pts[i],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1) continue;
      const ux = (b[0] - a[0]) / len,
        uz = (b[1] - a[1]) / len;
      const rot = Math.atan2(ux, uz);
      for (let d = 18; d < len - 10; d += 46) {
        const side = Math.round(d / 46) % 2 ? 1 : -1,
          off = road.width / 2 - 1.6,
          x = a[0] + ux * d - uz * off * side,
          z = a[1] + uz * d + ux * off * side;
        if (x < 14 || z < 14 || x > L.size.x - 14 || z > L.size.z - 14) continue;
        const cart = Math.round(d / 46) % 3 === 2;
        add({ type: cart ? 'cart' : 'kiosk', x, z, rot, side, w: cart ? 1.1 : 1.8, d: cart ? 1.9 : 2.6 }, 1.1);
      }
    }
    // Entrance: the north end, where the walking street leaves 2 Tháng 9.
    const [a, b] = [pts.at(-1), pts.at(-2)],
      len = Math.hypot(b[0] - a[0], b[1] - a[1]),
      ux = (b[0] - a[0]) / len,
      uz = (b[1] - a[1]) / len;
    if (a[1] > L.size.z - 14) continue;
    for (let o = -road.width / 2 + 0.8; o <= road.width / 2 - 0.7; o += 1.9) {
      const x = a[0] + ux * 9 - uz * o,
        z = a[1] + uz * 9 + ux * o;
      add({ type: 'bollard', x, z }, 0.11);
    }
    L.walkingStreet = { x: a[0] + ux * 7, z: a[1] + uz * 7, ux, uz, width: road.width };
  }
}

// Static quest furniture becomes ordinary prop colliders. Normals are grid-aligned,
// so rotated footprints are exact axis-aligned boxes.
function addQuestProps(L) {
  const box = (type, x, z, w, d, nx, extra = {}) => {
    const across = nx !== 0;
    L.props.push({ type, x, z, w: across ? d : w, d: across ? w : d, ...extra });
  };
  const q = L.quest;
  for (const m of q.machines) box('quest-machine', m.x, m.z, SITE_SIZE.machine.w, SITE_SIZE.machine.d, m.nx);
  // Only the rail against the wall is solid; parked bikes are dynamic colliders.
  for (const s of q.stations) {
    box('quest-rack', s.x - s.nx * (SITE_SIZE.station.d / 2 - 0.2), s.z - s.nz * (SITE_SIZE.station.d / 2 - 0.2), SITE_SIZE.station.w, 0.35, s.nx);
  }
  for (const c of q.ferry.containers) box('quest-container', c.x, c.z, SITE_SIZE.container.w, SITE_SIZE.container.d, q.ferry.nx, { id: c.id });
}

export class Level {
  constructor(W, H, seed) {
    this.W = W;
    this.H = H;
    this.seed = seed;
    this.kind = new Uint8Array(W * H);
    this.light = new Uint8Array(W * H);
    this.fuses = [];
    this.hides = [];
    this.props = [];
    this.drops = [];
    this.exit = null;
    this.spawnCell = 0;
    this.colliders = [];
    this.cellColliders = [];
    // Building outlines: polygons [{pts, x0, z0, x1, z1}] and per-cell lists.
    this.polyCell = new Uint8Array(W * H); // BUILDING cell that comes from an outline
    this.solids = [];
    this.cellSolids = [];
    this.navigationEdges = new Map();
    // Moving/parkable obstacles (bikes): circles {x, z, r}. Ghosts drift through them.
    this.dynamic = [];
    this.interiors = [];
    this.interiorUnlocked = new Set();
    this.size = { x: W * CELL, z: H * CELL };
  }

  cell(x, y) {
    return y * this.W + x;
  }
  center(c) {
    return [((c % this.W) + 0.5) * CELL, (((c / this.W) | 0) + 0.5) * CELL];
  }
  cellAt(x, z) {
    const cx = Math.min(this.W - 1, Math.max(0, Math.floor(x / CELL)));
    const cz = Math.min(this.H - 1, Math.max(0, Math.floor(z / CELL)));
    return cz * this.W + cx;
  }
  cellDist(a, b) {
    const dx = (a % this.W) - (b % this.W);
    const dy = ((a / this.W) | 0) - ((b / this.W) | 0);
    return Math.hypot(dx, dy);
  }
  isOpen(c) {
    return OPEN_KINDS.has(this.kind[c]);
  }
  // Nearest walkable cell for a position. With outline collision a survivor can
  // stand in the part of a 4 m "building" cell in front of the real façade.
  openCellAt(x, z) {
    const c = this.cellAt(x, z);
    if (this.isOpen(c)) return c;
    const cx = c % this.W,
      cz = (c / this.W) | 0;
    let best = c,
      bd = Infinity;
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx,
          nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= this.W || nz >= this.H) continue;
        const n = nz * this.W + nx;
        if (!this.isOpen(n)) continue;
        const d = Math.hypot((nx + 0.5) * CELL - x, (nz + 0.5) * CELL - z);
        if (d < bd) {
          bd = d;
          best = n;
        }
      }
    return best;
  }

  indexSolids(polys) {
    this.cellSolids = Array.from({ length: this.W * this.H }, () => null);
    this.navigationEdges.clear();
    for (const item of polys) this.addSolid(item.points || item, { ...item, navigation: true });
  }

  // bridge: part of the Dragon Bridge structure; sight: false for low objects
  // that do not block line of sight.
  addSolid(points, { bridge = false, sight = true, id = null, navigation = false } = {}) {
    const m = 0.8; // largest collision radius used anywhere
    const closed = points.length > 1 && points[0][0] === points.at(-1)[0] && points[0][1] === points.at(-1)[1];
    const pts = closed ? points.slice(0, -1) : points;
    if (pts.length < 3) return;
    const b = bounds(pts);
    // Scenery beyond the walkable district never touches a mover.
    if (b.x1 < -m || b.z1 < -m || b.x0 > this.size.x + m || b.z0 > this.size.z + m) return;
    const index = this.solids.length;
    this.solids.push({ pts, bridge, sight, navigation, x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1 });
    if (id !== null) (this.solidIds ||= new Map()).set(id, index);
    const gx0 = Math.max(0, Math.floor((b.x0 - m) / CELL)),
      gx1 = Math.min(this.W - 1, Math.floor((b.x1 + m) / CELL));
    const gz0 = Math.max(0, Math.floor((b.z0 - m) / CELL)),
      gz1 = Math.min(this.H - 1, Math.floor((b.z1 + m) / CELL));
    for (let z = gz0; z <= gz1; z++)
      for (let x = gx0; x <= gx1; x++) (this.cellSolids[z * this.W + x] ||= []).push(index);
  }

  disableSolid(id) {
    const i = this.solidIds?.get(id);
    if (i !== undefined) this.solids[i].off = true;
  }

  // True inside a building outline or another solid cell (median, border).
  solidAt(x, z, c = this.cellAt(x, z)) {
    if (this.kind[c] === BUILDING && !this.polyCell[c]) return true;
    for (const id of this.cellSolids[c] || []) {
      const s = this.solids[id];
      if (!s.sight || s.off) continue;
      if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && inside(x, z, s.pts)) return true;
    }
    return false;
  }

  // Street-level bridge structure (embankment sides, underpass face) at a point;
  // placement uses it on top of the building outline checks.
  bridgeSolidAt(x, z) {
    for (const id of this.cellSolids[this.cellAt(x, z)] || []) {
      const s = this.solids[id];
      if (s.bridge && x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && inside(x, z, s.pts)) return true;
    }
    return false;
  }

  // Pushes a circle out of the outlines listed for its cell.
  pushOutOfSolids(pos, r) {
    let moved = false;
    for (const id of this.cellSolids[this.cellAt(pos.x, pos.z)] || []) {
      const s = this.solids[id];
      if (s.off || pos.x < s.x0 - r || pos.x > s.x1 + r || pos.z < s.z0 - r || pos.z > s.z1 + r) continue;
      const p = s.pts;
      let bd = Infinity,
        bx = 0,
        bz = 0;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const ax = p[j][0],
          az = p[j][1],
          ex = p[i][0] - ax,
          ez = p[i][1] - az,
          l2 = ex * ex + ez * ez;
        const t = l2 ? Math.max(0, Math.min(1, ((pos.x - ax) * ex + (pos.z - az) * ez) / l2)) : 0;
        const qx = ax + ex * t,
          qz = az + ez * t,
          d = (pos.x - qx) * (pos.x - qx) + (pos.z - qz) * (pos.z - qz);
        if (d < bd) {
          bd = d;
          bx = qx;
          bz = qz;
        }
      }
      const d = Math.sqrt(bd);
      if (inside(pos.x, pos.z, p)) {
        // Deep inside (fast bike, spawn overlap): out through the nearest wall.
        const ux = d > 1e-6 ? (bx - pos.x) / d : 1,
          uz = d > 1e-6 ? (bz - pos.z) / d : 0;
        pos.x = bx + ux * r;
        pos.z = bz + uz * r;
        moved = true;
      } else if (d < r && d > 1e-9) {
        pos.x += ((pos.x - bx) / d) * (r - d);
        pos.z += ((pos.z - bz) / d) * (r - d);
        moved = true;
      }
    }
    return moved;
  }
  // Ground height: zero everywhere except on the bridge deck.
  heightAt(x, z) {
    return this.frame ? this.frame.heightAt(x, z) : 0;
  }
  // Height for a mover that was at height prevY: under the high east deck it is
  // the street unless the mover came along the deck. The deck sides are solid
  // (generateLevel), so this only keeps odd placements (teleports, a dropped
  // item under the deck) on the ground instead of snapping them up.
  surfaceAt(x, z, prevY) {
    const h = this.heightAt(x, z);
    if (h <= 0 || prevY === undefined || prevY === null) return h;
    return h < 2.4 || prevY > h - 1.2 ? h : 0;
  }
  kindAt(x, z) {
    if (x < 0 || z < 0 || x >= this.W || z >= this.H) return BUILDING;
    return this.kind[z * this.W + x];
  }

  neighbours(c) {
    const W = this.W;
    const x = c % W;
    const y = (c / W) | 0;
    const out = [];
    if (y > 0 && this.isOpen(c - W)) out.push(c - W);
    if (y < this.H - 1 && this.isOpen(c + W)) out.push(c + W);
    if (x > 0 && this.isOpen(c - 1)) out.push(c - 1);
    if (x < W - 1 && this.isOpen(c + 1)) out.push(c + 1);
    const [cx, cz] = this.center(c);
    return out.filter((n) => this.navigationEdge(c, n) && interiorLOS(this, cx, cz, ...this.center(n)));
  }

  // Two open grid centres can straddle a narrow or angled building. Reject
  // that connection using the same exact outline as collision and rendering.
  // Cache geometry blockers; unlocked interiors disable their solid in place.
  navigationEdge(c, n) {
    const key = Math.min(c, n) * 2 + (Math.abs(c - n) === this.W ? 1 : 0);
    let blockers = this.navigationEdges.get(key);
    if (!blockers) {
      const [ax, az] = this.center(c), [bx, bz] = this.center(n), dx = bx - ax, dz = bz - az;
      blockers = [];
      for (const id of new Set([...(this.cellSolids[c] || []), ...(this.cellSolids[n] || [])])) {
        const s = this.solids[id];
        if (!s.navigation) continue;
        let crosses = inside(ax, az, s.pts) || inside(bx, bz, s.pts);
        for (let i = 0, j = s.pts.length - 1; !crosses && i < s.pts.length; j = i++) {
          const [px, pz] = s.pts[j], [qx, qz] = s.pts[i], ex = qx - px, ez = qz - pz, den = dx * ez - dz * ex;
          if (Math.abs(den) < 1e-9) continue;
          const t = ((px - ax) * ez - (pz - az) * ex) / den, u = ((px - ax) * dz - (pz - az) * dx) / den;
          crosses = t >= 0 && t <= 1 && u >= 0 && u <= 1;
        }
        if (crosses) blockers.push(id);
      }
      this.navigationEdges.set(key, blockers);
    }
    return blockers.every((id) => this.solids[id].off);
  }

  // Directions (pointing into the cell) of solid neighbours (buildings or water).
  solidSides(c) {
    const x = c % this.W;
    const y = (c / this.W) | 0;
    const s = [];
    const solid = (k) => k === BUILDING || k === WATER;
    if (solid(this.kindAt(x, y - 1))) s.push([0, 1]);
    if (solid(this.kindAt(x, y + 1))) s.push([0, -1]);
    if (solid(this.kindAt(x - 1, y))) s.push([1, 0]);
    if (solid(this.kindAt(x + 1, y))) s.push([-1, 0]);
    return s;
  }

  bfs(start) {
    const dist = new Int32Array(this.W * this.H).fill(1e9);
    dist[start] = 0;
    const q = [start];
    for (let i = 0; i < q.length; i++) {
      const c = q[i];
      for (const n of this.neighbours(c))
        if (dist[n] > dist[c] + 1) {
          dist[n] = dist[c] + 1;
          q.push(n);
        }
    }
    return dist;
  }

  buildColliders() {
    const cols = [];
    const { W, H } = this;
    // Solid cells merged into horizontal runs.
    for (const kind of [BUILDING, WATER]) {
      for (let z = 0; z < H; z++) {
        let x = 0;
        while (x < W) {
          const own = (c) => this.kind[c] === kind && !(kind === BUILDING && this.polyCell[c]);
          if (!own(z * W + x)) {
            x++;
            continue;
          }
          const x0 = x;
          while (x < W && own(z * W + x)) x++;
          cols.push({
            minx: x0 * CELL,
            minz: z * CELL,
            maxx: x * CELL,
            maxz: (z + 1) * CELL,
            kind: kind === BUILDING ? 'building' : 'water',
          });
        }
      }
    }
    for (const s of this.hides) {
      const P = s.type === 'locker' ? LOCKER : DESK;
      const hw = s.nx !== 0 ? P.d / 2 : P.w / 2;
      const hd = s.nx !== 0 ? P.w / 2 : P.d / 2;
      cols.push({ minx: s.x - hw, minz: s.z - hd, maxx: s.x + hw, maxz: s.z + hd, kind: s.type });
    }
    for (const f of this.fuses) cols.push({ minx: f.x - 0.35, minz: f.z - 0.35, maxx: f.x + 0.35, maxz: f.z + 0.35, kind: 'prop' });
    for (const p of this.props) {
      // Parked scooters stand at street angles: an oriented box, not the
      // axis-aligned box around it that used to snag riders on diagonal streets.
      if (p.type === 'bike') {
        this.addSolid(rectangle(p.x, p.z, BIKE_SIZE.width, BIKE_SIZE.depth, p.rot), { sight: false });
        continue;
      }
      if (p.type === 'kiosk' || p.type === 'cart' || p.type === 'bench') {
        this.addSolid(rectangle(p.x, p.z, p.w, p.d, p.rot), { sight: p.type === 'kiosk' });
        continue;
      }
      const hw = p.w ? p.w / 2 : (p.r ?? 0.2);
      const hd = p.d ? p.d / 2 : (p.r ?? 0.2);
      cols.push({ minx: p.x - hw, minz: p.z - hd, maxx: p.x + hw, maxz: p.z + hd, kind: 'prop' });
    }
    this.colliders = cols;
    this.cellColliders = Array.from({ length: W * H }, () => []);
    const m = 0.6;
    cols.forEach((c, i) => {
      const x0 = Math.max(0, Math.floor((c.minx - m) / CELL));
      const x1 = Math.min(W - 1, Math.floor((c.maxx + m) / CELL));
      const z0 = Math.max(0, Math.floor((c.minz - m) / CELL));
      const z1 = Math.min(H - 1, Math.floor((c.maxz + m) / CELL));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.cellColliders[z * W + x].push(i);
    });
  }

  // Pushes a circle out of colliders. pos is {x, z}; mutated in place.
  // ghost=true: the entity drifts through furniture and only respects buildings and water.
  collide(pos, r, ghost = false) {
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const i of this.cellColliders[this.cellAt(pos.x, pos.z)]) {
        const c = this.colliders[i];
        if (ghost && c.kind !== 'building' && c.kind !== 'water') continue;
        const px = Math.max(c.minx, Math.min(pos.x, c.maxx));
        const pz = Math.max(c.minz, Math.min(pos.z, c.maxz));
        const dx = pos.x - px;
        const dz = pos.z - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          pos.x += (dx / d) * (r - d);
          pos.z += (dz / d) * (r - d);
        } else {
          const l = pos.x - c.minx + r;
          const rr = c.maxx - pos.x + r;
          const t = pos.z - c.minz + r;
          const b = c.maxz - pos.z + r;
          const m = Math.min(l, rr, t, b);
          if (m === l) pos.x -= l;
          else if (m === rr) pos.x += rr;
          else if (m === t) pos.z -= t;
          else pos.z += b;
        }
        moved = true;
      }
      if (this.pushOutOfSolids(pos, r)) moved = true;
      if (!ghost)
        for (const o of this.dynamic) {
          if (o === pos.ignore) continue;
          const dx = pos.x - o.x,
            dz = pos.z - o.z,
            rr = r + o.r,
            d2 = dx * dx + dz * dz;
          if (d2 >= rr * rr || d2 < 1e-9) continue;
          const d = Math.sqrt(d2);
          pos.x += (dx / d) * (rr - d);
          pos.z += (dz / d) * (rr - d);
          moved = true;
        }
      if (!moved) break;
    }
    collideInteriors(this, pos, r);
    pos.x = Math.max(0.3, Math.min(this.size.x - 0.3, pos.x));
    pos.z = Math.max(0.3, Math.min(this.size.z - 0.3, pos.z));
  }

  // Horizontal line of sight. Only buildings and wardrobes block it; you can see across the river.
  los(ax, az, bx, bz) {
    if (!interiorLOS(this, ax, az, bx, bz)) return false;
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const n = Math.ceil(len / 0.3);
    for (let i = 1; i < n; i++) {
      const x = ax + (dx * i) / n;
      const z = az + (dz * i) / n;
      if (x < 0 || z < 0 || x > this.size.x || z > this.size.z) return false;
      const c = this.cellAt(x, z);
      if (this.solidAt(x, z, c)) return false;
      // Colliders do not exist yet while placing objectives; buildings still block.
      for (const k of this.cellColliders[c] || []) {
        const col = this.colliders[k];
        if (col.kind !== 'locker') continue;
        if (x > col.minx && x < col.maxx && z > col.minz && z < col.maxz) return false;
      }
    }
    return true;
  }

  path(start, goal) {
    if (start === goal) return [goal];
    const N = this.W * this.H;
    const g = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const gx = goal % this.W;
    const gy = (goal / this.W) | 0;
    const hf = (c) => Math.abs((c % this.W) - gx) + Math.abs(((c / this.W) | 0) - gy);
    const heap = new MinHeap();
    g[start] = 0;
    heap.push(start, hf(start));
    while (heap.size) {
      const c = heap.pop();
      if (c === goal) break;
      if (closed[c]) continue;
      closed[c] = 1;
      for (const n of this.neighbours(c)) {
        const ng = g[c] + 1;
        if (ng < g[n]) {
          g[n] = ng;
          came[n] = c;
          heap.push(n, ng + hf(n));
        }
      }
    }
    if (came[goal] === -1) return null;
    const out = [goal];
    let c = goal;
    while (c !== start) {
      c = came[c];
      out.push(c);
    }
    return out.reverse();
  }

  // Deterministic lamp failures as incense gets lit, identical on every peer.
  drainLights(count) {
    const rng = mulberry32(this.seed ^ (count * 2654435761));
    for (let k = 0; k < 40; k++) {
      const c = rng.pick(this.lampCells);
      const kind = this.kind[c];
      if (kind === BRIDGE || kind === PIER || this.cellDist(c, this.spawnCell) < 2) continue;
      if (this.light[c] === LIGHT_ON) this.light[c] = rng() < 0.4 ? LIGHT_FLICKER : LIGHT_OFF;
    }
  }

  enterDream() {
    if (this.dream) return;
    this.dream = true;
    this.light.fill(LIGHT_OFF);
    for (const m of this.quest.machines) this.light[m.cell] = LIGHT_ON;
    this.light[this.quest.ferry.cell] = LIGHT_FLICKER;
  }
}

class MinHeap {
  constructor() {
    this.items = [];
    this.prio = [];
  }
  get size() {
    return this.items.length;
  }
  push(item, p) {
    const it = this.items;
    const pr = this.prio;
    it.push(item);
    pr.push(p);
    let i = it.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (pr[parent] <= pr[i]) break;
      [it[i], it[parent]] = [it[parent], it[i]];
      [pr[i], pr[parent]] = [pr[parent], pr[i]];
      i = parent;
    }
  }
  pop() {
    const it = this.items;
    const pr = this.prio;
    const top = it[0];
    const lastI = it.pop();
    const lastP = pr.pop();
    if (it.length) {
      it[0] = lastI;
      pr[0] = lastP;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < it.length && pr[l] < pr[m]) m = l;
        if (r < it.length && pr[r] < pr[m]) m = r;
        if (m === i) break;
        [it[i], it[m]] = [it[m], it[i]];
        [pr[i], pr[m]] = [pr[m], pr[i]];
        i = m;
      }
    }
    return top;
  }
}
