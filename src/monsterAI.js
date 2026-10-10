import { MONSTER, GRACE_SECONDS, DIRECTOR, difficultyFactor } from './config.js';
import { LIGHT_OFF } from './level.js';

const wrapAngle = (a) => a - Math.PI * 2 * Math.floor((a + Math.PI) / (Math.PI * 2));

// Host-only simulation of the entity. Pure logic: reads player snapshots and noise
// events, writes its own position/state and emits events for the host to broadcast.
export class MonsterAI {
  constructor(level, rng) {
    this.L = level;
    this.rng = rng;
    this.x = 0;
    this.z = 0;
    this.yaw = 0;
    this.state = 'dormant';
    this.anim = 'idle';
    this.speed = 0;
    this.time = 0;
    this.path = null;
    this.pathI = 0;
    this.goal = null; // {x,z}
    this.stateT = 0;
    this.targetId = null;
    this.lastSeen = null;
    this.lastSeenT = -99;
    this.seenAt = {}; // playerId -> time last seen
    this.searchCenter = null;
    this.grabSpot = null;
    this.noise = null;
    this.repathT = 0;
    this.visionT = 0;
    this.events = [];
    this.avoid = null;
    this.stuckT = 0;
    this.lastPos = { x: 0, z: 0 };
    this.huntT = 0;
    // Director state: time since last contact, warp counter for client snapping,
    // and the last positions seen so she can re-form ahead of a moving survivor.
    this.contactT = 0;
    this.warps = 0;
    this.seenPos = new Map();
  }

  emit(e) {
    this.events.push(e);
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  get active() {
    return this.state !== 'dormant';
  }

  wake(players) {
    const L = this.L;
    // Keep the original encounter distance on the much larger geographic map.
    // A spawn kilometres away would remove the threat for most of the round.
    let best = 0;
    let bestD = -1;
    for (const c of L.walkable) {
      let m = Infinity;
      for (const p of players) m = Math.min(m, L.cellDist(c, L.openCellAt(p.x, p.z)));
      if (m > 45) continue; // 180 m, instead of the outer edge of a 1.6 km district.
      if (L.neighbours(c).length && m > bestD) {
        bestD = m;
        best = c;
      }
    }
    [this.x, this.z] = L.center(best);
    this.setState('wander');
    this.emit({ type: 'wake' });
  }

  setState(s) {
    if (this.state === s) return;
    this.state = s;
    this.stateT = 0;
    this.path = null;
    this.goal = null;
  }

  ctxSpeed(ctx) {
    const f = ctx.fuses;
    const scale = this.speedScale(ctx);
    switch (this.state) {
      case 'chase':
        return (ctx.power ? MONSTER.huntChase : MONSTER.chase + MONSTER.chasePerFuse * f) * scale;
      case 'grab':
        return MONSTER.chase * scale;
      case 'investigate':
        return (ctx.power ? MONSTER.huntInvestigate : MONSTER.investigate + 0.08 * f) * scale;
      case 'search':
        return (MONSTER.search + 0.05 * f) * scale;
      case 'wander':
      case 'retreat':
        return (ctx.power ? MONSTER.huntInvestigate * 0.8 : MONSTER.wander + 0.06 * f) * scale;
      default:
        return 0;
    }
  }

  speedScale(ctx) {
    return 1 + (difficultyFactor(ctx.playerCount) - 1) * MONSTER.partySpeedScale;
  }

  encounterGap(ctx) {
    const base = ctx.power ? DIRECTOR.huntGap : DIRECTOR.gap[Math.max(0, Math.min(6, ctx.fuses | 0))];
    return Math.max(ctx.power ? 18 : 30, base / difficultyFactor(ctx.playerCount));
  }

  retreat(ctx, from = this.lastSeen || { x: this.x, z: this.z }) {
    const seconds = ctx.power ? DIRECTOR.huntRecoverySeconds : DIRECTOR.recoverySeconds;
    const minimum = ctx.power ? DIRECTOR.huntMinRecoverySeconds : DIRECTOR.minRecoverySeconds;
    this.recoveryUntil = this.time + Math.max(minimum, seconds / difficultyFactor(ctx.playerCount));
    this.targetId = null;
    this.lastSeen = null;
    this.grabSpot = null;
    this.contactT = 0;
    this.avoid = { ...from };
    this.setState('retreat');
    this.goal = this.pickFarGoal(from);
  }

  // Noise heard from (x,z) with radius r. spotId set when it came from inside a hiding spot.
  hear(x, z, r, ctx, spotId = null) {
    if (!this.active || ['feed', 'retreat', 'alert'].includes(this.state)) return;
    const d = Math.hypot(x - this.x, z - this.z);
    const reach = r * (1 + MONSTER.hearingPerFuse * ctx.fuses) * difficultyFactor(ctx.playerCount);
    if (d > reach) return;
    if (spotId !== null && spotId !== undefined) {
      if (this.state !== 'grab') {
        this.grabSpot = spotId;
        this.setState('grab');
        this.emit({ type: 'sfx', name: 'growl', rate: 0.7 });
      }
      return;
    }
    if (this.state === 'chase' || this.state === 'grab') return;
    // Louder (relative) noises override the current investigation.
    const strength = 1 - d / reach;
    if (this.state === 'investigate' && this.noise && strength < this.noise.s * 0.7) return;
    this.noise = { x, z, s: strength };
    const wasCalm = this.state === 'wander';
    this.setState('investigate');
    this.goal = { x, z };
    if (wasCalm && this.rng() < 0.5) this.emit({ type: 'sfx', name: 'growl', rate: 0.8 });
  }

  // players: [{id, x, z, alive, escaped, hidden (spotId|null), crouch, flash, riding}]
  // ctx.fuses is the story threat level 0..6 (quest.js THREAT); ctx.power = final hunt.
  update(dt, players, ctx) {
    this.time += dt;
    this.stateT += dt;
    if (this.state === 'dormant') {
      if (ctx.elapsed >= GRACE_SECONDS) this.wake(players.filter((p) => p.alive && !p.escaped));
      return;
    }
    const L = this.L;
    const live = players.filter((p) => p.alive && !p.escaped);

    // --- perception (~8 Hz) ---
    this.visionT -= dt;
    if (this.visionT <= 0 && this.state !== 'retreat') {
      this.visionT = 0.12;
      let seen = null;
      let seenD = Infinity;
      for (const p of live) {
        if (p.hidden !== null) continue;
        const d = Math.hypot(p.x - this.x, p.z - this.z);
        let range = (MONSTER.vision + (p.flash ? MONSTER.visionFlashBonus : 0)) * difficultyFactor(ctx.playerCount);
        if (p.crouch) range *= 0.65;
        if (!p.flash && L.light[L.openCellAt(p.x, p.z)] === LIGHT_OFF) range *= 0.5;
        if (d > range) continue;
        const ang = Math.atan2(p.x - this.x, p.z - this.z);
        let diff = Math.abs(wrapAngle(ang - this.yaw));
        if (d > 2.2 && diff > MONSTER.fov / 2) continue;
        if (!L.los(this.x, this.z, p.x, p.z)) continue;
        this.seenAt[p.id] = this.time;
        if (d < seenD) {
          seenD = d;
          seen = p;
        }
      }
      if (seen && this.state !== 'feed' && this.state !== 'grab') {
        if (this.state !== 'chase' && this.state !== 'alert') {
          this.emit({ type: 'sfx', name: 'roar', rate: 0.75 });
          this.emit({ type: 'spotted', id: seen.id });
          this.setState('alert');
        }
        this.targetId = seen.id;
        this.lastSeen = { x: seen.x, z: seen.z };
        this.lastSeenT = this.time;
      }
    }

    this.direct(dt, live, ctx);
    let speed = this.ctxSpeed(ctx);
    // A cyclist is not out of reach: she glides faster after riders (bike.js tuning).
    if (this.state === 'chase' && players.find((p) => p.id === this.targetId)?.riding) speed = Math.max(speed, MONSTER.chaseBike * this.speedScale(ctx));
    switch (this.state) {
      case 'retreat': {
        if (this.time >= this.recoveryUntil) this.setState('wander');
        else if (!this.goal || this.arrived()) this.goal = this.pickFarGoal(this.avoid);
        break;
      }
      case 'alert': {
        const target = live.find(p => p.id === this.targetId);
        if (!target || target.hidden !== null || this.time - this.lastSeenT >= MONSTER.trackSeconds) this.retreat(ctx);
        else if (this.stateT >= MONSTER.alertSeconds) this.setState('chase');
        break;
      }
      case 'wander': {
        if (!this.goal || this.arrived()) this.goal = this.pickWanderGoal(live);
        if (ctx.power) {
          this.huntT -= dt;
          if (this.huntT <= 0 && live.length) {
            this.huntT = 4;
            const t = this.nearest(live);
            if (t) {
              this.setState('investigate');
              this.goal = { x: t.x + this.rng.range(-4, 4), z: t.z + this.rng.range(-4, 4) };
            }
          }
        }
        break;
      }
      case 'investigate': {
        if (this.arrived()) {
          this.searchCenter = { ...(this.goal || { x: this.x, z: this.z }) };
          this.setState('search');
          this.searchDuration = 5 + this.rng() * 3;
        }
        break;
      }
      case 'chase': {
        if (this.stateT >= (ctx.power ? MONSTER.huntChaseSeconds : MONSTER.chaseSeconds)) {
          this.retreat(ctx);
          break;
        }
        const tp = players.find((p) => p.id === this.targetId);
        if (!tp || !tp.alive || tp.escaped) {
          this.retreat(ctx);
          break;
        }
        const since = this.time - this.lastSeenT;
        if (tp.hidden !== null) {
          // Saw them slip into a hiding spot?
          if (this.time - (this.seenAt[tp.id] ?? -99) < 0.9) {
            this.grabSpot = tp.hidden;
            this.setState('grab');
          } else this.retreat(ctx);
          break;
        }
        if (since < MONSTER.trackSeconds) {
          // Short-term tracking: still knows roughly where they are.
          this.lastSeen = { x: tp.x, z: tp.z };
          this.goal = { x: tp.x, z: tp.z };
        } else {
          this.retreat(ctx);
          break;
        }
        const d = Math.hypot(tp.x - this.x, tp.z - this.z);
        if (d < MONSTER.killRange && L.los(this.x, this.z, tp.x, tp.z)) {
          this.kill(tp.id, null);
        }
        break;
      }
      case 'search': {
        const dur = this.searchDuration ?? MONSTER.searchSeconds + ctx.fuses;
        if (this.stateT > dur) {
          // Give up and go somewhere else entirely.
          this.avoid = this.searchCenter;
          this.setState('wander');
          this.goal = this.pickFarGoal(this.searchCenter);
          this.emit({ type: 'sfx', name: 'growl', rate: 0.6 });
          break;
        }
        if (!this.goal || this.arrived()) {
          if (this.pauseT === undefined || this.pauseT <= 0) this.pauseT = this.rng() < 0.4 ? 0.8 + this.rng() * 1.4 : 0;
          this.pauseT -= dt;
          if (this.pauseT <= 0) {
            const c = this.randomCellNear(L.cellAt(this.searchCenter.x, this.searchCenter.z), 2);
            const [x, z] = L.center(c);
            this.goal = { x: x + this.rng.range(-1, 1), z: z + this.rng.range(-1, 1) };
          }
        }
        break;
      }
      case 'grab': {
        const s = L.hides[this.grabSpot];
        if (!s || this.stateT >= MONSTER.chaseSeconds) {
          this.retreat(ctx);
          break;
        }
        this.goal = { x: s.exitX, z: s.exitZ };
        if (this.stateT >= MONSTER.alertSeconds && this.arrivedAt(this.goal, 0.7)) {
          const victim = players.find((p) => p.hidden === this.grabSpot && p.alive);
          this.emit({ type: 'open', spot: this.grabSpot });
          if (victim) this.kill(victim.id, this.grabSpot);
          else {
            this.retreat(ctx);
          }
        }
        break;
      }
      case 'feed': {
        if (this.stateT > 3.5) {
          this.retreat(ctx);
        }
        break;
      }
    }

    this.move(dt, this.state === 'feed' ? 0 : speed);
  }

  // A ghost is not bound to walking between encounters. When nobody has been
  // near her for a while she re-forms out of everyone's sight 28–50 m from a
  // survivor, preferably ahead of where they are heading, and comes looking.
  direct(dt, live, ctx) {
    // Heading over ~0.6 s windows; remote positions only change at the net rate.
    for (const p of live) {
      const last = this.seenPos.get(p.id);
      if (!last) this.seenPos.set(p.id, { x: p.x, z: p.z, t: this.time, vx: 0, vz: 0 });
      else if (this.time - last.t > 0.6) {
        const k = 1 / (this.time - last.t);
        this.seenPos.set(p.id, { x: p.x, z: p.z, t: this.time, vx: (p.x - last.x) * k, vz: (p.z - last.z) * k });
      }
    }
    if (!live.length || ['alert', 'chase', 'grab', 'feed', 'retreat'].includes(this.state)) {
      this.contactT = 0;
      return;
    }
    const near = live.some((p) => Math.hypot(p.x - this.x, p.z - this.z) < DIRECTOR.contactRange);
    this.contactT = near ? 0 : this.contactT + dt;
    const gap = this.encounterGap(ctx);
    if (this.contactT < gap) return;
    this.contactT = 0;
    const visible = live.filter((p) => p.hidden === null);
    const target = this.rng.pick(visible.length ? visible : live);
    const seen = this.seenPos.get(target.id);
    const v = { x: seen?.vx ?? 0, z: seen?.vz ?? 0 };
    const speed = Math.hypot(v.x, v.z);
    const L = this.L;
    let best = null,
      bestScore = -Infinity;
    for (let i = 0; i < 40; i++) {
      const a = this.rng() * Math.PI * 2,
        d = DIRECTOR.near + this.rng() * (DIRECTOR.far - DIRECTOR.near);
      const x = target.x + Math.sin(a) * d,
        z = target.z + Math.cos(a) * d,
        c = L.cellAt(x, z);
      if (!L.isOpen(c) || !L.neighbours(c).length) continue;
      if (live.some((p) => Math.hypot(p.x - x, p.z - z) < DIRECTOR.near - 2)) continue;
      const [cx, cz] = L.center(c);
      const ahead = speed > 0.5 ? ((cx - target.x) * v.x + (cz - target.z) * v.z) / (d * speed) : 0;
      // Out of everyone's sight is best, ahead of a moving survivor better still.
      // In open plazas without cover: behind their direction of travel, in the dark.
      const seen = live.some((p) => L.los(p.x, p.z, cx, cz));
      const dark = L.light[c] === LIGHT_OFF;
      const score = seen ? (ahead < -0.5 ? -1 : -2) + (dark ? 0.6 : 0) + this.rng() * 0.3 : 2 + ahead + this.rng() * 0.3;
      if (score > bestScore) {
        bestScore = score;
        best = { x: cx, z: cz };
      }
    }
    if (!best) {
      // Try again soon rather than waiting a whole gap.
      this.contactT = gap - 3;
      return;
    }
    this.x = best.x;
    this.z = best.z;
    this.yaw = Math.atan2(target.x - best.x, target.z - best.z);
    this.warps++;
    this.setState('investigate');
    this.goal = { x: target.x + this.rng.range(-3, 3), z: target.z + this.rng.range(-3, 3) };
    this.noise = { x: this.goal.x, z: this.goal.z, s: 1 };
    this.emit({ type: 'sfx', name: 'growl', rate: 0.7 });
  }

  kill(id, spot) {
    this.emit({ type: 'kill', id, spot });
    this.targetId = null;
    this.setState('feed');
  }

  toSearch(at) {
    this.searchCenter = { ...at };
    this.setState('search');
    this.searchDuration = undefined;
    this.goal = { ...at };
  }

  nearest(list) {
    let best = null;
    let bd = Infinity;
    for (const p of list) {
      const d = Math.hypot(p.x - this.x, p.z - this.z);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  arrived() {
    return !this.goal || this.arrivedAt(this.goal, 0.6);
  }

  arrivedAt(g, r) {
    return g && Math.hypot(g.x - this.x, g.z - this.z) < r;
  }

  randomCellNear(c, radius) {
    const L = this.L;
    const x0 = c % L.W;
    const y0 = (c / L.W) | 0;
    for (let i = 0; i < 12; i++) {
      const x = Math.min(L.W - 1, Math.max(0, x0 + this.rng.int(radius * 2 + 1) - radius));
      const y = Math.min(L.H - 1, Math.max(0, y0 + this.rng.int(radius * 2 + 1) - radius));
      const n = y * L.W + x;
      if (L.isOpen(n) && L.neighbours(n).length) return n;
    }
    return c;
  }

  pickWanderGoal(live) {
    const L = this.L;
    let c;
    if (live.length && this.rng() < 0.45) {
      // Drift toward survivors without homing in exactly.
      const p = this.rng.pick(live);
      const pc = L.openCellAt(p.x, p.z);
      for (let i = 0; i < 10; i++) {
        c = this.randomCellNear(pc, 5);
        if (L.cellDist(c, pc) >= 2.5) break;
      }
    } else {
      c = this.randomCellNear(L.openCellAt(this.x, this.z), 30);
      if (this.avoid) {
        const ac = L.cellAt(this.avoid.x, this.avoid.z);
        for (let i = 0; i < 8 && L.cellDist(c, ac) < 6; i++) c = this.randomCellNear(L.openCellAt(this.x, this.z), 30);
      }
    }
    const [x, z] = L.center(c);
    return { x, z };
  }

  pickFarGoal(from) {
    const L = this.L;
    const fc = L.cellAt(from.x, from.z);
    let best = fc;
    for (let i = 0; i < 20; i++) {
      const c = this.randomCellNear(fc, 14);
      const d = L.cellDist(c, fc);
      if (d >= 6 && d <= 14) {
        best = c;
        break;
      }
      if (d > L.cellDist(best, fc)) best = c;
    }
    const [x, z] = L.center(best);
    return { x, z };
  }

  // Path-follow toward this.goal with wall sliding.
  move(dt, speed) {
    const L = this.L;
    this.speed = 0;
    if (!this.goal || speed <= 0) {
      this.anim = this.state === 'feed' ? 'attack' : 'idle';
      return;
    }
    const gx = this.goal.x;
    const gz = this.goal.z;
    let tx = gx;
    let tz = gz;
    const direct = Math.hypot(gx - this.x, gz - this.z) < 14 && L.los(this.x, this.z, gx, gz) && this.clearCorridor(gx, gz);
    if (!direct) {
      this.repathT -= dt;
      const goalCell = L.openCellAt(gx, gz);
      if (!this.path || this.repathT <= 0 || this.path[this.path.length - 1] !== goalCell) {
        this.repathT = 0.6;
        this.path = L.path(L.openCellAt(this.x, this.z), goalCell);
        this.pathI = 1;
      }
      if (this.path && this.pathI < this.path.length) {
        const [cx, cz] = L.center(this.path[this.pathI]);
        tx = cx;
        tz = cz;
        if (Math.hypot(cx - this.x, cz - this.z) < 0.5) this.pathI++;
        // Skip ahead when the next waypoint is already visible.
        if (this.pathI + 1 < this.path.length) {
          const [nx, nz] = L.center(this.path[this.pathI + 1]);
          if (L.los(this.x, this.z, nx, nz) && this.clearCorridor(nx, nz)) this.pathI++;
        }
      }
    }
    const dx = tx - this.x;
    const dz = tz - this.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) {
      this.anim = 'idle';
      return;
    }
    const step = Math.min(d, speed * dt);
    const pos = { x: this.x + (dx / d) * step, z: this.z + (dz / d) * step };
    L.collide(pos, MONSTER.radius, true);
    const moved = Math.hypot(pos.x - this.x, pos.z - this.z);
    this.x = pos.x;
    this.z = pos.z;
    this.speed = moved / Math.max(dt, 1e-4);
    const targetYaw = Math.atan2(dx, dz);
    let diff = wrapAngle(targetYaw - this.yaw);
    this.yaw += diff * Math.min(1, dt * 8);
    this.anim = speed > 3.2 ? 'run' : 'walk';
    // Unstick: if barely moving for a while, re-path.
    if (moved < speed * dt * 0.2) {
      this.stuckT += dt;
      if (this.stuckT > 1) {
        this.stuckT = 0;
        this.path = null;
        if (this.state === 'wander' || this.state === 'search') this.goal = null;
      }
    } else this.stuckT = 0;
  }

  // Straight-line moves need the full body width to fit, not just the centre ray.
  clearCorridor(gx, gz) {
    const dx = gx - this.x;
    const dz = gz - this.z;
    const d = Math.hypot(dx, dz) || 1;
    const ox = (-dz / d) * MONSTER.radius;
    const oz = (dx / d) * MONSTER.radius;
    return this.L.los(this.x + ox, this.z + oz, gx + ox, gz + oz) && this.L.los(this.x - ox, this.z - oz, gx - ox, gz - oz);
  }

  snapshot() {
    return { x: +this.x.toFixed(2), z: +this.z.toFixed(2), yaw: +this.yaw.toFixed(2), s: this.state, a: this.anim, v: +this.speed.toFixed(2), t: this.targetId, h: this.grabSpot, w: this.warps };
  }
}
