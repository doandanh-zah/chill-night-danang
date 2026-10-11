// Bake once, load JSON in the game: polygon booleans never run in a frame or
// during a round. Source OSM data remains untouched and separately attributed.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { BRIDGE_MODEL } from '../src/config.js';
import clip, {
  SIDEWALK,
  SETBACK,
  FOOT,
  WALKING,
  area,
  polyArea,
  box,
  overlaps,
  rect,
  union,
  bufferLine,
  roadBuffers,
  distance,
  totalArea,
  identifyComponents,
  cleanRing,
} from './street-geometry.mjs';
const data = JSON.parse(await readFile(new URL('../public/assets/data/danang-map.json', import.meta.url), 'utf8'));
const start = performance.now();
const roads = data.roads.filter((r) => !r.bridge),
  cars = roads.filter((r) => !FOOT.has(r.kind));
console.log('Union street surfaces…');
const asphalt = roadBuffers(cars, 0, (r) => !WALKING.has(r.id));
const walking = roadBuffers(cars, 0, (r) => WALKING.has(r.id));
const carriage = union([asphalt, walking]);
const paved = union([roadBuffers(cars, SIDEWALK), roadBuffers(roads, 0, (r) => FOOT.has(r.kind))]);
const waters = data.waters.map((w) => [w.points, ...(w.holes || [])]);
const landSurface = (m) => clip.difference(m, ...waters);
// The approach runs between the averaged OSM carriageway endpoints, exactly
// as dragonFrame(). A footpath crossing it is rendered as a zebra at deck Y.
const bridgePoints = data.roads.filter((r) => r.bridge && /Rồng|Dragon/i.test(r.name)).flatMap((r) => r.points);
const west = Math.min(...bridgePoints.map((p) => p[0])),
  east = Math.max(...bridgePoints.map((p) => p[0]));
const endpoint = (x) => {
  const p = bridgePoints.filter((p) => Math.abs(p[0] - x) < 5);
  return [x, p.reduce((s, p) => s + p[1], 0) / p.length];
};
const ba = endpoint(west),
  bb = endpoint(east),
  bl = Math.hypot(bb[0] - ba[0], bb[1] - ba[1]);
const ux = (bb[0] - ba[0]) / bl,
  uz = (bb[1] - ba[1]) / bl,
  half = 19 * BRIDGE_MODEL.kz + 0.3;
const at = (u, v) => [ba[0] + ux * u - uz * v, ba[1] + uz * u + ux * v];
const approach = [[at(-0.3, -half), at(bl + 0.3, -half), at(bl + 0.3, half), at(-0.3, half)]];
const sidewalk = landSurface(clip.difference(paved, carriage, approach));
console.log('Fit mapped buildings to the full sidewalk…');
const fit = { moved: 0, kept: 0, removed: 0 };
const envelope = cars
  .map((r) => bufferLine(r.points, r.width / 2 + SETBACK))
  .filter((p) => p.length)
  .map((p) => ({ p, b: box(p[0]) }));
const buildings = [];
for (const b of data.buildings) {
  if (['way/1247733893', 'way/295178275', 'way/295178280', 'way/754677605'].includes(b.id)) {
    buildings.push(b);
    continue;
  }
  const bounds = box(b.points),
    near = envelope.filter((e) => overlaps(e.b, bounds));
  if (!near.length) {
    buildings.push(b);
    continue;
  }
  const clipped = clip.difference([b.points], ...near.map((e) => e.p));
  if (!clipped.length) {
    fit.removed++;
    continue;
  }
  // Keep every surviving piece rather than collapsing a concave outline or
  // inventing a wall across the sidewalk. Pieces have stable source IDs.
  const pieces = clipped.filter((p) => polyArea(p) >= 4);
  if (!pieces.length) {
    fit.removed++;
    continue;
  }
  const changed = Math.abs(pieces.reduce((s, p) => s + polyArea(p), 0) - area(b.points)) > 0.01;
  if (changed) fit.moved++;
  pieces.forEach((p, i) =>
    buildings.push({
      ...b,
      id: i ? `${b.id}/part-${i}` : b.id,
      points: p[0],
      ...(p.length > 1 ? { holes: p.slice(1) } : {}),
    }),
  );
}
console.log('Find buildable blocks and protect riverside/public land…');
const work = rect(-160, -160, 1760, 1360),
  workBox = box(work[0]);
const local = roads.filter((r) => {
  const reach = r.width / 2 + SETBACK + 12;
  return overlaps(box(r.points), { x0: workBox.x0 - reach, x1: workBox.x1 + reach, z0: workBox.z0 - reach, z1: workBox.z1 + reach });
});
const reserve = roadBuffers(local, SETBACK, (r) => !FOOT.has(r.kind));
const footReserve = roadBuffers(local, 0.65, (r) => FOOT.has(r.kind));
const parks = data.parks.filter((p) => overlaps(box(p.points), workBox)).map((p) => [p.points]);
// Protect mapped landmark grounds, not only the building shell.
const civic = buildings.filter((b) => b.name && /VTV|Ủy ban|Công an|Tòa án|Nhà thờ|Bảo tàng|Giám Mục|Viện |Nội chính/.test(b.name));
const grounds = civic.map((b) => bufferLine([...b.points, b.points[1]], 4));
// Cham museum grounds and the complete Dragon Bridge/approach corridor.
grounds.push(rect(313, 618, 419, 737));
grounds.push(...data.roads.filter((r) => r.bridge && /Rồng|Dragon/i.test(r.name)).map((r) => bufferLine(r.points, 26)));
const river = data.waters.find((w) => w.id === 'relation/1891359');
const riverEdges = river.points.slice(1).map((b, i) => ({ a: river.points[i], b, box: box([river.points[i], b]) }));
const touchesRiver = (p) =>
  p[0].some((v) =>
    riverEdges.some(
      (e) =>
        v[0] >= e.box.x0 - 0.1 && v[0] <= e.box.x1 + 0.1 && v[1] >= e.box.z0 - 0.1 && v[1] <= e.box.z1 + 0.1 && distance(v, e.a, e.b) < 0.1,
    ),
  );
const blocks = clip.difference(work, reserve, footReserve, ...waters, ...parks, ...grounds);
const buildable = blocks.filter((p) => polyArea(p) > 35 && !touchesRiver(p));
// The 12 m deep perimeter band follows the same joined street geometry as
// asphalt and sidewalks. Infill only fronts streets, leaving block interiors.
const outer = roadBuffers(local, SETBACK + 12, (r) => !FOOT.has(r.kind) && r.width >= 5);
const mapped = buildings.filter((b) => overlaps(box(b.points), workBox)).map((b) => [b.points, ...(b.holes || [])]);
const available = clip.difference(clip.intersection(buildable, outer), ...mapped);
const sources = local
  .filter((r) => !FOOT.has(r.kind) && r.width >= 5)
  .flatMap((r) =>
    r.points.slice(1).map((b, i) => {
      const a = r.points[i],
        length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return {
        r,
        a,
        b,
        length,
        ux: (b[0] - a[0]) / length,
        uz: (b[1] - a[1]) / length,
      };
    }),
  )
  .filter((s) => s.length > 0.2);
let infill = [],
  slivers = 0;
const discarded = new Set();
let parcelRepairs = 0;
const hash = (s) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
console.log(`Parcel ${available.length} frontage bands…`);
for (let bi = 0; bi < available.length; bi++) {
  const band = available[bi],
    bb = box(band[0]);
  let remaining = [band];
  const bandHouses = [];
  const nearby = sources.filter((s) => overlaps(box(bufferLine([s.a, s.b], s.r.width / 2 + SETBACK + 13)[0]), bb));
  // Longest road first gives corners to a coherent row, with all neighbours
  // clipped against its exact party walls. No random inter-house spacing.
  nearby.sort((a, b) => b.length - a.length || a.r.id.localeCompare(b.r.id));
  for (const s of nearby) {
    if (!remaining.length) break;
    const at = (u, v) => [s.a[0] + s.ux * u - s.uz * v, s.a[1] + s.uz * u + s.ux * v];
    for (const side of [-1, 1]) {
      const lo = s.r.width / 2 + SETBACK - 0.001,
        hi = lo + 12.01;
      const u0 = Math.min(...band[0].map((p) => (p[0] - s.a[0]) * s.ux + (p[1] - s.a[1]) * s.uz));
      const u1 = Math.max(...band[0].map((p) => (p[0] - s.a[0]) * s.ux + (p[1] - s.a[1]) * s.uz));
      const from = Math.max(-hi, u0),
        to = Math.min(s.length + hi, u1);
      if (to - from < 1) continue;
      const n = Math.max(1, Math.ceil((to - from) / 7)),
        width = (to - from) / n;
      for (let k = 0; k < n; k++) {
        const a = from + k * width,
          b = from + (k + 1) * width;
        const parcel = [[at(a, lo * side), at(b, lo * side), at(b, hi * side), at(a, hi * side)]];
        const pieces = clip.intersection(remaining, parcel).filter((p) => polyArea(p) >= 10);
        if (!pieces.length) continue;
        const accepted = [];
        for (const p of pieces) {
          if (p.length > 1) continue;
          // Avoid hairline walls at mapped outlines and acute intersections.
          const frontage = p[0]
            .slice(1)
            .map((q, i) => ({
              i,
              length: Math.hypot(q[0] - p[0][i][0], q[1] - p[0][i][1]),
              d: distance([(q[0] + p[0][i][0]) / 2, (q[1] + p[0][i][1]) / 2], s.a, s.b),
            }))
            .filter((e) => e.length >= 2 && e.d >= lo - 0.1 && e.d < lo + 1.2)
            .sort((a, b) => a.d - b.d || b.length - a.length)[0];
          if (!frontage || polyArea(p) < frontage.length * 2) {
            slivers++;
            continue;
          }
          const id = `perimeter/${bi}/${infill.length}`;
          const house = {
            id,
            name: '',
            kind: 'infill',
            points: p[0],
            height: 9.9 + (hash(id) % 3) * 3.3,
            heightSource: 'procedural',
            procedural: true,
            frontage: {
              edge: frontage.i,
              road: s.r.name,
              kind: 'residential',
              name: null,
            },
          };
          infill.push(house);
          bandHouses.push({ house, source: s });
          accepted.push(p);
        }
        if (accepted.length) remaining = clip.difference(remaining, ...accepted);
      }
    }
  }
  // Absorb short gaps/corner wedges into their neighbour instead of rendering
  // implausible 20 cm wide houses, or leaving daylight between two terraces.
  for (let pass = 0; pass < 2; pass++)
    for (const gap of [...remaining].sort((a, b) => polyArea(a) - polyArea(b))) {
      if (polyArea(gap) > 180) continue;
      const gb = box(gap[0]);
      for (const item of bandHouses) {
        const hb = box(item.house.points);
        if (
          !overlaps(
            {
              x0: gb.x0 - 0.002,
              x1: gb.x1 + 0.002,
              z0: gb.z0 - 0.002,
              z1: gb.z1 + 0.002,
            },
            hb,
          )
        )
          continue;
        const joined = clip.union([item.house.points], gap);
        if (joined.length !== 1 || joined[0].length !== 1 || area(joined[0][0]) > 300) continue;
        item.house.points = joined[0][0];
        remaining = clip.difference(remaining, gap);
        break;
      }
    }
  // Reconcile rounded cuts after corner-gap absorption. A touching boundary
  // may be reintroduced by a later boolean; only occupied overlap is removed,
  // leaving sub-millimetre shared-edge residuals alone to avoid tiny holes.
  const finalized = [];
  for (const item of bandHouses) {
    const bounds = box(item.house.points);
    const occupied = finalized.filter(
      (other) =>
        overlaps(bounds, box(other.house.points)) &&
        totalArea(clip.intersection([item.house.points], [other.house.points])) > 0.02,
    );
    if (!occupied.length) {
      finalized.push(item);
      continue;
    }
    parcelRepairs++;
    const pieces = clip
      .difference([item.house.points], ...occupied.map((other) => [other.house.points]))
      .filter((p) => p.length === 1 && polyArea(p) >= 10);
    if (!pieces.length) discarded.add(item.house);
    for (let i = 0; i < pieces.length; i++) {
      const house = i ? { ...item.house, id: `${item.house.id}/part-${i}`, frontage: { ...item.house.frontage } } : item.house;
      house.points = pieces[i][0];
      if (i) infill.push(house);
      finalized.push({ ...item, house });
    }
  }
  for (const { house, source: s } of finalized) {
    house.points = cleanRing(house.points);
    if (house.points.length < 4) { discarded.add(house); continue; }
    const edges = house.points.slice(1).map((q, i) => ({
      i,
      len: Math.hypot(q[0] - house.points[i][0], q[1] - house.points[i][1]),
      d: distance([(q[0] + house.points[i][0]) / 2, (q[1] + house.points[i][1]) / 2], s.a, s.b),
    }));
    house.frontage.edge = edges.filter((e) => e.len >= 2).sort((a, b) => a.d - b.d || b.len - a.len)[0]?.i || 0;
  }
}
infill = infill.filter((b) => !discarded.has(b));
const streets = {
  version: 1,
  sourceSha256: data.sourceSha256,
  sidewalkWidth: SIDEWALK,
  setback: SETBACK,
  asphalt: landSurface(clip.difference(asphalt, approach)),
  walking: landSurface(clip.difference(walking, approach)),
  sidewalk,
  carriage: landSurface(carriage),
  buildings: identifyComponents(buildings),
  infill,
  fit,
  stats: {
    mapped: buildings.length,
    infill: infill.length,
    blocks: buildable.length,
    frontageArea: totalArea(available),
    infillArea: infill.reduce((s, b) => s + area(b.points), 0),
    slivers,
    parcelRepairs,
    approachCutArea: totalArea(asphalt) + totalArea(walking) - totalArea(clip.difference(asphalt, approach)) - totalArea(clip.difference(walking, approach)),
  },
};
streets.layoutSha256 = createHash('sha256').update(JSON.stringify(streets)).digest('hex');
await writeFile(new URL('../public/assets/data/danang-streets.json', import.meta.url), JSON.stringify(streets));
console.log(
  JSON.stringify(
    {
      ...streets.stats,
      fit,
      seconds: (performance.now() - start) / 1000,
      sha: streets.layoutSha256,
    },
    null,
    2,
  ),
);
