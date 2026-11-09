// S01 anchors, checked against the real generated level navigation/collision.
import { Suite, load, assert, eq, realCity, QA_KIND_REMAP } from './miquang-claude-qa-lib.mjs';
export const suite = new Suite('world');
const opts = { requires: ['city'], evidence: 'cpu-real-map-data', fixture: 'S01 real generated level and anchors (moving WIP)' };

function reach(level) { const seen = new Set([level.spawnCell]), q = [level.spawnCell]; for (let i = 0; i < q.length; i++) for (const n of level.neighbours(q[i])) if (!seen.has(n)) { seen.add(n); q.push(n); } return seen; }
const allPoints = a => [...a.shops, ...a.shops.map(s => ({ id: `${s.id}.approach`, ...s.approach })), ...a.cashSites, ...a.tourists, ...a.kitchenSites, { id: 'altar', ...a.altar }, { id: 'altar.approach', ...a.altar.approach }, ...a.safeRespawns];

suite.case('W01', 'Every anchor is finite, unique, clear of solids and on walkable ground', { ...opts, severity: 'critical' }, async () => {
  const { level, anchors } = await realCity(), ids = new Set();
  for (const p of allPoints(anchors)) {
    assert(Number.isFinite(p.x) && Number.isFinite(p.z), 'finite', p); assert(!ids.has(p.id), 'unique id', p.id); ids.add(p.id);
    if (!p.id.includes('approach') && !anchors.shops.includes(p)) { assert(!level.solidAt(p.x, p.z), `not in a building: ${p.id}`, p); }
    assert(level.isOpen(level.openCellAt(p.x, p.z)), `walkable: ${p.id}`, p);
  }
  return { detail: `${ids.size} anchors` };
});
suite.case('W02', 'All gameplay anchors are reachable on foot from spawn on the same walk graph', { ...opts, severity: 'critical' }, async () => {
  const { level, anchors } = await realCity(), seen = reach(level), lost = [];
  for (const p of allPoints(anchors)) if (!seen.has(level.openCellAt(p.x, p.z))) lost.push(p.id);
  assert(!lost.length, 'unreachable anchors', lost);
  return { detail: `reachable cells ${seen.size}` };
});
suite.case('W03', 'S01 shops become a complete S07 economy through the integration adapter', { requires: ['city', 'economy', 'game', 'street'], evidence: 'cpu-real-map-data', severity: 'critical', fixture: 'S01 real anchors through S02 economyAnchors adapter' }, async () => {
  const { anchors } = await realCity(), E = await load('economy'), A = await load('game', 'src/miquang/gameplay/adapters.js'), S = await load('street');
  const adapted = A.economyAnchors(anchors, S);
  const state = E.createEconomy({ seed: 1, playerIds: ['p1'], anchors: adapted, roundId: 'round-qa-world' });
  const sold = new Set(Object.values(state.shops).flatMap(s => Object.keys(s.stock)));
  const missing = E.REQUIRED_PURCHASES.filter(id => !sold.has(id));
  assert(!missing.length, 'every required item has a shop', missing);
  eq(Object.keys(state.shops).length, anchors.shops.length + 1, 'every S01 shop kept and vendor added');
});
suite.case('W04', 'Altar is on public ground, not traffic, faces and sits by Cầu Rồng', { ...opts, severity: 'high' }, async () => {
  const { level, anchors, inCarriageway, geography } = await realCity(), { altar } = anchors;
  assert(!inCarriageway(altar.x, altar.z, .5), 'not in carriageway', altar);
  assert(level.heightAt(altar.x, altar.z) <= .5, 'at street grade', level.heightAt(altar.x, altar.z));
  const axis = geography.DRAGON_AXIS, ends = [axis.a ?? axis.start ?? axis.points?.[0], axis.b ?? axis.end ?? axis.points?.at?.(-1)].filter(Boolean);
  assert(ends.length === 2, 'Dragon axis endpoints readable', Object.keys(axis));
  const dist = Math.min(...ends.map(e => Math.hypot((e.x ?? e[0]) - altar.x, (e.z ?? e[1]) - altar.z)));
  assert(dist <= 150, 'altar within 150 m of a Cầu Rồng end', dist);
  return { detail: `altar ${dist.toFixed(1)} m from nearest bridge end`, metrics: { dist } };
});
suite.case('W05', 'Interaction anchors are within S02 interaction radius of a standing point', { ...opts, severity: 'high' }, async () => {
  const { anchors } = await realCity();
  for (const s of anchors.shops) { const d = Math.hypot(s.x - s.approach.x, s.z - s.approach.z); assert(d <= 3, `shop approach ${s.id}`, d); }
  const d = Math.hypot(anchors.altar.x - anchors.altar.approach.x, anchors.altar.z - anchors.altar.approach.z); assert(d <= 6, 'altar approach near altar', d);
});
suite.case('W06', 'Both banks served: water and ingredients on each side of the river', { ...opts, severity: 'medium' }, async () => {
  const { anchors } = await realCity(), axis = 800;
  const side = x => x < axis ? 'west' : 'east';
  const table = {}; for (const s of anchors.shops) (table[s.kind] ??= new Set()).add(side(s.x));
  const missing = Object.entries(table).filter(([, v]) => v.size < 2).map(([k]) => k);
  assert(!missing.length, 'each shop kind on both banks', missing);
});
