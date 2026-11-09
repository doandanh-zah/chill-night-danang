// Party walls share geometry even when one neighbour subdivides the edge or
// has a different roof height. Keep the exposed upper wall of the taller house.
export function buildingHash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
export function buildingHeight(b) {
  return (
    b.height || (/Nhà thờ Chính tòa/.test(b.name) ? 22 : /hotel|khách sạn|Vanda/i.test(b.name) ? 35 : 9.9 + (buildingHash(b.id) % 4) * 3.3)
  );
}
export function exposedBuildingEdges(buildings) {
  const cells = new Map(),
    edges = [],
    result = new Map(),
    step = 32;
  for (const building of buildings) {
    const p = building.points,
      h = buildingHeight(building);
    // Collinear outlines only form a party wall when their interiors lie on
    // opposite sides. Same-side mapped/infill boundaries must keep their skin.
    let signedArea = 0;
    for (let i = 1; i < p.length; i++) signedArea += p[i-1][0]*p[i][1]-p[i][0]*p[i-1][1];
    const orientation = Math.sign(signedArea) || 1;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1],
        b = p[i],
        length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < 0.05) continue;
      const e = {
        a,
        b,
        length,
        ux: (b[0] - a[0]) / length,
        uz: (b[1] - a[1]) / length,
        id: building.id,
        h,
        index: i - 1,
        orientation,
      };
      edges.push(e);
      for (let z = Math.floor((Math.min(a[1], b[1]) - 0.01) / step); z <= Math.floor((Math.max(a[1], b[1]) + 0.01) / step); z++)
        for (let x = Math.floor((Math.min(a[0], b[0]) - 0.01) / step); x <= Math.floor((Math.max(a[0], b[0]) + 0.01) / step); x++) {
          const k = `${x},${z}`;
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(e);
        }
    }
  }
  for (const e of edges) {
    const nearby = new Set();
    for (let z = Math.floor((Math.min(e.a[1], e.b[1]) - 0.01) / step); z <= Math.floor((Math.max(e.a[1], e.b[1]) + 0.01) / step); z++)
      for (let x = Math.floor((Math.min(e.a[0], e.b[0]) - 0.01) / step); x <= Math.floor((Math.max(e.a[0], e.b[0]) + 0.01) / step); x++)
        for (const q of cells.get(`${x},${z}`) || []) nearby.add(q);
    const spans = [];
    for (const q of nearby) {
      if (q.id === e.id || Math.abs(e.ux * q.uz - e.uz * q.ux) > 0.001) continue;
      if ((e.ux*q.ux+e.uz*q.uz)*e.orientation*q.orientation > -0.99) continue;
      const side = (p) => Math.abs((p[0] - e.a[0]) * e.uz - (p[1] - e.a[1]) * e.ux);
      if (side(q.a) > 0.004 || side(q.b) > 0.004) continue;
      const along = (p) => (p[0] - e.a[0]) * e.ux + (p[1] - e.a[1]) * e.uz;
      const from = Math.max(0, Math.min(along(q.a), along(q.b))),
        to = Math.min(e.length, Math.max(along(q.a), along(q.b)));
      if (to - from > 0.01) spans.push({ from, to, h: q.h });
    }
    const cuts = [...new Set([0, e.length, ...spans.flatMap((s) => [s.from, s.to])])].sort((a, b) => a - b);
    const visible = result.get(e.id) || [];
    for (let i = 1; i < cuts.length; i++) {
      const from = cuts[i - 1],
        to = cuts[i],
        mid = (from + to) / 2;
      const base = Math.max(0, ...spans.filter((s) => mid > s.from && mid < s.to).map((s) => s.h + (s.h <= 45 ? 0.8 : 0)));
      if (to - from < 0.01 || base >= e.h + (e.h <= 45 ? 0.8 : 0)) continue;
      visible.push({
        a: [e.a[0] + e.ux * from, e.a[1] + e.uz * from],
        b: [e.a[0] + e.ux * to, e.a[1] + e.uz * to],
        index: e.index,
        base,
      });
    }
    result.set(e.id, visible);
  }
  return result;
}
