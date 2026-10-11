// Offline geometry, shared by the bake and geometric regression checks.
import ClipperLib from 'clipper-lib';
// Integer millimetres bound coordinate drift through repeated parcel cuts.
const SCALE = 1000;
function paths(geom) {
  if (!geom.length) return [];
  const multi = typeof geom[0][0]?.[0] === 'number' ? [geom] : geom;
  return multi.flatMap((poly) =>
    poly.map((ring, i) => {
      const p = ring.map(([x, z]) => ({
        X: Math.round(x * SCALE),
        Y: Math.round(z * SCALE),
      }));
      if (ClipperLib.Clipper.Orientation(p) !== (i === 0)) p.reverse();
      return p;
    }),
  );
}
function operate(op, first, ...rest) {
  const c = new ClipperLib.Clipper(),
    tree = new ClipperLib.PolyTree();
  const subject = paths(first),
    other = rest.flatMap(paths);
  if (!subject.length && op !== 'union') return [];
  c.AddPaths(subject, ClipperLib.PolyType.ptSubject, true);
  c.AddPaths(other, op === 'union' ? ClipperLib.PolyType.ptSubject : ClipperLib.PolyType.ptClip, true);
  c.Execute(
    ClipperLib.ClipType[
      {
        union: 'ctUnion',
        difference: 'ctDifference',
        intersection: 'ctIntersection',
      }[op]
    ],
    tree,
    ClipperLib.PolyFillType.pftNonZero,
    ClipperLib.PolyFillType.pftNonZero,
  );
  const ring = (node) => {
    const p = node.Contour().map((v) => [v.X / SCALE, v.Y / SCALE]);
    return [...p, p[0]];
  };
  const result = [];
  const visit = (node) => {
    for (const child of node.Childs()) {
      if (!child.IsHole())
        result.push([
          ring(child),
          ...child
            .Childs()
            .filter((n) => n.IsHole())
            .map(ring),
        ]);
      visit(child);
    }
  };
  visit(tree);
  return result;
}
const clip = Object.fromEntries(['union', 'difference', 'intersection'].map((op) => [op, (...args) => operate(op, ...args)]));
export const SIDEWALK = 3;
export const SETBACK = SIDEWALK + 0.25;
export const FOOT = new Set(['footway', 'pedestrian', 'path', 'steps', 'cycleway']);
export const WALKING = new Set(['way/641397122', 'way/1391330071', 'way/1391330070']);
export const area = (p) =>
  Math.abs(
    p.reduce((s, a, i) => {
      const b = p[(i + 1) % p.length];
      return s + a[0] * b[1] - b[0] * a[1];
    }, 0),
  ) / 2;
export const polyArea = (p) => area(p[0]) - p.slice(1).reduce((s, h) => s + area(h), 0);
export const totalArea = (m) => m.reduce((s, p) => s + polyArea(p), 0);
// Rounded boolean cuts can leave an almost zero-width out-and-back spike.
// Its area is negligible, but a circle collider still treats it as a wall.
export function cleanRing(points) {
  const path = points.slice(0, -1).map(([x, z]) => ({ X: Math.round(x * SCALE), Y: Math.round(z * SCALE) }));
  const ring = ClipperLib.Clipper.CleanPolygon(path, 2).map(({ X, Y }) => [X / SCALE, Y / SCALE]);
  return ring.length >= 3 ? [...ring, ring[0]] : [];
}
export function box(p) {
  return p.reduce(
    (b, [x, z]) => ({
      x0: Math.min(b.x0, x),
      x1: Math.max(b.x1, x),
      z0: Math.min(b.z0, z),
      z1: Math.max(b.z1, z),
    }),
    { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity },
  );
}
export const overlaps = (a, b) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.z0 <= b.z1 && a.z1 >= b.z0;
export const rect = (x0, z0, x1, z1) => [
  [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
    [x0, z0],
  ],
];
export function union(list) {
  if (!list.length) return [];
  // Batches bound the sweep queue on large OSM extracts.
  while (list.length > 80) {
    const next = [];
    for (let i = 0; i < list.length; i += 80) next.push(clip.union(...list.slice(i, i + 80)));
    list = next;
  }
  return clip.union(...list);
}
export function distance(p, a, b) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    q = dx * dx + dz * dz;
  const t = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / q)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}
// Clipper offsets preserve the entire clearance envelope at acute bends and
// return nested rings for loop roads. Arc error stays below 8 cm, inside the
// extra 25 cm reserve; avoid spending triangles on subpixel kerb segments.
export function bufferLine(points, r) {
  if (points.length < 2) return [];
  const offset = new ClipperLib.ClipperOffset(2, 0.08 * SCALE);
  offset.AddPath(
    points.map(([x, z]) => ({ X: Math.round(x * SCALE), Y: Math.round(z * SCALE) })),
    ClipperLib.JoinType.jtRound,
    ClipperLib.EndType.etOpenRound,
  );
  const solution = [];
  offset.Execute(solution, r * SCALE);
  solution.sort((a, b) => Math.abs(ClipperLib.Clipper.Area(b)) - Math.abs(ClipperLib.Clipper.Area(a)));
  return solution.map((path) => {
    const ring = path.map((p) => [p.X / SCALE, p.Y / SCALE]);
    return [...ring, ring[0]];
  });
}
export function roadBuffers(roads, extra = 0, filter = () => true) {
  return union(
    roads
      .filter((r) => !r.bridge && filter(r))
      .map((r) => bufferLine(r.points, r.width / 2 + extra))
      .filter((p) => p.length),
  );
}
// OSM multipolygons may contain several outer rings with the same source ID.
// Keep every component while giving render/collision indexes distinct keys.
export function identifyComponents(buildings) {
  const used = new Set();
  return buildings.map((building) => {
    const sourceId = building.id;
    let id = sourceId, component = 0;
    while (used.has(id)) id = `${sourceId}/component-${++component}`;
    used.add(id);
    return component ? { ...building, id, sourceId } : building;
  });
}
export default clip;
