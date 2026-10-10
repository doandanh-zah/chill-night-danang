import { CITY, DRAGON_AXIS, dragonFrame, closestSegment, inside } from './geography.js';

// Where the carriageways are, shared by rendering (kerbs, markings, footway
// paving) and placement (lamps, trees, park furniture). At junctions each OSM
// way used to draw its own kerbs and furniture straight across the other
// roads; everything that belongs beside a road now stops at another road.

const FOOT = new Set(['footway', 'pedestrian', 'path', 'steps', 'cycleway']);
export const isFoot = (r) => FOOT.has(r.kind);

// Bạch Đằng nối dài from the Dragon Bridge to Trần Thị Lý: the riverside
// walking street (phố đi bộ Bạch Đằng, pilot 2024–2028). OSM still maps it as
// a primary road with no lane count; the northern Bạch Đằng keeps its traffic.
const WALKING_STREET = new Set(['way/641397122', 'way/1391330071', 'way/1391330070']);
export const isWalkingStreet = (r) => WALKING_STREET.has(r.id);

const STEP = 16;
function hashSegments(roads) {
  const cells = new Map();
  roads.forEach((road, ri) => {
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1],
        b = road.points[i],
        r = road.width / 2 + 4;
      const seg = { a, b, half: road.width / 2, road: ri, i, id: road.id };
      for (let z = Math.floor((Math.min(a[1], b[1]) - r) / STEP); z <= Math.floor((Math.max(a[1], b[1]) + r) / STEP); z++)
        for (let x = Math.floor((Math.min(a[0], b[0]) - r) / STEP); x <= Math.floor((Math.max(a[0], b[0]) + r) / STEP); x++) {
          const k = x * 4096 + z;
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(seg);
        }
    }
  });
  return cells;
}
const carriageways = CITY.roads.filter((r) => !r.bridge && !isFoot(r));
const footways = CITY.roads.filter((r) => !r.bridge && isFoot(r));
const carriageCells = hashSegments(carriageways),
  footCells = hashSegments(footways);
const near = (cells, x, z) => cells.get(Math.floor(x / STEP) * 4096 + Math.floor(z / STEP)) || [];

// The Dragon Bridge deck plus both approach ramps, as drawn by city.js.
const F = dragonFrame();
export function onDragonApproach(x, z, margin = 0) {
  const { s, d } = F.local(x, z);
  return Math.abs(d) <= F.halfW + margin && s >= F.start - F.rampWest - margin && s <= F.end + F.rampEast + margin;
}

// Inside a carriageway (asphalt), widened by margin. skip(seg) excludes the
// caller's own segment, so a kerb is tested against the other roads only.
export function inCarriageway(x, z, margin = 0, skip = null) {
  for (const seg of near(carriageCells, x, z)) {
    if (skip && skip(seg)) continue;
    if (closestSegment(x, z, seg.a, seg.b).d < seg.half + margin) return true;
  }
  return onDragonApproach(x, z, margin);
}
export function onFootway(x, z, margin = 0) {
  for (const seg of near(footCells, x, z)) if (closestSegment(x, z, seg.a, seg.b).d < seg.half + margin) return true;
  return false;
}
// Paved road verge: carriageway plus its 3 m sidewalks (level.js/city.js).
export const onRoadVerge = (x, z, margin = 0) => inCarriageway(x, z, 3 + margin);

// ---------------- West-bank riverside park ----------------
// Between the riverside streets (Bạch Đằng, 2 Tháng 9, the walking street)
// and the Hàn river: lawns cut by the OSM paths, a paved walk along the
// railing, trees, benches and low lamps. OSM has no park polygon for most
// of it, so the strip is derived from the roads and the river outline.
const river = CITY.waters.find((w) => w.id === 'relation/1891359');
const westBank = [],
  bankSegs = new Map();
for (let i = 1; i < river.points.length; i++) {
  const a = river.points[i - 1],
    b = river.points[i];
  if (Math.max(a[0], b[0]) < 300 || Math.min(a[0], b[0]) > DRAGON_AXIS.cx) continue;
  westBank.push([a, b]);
  for (let z = Math.floor((Math.min(a[1], b[1]) - 8) / STEP); z <= Math.floor((Math.max(a[1], b[1]) + 8) / STEP); z++)
    for (let x = Math.floor((Math.min(a[0], b[0]) - 8) / STEP); x <= Math.floor((Math.max(a[0], b[0]) + 8) / STEP); x++) {
      const k = x * 4096 + z;
      if (!bankSegs.has(k)) bankSegs.set(k, []);
      bankSegs.get(k).push([a, b]);
    }
}
// Distance to the west river bank, capped at 8 m (only the walk needs it).
export function bankDistance(x, z) {
  let d = 8;
  for (const [a, b] of near(bankSegs, x, z)) d = Math.min(d, closestSegment(x, z, a, b).d);
  return d;
}

export const PARK_WALK = 4.5; // paved riverside walk along the railing, metres
const RES = 1,
  Z0 = 120,
  Z1 = 1190;
const solidCells = hashPolygons([...CITY.buildings.map((b) => b.points), ...CITY.piers.map((p) => p.points)]);
function hashPolygons(list) {
  const cells = new Map();
  for (const points of list) {
    let x0 = Infinity,
      z0 = Infinity,
      x1 = -Infinity,
      z1 = -Infinity;
    for (const [x, z] of points) (x0 = Math.min(x0, x)), (z0 = Math.min(z0, z)), (x1 = Math.max(x1, x)), (z1 = Math.max(z1, z));
    for (let z = Math.floor(z0 / STEP); z <= Math.floor(z1 / STEP); z++)
      for (let x = Math.floor(x0 / STEP); x <= Math.floor(x1 / STEP); x++) {
        const k = x * 4096 + z;
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(points);
      }
  }
  return cells;
}
const solidAt = (x, z) => near(solidCells, x, z).some((p) => inside(x, z, p));
function buildPark() {
  const rows = [];
  for (let i = 0; Z0 + i * RES < Z1; i++) {
    const z = Z0 + (i + 0.5) * RES;
    // First water east of the city on this row: the nearest west-bank crossing.
    let xr = null;
    for (const [a, b] of westBank)
      if (a[1] > z !== b[1] > z) {
        const x = a[0] + ((z - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
        if (x > 380 && (xr === null || x < xr)) xr = x;
      }
    if (xr === null) continue;
    // Walk inland until the riverside street's sidewalk, a building, a pier or
    // the bridge approach. Paths inside the strip stay: they draw over the lawn.
    const open = (x) => !onRoadVerge(x, z, 0.05) && !onDragonApproach(x, z, 1.5) && !solidAt(x, z);
    const lawnAt = (x) => open(x) && bankDistance(x, z) >= PARK_WALK;
    const lawn = [];
    let x = xr - RES / 2;
    for (; x > xr - 110 && open(x); x -= RES) lawn.push(bankDistance(x, z) >= PARK_WALK);
    // Exact edges between the 1 m samples, so lawn borders follow the kerb
    // and the river walk instead of stepping.
    const edge = (inX, outX, pred = lawnAt) => {
      for (let k = 0; k < 5; k++) {
        const m = (inX + outX) / 2;
        if (pred(m)) inX = m;
        else outX = m;
      }
      return inX;
    };
    const runs = [];
    for (let j = 0; j < lawn.length; j++) {
      if (!lawn[j] || lawn[j - 1]) continue;
      let k = j;
      while (lawn[k + 1]) k++;
      // Sample j is centred at xr - (j + 0.5) RES.
      const east = xr - (j + 0.5) * RES,
        west = xr - (k + 0.5) * RES;
      runs.push([edge(west, west - RES), edge(east, east + RES)]);
    }
    rows[i] = { z0: z - RES / 2, z1: z + RES / 2, xr, inland: lawn.length ? edge(x + RES, x, open) : xr, runs };
  }
  return rows;
}
let park = null;
// Lawn runs [x0, x1] per 1 m row (sparse array by row), with the river edge
// xr and where the strip meets the street (inland).
export function riversidePark() {
  return (park ||= buildPark());
}
export function parkRow(z) {
  return riversidePark()[Math.floor((z - Z0) / RES)] || null;
}
export function inParkLawn(x, z, margin = 0) {
  const row = parkRow(z);
  return !!row && row.runs.some(([a, b]) => x >= a + margin && x <= b - margin);
}
