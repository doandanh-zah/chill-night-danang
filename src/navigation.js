import { getLang as nightLang } from './i18n.js';
import { CELL } from './config.js';
import { CITY, roadDistance, DRAGON_AXIS } from './geography.js';
import { t, getLang } from './i18n.js';

// One flood-fill per objective change; direction follows streets around obstacles.
export function objectiveField(L, targets) {
  const size = L.W * L.H,
    dist = new Int32Array(size).fill(-1),
    next = new Int32Array(size).fill(-1),
    owner = new Int16Array(size).fill(-1),
    queue = [];
  targets.forEach((target, i) => {
    dist[target.cell] = 0;
    owner[target.cell] = i;
    queue.push(target.cell);
  });
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i];
    for (const n of L.neighbours(c))
      if (dist[n] === -1) {
        dist[n] = dist[c] + 1;
        next[n] = c;
        owner[n] = owner[c];
        queue.push(n);
      }
  }
  return { dist, next, owner, targets };
}
export function routeFrom(field, cell) {
  const path = [cell];
  while (field.next[cell] >= 0 && path.length < 2000) {
    cell = field.next[cell];
    path.push(cell);
  }
  return path;
}
export function nearbyStreet(x, z) {
  let name = '',
    distance = Infinity;
  for (const road of CITY.roads) {
    if (!road.name || road.bridge) continue;
    if (!road.points.some((p) => Math.abs(p[0] - x) < 80 && Math.abs(p[1] - z) < 80)) continue;
    const d = roadDistance(x, z, road.points).d;
    if (d < distance) {
      distance = d;
      name = road.name.replace(/^Đường /, '');
    }
  }
  return name;
}
export class NavigationHud {
  constructor(L) {
    this.L = L;
    this.signature = '';
    this.open = false;
    this.nextUpdate = 0;
    this.canvas = document.querySelector('#route-map');
    this.ctx = this.canvas.getContext('2d');
    this.base = document.createElement('canvas');
    this.base.width = this.canvas.width = 480;
    this.base.height = this.canvas.height = 360;
    const c = this.base.getContext('2d'),
      sx = 480 / L.size.x,
      sz = 360 / L.size.z;
    const draw = (points, color, fill) => {
      c.beginPath();
      points.forEach(([x, z], i) => (i ? c.lineTo(x * sx, z * sz) : c.moveTo(x * sx, z * sz)));
      c.strokeStyle = c.fillStyle = color;
      if (fill) c.fill();
      else c.stroke();
    };
    c.fillStyle = '#101923';
    c.fillRect(0, 0, 480, 360);
    for (const w of CITY.waters) {
      draw(w.points, '#183e51', true);
      for (const hole of w.holes || []) draw(hole, '#101923', true);
    }
    for (const b of CITY.buildings) draw(b.points, '#24303a', true);
    c.lineWidth = 1;
    for (const r of CITY.roads) {
      if (r.bridge && !/Rồng/.test(r.name)) continue;
      draw(r.points, '#53616a', false);
    }
  }
  update(g) {
    if (g.time < this.nextUpdate) return;
    this.nextUpdate = g.time + 0.15;
    const q = g.quest;
    // Only objectives the group already knows about (quest.targets()).
    const targets = q.targets(g.myId);
    const signature = getLang() + ':' + targets.map((p) => `${p.key}@${p.cell}`).join(',');
    if (this.signature !== signature || !this.field) {
      this.signature = signature;
      this.field = targets.length ? objectiveField(this.L, targets) : null;
      this.labels = new Map(targets.map((p) => [p, ({vi:{view:'Chỗ ngắm cầu',stall:'Quán cô Ba',clue:'Cô hồn',river:'Mép sông',item:'Hoa đăng'},en:{view:'Bridge viewpoint',stall:'Cô Ba’s stall',clue:'Wandering soul',river:'River edge',item:'Lantern'}}[nightLang()]||{} )[p.key.split(':')[0]]||t(`nav_${p.key.split(':')[0]}`)]));
      this.streets = new Map(targets.map((p) => [p, nearbyStreet(p.x, p.z)]));
    }
    const cell = this.L.openCellAt(g.me.x, g.me.z),
      index = this.field ? this.field.owner[cell] : -1,
      target = index >= 0 ? this.field.targets[index] : null;
    const guide = document.querySelector('#nav-guide');
    const visible = g.local.alive && !g.local.escaped && !g.jumpscare;
    guide.classList.toggle('hidden', !visible || !target);
    document.querySelector('#route-panel').classList.toggle('hidden', !visible || !this.open);
    document.querySelector('#btn-map').textContent = t('navMap');
    document.querySelector('#btn-map').setAttribute('aria-expanded', String(this.open));
    if (!visible || !target) return;
    const path = routeFrom(this.field, cell),
      next = path[1] === undefined ? [target.x, target.z] : this.L.center(path[1]);
    const angle = Math.atan2(next[0] - g.me.x, -(next[1] - g.me.z)) + g.me.yaw;
    document.querySelector('#nav-arrow').style.transform = `rotate(${angle}rad)`;
    const distance = Math.round(this.field.dist[cell] * CELL),
      bank = target.x < DRAGON_AXIS.cx ? t('navWest') : t('navEast');
    document.querySelector('#nav-target').textContent = this.labels.get(target);
    document.querySelector('#nav-detail').textContent =
      `${bank} · ${this.streets.get(target) || t('navRiverside')} · ${distance} m`;
    const revealed = g.mapUntil > g.elapsed;
    document.querySelector('#nav-status').textContent = revealed
      ? t('mapActive', { s: Math.ceil(g.mapUntil - g.elapsed) })
      : t('navHint');
    if (!this.open) return;
    const c = this.ctx,
      sx = 480 / this.L.size.x,
      sz = 360 / this.L.size.z;
    c.drawImage(this.base, 0, 0);
    c.lineWidth = 3;
    c.strokeStyle = '#f3d282';
    c.beginPath();
    path.forEach((p, i) => {
      const [x, z] = this.L.center(p);
      if (i) c.lineTo(x * sx, z * sz);
      else c.moveTo(x * sx, z * sz);
    });
    c.stroke();
    const mark = (x, z, color, text) => {
      c.beginPath();
      c.arc(x * sx, z * sz, 6, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
      if (text) {
        c.fillStyle = '#fff7d6';
        c.font = 'bold 18px Arial';
        c.fillText(text, x * sx + 9, z * sz + 6);
      }
    };
    // A paper tourist map shows nearby places to hide, never story secrets.
    if (revealed)
      for (const h of g.level.hides)
        if (Math.hypot(h.x - g.me.x, h.z - g.me.z) < 150 && !g.occupied.has(h.id)) {
          c.fillStyle = '#7fb3c4';
          c.fillRect(h.x * sx - 2, h.z * sz - 2, 4, 4);
        }
    for (const b of q.bikes) if (b.rider === null) {
      c.fillStyle = b.locked ? '#4d8f86' : '#8fe0d2';
      c.fillRect(b.x * sx - 3, b.z * sz - 3, 6, 6);
    }
    for (const p of targets) mark(p.x, p.z, p === target ? '#f4c45e' : '#b99a52', '');
    c.save();
    c.translate(g.me.x * sx, g.me.z * sz);
    c.rotate(-g.me.yaw);
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(0, -9);
    c.lineTo(6, 7);
    c.lineTo(-6, 7);
    c.closePath();
    c.fill();
    c.restore();
    c.fillStyle = '#d1e1e5';
    c.font = '18px Arial';
    c.fillText('N ↑', 12, 24);
  }
}
