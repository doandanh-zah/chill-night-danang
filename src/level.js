import { CELL, MAP, FUSE_COUNT, BRIDGE_MODEL } from './config.js';
import { mulberry32 } from './rng.js';

// Cell kinds
export const BUILDING = 0;
export const STREET = 1;
export const ALLEY = 2;
export const PROMENADE = 3;
export const WATER = 4;
export const BRIDGE = 5;
export const PIER = 6;

// Light states (per cell emitter)
export const LIGHT_OFF = 0;
export const LIGHT_ON = 1;
export const LIGHT_FLICKER = 2;

const LOCKER = { w: 0.9, d: 0.55, h: 1.9 }; // wooden wardrobe (tủ gỗ)
const DESK = { w: 1.2, d: 0.7, h: 0.72 }; // stainless street-food table (bàn inox)
export const PROPS = { LOCKER, DESK };

const OPEN_KINDS = new Set([STREET, ALLEY, PROMENADE, BRIDGE, PIER]);

// Placement of the Dragon Bridge model in the world. The model's deck rises 7 m from its
// west end to its east end; it is tilted so both ends meet street level, which leaves the
// real ~0.8 m hump in the middle. Shared by the level (walk height) and the renderer.
export function bridgeFrame() {
  const { k, profile } = BRIDGE_MODEL;
  const P = profile;
  const n = P.y.length;
  const xA = P.x0;
  const xB = P.x0 + (n - 1) * P.step;
  const yA = P.y[0] / 100;
  const yB = P.y[n - 1] / 100;
  const slope = (yB - yA) / (xB - xA);
  const c = yA - slope * xA;
  const theta = -Math.atan(slope);
  const riverCenter = ((MAP.riverX0 + MAP.riverX1 + 1) * CELL) / 2;
  const offX = riverCenter - k * BRIDGE_MODEL.modelCenterX;
  const offY = -k * c * Math.cos(theta);
  const zc = (MAP.bridgeZ0 + MAP.bridgeZ1 + 1) * CELL * 0.5;
  const sin = Math.sin(theta);
  const cos = Math.cos(theta);
  const deckX0 = offX + k * xA;
  const deckX1 = offX + k * xB;
  const halfW = 19 * BRIDGE_MODEL.kz;
  const heightAt = (x, z) => {
    if (x <= deckX0 || x >= deckX1 || Math.abs(z - zc) > halfW + 0.3) return 0;
    const xm = (x - offX) / k / cos;
    const f = (xm - xA) / P.step;
    const i = Math.max(0, Math.min(n - 2, Math.floor(f)));
    const t = Math.min(1, Math.max(0, f - i));
    const ym = (P.y[i] + (P.y[i + 1] - P.y[i]) * t) / 100;
    return Math.max(0, offY + k * (xm * sin + ym * cos));
  };
  return { k, theta, offX, offY, zc, deckX0, deckX1, halfW, heightAt };
}

// Area around the Dragon Bridge (Cầu Rồng), Da Nang, at 2 a.m. during a power cut.
// Stylized, not to scale: west bank (Bạch Đằng) and east bank (Trần Hưng Đạo / An Hải)
// city blocks with alleys, the Han river between them, the bridge across the middle.
export function generateLevel(seed) {
  const rng = mulberry32(seed);
  const { W, H, riverX0, riverX1, bridgeZ0, bridgeZ1 } = MAP;
  const L = new Level(W, H, seed);
  const K = L.kind;
  const set = (x, z, k) => (K[z * W + x] = k);
  const get = (x, z) => K[z * W + x];

  const westCity = [1, riverX0 - 3]; // x range of west city blocks
  const eastCity = [riverX1 + 3, W - 2];
  K.fill(BUILDING);
  for (let z = 0; z < H; z++) {
    for (let x = riverX0; x <= riverX1; x++) set(x, z, WATER);
    if (z === 0 || z === H - 1) continue;
    set(riverX0 - 1, z, PROMENADE); // riverside walk, west
    set(riverX0 - 2, z, STREET); // Bạch Đằng
    set(riverX1 + 1, z, PROMENADE); // riverside walk, east
    set(riverX1 + 2, z, STREET); // Trần Hưng Đạo
  }
  // Bridge and its avenue across both banks.
  for (let z = bridgeZ0; z <= bridgeZ1; z++)
    for (let x = 1; x < W - 1; x++) set(x, z, x >= riverX0 && x <= riverX1 ? BRIDGE : STREET);

  // Cross streets at slightly random rows/columns.
  const rowA = 3 + rng.int(3);
  const rowB = H - 4 - rng.int(3);
  const colW = 4 + rng.int(3);
  const colE = W - 5 - rng.int(3);
  for (const [x0, x1] of [westCity, eastCity])
    for (let x = x0; x <= x1; x++) {
      set(x, rowA, STREET);
      set(x, rowB, STREET);
    }
  for (let z = 1; z < H - 1; z++) {
    set(colW, z, STREET);
    set(colE, z, STREET);
  }

  // Alleys (hẻm): random walks carved into blocks from their edges, avoiding 2×2 open
  // squares so they stay narrow and maze-like.
  const isOpen = (x, z) => x >= 0 && z >= 0 && x < W && z < H && OPEN_KINDS.has(get(x, z));
  const wouldSquare = (x, z) => {
    for (const [dx, dz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
      let n = 0;
      for (const [ax, az] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const px = x + dx + ax;
        const pz = z + dz + az;
        if ((px === x && pz === z) || isOpen(px, pz)) n++;
      }
      if (n === 4) return true;
    }
    return false;
  };
  const inCity = (x, z) => z >= 1 && z <= H - 2 && ((x >= westCity[0] && x <= westCity[1]) || (x >= eastCity[0] && x <= eastCity[1]));
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let attempt = 0; attempt < 700; attempt++) {
    // Start from a building cell that touches an open cell.
    const x = 1 + rng.int(W - 2);
    const z = 1 + rng.int(H - 2);
    if (!inCity(x, z) || get(x, z) !== BUILDING) continue;
    const touch = dirs.filter(([dx, dz]) => isOpen(x + dx, z + dz));
    if (!touch.length) continue;
    let [dx, dz] = rng.pick(touch).map((v) => -v);
    let cx = x;
    let cz = z;
    const len = 2 + rng.int(7);
    for (let s = 0; s < len; s++) {
      if (!inCity(cx, cz) || get(cx, cz) !== BUILDING || wouldSquare(cx, cz)) break;
      set(cx, cz, ALLEY);
      if (rng() < 0.3) [dx, dz] = rng() < 0.5 ? [dz, dx] : [-dz, -dx];
      cx += dx;
      cz += dz;
    }
  }

  // Cầu Tình Yêu: a short pier off the east promenade, south of the bridge.
  const pierZ = bridgeZ1 + 4 + rng.int(3);
  for (let x = riverX1 - 2; x <= riverX1; x++) set(x, pierZ, PIER);
  L.pier = { z: pierZ, x0: riverX1 - 2, x1: riverX1 };

  // Landmarks
  const [ecx] = L.center(L.cell(riverX1 + 1, 0));
  L.statue = { x: ecx - 1.0, z: (bridgeZ0 - 2) * CELL + CELL / 2 }; // Cá Chép Hóa Rồng, north of the bridge head
  L.bridge = { x0: riverX0 * CELL, x1: (riverX1 + 1) * CELL, z0: bridgeZ0 * CELL, z1: (bridgeZ1 + 1) * CELL };
  L.frame = bridgeFrame();
  // Exit: the dragon's head at the east end of the bridge.
  L.exit = { x: (riverX1 + 1) * CELL + 2, z: bridgeZ1 * CELL, nx: -1, nz: 0, cell: L.cell(riverX1 + 1, bridgeZ1) };

  // Spawn: a west-bank alley or street as far from the bridge head as possible.
  const exitDist = L.bfs(L.exit.cell);
  const spawnCands = [];
  for (let c = 0; c < W * H; c++) {
    const x = c % W;
    if (x <= westCity[1] && L.isOpen(c) && exitDist[c] < 1e8) spawnCands.push(c);
  }
  spawnCands.sort((a, b) => exitDist[b] - exitDist[a]);
  L.spawnCell = spawnCands[rng.int(Math.min(8, spawnCands.length))];
  const dist = L.bfs(L.spawnCell);

  // Altars (am thờ, bàn thờ Thần Tài, miếu): three per bank, spread out, against something solid.
  const used = new Set([L.spawnCell, L.exit.cell]);
  const pickSpread = (cands, n, anchors) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      let best = -1;
      let bestS = -1;
      for (const c of cands) {
        if (used.has(c)) continue;
        let m = Infinity;
        for (const a of [...anchors, ...out]) m = Math.min(m, L.cellDist(c, a));
        const s = m * (0.75 + 0.5 * rng());
        if (s > bestS) {
          bestS = s;
          best = c;
        }
      }
      if (best < 0) break;
      used.add(best);
      out.push(best);
    }
    return out;
  };
  const altarCand = (side) => {
    const out = [];
    for (let c = 0; c < W * H; c++) {
      const x = c % W;
      const onSide = side === 'w' ? x < riverX0 : x > riverX1 || get(x, (c / W) | 0) === PIER;
      if (!onSide || !L.isOpen(c) || get(x, (c / W) | 0) === BRIDGE || dist[c] > 1e8 || dist[c] < 4) continue;
      if (L.solidSides(c).length) out.push(c);
    }
    return out;
  };
  const altarCells = [...pickSpread(altarCand('w'), 3, [L.spawnCell]), ...pickSpread(altarCand('e'), 3, [L.exit.cell])];
  altarCells.slice(0, FUSE_COUNT).forEach((c, id) => {
    const [nx, nz] = rng.pick(L.solidSides(c));
    const [cx, cz] = L.center(c);
    const off = CELL / 2 - 0.45;
    const along = rng.range(-0.9, 0.9);
    const x = cx - nx * off + (nz !== 0 ? along : 0);
    const z = cz - nz * off + (nx !== 0 ? along : 0);
    const style = get(c % W, (c / W) | 0) === ALLEY ? 'shrine' : rng() < 0.5 ? 'shrine' : 'altar';
    L.fuses.push({ id, cell: c, x, z, nx, nz, style });
  });

  // Hiding spots: wardrobes against buildings, food tables along walls and the river rail.
  const order = rng.shuffle([...Array(W * H).keys()]);
  let lockers = 0;
  let desks = 0;
  for (const c of order) {
    if (used.has(c) || !L.isOpen(c) || get(c % W, (c / W) | 0) === BRIDGE || L.cellDist(c, L.spawnCell) < 2) continue;
    const sides = L.solidSides(c);
    if (!sides.length) continue;
    const k = get(c % W, (c / W) | 0);
    const r = rng();
    let type = null;
    if (k !== PROMENADE && k !== PIER && r < 0.22 && lockers < 26) type = 'locker';
    else if (r < 0.34 && desks < 18) type = 'desk';
    if (!type) continue;
    const buildingSides = sides.filter(([nx, nz]) => get((c % W) - nx, ((c / W) | 0) - nz) === BUILDING);
    const pool = type === 'locker' ? buildingSides : sides;
    if (!pool.length) continue;
    const [nx, nz] = rng.pick(pool);
    const P = type === 'locker' ? LOCKER : DESK;
    const [cx, cz] = L.center(c);
    const along = rng.range(-(CELL / 2 - P.w / 2 - 0.3), CELL / 2 - P.w / 2 - 0.3);
    const off = CELL / 2 - P.d / 2 - 0.05;
    const x = cx - nx * off + (nz !== 0 ? along : 0);
    const z = cz - nz * off + (nx !== 0 ? along : 0);
    const out = P.d / 2 + 0.6;
    L.hides.push({ id: L.hides.length, type, cell: c, x, z, nx, nz, exitX: x + nx * out, exitZ: z + nz * out });
    used.add(c);
    if (type === 'locker') lockers++;
    else desks++;
  }

  // Street furniture. Everything sits near cell edges so the centre lines stay walkable.
  const P = L.props;
  for (let c = 0; c < W * H; c++) {
    const x = c % W;
    const z = (c / W) | 0;
    const k = get(x, z);
    const [cx, cz] = L.center(c);
    if (k === PROMENADE) {
      const riverSide = x === riverX0 - 1 ? 1 : -1; // +x toward the river on the west bank
      if (z % 2 === 0) P.push({ type: 'tree', x: cx - riverSide * 1.5, z: cz, r: 0.28 });
      const statueCell = x === riverX1 + 1 && Math.abs(cz - L.statue.z) < 3;
      if (z % 2 === 1 && !statueCell) P.push({ type: 'lamp', x: cx + riverSide * 1.65, z: cz, rot: riverSide > 0 ? Math.PI / 2 : -Math.PI / 2, r: 0.12 });
      if (z % 3 === 2 && z % 2 === 0 && !used.has(c) && !statueCell) P.push({ type: 'bench', x: cx + riverSide * 1.25, z: cz + 0.8, rot: riverSide > 0 ? Math.PI / 2 : -Math.PI / 2, r: 0.4 });
    } else if (k === STREET || k === ALLEY) {
      const bSides = L.solidSides(c).filter(([nx, nz]) => get(x - nx, z - nz) === BUILDING);
      if (!bSides.length) continue;
      const [nx, nz] = bSides[(x * 7 + z * 13) % bSides.length];
      const edge = CELL / 2 - 0.35;
      if (k === STREET && (x + z) % 2 === 0) P.push({ type: 'lamp', x: cx - nx * edge, z: cz - nz * edge, rot: Math.atan2(nx, nz), r: 0.12 });
      else if ((x * 3 + z) % 3 === 0) P.push({ type: 'pole', x: cx - nx * edge + (nz !== 0 ? 1.4 : 0), z: cz - nz * edge + (nx !== 0 ? 1.4 : 0), r: 0.14 });
      if (!used.has(c) && rng() < 0.35) {
        // A row of parked motorbikes along the shopfront.
        const n = 1 + rng.int(3);
        for (let i = 0; i < n; i++) {
          const along = -1.1 + i * 0.85 + rng.range(-0.1, 0.1);
          P.push({
            type: 'bike',
            x: cx - nx * (CELL / 2 - 0.55) + (nz !== 0 ? along : 0),
            z: cz - nz * (CELL / 2 - 0.55) + (nx !== 0 ? along : 0),
            rot: Math.atan2(nx, nz) + Math.PI / 2 + rng.range(-0.25, 0.25),
            color: rng.int(5),
            r: 0.36,
          });
        }
      }
    }
  }
  P.push({ type: 'statue', x: L.statue.x, z: L.statue.z, r: 0.75 });
  // The dragon rides the bridge's central median: walk on either side of it.
  {
    const f = bridgeFrame();
    P.push({ type: 'median', x: (f.deckX0 + f.deckX1) / 2, z: f.zc, w: f.deckX1 - f.deckX0 - 6, d: 1.6 });
  }

  // Lights: most of the district is in a blackout.
  for (let c = 0; c < W * H; c++) {
    const k = K[c];
    let s = LIGHT_OFF;
    if (k === BRIDGE || k === PIER) s = LIGHT_ON;
    else if (k === STREET || k === PROMENADE) s = rng() < 0.38 ? LIGHT_ON : rng() < 0.3 ? LIGHT_FLICKER : LIGHT_OFF;
    else if (k === ALLEY) s = rng() < 0.22 ? LIGHT_ON : rng() < 0.15 ? LIGHT_FLICKER : LIGHT_OFF;
    if (L.isOpen(c) && L.cellDist(c, L.spawnCell) <= 1.5) s = LIGHT_ON;
    L.light[c] = s;
  }

  L.buildColliders();
  return L;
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
    this.exit = null;
    this.spawnCell = 0;
    this.colliders = [];
    this.cellColliders = [];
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
  // Ground height: zero everywhere except on the bridge deck.
  heightAt(x, z) {
    return this.frame ? this.frame.heightAt(x, z) : 0;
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
    return out;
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
          if (this.kind[z * W + x] !== kind) {
            x++;
            continue;
          }
          const x0 = x;
          while (x < W && this.kind[z * W + x] === kind) x++;
          cols.push({ minx: x0 * CELL, minz: z * CELL, maxx: x * CELL, maxz: (z + 1) * CELL, kind: kind === BUILDING ? 'building' : 'water' });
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
      const hw = p.w ? p.w / 2 : p.r ?? 0.2;
      const hd = p.d ? p.d / 2 : p.r ?? 0.2;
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
      if (!moved) break;
    }
    pos.x = Math.max(0.3, Math.min(this.size.x - 0.3, pos.x));
    pos.z = Math.max(0.3, Math.min(this.size.z - 0.3, pos.z));
  }

  // Horizontal line of sight. Only buildings and wardrobes block it; you can see across the river.
  los(ax, az, bx, bz) {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const n = Math.ceil(len / 0.3);
    for (let i = 1; i < n; i++) {
      const x = ax + (dx * i) / n;
      const z = az + (dz * i) / n;
      if (x < 0 || z < 0 || x > this.size.x || z > this.size.z) return false;
      const c = this.cellAt(x, z);
      if (this.kind[c] === BUILDING) return false;
      for (const k of this.cellColliders[c]) {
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
      const c = rng.int(this.W * this.H);
      const kind = this.kind[c];
      if (kind === BRIDGE || kind === PIER || this.cellDist(c, this.spawnCell) < 2) continue;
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
