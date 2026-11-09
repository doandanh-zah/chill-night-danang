import { CELL } from './config.js';
import { DRAGON_AXIS } from './geography.js';
import { navigationClear, wallSite } from './object-placement.js';

// Footprints shared by placement, collision and the procedural models in quest-props.js.
export const SITE_SIZE = {
  home: { w: 1.15, d: 0.15 },
  bag: { w: 0.6, d: 0.5 },
  machine: { w: 1.0, d: 0.8 },
  // Rack along a frontage: four bikes perpendicular to the wall, 1.2 m apart.
  station: { w: 5.4, d: 2.3 },
  shrine: { w: 1.3, d: 1.15 },
  hut: { w: 3.2, d: 2.0 },
  container: { w: 1.1, d: 0.8 },
};
export const BIKE_SLOTS = [-1.8, -0.6, 0.6, 1.8];
export const BIKE_COUNT = BIKE_SLOTS.length;

// Gameplay route lengths (metres along the walkable grid). These are tuning
// targets, not real distances between real places.
const ROUTE = {
  bag: [40, 260],
  machine: [130, 400],
  station: [150, 480],
  ferry: [600, 980],
  shrine: [110, 420],
  release: [40, 230],
};

const bank = (L, c) => (L.center(c)[0] < DRAGON_AXIS.cx ? 'w' : 'e');
const kindAt = (L, c, nx, nz) => L.kindAt((c % L.W) - nx, Math.floor(c / L.W) - nz);
const waterSides = (L, c) => L.solidSides(c).filter(([nx, nz]) => kindAt(L, c, nx, nz) === 4);
const wallSides = (L, c) => L.solidSides(c).filter(([nx, nz]) => kindAt(L, c, nx, nz) === 0);
const BRIDGE = 5,
  PIER = 6;

// The along-wall unit vector for a site facing (nx, nz).
export function sideOf(site) {
  return { ax: site.nz, az: -site.nx };
}

// Seeded quest locations on the static 1:1 OSM layout. All positions are on the
// reachable component, outside building outlines and water, with approach space.
export function placeQuestSites(L, rng, used, spawnRoutes) {
  const metres = (c) => spawnRoutes[c] * CELL;
  const free = (c) => !used.has(c) && L.isOpen(c) && L.kind[c] !== BRIDGE && L.kind[c] !== PIER;
  const claim = (x, z, r = 1) => {
    const c0 = L.cellAt(x, z),
      W = L.W;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) used.add(c0 + dz * W + dx);
  };
  const west = L.walkable.filter((c) => bank(L, c) === 'w' && free(c));
  const pick = (cells, score) => {
    let best = null,
      bestScore = -Infinity;
    for (const c of cells) {
      const s = score(c);
      if (s === null) continue;
      const v = s * (0.85 + rng() * 0.15);
      if (v > bestScore) {
        bestScore = v;
        best = c;
      }
    }
    return best;
  };
  const within = (c, [a, b]) => metres(c) >= a && metres(c) <= b;
  const wall = (c, size) => {
    for (const [nx, nz] of wallSides(L, c)) {
      const s = wallSite(L, c, nx, nz, size.w, size.d);
      if (s) return s;
    }
    return null;
  };
  const sites = {};

  // The opening has already brought the group out of a rented house. Anchor
  // that house to a reachable building frontage, rather than an empty park.
  let home = null;
  for (const c of [...west].sort((a, b) => metres(a) - metres(b))) {
    if (metres(c) > 300) break;
    const s = wall(c, SITE_SIZE.home);
    if (s) { home = { cell: c, ...s }; break; }
  }
  if (!home) throw new Error('No reachable house frontage for the prologue');
  sites.home = home;
  claim(home.x, home.z, 1);

  // A discovery at the river, after leaving the house. No spawn LOS requirement.
  const bagCell = pick(
    west.filter((c) => within(c, ROUTE.bag) && !used.has(c) && waterSides(L, c).length),
    (c) => {
      const [x, z] = L.center(c);
      return navigationClear(L, x, z, 0.9, 0.9) ? 300 - Math.abs(metres(c) - 100) : null;
    },
  );
  if (bagCell === null) throw new Error('No clear pavement for the starting bag');
  {
    const [x, z] = L.center(bagCell);
    sites.bag = { cell: bagCell, x, z, rot: rng() * Math.PI * 2 };
    claim(x, z, 0);
  }

  // Prefer street frontages; a clear promenade can also host freestanding
  // amenities with enough approach space around their full footprint.
  const [spx, spz] = L.center(L.spawnCell);
  const kiosk = (c, size, approach) => {
    const [cx, cz] = L.center(c),
      dx = spx - cx,
      dz = spz - cz;
    const normals = Math.abs(dx) > Math.abs(dz) ? [[Math.sign(dx) || 1, 0], [0, Math.sign(dz) || 1], [0, -(Math.sign(dz) || 1)], [-(Math.sign(dx) || 1), 0]] : [[0, Math.sign(dz) || 1], [Math.sign(dx) || 1, 0], [-(Math.sign(dx) || 1), 0], [0, -(Math.sign(dz) || 1)]];
    for (const [nx, nz] of normals) {
      const rot = Math.atan2(nx, nz);
      if (!navigationClear(L, cx, cz, size.w, size.d, rot)) continue;
      if (!approach.every(([a, n, w]) => navigationClear(L, cx + nz * a + nx * n, cz - nx * a + nz * n, w, w))) continue;
      return { x: cx, z: cz, nx, nz, rot };
    }
    return null;
  };

  // 2. Vending machine on the promenade.
  let machine = null;
  for (const c of rng
    .shuffle(west.filter((c) => within(c, ROUTE.machine) && L.cellDist(c, bagCell) >= 3))
    .sort((a, b) => Math.abs(metres(a) - 36) - Math.abs(metres(b) - 36))) {
    const s = wall(c, SITE_SIZE.machine) || kiosk(c, SITE_SIZE.machine, [[0, 1.5, 1.2], [-1.4, 2.4, 0.8], [1.4, 2.4, 0.8]]);
    if (s) {
      machine = { cell: c, ...s };
      break;
    }
  }
  if (!machine) throw new Error('No space for the vending machine');
  sites.machine = machine;
  claim(machine.x, machine.z, 1);

  // 3. Rental rack near the machine; every bike slot needs mount space in front.
  let station = null;
  const slotsClear = (s) => {
    const { ax, az } = sideOf(s);
    return BIKE_SLOTS.every((o) => navigationClear(L, s.x + ax * o + s.nx * 2.0, s.z + az * o + s.nz * 2.0, 0.7, 0.7));
  };
  for (const c of west
    .filter((c) => within(c, ROUTE.station) && !used.has(c) && L.cellDist(c, machine.cell) >= 3 && L.cellDist(c, machine.cell) <= 14)
    .sort((a, b) => L.cellDist(a, machine.cell) - L.cellDist(b, machine.cell))) {
    const s = wall(c, SITE_SIZE.station) || kiosk(c, SITE_SIZE.station, []);
    if (!s || !slotsClear(s)) continue;
    station = { cell: c, ...s };
    break;
  }
  if (!station) throw new Error('No space long enough for the bike rack');
  sites.station = station;
  claim(station.x, station.z, 1);
  {
    const { ax, az } = sideOf(station);
    for (const o of BIKE_SLOTS) claim(station.x + ax * o, station.z + az * o, 0);
  }

  // 4. Old ferry landing on the east promenade, at the water's edge. The route
  // window widens if a seed leaves no clear spot inside the preferred one.
  let ferry = null;
  for (const range of [ROUTE.ferry, [450, 1300], [0, 1e9]]) {
    if (ferry) break;
    const east = L.walkable.filter((c) => bank(L, c) === 'e' && free(c) && within(c, range) && waterSides(L, c).length);
    for (const c of rng.shuffle([...east]).sort((a, b) => Math.abs(metres(a) - 760) - Math.abs(metres(b) - 760))) {
      const [nx, nz] = waterSides(L, c)[0]; // points away from the water, into the promenade
      const [cx, cz] = L.center(c);
      const rot = Math.atan2(nx, nz),
        ax = nz,
        az = -nx;
      const hx = cx + nx * 2.2,
        hz = cz + nz * 2.2;
      if (!navigationClear(L, hx, hz, SITE_SIZE.hut.w, SITE_SIZE.hut.d, rot)) continue;
      const slots = [
        [-3.4, 1.0],
        [3.4, 0.6],
        [0.2, 3.6],
      ].map(([a, n]) => ({ x: hx + ax * a + nx * n, z: hz + az * a + nz * n }));
      if (!slots.every((p) => navigationClear(L, p.x, p.z, SITE_SIZE.container.w, SITE_SIZE.container.d, rot))) continue;
      // Somewhere to stand beside each container while searching.
      if (!slots.every((p) => navigationClear(L, p.x + nx * 1.1, p.z + nz * 1.1, 0.6, 0.6) || navigationClear(L, p.x - ax * 1.2, p.z - az * 1.2, 0.6, 0.6)))
        continue;
      const kinds = rng.shuffle(['ledger', 'lantern', 'cash']);
      const shapes = ['crate', 'boat', 'cabinet'];
      ferry = {
        cell: c,
        x: hx,
        z: hz,
        nx,
        nz,
        rot,
        containers: slots.map((p, i) => ({ id: i, ...p, rot, shape: shapes[i], holds: kinds[i] })),
      };
      break;
    }
  }
  if (!ferry) throw new Error('No east-bank water edge for the ferry landing');
  sites.ferry = ferry;
  claim(ferry.x, ferry.z, 2);

  // 5. The mother's roadside shrine on the west bank, with river edges nearby.
  const westWater = L.walkable.filter((c) => bank(L, c) === 'w' && free(c) && waterSides(L, c).length);
  const shrineCells = west.filter((c) => within(c, ROUTE.shrine) && wallSides(L, c).length && !used.has(c));
  let shrine = null,
    release = null;
  for (const c of rng.shuffle([...shrineCells]).sort((a, b) => Math.abs(metres(a) - 230) - Math.abs(metres(b) - 230))) {
    const s = wall(c, SITE_SIZE.shrine);
    if (!s) continue;
    const routes = L.bfs(c);
    const near = westWater.filter((w) => routes[w] * CELL >= ROUTE.release[0] && routes[w] * CELL <= ROUTE.release[1]);
    const spots = [];
    for (const w of near.sort((a, b) => routes[a] - routes[b])) {
      const [nx, nz] = waterSides(L, w)[0];
      const [cx, cz] = L.center(w);
      const x = cx - nx * 0.9,
        z = cz - nz * 0.9;
      if (!navigationClear(L, x + nx * 0.6, z + nz * 0.6, 0.8, 0.8)) continue;
      if (spots.some((p) => Math.hypot(p.x - x, p.z - z) < 30)) continue;
      spots.push({ id: spots.length, cell: w, x, z, nx, nz });
      if (spots.length === 3) break;
    }
    if (!spots.length) continue;
    shrine = { cell: c, ...s };
    release = spots;
    break;
  }
  if (!shrine) throw new Error('No west-bank frontage for the shrine near the river');
  sites.shrine = shrine;
  sites.release = release;
  claim(shrine.x, shrine.z, 1);

  // Public amenities belong along streets on both banks, not to a tutorial pile.
  // Every added machine/rack is interactive and has the same clearance checks.
  sites.machines = [sites.machine];
  sites.stations = [sites.station];
  for (const side of ['e', 'w']) {
    const cells = L.walkable.filter((c) => free(c) && bank(L, c) === side && metres(c) > 250);
    let addedMachine = false, addedStation = false;
    for (const c of rng.shuffle([...cells])) {
      if (used.has(c)) continue;
      const [x, z] = L.center(c);
      if (!addedMachine && sites.machines.every((m) => Math.hypot(m.x - x, m.z - z) > 180)) {
        const s = wall(c, SITE_SIZE.machine);
        if (s) { sites.machines.push({ cell: c, ...s }); claim(s.x, s.z, 1); addedMachine = true; continue; }
      }
      if (!addedStation && sites.stations.every((m) => Math.hypot(m.x - x, m.z - z) > 200)) {
        const s = wall(c, SITE_SIZE.station);
        if (s && slotsClear(s)) { sites.stations.push({ cell: c, ...s }); claim(s.x, s.z, 1); addedStation = true; }
      }
      if (addedMachine && addedStation) break;
    }
    if (!addedMachine || !addedStation) throw new Error(`No room for ${side}-bank street amenities`);
  }
  return sites;
}
