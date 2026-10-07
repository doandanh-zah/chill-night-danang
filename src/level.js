import { CELL, WALL_T, DOOR_W, GRID, FUSE_COUNT } from './config.js';
import { mulberry32 } from './rng.js';

// Edge types
export const OPEN = 0;
export const WALL = 1;
export const DOOR = 2;
export const EXIT = 3;

// Light states
export const LIGHT_OFF = 0;
export const LIGHT_ON = 1;
export const LIGHT_FLICKER = 2;

const LOCKER = { w: 0.62, d: 0.5, h: 1.95 };
const DESK = { w: 1.5, d: 0.78, h: 0.76 };
export const PROPS = { LOCKER, DESK };

export function generateLevel(seed) {
  const rng = mulberry32(seed);
  const W = GRID;
  const H = GRID;
  const L = new Level(W, H, seed);
  const { h, v } = L;

  // 1. Perfect maze by randomized DFS, so everything is reachable.
  const visited = new Uint8Array(W * H);
  const stack = [rng.int(W * H)];
  visited[stack[0]] = 1;
  while (stack.length) {
    const c = stack[stack.length - 1];
    const x = c % W;
    const y = (c / W) | 0;
    const opts = [];
    if (y > 0 && !visited[c - W]) opts.push([c - W, 'h', L.hIdx(x, y)]);
    if (y < H - 1 && !visited[c + W]) opts.push([c + W, 'h', L.hIdx(x, y + 1)]);
    if (x > 0 && !visited[c - 1]) opts.push([c - 1, 'v', L.vIdx(x, y)]);
    if (x < W - 1 && !visited[c + 1]) opts.push([c + 1, 'v', L.vIdx(x + 1, y)]);
    if (!opts.length) {
      stack.pop();
      continue;
    }
    const [n, axis, e] = rng.pick(opts);
    (axis === 'h' ? h : v)[e] = OPEN;
    visited[n] = 1;
    stack.push(n);
  }

  // 2. Open the maze up into the irregular office layout of Level 0.
  for (let y = 1; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = L.hIdx(x, y);
      if (h[i] !== WALL) continue;
      const r = rng();
      h[i] = r < 0.36 ? OPEN : r < 0.58 ? DOOR : WALL;
    }
  for (let y = 0; y < H; y++)
    for (let x = 1; x < W; x++) {
      const i = L.vIdx(x, y);
      if (v[i] !== WALL) continue;
      const r = rng();
      v[i] = r < 0.36 ? OPEN : r < 0.58 ? DOOR : WALL;
    }

  // 3. A few large pillared halls.
  for (let k = 0; k < 6; k++) {
    const rw = 3 + rng.int(4);
    const rh = 3 + rng.int(4);
    const rx = rng.int(W - rw);
    const ry = rng.int(H - rh);
    for (let y = ry; y < ry + rh; y++)
      for (let x = rx; x < rx + rw; x++) {
        if (x > rx) v[L.vIdx(x, y)] = OPEN;
        if (y > ry) h[L.hIdx(x, y)] = OPEN;
      }
    for (let y = ry + 1; y < ry + rh; y++)
      for (let x = rx + 1; x < rx + rw; x++) if (rng() < 0.55) L.pillars.push({ x: x * CELL, z: y * CELL, s: 0.5 });
  }

  // 4. Spawn near the middle; exit on the far boundary.
  const mid = (W / 2) | 0;
  const spawnCell = L.cell(mid - 3 + rng.int(7), mid - 3 + rng.int(7));
  L.spawnCell = spawnCell;
  const dist = L.bfs(spawnCell);
  const boundary = [];
  for (let c = 0; c < W * H; c++) {
    const x = c % W;
    const y = (c / W) | 0;
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) boundary.push(c);
  }
  boundary.sort((a, b) => dist[b] - dist[a]);
  const exitCell = boundary[rng.int(Math.min(6, boundary.length))];
  {
    const x = exitCell % W;
    const y = (exitCell / W) | 0;
    const sides = [];
    if (y === 0) sides.push(['h', L.hIdx(x, 0), 0, -1]);
    if (y === H - 1) sides.push(['h', L.hIdx(x, H), 0, 1]);
    if (x === 0) sides.push(['v', L.vIdx(0, y), -1, 0]);
    if (x === W - 1) sides.push(['v', L.vIdx(W, y), 1, 0]);
    const [axis, e, ox, oz] = rng.pick(sides);
    (axis === 'h' ? h : v)[e] = EXIT;
    const [cx, cz] = L.center(exitCell);
    L.exit = {
      cell: exitCell,
      // Door sits in the boundary wall; normal points back into the level.
      x: cx + (ox * CELL) / 2,
      z: cz + (oz * CELL) / 2,
      nx: -ox,
      nz: -oz,
    };
  }

  // 5. Fuses: spread out with farthest-point sampling.
  const used = new Set([spawnCell, exitCell]);
  const picked = [spawnCell, exitCell];
  for (let f = 0; f < FUSE_COUNT; f++) {
    let best = -1;
    let bestScore = -1;
    for (let c = 0; c < W * H; c++) {
      if (used.has(c) || dist[c] < 5) continue;
      let m = Infinity;
      for (const p of picked) m = Math.min(m, L.cellDist(c, p));
      const score = m * (0.8 + 0.4 * rng());
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    used.add(best);
    picked.push(best);
    const [cx, cz] = L.center(best);
    L.fuses.push({ id: f, cell: best, x: cx + rng.range(-0.8, 0.8), z: cz + rng.range(-0.8, 0.8) });
  }

  // 6. Lights: coarse value noise carves out dark zones.
  const N = 6;
  const gw = Math.ceil(W / N) + 2;
  const grid = Array.from({ length: gw * gw }, () => rng());
  const smooth = (t) => t * t * (3 - 2 * t);
  for (let c = 0; c < W * H; c++) {
    const x = c % W;
    const y = (c / W) | 0;
    const gx = x / N;
    const gy = y / N;
    const ix = gx | 0;
    const iy = gy | 0;
    const fx = smooth(gx - ix);
    const fy = smooth(gy - iy);
    const a = grid[iy * gw + ix];
    const b = grid[iy * gw + ix + 1];
    const c2 = grid[(iy + 1) * gw + ix];
    const d = grid[(iy + 1) * gw + ix + 1];
    const n = a + (b - a) * fx + (c2 - a) * fy + (a - b - c2 + d) * fx * fy;
    let s = n < 0.3 ? LIGHT_OFF : rng() < 0.09 ? LIGHT_FLICKER : LIGHT_ON;
    if (s === LIGHT_ON && rng() < 0.05) s = LIGHT_OFF;
    if (L.cellDist(c, spawnCell) <= 2.5 || c === exitCell) s = LIGHT_ON;
    L.light[c] = s;
  }

  // 7. Hiding spots against solid walls.
  const order = rng.shuffle([...Array(W * H).keys()]);
  let lockers = 0;
  let desks = 0;
  for (const c of order) {
    if (used.has(c) || L.cellDist(c, spawnCell) < 2) continue;
    const sides = L.solidSides(c);
    if (!sides.length) continue;
    const r = rng();
    let type = null;
    if (r < 0.3 && lockers < 30) type = 'locker';
    else if (r < 0.42 && desks < 16) type = 'desk';
    if (!type) continue;
    const [nx, nz] = rng.pick(sides);
    const P = type === 'locker' ? LOCKER : DESK;
    const [cx, cz] = L.center(c);
    const along = rng.range(-(CELL / 2 - P.w / 2 - 0.25), CELL / 2 - P.w / 2 - 0.25);
    const off = CELL / 2 - WALL_T / 2 - P.d / 2 - 0.02;
    // n points into the cell (away from the wall).
    const x = cx - nx * off + (nz !== 0 ? along : 0);
    const z = cz - nz * off + (nx !== 0 ? along : 0);
    const out = P.d / 2 + 0.6;
    L.hides.push({ id: L.hides.length, type, cell: c, x, z, nx, nz, exitX: x + nx * out, exitZ: z + nz * out });
    used.add(c);
    if (type === 'locker') lockers++;
    else desks++;
  }

  L.buildColliders();
  return L;
}

export class Level {
  constructor(W, H, seed) {
    this.W = W;
    this.H = H;
    this.seed = seed;
    this.h = new Uint8Array(W * (H + 1)).fill(WALL);
    this.v = new Uint8Array((W + 1) * H).fill(WALL);
    this.pillars = [];
    this.light = new Uint8Array(W * H);
    this.fuses = [];
    this.hides = [];
    this.exit = null;
    this.spawnCell = 0;
    this.colliders = [];
    this.cellColliders = [];
    this.size = { x: W * CELL, z: H * CELL };
  }

  hIdx(x, y) {
    return y * this.W + x;
  }
  vIdx(x, y) {
    return y * (this.W + 1) + x;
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

  // Neighbours reachable from cell c: [neighbourCell, edgeType]
  neighbours(c) {
    const W = this.W;
    const x = c % W;
    const y = (c / W) | 0;
    const out = [];
    const ok = (t) => t === OPEN || t === DOOR;
    if (y > 0 && ok(this.h[this.hIdx(x, y)])) out.push(c - W);
    if (y < this.H - 1 && ok(this.h[this.hIdx(x, y + 1)])) out.push(c + W);
    if (x > 0 && ok(this.v[this.vIdx(x, y)])) out.push(c - 1);
    if (x < W - 1 && ok(this.v[this.vIdx(x + 1, y)])) out.push(c + 1);
    return out;
  }

  // Directions (pointing into the cell) of full walls around c.
  solidSides(c) {
    const x = c % this.W;
    const y = (c / this.W) | 0;
    const s = [];
    if (this.h[this.hIdx(x, y)] === WALL) s.push([0, 1]);
    if (this.h[this.hIdx(x, y + 1)] === WALL) s.push([0, -1]);
    if (this.v[this.vIdx(x, y)] === WALL) s.push([1, 0]);
    if (this.v[this.vIdx(x + 1, y)] === WALL) s.push([-1, 0]);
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

  // Wall segments as [x0, z0, x1, z1, yBottom, yTop] boxes, shared by collision and rendering.
  wallBoxes() {
    const boxes = [];
    const t = WALL_T / 2;
    const seg = (axis, line, a0, a1, y0, y1) => {
      if (axis === 'h') boxes.push([a0 - t, line - t, a1 + t, line + t, y0, y1]);
      else boxes.push([line - t, a0 - t, line + t, a1 + t, y0, y1]);
    };
    const edge = (axis, type, line, a0) => {
      const a1 = a0 + CELL;
      if (type === WALL || type === EXIT) seg(axis, line, a0, a1, 0, 1);
      else if (type === DOOR) {
        const m = (a0 + a1) / 2;
        seg(axis, line, a0, m - DOOR_W / 2, 0, 1);
        seg(axis, line, m + DOOR_W / 2, a1, 0, 1);
        boxes.push({ lintel: true, axis, line, a0: m - DOOR_W / 2, a1: m + DOOR_W / 2 });
      }
    };
    for (let y = 0; y <= this.H; y++) for (let x = 0; x < this.W; x++) edge('h', this.h[this.hIdx(x, y)], y * CELL, x * CELL);
    for (let y = 0; y < this.H; y++) for (let x = 0; x <= this.W; x++) edge('v', this.v[this.vIdx(x, y)], x * CELL, y * CELL);
    return boxes;
  }

  buildColliders() {
    const cols = [];
    for (const b of this.wallBoxes()) {
      if (b.lintel) continue;
      cols.push({ minx: b[0], minz: b[1], maxx: b[2], maxz: b[3], kind: 'wall' });
    }
    for (const p of this.pillars) cols.push({ minx: p.x - p.s / 2, minz: p.z - p.s / 2, maxx: p.x + p.s / 2, maxz: p.z + p.s / 2, kind: 'wall' });
    for (const s of this.hides) {
      const P = s.type === 'locker' ? LOCKER : DESK;
      const hw = s.nx !== 0 ? P.d / 2 : P.w / 2;
      const hd = s.nx !== 0 ? P.w / 2 : P.d / 2;
      cols.push({ minx: s.x - hw, minz: s.z - hd, maxx: s.x + hw, maxz: s.z + hd, kind: s.type });
    }
    this.colliders = cols;
    this.cellColliders = Array.from({ length: this.W * this.H }, () => []);
    const m = 0.6;
    cols.forEach((c, i) => {
      const x0 = Math.max(0, Math.floor((c.minx - m) / CELL));
      const x1 = Math.min(this.W - 1, Math.floor((c.maxx + m) / CELL));
      const z0 = Math.max(0, Math.floor((c.minz - m) / CELL));
      const z1 = Math.min(this.H - 1, Math.floor((c.maxz + m) / CELL));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.cellColliders[z * this.W + x].push(i);
    });
  }

  // Pushes a circle out of colliders. pos is {x, z}; mutated in place.
  collide(pos, r, ignoreDesks = false) {
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const i of this.cellColliders[this.cellAt(pos.x, pos.z)]) {
        const c = this.colliders[i];
        if (ignoreDesks && c.kind === 'desk') continue;
        const px = Math.max(c.minx, Math.min(pos.x, c.maxx));
        const pz = Math.max(c.minz, Math.min(pos.z, c.maxz));
        let dx = pos.x - px;
        let dz = pos.z - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          pos.x += (dx / d) * (r - d);
          pos.z += (dz / d) * (r - d);
        } else {
          // Centre is inside the box: leave by the shortest side.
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
      if (!moved) break;
    }
    pos.x = Math.max(0.3, Math.min(this.size.x - 0.3, pos.x));
    pos.z = Math.max(0.3, Math.min(this.size.z - 0.3, pos.z));
  }

  // Line of sight in the horizontal plane. Desks do not block sight.
  los(ax, az, bx, bz) {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const n = Math.ceil(len / 0.25);
    for (let i = 1; i < n; i++) {
      const x = ax + (dx * i) / n;
      const z = az + (dz * i) / n;
      if (x < 0 || z < 0 || x > this.size.x || z > this.size.z) return false;
      for (const k of this.cellColliders[this.cellAt(x, z)]) {
        const c = this.colliders[k];
        if (c.kind === 'desk') continue;
        if (x > c.minx && x < c.maxx && z > c.minz && z < c.maxz) return false;
      }
    }
    return true;
  }

  // A* over cells. Returns a list of cells from start to goal (inclusive), or null.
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

  // Deterministic light loss as the team collects fuses, identical on every peer.
  drainLights(fuseCount) {
    const rng = mulberry32(this.seed ^ (fuseCount * 2654435761));
    const exitC = this.exit.cell;
    for (let k = 0; k < 18; k++) {
      const c = rng.int(this.W * this.H);
      if (c === exitC || this.cellDist(c, this.spawnCell) < 2) continue;
      if (this.light[c] === LIGHT_ON) this.light[c] = rng() < 0.4 ? LIGHT_FLICKER : LIGHT_OFF;
    }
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
