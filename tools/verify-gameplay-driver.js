// In-page driver for B's gameplay verification (served by Vite at /tools/).
// It plays the round through Game.update() with a scripted input device: walking
// uses LocalPlayer + level collision, riding uses stepBike + level collision.
// Nothing is teleported except where a step says so explicitly (reported back).
import { objectiveField, routeFrom } from '../src/navigation.js';
import { HOLD } from '../src/quest.js';
import { wrapAngle } from '../src/bike.js';

const angleDiff = (a, b) => wrapAngle(a - b);
const NO_ACTIONS = { interact: false, map: false, journal: false, crouch: false, flash: false, mute: false, next: false, menu: false };

export class Driver {
  constructor(g, { freezeGhost = true, dt = 1 / 30 } = {}) {
    this.g = g;
    this.dt = dt;
    this.log = [];
    this.metrics = { walked: 0, ridden: 0, rideSeconds: 0, crashes: 0, bumps: 0, steps: 0, teleports: [], recoveries: 0 };
    this.input = { move: { x: 0, y: 0 }, sprint: false, interactHeld: false, holdBreath: false, takeLook: () => [0, 0], resetTouchState() {} };
    this.realInput = g.input;
    this.realUpdate = g.update;
    // The page's own rAF loop keeps rendering but no longer advances the round;
    // only this driver steps the simulation.
    g.update = () => {};
    g.input = this.input;
    if (freezeGhost && g.ai) {
      this.aiUpdate = g.ai.update;
      g.ai.update = () => {};
    }
  }

  restore() {
    this.g.update = this.realUpdate;
    this.g.input = this.realInput;
    if (this.aiUpdate) this.g.ai.update = this.aiUpdate;
  }

  step(actions = {}) {
    const g = this.g;
    const ox = g.me.x,
      oz = g.me.z;
    this.realUpdate.call(g, this.dt, { ...NO_ACTIONS, ...actions });
    const d = Math.hypot(g.me.x - ox, g.me.z - oz);
    if (g.riding) {
      this.metrics.ridden += d;
      this.metrics.rideSeconds += this.dt;
    } else this.metrics.walked += d;
    this.metrics.steps++;
  }

  async idle(seconds) {
    this.input.move = { x: 0, y: 0 };
    for (let t = 0; t < seconds; t += this.dt) this.step();
    await new Promise((r) => setTimeout(r, 0));
  }

  route(target) {
    const L = this.g.level;
    return objectiveField(L, [{ cell: L.cellAt(target.x, target.z), x: target.x, z: target.z }]);
  }

  // Look-ahead point along the BFS route (cell centres), or the target itself.
  aim(field, target, ahead) {
    const L = this.g.level,
      g = this.g;
    // Real frontage can share a coarse cell with a building; route from
    // the nearest open cell, just like the in-game navigation HUD.
    const path = routeFrom(field, L.openCellAt(g.me.x, g.me.z));
    if (path.length <= 2) return target;
    const c = path[Math.min(ahead, path.length - 1)];
    const [x, z] = L.center(c);
    return path.length - 1 <= ahead ? target : { x, z };
  }

  // A rider/walker looks a few metres ahead and swerves around posts instead of
  // following cell centres into them. Returns a heading (yaw).
  clearHeading(x, z, want, r) {
    const L = this.g.level;
    const blocked = (yaw) => {
      for (const d of [0.8, 1.6, 2.6, 3.6]) {
        const p = { x: x - Math.sin(yaw) * d, z: z - Math.cos(yaw) * d };
        const q = { ...p };
        L.collide(q, r);
        if (Math.hypot(q.x - p.x, q.z - p.z) > 0.02) return true;
      }
      return false;
    };
    for (const off of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.3, -1.3]) if (!blocked(want + off)) return want + off;
    return want;
  }

  async walkTo(target, radius = 1.4, label = 'walk', maxSeconds = 240) {
    const g = this.g;
    if (g.riding) throw new Error(`${label}: still riding`);
    const field = this.route(target);
    let stuck = 0,
      lastD = Infinity;
    for (let t = 0; t < maxSeconds; t += this.dt) {
      const d = Math.hypot(target.x - g.me.x, target.z - g.me.z);
      if (d <= radius) return this.note(label, { metres: Math.round(this.metrics.walked) });
      let p = this.aim(field, target, 2);
      // A doorway can be offset from the centre of its 4 m navigation cell.
      // Walk through the actual room opening before turning toward the goal;
      // looking two cells ahead can otherwise cut a partition's jamb.
      const clear = (q) => {
        const length = Math.hypot(q.x - g.me.x, q.z - g.me.z), n = Math.max(1, Math.ceil(length / 0.25));
        for (let k = 1; k <= n; k++) {
          const at = { x: g.me.x + (q.x - g.me.x) * k / n, z: g.me.z + (q.z - g.me.z) * k / n }, probe = { ...at };
          if (Math.hypot(at.x - target.x, at.z - target.z) <= radius) return true;
          g.level.collide(probe, 0.32);
          if (Math.hypot(probe.x - at.x, probe.z - at.z) > 0.02) return false;
        }
        return true;
      };
      const roomRoute = g.level.interiors.some((h) => {
        const b = h.bounds, near = (q, pad) => q.x >= b.x0 - pad && q.x <= b.x1 + pad && q.z >= b.z0 - pad && q.z <= b.z1 + pad;
        return near(g.me, 1) && near(target, 5);
      });
      if (roomRoute && !clear(p)) {
        const path = routeFrom(field, g.level.openCellAt(g.me.x, g.me.z));
        for (const c of path.slice(0, 3).reverse()) {
          const [x, z] = g.level.center(c), q = { x, z };
          if (Math.hypot(x - g.me.x, z - g.me.z) > 0.1 && clear(q)) { p = q; break; }
        }
      }
      const want = Math.atan2(-(p.x - g.me.x), -(p.z - g.me.z));
      g.me.yaw = d > 2.5 ? this.clearHeading(g.me.x, g.me.z, want, 0.32) : want;
      this.input.move = { x: 0, y: -1 };
      this.input.sprint = false;
      this.step();
      if (this.metrics.steps % 60 === 0) {
        // A valid route may first go away from the destination to get around a
        // building. Measure route progress, as the bicycle driver does below.
        const routeLeft = field.dist[g.level.openCellAt(g.me.x, g.me.z)];
        const left = routeLeft >= 0 ? routeLeft * 4 : d;
        if (left > lastD - 0.2) stuck++;
        else stuck = 0;
        lastD = left;
        if (stuck > 6) {
          const probe = { x: g.me.x - Math.sin(want) * 0.25, z: g.me.z - Math.cos(want) * 0.25 };
          g.level.collide(probe, 0.3);
          throw new Error(`${label}: walking stuck at ${g.me.x.toFixed(1)},${g.me.z.toFixed(1)} (${d.toFixed(1)} m left) ${JSON.stringify({ target, aim: p, probe, yaw: g.me.yaw, want, unlocked: [...g.level.interiorUnlocked], nearby: g.level.dynamic.filter(o => Math.hypot(o.x-g.me.x,o.z-g.me.z)<5) })}`);
        }
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    throw new Error(`${label}: walking timed out`);
  }

  async rideTo(target, radius = 3, label = 'ride', maxSeconds = 300, sprint = false) {
    const g = this.g;
    if (!g.riding) throw new Error(`${label}: not riding`);
    const field = this.route(target);
    let stuck = 0,
      lastD = Infinity,
      lastCrash = 0;
    for (let t = 0; t < maxSeconds; t += this.dt) {
      const pose = g.riding.pose;
      const d = Math.hypot(target.x - pose.x, target.z - pose.z);
      if (d <= radius) {
        // Brake to a stop before getting off.
        for (let k = 0; k < 90 && Math.abs(pose.speed) > 0.1; k++) {
          this.input.move = { x: 0, y: 1 };
          this.step();
        }
        this.input.move = { x: 0, y: 0 };
        return this.note(label, { metres: Math.round(this.metrics.ridden), seconds: Math.round(this.metrics.rideSeconds) });
      }
      const p = this.aim(field, target, 3);
      const want = d > 5 ? this.clearHeading(pose.x, pose.z, Math.atan2(-(p.x - pose.x), -(p.z - pose.z)), 0.45) : Math.atan2(-(p.x - pose.x), -(p.z - pose.z));
      const diff = angleDiff(want, pose.yaw);
      const steer = Math.max(-1, Math.min(1, -diff * 2.2));
      // Ease off for sharp corners, like a rider would.
      const throttle = Math.abs(diff) > 0.9 ? (Math.abs(pose.speed) > 2.2 ? -0.6 : 0.5) : Math.abs(diff) > 0.45 ? 0.6 : 1;
      this.input.move = { x: steer, y: -throttle };
      this.input.sprint = sprint;
      const crashBefore = this.metrics.crashes;
      const sp = pose.speed;
      this.step();
      if (Math.abs(sp) > 4.6 && Math.abs(g.riding?.pose.speed ?? 0) < 0.01) this.metrics.crashes++;
      if (this.metrics.crashes > crashBefore) lastCrash = t;
      if (this.metrics.steps % 60 === 0) {
        // Progress along the route, not straight-line distance: leaving the
        // Dragon Bridge means riding on to the end of its ramp and turning back.
        const routeLeft = field.dist[g.level.openCellAt(pose.x, pose.z)];
        const left = routeLeft >= 0 ? routeLeft * 4 : d;
        if (left > lastD - 0.3) stuck++;
        else stuck = 0;
        lastD = left;
        // Close to the goal in a tight spot, a rider just gets off and walks.
        if (stuck > 8 && d < 60) {
          this.input.move = { x: 0, y: 0 };
          return this.note(label, { stuckNear: Math.round(d), metres: Math.round(this.metrics.ridden) });
        }
        if (stuck > 5 && this.metrics.recoveries < 10) {
          this.note(`${label}-reverse`, { x: +pose.x.toFixed(1), z: +pose.z.toFixed(1) });
          this.metrics.recoveries++;
          this.input.sprint = false;
          // Back out using the same brake/reverse control a player has, then
          // swing the frame before following the street again. No pose writes.
          for (let k = 0; k < 90; k++) {
            this.input.move = { x: 0, y: 1 };
            this.step();
          }
          for (let k = 0; k < 45; k++) {
            this.input.move = { x: this.metrics.recoveries % 2 ? 1 : -1, y: 1 };
            this.step();
          }
          stuck = 0;
          lastD = Infinity;
        } else if (stuck > 8)
          throw new Error(`${label}: bike stuck at ${pose.x.toFixed(1)},${pose.z.toFixed(1)} (${d.toFixed(1)} m left, last crash ${lastCrash.toFixed(1)}s) ${JSON.stringify({ pose, aim: p, want, diff, route: routeFrom(field, g.level.openCellAt(pose.x, pose.z)).slice(0, 7).map(c=>g.level.center(c)), recoveries: this.metrics.recoveries })}`);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    throw new Error(`${label}: ride timed out`);
  }

  face(p) {
    const g = this.g;
    g.me.yaw = Math.atan2(-(p.x - g.me.x), -(p.z - g.me.z));
    g.me.pitch = -0.3;
    this.input.move = { x: 0, y: 0 };
    this.step();
  }

  // Press E (and hold it if the target needs holding), through Game.interact().
  async use(p, kind, label = kind) {
    const g = this.g;
    if (p) this.face(p);
    const it = g.interactTarget;
    if (!it || it.kind !== kind) throw new Error(`${label}: expected prompt ${kind}, got ${JSON.stringify(it)} at ${g.me.x.toFixed(1)},${g.me.z.toFixed(1)}`);
    const need = {
      unlock: HOLD.unlock,
      roomSearch: HOLD.roomSearch,
      cord: HOLD.cord + 0.5,
      bag: HOLD.bag,
      home: HOLD.home,
      search: HOLD.search,
      call: HOLD.call,
      release: HOLD.release,
    }[kind];
    // A real key press is held down on the same frame its edge arrives.
    this.input.interactHeld = true;
    this.step({ interact: true });
    if (need) for (let t = 0; t < need + 0.3; t += this.dt) this.step();
    this.input.interactHeld = false;
    this.step();
    await new Promise((r) => setTimeout(r, 0));
    return this.note(label, { stage: g.quest.stage, wallet: g.quest.wallet });
  }

  // Approach point for something you interact with, on the walkable side.
  approach(x, z, nx = 0, nz = 0, dist = 1.3) {
    return { x: x + nx * dist, z: z + nz * dist };
  }

  note(label, data = {}) {
    const entry = { label, t: +this.g.elapsed.toFixed(1), ...data };
    this.log.push(entry);
    return entry;
  }
}

export async function playFullRound(g, shoot = async () => {}) {
  const D = new Driver(g);
  const q = g.quest,
    s = q.sites,
    L = g.level;
  const expect = (ok, msg) => {
    if (!ok) throw new Error(msg);
  };
  try {
    await D.idle(0.2);
    // 1. The wet bag near spawn: hold E.
    await D.walkTo(s.bag, 1.3, 'walk-bag');
    await shoot('bag');
    await D.use(s.bag, 'bag', 'open-bag');
    expect(q.stage === 'home' && q.holderOf('hairpin') === g.myId && L.dream, 'Opening the bag starts the blackout and sends us home');
    await D.walkTo(q.homeFront(), 1, 'return-house');
    await D.use(q.homeFront(), 'home', 'try-locked-door');
    expect(q.stage === 'bike', 'The locked house leads to the ferry clue');
    // Duplicate request is ignored.
    const seq = q.seq;
    g.request({ k: 'bag' });
    expect(q.seq === seq, 'Duplicate bag request ignored');
    expect(!L.drops.some((d) => d.type === 'cash'), 'No contrived cash pile');
    const startingCash = q.wallet;
    // 3. Rent at the rack.
    await D.walkTo(q.stationFront(), 1.2, 'walk-station');
    await shoot('station');
    await D.use(s.station, 'rent', 'rent-bike');
    expect(g.riding && q.wallet === startingCash - 10000, 'Rental uses brought cash and mounts the payer');
    // 4. Ride to the old landing on the east bank, across the Dragon Bridge.
    let bridgeShot = false;
    const origStep = D.step.bind(D);
    D.step = (a) => {
      origStep(a);
      if (!bridgeShot && g.riding && L.heightAt(g.me.x, g.me.z) > 6) {
        bridgeShot = true;
        D.note('on-bridge-deck', { height: +L.heightAt(g.me.x, g.me.z).toFixed(1) });
      }
    };
    // Follow the complete east approach before turning back toward the quay.
    // A 12 m steering look-ahead otherwise cuts this hairpin across the bridge
    // parapet and circles between its two carriageways. These are real ridden
    // waypoints, not teleports or changes to collision/gameplay.
    const approachStreet = (d) => {
      const ideal = L.frame.world(L.frame.end + L.frame.rampEast + 16, d);
      const cells = L.walkable.filter(c => L.kind[c] === 1 && L.heightAt(...L.center(c)) < 0.1);
      cells.sort((a,b) => {
        const [ax,az]=L.center(a),[bx,bz]=L.center(b);
        return Math.hypot(ax-ideal.x,az-ideal.z)-Math.hypot(bx-ideal.x,bz-ideal.z);
      });
      const [x,z]=L.center(cells[0]);
      return {x,z};
    };
    await D.rideTo(approachStreet(10), 4, 'ride-east-approach');
    await D.rideTo(approachStreet(-36), 4, 'ride-quay-turn');
    await D.rideTo(s.ferry, 6, 'ride-ferry');
    expect(q.stage === 'search', 'Arriving at the landing starts the search');
    expect(bridgeShot, 'Route crossed the bridge deck on the bike');
    await shoot('ferry');
    // Park on the promenade a few metres inland of the shelter, clear of the
    // containers, so the parked bike does not take over their prompts.
    const park =
      [6, 8, 10, 4].map((k) => ({ x: s.ferry.x + s.ferry.nx * k, z: s.ferry.z + s.ferry.nz * k })).find((p) => L.isOpen(L.cellAt(p.x, p.z))) || s.ferry;
    await D.rideTo(park, 2.5, 'ride-park');
    await D.use(null, 'dismount', 'dismount-ferry');
    for (let k = 0; k < 10 && g.riding; k++) D.step();
    expect(!g.riding, 'Dismounted onto open ground');
    const bike = q.bikes.find((b) => b.rider === null && !b.locked);
    // 5. Search the three containers.
    for (const c of s.ferry.containers) {
      // Walk up to the container itself; collision stops us at its edge.
      await D.walkTo(c, 1.9, `walk-${c.shape}`);
      await D.use(c, 'search', `search-${c.shape}`);
    }
    expect(q.stage === 'interiors' && q.key && q.wallet === startingCash, 'Ledger + key found, cash added');
    // Mandatory chain, with physical doorway/room traversal (no teleport).
    for (const h of L.interiors) {
      if (!g.riding) {
        await D.walkTo(bike, 1.6, 'walk-house-bike');
        await D.use(bike, 'mount');
      }
      await D.rideTo(h.door.outside, 8, `ride-house-${h.id}`, 500);
      await D.use(null, 'dismount');
      await D.walkTo(h.door.outside, 1.3, `walk-door-${h.id}`);
      await D.use(h.door.outside, 'unlock');
      await D.walkTo(h.door.inside, 0.6, `enter-house-${h.id}`);
      for (const slot of q.requiredSearches()) {
        const p = h.searches[slot];
        await D.walkTo(p, 1.0, `room-${h.id}-${slot}`);
        await D.use(p, 'roomSearch');
      }
      await shoot(`interior-${h.id}`);
      if (q.stage === 'interiors') {
        await D.walkTo(h.door.inside, 0.6, 'exit-house-inside');
        await D.walkTo(h.door.outside, 0.6, 'exit-house');
      }
    }
    expect(q.stage === 'assemble', 'All houses are mandatory');
    const last = L.interiors.at(-1);
    await D.walkTo(last.desk, 1, 'evidence-desk');
    await D.use(last.desk, 'assemble');
    await shoot('puzzle');
    if (q.stage === 'assemble') for (const key of ['bell', 'depart', 'sink']) document.querySelector(`[data-choice="${key}"]`).click();
    expect(q.stage === 'vigil', 'Journal ordering puzzle yields lantern');
    await D.walkTo(last.pads[0], 0.4, 'bell-cord');
    await D.use(last.pads[0], 'cord');
    expect(q.stage === 'shrine', 'Host verified uninterrupted solo hold');
    await D.walkTo(last.door.inside, 0.6, 'exit-last-inside');
    await D.walkTo(last.door.outside, 0.6, 'exit-last');
    await shoot('search');
    // 6. Back on the bike and over to the mother's shrine on the west bank.
    await D.walkTo(bike, 1.6, 'walk-bike');
    await D.use(bike, 'mount', 'mount-bike');
    expect(g.riding, 'Remounted the parked bike');
    const shrineApproach = D.approach(s.shrine.x, s.shrine.z, s.shrine.nx, s.shrine.nz, 1.4);
    await D.rideTo(shrineApproach, 4, 'ride-shrine');
    await D.use(null, 'dismount', 'dismount-shrine');
    for (let k = 0; k < 10 && g.riding; k++) D.step();
    await D.walkTo(shrineApproach, 0.6, 'walk-shrine');
    await D.use(s.shrine, 'place', 'place-hairpin');
    expect(q.stage === 'call', 'Hairpin placed');
    await shoot('shrine');
    await D.use(s.shrine, 'call', 'call-name');
    expect(q.stage === 'release' && q.items.lantern.lit && g.aiCtx().power, 'Calling her name lights the lantern and starts the hunt');
    // 7. Carry the lit lantern to the river and release it.
    const spot = s.release[0];
    const field = objectiveField(L, [{ cell: L.cellAt(spot.x, spot.z) }]);
    const releaseDistance = field.dist[L.cellAt(g.me.x, g.me.z)] * 4;
    await D.walkTo({ x: spot.x + spot.nx * 0.8, z: spot.z + spot.nz * 0.8 }, 0.7, 'walk-river');
    await shoot('release');
    await D.use({ x: spot.x - spot.nx * 2, z: spot.z - spot.nz * 2 }, 'release', 'release-lantern');
    expect(q.stage === 'dawn', 'Lantern released');
    await D.idle(3);
    expect(g.local.escaped && g.over, 'Survivor goes home and the round ends in a win');
    return {
      seed: g.seed,
      houses: L.interiors.map((h) => h.osmId),
      log: D.log,
      metrics: { ...D.metrics, walked: Math.round(D.metrics.walked), ridden: Math.round(D.metrics.ridden), rideSeconds: Math.round(D.metrics.rideSeconds) },
      releaseRouteMetres: releaseDistance,
      ghostFrozen: true,
    };
  } finally {
    D.restore();
  }
}
