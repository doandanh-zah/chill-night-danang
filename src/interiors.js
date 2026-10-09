import { CELL } from './config.js';
import { CITY, bounds, inside, closestSegment, DRAGON_AXIS } from './geography.js';
import { mulberry32 } from './rng.js';

// OSM supplies only the footprint. Doorways and all room layouts are fiction.
export const DOOR_WIDTH = 2.4;
// C adds procedural infill to CITY.buildings. Keep those as obstacles, but
// only real OSM footprints may become quest houses. Reuse a spatial index across
// seeded rounds instead of scanning every building for every room/cell.
const BUILDING_GRID = 32;
const buildingCells = new Map();
for (const building of CITY.buildings) {
  const entry = { ...building, bounds: bounds(building.points) }, b = entry.bounds;
  for (let z = Math.floor(b.z0 / BUILDING_GRID); z <= Math.floor(b.z1 / BUILDING_GRID); z++)
    for (let x = Math.floor(b.x0 / BUILDING_GRID); x <= Math.floor(b.x1 / BUILDING_GRID); x++) {
      const key = `${x},${z}`;
      if (!buildingCells.has(key)) buildingCells.set(key, []);
      buildingCells.get(key).push(entry);
    }
}
function nearbyBuildings(box, padding = 8) {
  const found = new Set();
  for (let z = Math.floor((box.z0 - padding) / BUILDING_GRID); z <= Math.floor((box.z1 + padding) / BUILDING_GRID); z++)
    for (let x = Math.floor((box.x0 - padding) / BUILDING_GRID); x <= Math.floor((box.x1 + padding) / BUILDING_GRID); x++)
      for (const entry of buildingCells.get(`${x},${z}`) || []) found.add(entry);
  return [...found].filter((o) => o.bounds.x1 >= box.x0 - padding && o.bounds.x0 <= box.x1 + padding && o.bounds.z1 >= box.z0 - padding && o.bounds.z0 <= box.z1 + padding);
}
const point = (L, c) => {
  const [x, z] = L.center(c);
  return { x, z };
};
export const wallDistance = (x, z, w) => closestSegment(x, z, w.a, w.b).d;
export function inFootprint(h, x, z, margin = 0) {
  const b = h.bounds;
  if (x < b.x0 - margin || x > b.x1 + margin || z < b.z0 - margin || z > b.z1 + margin) return false;
  return inside(x, z, h.footprint) || (margin > 0 && h.footprint.some((a, i, p) => i && closestSegment(x, z, p[i - 1], a).d <= margin));
}
const wall = (a, b, extra = {}) => ({ a, b, ...extra });

function layoutWalls(h) {
  const walls = [];
  for (let i = 1; i < h.footprint.length; i++) {
    const a = h.footprint[i - 1],
      b = h.footprint[i];
    if (i - 1 !== h.door.edge) walls.push(wall(a, b));
    else {
      const q = h.door,
        r = DOOR_WIDTH / 2;
      walls.push(wall(a, [q.x - q.ux * r, q.z - q.uz * r]), wall([q.x + q.ux * r, q.z + q.uz * r], b));
    }
  }
  // Three small rooms; centred door gaps on every circulation edge keep the
  // four-metre AI/navigation grid consistent with fine player collision.
  for (const r of h.rooms)
    for (const [ax, az, bx, bz] of [
      [-2, -2, 2, -2],
      [2, -2, 2, 2],
      [2, 2, -2, 2],
      [-2, 2, -2, -2],
    ]) {
      const a = [r.x + ax, r.z + az],
        b = [r.x + bx, r.z + bz],
        ux = (bx - ax) / 4,
        uz = (bz - az) / 4;
      walls.push(
        wall(a, [r.x + (ax + bx) / 2 - ux * 0.95, r.z + (az + bz) / 2 - uz * 0.95], { partition: true }),
        wall([r.x + (ax + bx) / 2 + ux * 0.95, r.z + (az + bz) / 2 + uz * 0.95], b, { partition: true }),
      );
    }
  return walls;
}

export function placeInteriors(L, used) {
  const rng = mulberry32(L.seed ^ 0x1a7e2102),
    routes = L.bfs(L.spawnCell);
  const candidates = [];
  for (const b of CITY.buildings) {
    if (b.infill || b.kind === 'infill') continue;
    const box = bounds(b.points),
      w = box.x1 - box.x0,
      d = box.z1 - box.z0;
    if (b.name || w < 14 || d < 16 || Math.max(w, d) < 24 || w > 40 || d > 50 || box.x0 < 40 || box.z0 < 40 || box.x1 > L.size.x - 40 || box.z1 > L.size.z - 40)
      continue;
    const nearby = nearbyBuildings(box).filter((o) => o.id !== b.id);
    const cells = [];
    for (let iz = Math.floor(box.z0 / CELL); iz <= Math.floor(box.z1 / CELL); iz++)
      for (let ix = Math.floor(box.x0 / CELL); ix <= Math.floor(box.x1 / CELL); ix++) {
        const c = iz * L.W + ix,
          p = point(L, c);
        if (
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].every(([a, dz]) => inside(p.x + a * 1.0, p.z + dz * 1.0, b.points))
        )
          cells.push(c);
      }
    // Find three spacious, separated room centres wholly inside the real outline.
    const rooms = [];
    for (const c of cells.sort((a, b) => a - b)) {
      const p = point(L, c);
      if (!rooms.every((r) => Math.hypot(r.x - p.x, r.z - p.z) >= 8)) continue;
      if (
        ![
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].every(([a, d]) => inside(p.x + a * 2.0, p.z + d * 2.0, b.points))
      )
        continue;
      rooms.push({ id: rooms.length, cell: c, ...p });
      if (rooms.length === 3) break;
    }
    if (rooms.length < 3) continue;
    let door = null;
    for (let i = 1; i < b.points.length; i++) {
      const a = b.points[i - 1],
        e = b.points[i],
        len = Math.hypot(e[0] - a[0], e[1] - a[1]);
      if (len < 6) continue;
      const ux = (e[0] - a[0]) / len,
        uz = (e[1] - a[1]) / len;
      let nx = -uz,
        nz = ux;
      if (inside((a[0] + e[0]) / 2 + nx, (a[1] + e[1]) / 2 + nz, b.points)) {
        nx = -nx;
        nz = -nz;
      }
      for (let step = 3; step < len - 2; step += 2) {
        // Align the aperture with a navigation-grid centre line, not an
        // arbitrary facade offset that could disconnect AI/pathfinding.
        const t =
          Math.abs(ux) > Math.abs(uz)
            ? (Math.floor((a[0] + ux * step) / CELL) * CELL + CELL / 2 - a[0]) / ux
            : (Math.floor((a[1] + uz * step) / CELL) * CELL + CELL / 2 - a[1]) / uz;
        if (t < 2 || t > len - 2) continue;
        const x = a[0] + ux * t,
          z = a[1] + uz * t,
          out = { x: x + nx * 4, z: z + nz * 4 },
          into = { x: x - nx * 3, z: z - nz * 3 };
        const c = L.cellAt(out.x, out.z);
        if (!L.isOpen(c) || routes[c] >= 1e8 || used.has(c) || !inside(into.x, into.z, b.points)) continue;
        // Do not carve through any neighbouring house or water at the threshold.
        const clear = [-3, -2, -1, 0, 1, 2, 3, 4].every((k) => {
          const px = x + nx * k,
            pz = z + nz * k;
          return L.kind[L.cellAt(px, pz)] !== 4 && !nearby.some((o) => inside(px, pz, o.points));
        });
        if (!clear) continue;
        door = { x, z, nx, nz, ux, uz, edge: i - 1, t, len, outside: out, inside: into, width: DOOR_WIDTH };
        break;
      }
      if (door) break;
    }
    if (door) {
      const h = { osmId: b.id, footprint: b.points.map((p) => [...p]), bounds: box, door, rooms, bank: box.x0 < DRAGON_AXIS.cx ? 'w' : 'e', cells };
      h.walls = layoutWalls(h);
      // Validate the doorway and every room on the actual navigation grid before
      // seeded selection. Reject geometries that a coarse grid cannot enter.
      const start = L.cellAt(door.outside.x, door.outside.z),
        seen = new Set([start]),
        queue = [start];
      const aperture = new Set();
      for (let k = -4; k <= 4; k += 0.5) aperture.add(L.cellAt(door.x + door.nx * k, door.z + door.nz * k));
      const probe = { interiors: [{ ...h, id: -1 }], interiorUnlocked: new Set([-1]) };
      const open = (c) => {
        const p = point(L, c);
        return L.isOpen(c) || aperture.has(c) || (inFootprint(h, p.x, p.z, 2.9) && !nearby.some((o) => inside(p.x, p.z, o.points)));
      };
      for (let j = 0; j < queue.length; j++) {
        const c = queue[j],
          p = point(L, c);
        for (const n of [c - 1, c + 1, c - L.W, c + L.W]) {
          if (seen.has(n) || n < 0 || n >= L.kind.length) continue;
          const q = point(L, n);
          if (q.x < box.x0 - 8 || q.x > box.x1 + 8 || q.z < box.z0 - 8 || q.z > box.z1 + 8 || !open(n)) continue;
          if (!interiorLOS(probe, p.x, p.z, q.x, q.z)) continue;
          seen.add(n);
          queue.push(n);
        }
      }
      if (rooms.every((r) => seen.has(r.cell))) candidates.push(h);
    }
  }
  const count = 2 + rng.int(3),
    selected = [];
  for (let i = 0; i < count; i++) {
    const bank = i % 2 ? 'w' : 'e';
    const options = rng.shuffle(candidates.filter((h) => h.bank === bank && !selected.includes(h)));
    if (!options.length) throw new Error(`No OSM interior on bank ${bank}`);
    selected.push(options[0]);
  }
  L.interiors = selected.map((h, id) => {
    const walls = layoutWalls(h);
    const neighbours = nearbyBuildings(h.bounds).filter((b) => b.id !== h.osmId);
    const searches = h.rooms.flatMap((r, i) =>
      [0, 1].map((j) => ({ id: i * 2 + j, house: id, room: i, x: r.x + (j ? 1 : -1) * 0.75, z: r.z + 0.6, shape: 'cabinet' })),
    );
    const pads = h.rooms.map((r) => ({ x: r.x, z: r.z - 1, room: r.id }));
    const fourth = h.cells
      .map((c) => point(L, c))
      .sort((a, b) => Math.min(...pads.map((p) => Math.hypot(b.x - p.x, b.z - p.z))) - Math.min(...pads.map((p) => Math.hypot(a.x - p.x, a.z - p.z))))[0];
    pads.push({ ...fourth, room: 3 });
    const out = { ...h, id, walls, searches, pads, desk: { x: h.rooms[2].x, z: h.rooms[2].z - 1.1 } };
    // Replace the coarse solid raster only where this footprint intersects it.
    // Exact perimeter/partition collision below is the source of truth here.
    for (let z = Math.floor(h.bounds.z0 / CELL); z <= Math.floor(h.bounds.z1 / CELL); z++)
      for (let x = Math.floor(h.bounds.x0 / CELL); x <= Math.floor(h.bounds.x1 / CELL); x++) {
        const c = z * L.W + x,
          p = point(L, c);
        if (inFootprint(h, p.x, p.z, 2.9) && !neighbours.some((b) => inside(p.x, p.z, b.points))) {
          L.kind[c] = 2;
          used.add(c);
        }
      }
    for (let k = -4; k <= 4; k += 0.5) {
      const c = L.cellAt(h.door.x + h.door.nx * k, h.door.z + h.door.nz * k);
      L.kind[c] = 2;
      used.add(c);
    }
    for (const r of h.rooms) {
      L.hides.push({
        id: L.hides.length,
        type: 'locker',
        cell: r.cell,
        x: r.x - 1.25,
        z: r.z - 0.9,
        nx: 1,
        nz: 0,
        exitX: r.x - 0.35,
        exitZ: r.z - 0.9,
        house: id,
      });
    }
    return out;
  });
  L.walkable = [];
  for (let c = 0; c < L.kind.length; c++) if (L.isOpen(c)) L.walkable.push(c);
  return L.interiors;
}

export function interiorWalls(L) {
  return (L.interiors || []).flatMap((h) => [
    ...h.walls,
    ...(!L.interiorUnlocked?.has(h.id)
      ? [
          wall(
            [h.door.x - (h.door.ux * DOOR_WIDTH) / 2, h.door.z - (h.door.uz * DOOR_WIDTH) / 2],
            [h.door.x + (h.door.ux * DOOR_WIDTH) / 2, h.door.z + (h.door.uz * DOOR_WIDTH) / 2],
            { door: true },
          ),
        ]
      : []),
  ]);
}
export function collideInteriors(L, pos, r) {
  for (const h of L.interiors || []) {
    if (pos.x < h.bounds.x0 - r - 1 || pos.x > h.bounds.x1 + r + 1 || pos.z < h.bounds.z0 - r - 1 || pos.z > h.bounds.z1 + r + 1) continue;
    for (const w of interiorWalls({ interiors: [h], interiorUnlocked: pos.vehicle ? null : L.interiorUnlocked })) {
      const p = closestSegment(pos.x, pos.z, w.a, w.b),
        d = p.d;
      if (d >= r + 0.1) continue;
      const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
      const nx = d > 1e-6 ? (pos.x - p.x) / d : -(w.b[1] - w.a[1]) / len,
        nz = d > 1e-6 ? (pos.z - p.z) / d : (w.b[0] - w.a[0]) / len;
      pos.x += nx * (r + 0.1 - d);
      pos.z += nz * (r + 0.1 - d);
    }
  }
}
export function interiorLOS(L, ax, az, bx, bz) {
  const dx = bx - ax,
    dz = bz - az;
  for (const h of L.interiors || []) {
    if (Math.max(ax, bx) < h.bounds.x0 - 1 || Math.min(ax, bx) > h.bounds.x1 + 1 || Math.max(az, bz) < h.bounds.z0 - 1 || Math.min(az, bz) > h.bounds.z1 + 1)
      continue;
    for (const w of interiorWalls({ interiors: [h], interiorUnlocked: L.interiorUnlocked })) {
      const ex = w.b[0] - w.a[0],
        ez = w.b[1] - w.a[1],
        den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-8) continue;
      const qx = w.a[0] - ax,
        qz = w.a[1] - az,
        t = (qx * ez - qz * ex) / den,
        u = (qx * dz - qz * dx) / den;
      if (t > 0.001 && t < 0.999 && u >= 0 && u <= 1) return false;
    }
  }
  return true;
}
