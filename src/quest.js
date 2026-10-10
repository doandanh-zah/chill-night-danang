import * as balance from './config.js';
import { BIKE_SLOTS, sideOf } from './quest-sites.js';

export { GAMEPLAY_VERSION } from './config.js';

// "Chuyến đò cuối" — see docs/STORY_BIBLE.md. Stage ids are the public contract
// read by A (game.quest.stage) for apparition/audio pacing.
export const STAGES = ['arrive', 'home', 'bike', 'search', 'interiors', 'assemble', 'vigil', 'shrine', 'call', 'release', 'dawn'];
// 0..6 drives the ghost exactly like the old incense count did.
export const THREAT = { arrive: 0, home: 1, bike: 1, search: 2, interiors: 3, assemble: 4, vigil: 4, shrine: 4, call: 5, release: 6, dawn: 0 };
export const PRICE = { bike: 10000, deposit: 5000, machine: 5000, ferryCash: 10000 };
// Seconds a player must keep interacting for hold actions.
export const HOLD = { bag: 1.2, home: 1.2, search: 2.0, call: 4.0, release: 2.0, unlock: 2.5, roomSearch: 5, cord: 12 };
// Interaction ranges in metres, checked by the host against the latest report.
export const RANGE = { bag: 2.4, home: 3, machine: 2.4, station: 4.2, mount: 2.6, search: 2.4, item: 2.4, shrine: 2.8, release: 3.2, ferry: 10 };

const near = (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) <= r;

// Host-authoritative state, applied identically on every peer from host events.
// Never reads Math.random(); positions only come from static level data or host events.
export class QuestState {
  constructor(level, options = {}) {
    const { playerCount = 1, difficultyFactor = Reflect.get(balance, 'difficultyFactor') ?? ((n) => 1 + 0.08 * (n - 1)) } = typeof options === 'number' ? { playerCount: options } : options;
    this.playerCount = Math.max(1, Math.min(balance.MAX_PLAYERS, Number.isFinite(playerCount) ? Math.floor(playerCount) : 1));
    const factor = Number(difficultyFactor(this.playerCount));
    this.evidenceBudget = Math.min(6, 3 + Math.ceil((Math.max(1, Number.isFinite(factor) ? factor : 1) - 1) * 6));
    this.unlocked = [];
    this.evidence = [];
    this.house = 0;
    this.key = false;
    this.vigilProgress = 0;
    this.cords = new Map(); // host-only short leases, never trusted from snapshots
    this.clock = 0;
    this.vigilEmit = 0;
    this.L = level;
    const q = level.quest;
    this.sites = q;
    this.stage = 'arrive';
    this.dreamAt = null;
    this.seq = 0;
    this.wallet = PRICE.bike * this.playerCount;
    this.journal = ['intro'];
    this.shaken = false;
    this.shakenMachines = [];
    this.searched = [];
    this.placed = false;
    this.incense = false;
    this.releasedAt = -1;
    this.items = {
      key: { holder: null, ground: false, x: 0, z: 0 },
      hairpin: { holder: null, ground: false, x: q.bag.x, z: q.bag.z },
      lantern: { holder: null, ground: false, x: 0, z: 0, lit: false },
    };
    this.slots = q.stations.flatMap((station, stationId) => {
      const { ax, az } = sideOf(station);
      return BIKE_SLOTS.map((o) => ({
        x: station.x + ax * o + station.nx * 0.55,
        z: station.z + az * o + station.nz * 0.55,
        yaw: Math.atan2(station.nx, station.nz), station: stationId,
      }));
    });
    // yaw follows the camera convention: forward = (-sin, -cos). Bikes face away from the rack.
    this.bikes = this.slots.map((s, i) => ({ id: i, x: s.x, z: s.z, yaw: s.yaw + Math.PI, locked: true, rider: null, slot: i }));
  }

  get threat() {
    return THREAT[this.stage] ?? 0;
  }
  get hunting() {
    return this.stage === 'release';
  }
  holderOf(item) {
    return this.items[item]?.holder ?? null;
  }
  carried(id) {
    return Object.keys(this.items).filter((k) => this.items[k].holder === id);
  }
  bikeOf(id) {
    return this.bikes.find((b) => b.rider === id) || null;
  }
  homeFront() {
    const h = this.sites.home;
    return { x: h.x + h.nx, z: h.z + h.nz };
  }
  machineFront(id = 0) {
    const m = this.sites.machines[id];
    return { x: m.x + m.nx * 0.95, z: m.z + m.nz * 0.95 };
  }
  stationFront(id = 0) {
    const s = this.sites.stations[id];
    return { x: s.x + s.nx * 1.4, z: s.z + s.nz * 1.4 };
  }
  nearestStation(actor) {
    let best = 0, dist = Infinity;
    this.sites.stations.forEach((_, i) => { const p = this.stationFront(i), d = Math.hypot(p.x - actor.x, p.z - actor.z); if (d < dist) { best = i; dist = d; } });
    return best;
  }
  freeSlot(station = 0) {
    const used = new Set(this.bikes.filter((b) => b.locked).map((b) => b.slot));
    return this.slots.findIndex((s, i) => s.station === station && !used.has(i));
  }
  addJournal(id) {
    if (!this.journal.includes(id)) this.journal.push(id);
  }

  // Host: turn a client request into an event, or null. actor = {id, x, z, alive,
  // hidden, riding}. Pure; duplicate or stale requests return null.
  validate(req, actor) {
    if (!actor || !actor.alive || actor.hidden !== null || this.stage === 'dawn') return null;
    const s = this.sites;
    const onFoot = actor.riding === null || actor.riding === undefined;
    switch (req.k) {
      case 'unlock': {
        const h = this.L.interiors[req.id];
        if (
          this.stage !== 'interiors' ||
          !h ||
          h.id !== this.house ||
          !this.key ||
          this.holderOf('key') !== actor.id ||
          this.unlocked.includes(h.id) ||
          !onFoot ||
          !near(actor, h.door.outside, 3)
        )
          return null;
        return { a: 'unlock', id: h.id, by: actor.id };
      }
      case 'roomSearch': {
        const h = this.L.interiors[req.id],
          p = h?.searches[req.slot];
        if (
          this.stage !== 'interiors' ||
          !h ||
          h.id !== this.house ||
          !this.unlocked.includes(h.id) ||
          !this.requiredSearches().includes(req.slot) ||
          !p ||
          this.evidence.includes(`${h.id}:${p.id}`) ||
          !onFoot ||
          !near(actor, p, 2.2) ||
          !this.L.los(actor.x, actor.z, p.x, p.z)
        )
          return null;
        return { a: 'roomSearch', id: h.id, slot: p.id, by: actor.id };
      }
      case 'assemble': {
        const h = this.L.interiors.at(-1);
        if (this.stage !== 'assemble' || !onFoot || !near(actor, h.desk, 2.4)) return null;
        return { a: req.order === 'bell,depart,sink' ? 'assemble' : 'wrongOrder', by: actor.id };
      }
      case 'bag':
        if (this.stage !== 'arrive' || !onFoot || !near(actor, s.bag, RANGE.bag)) return null;
        return { a: 'bag', by: actor.id };
      case 'home':
        if (this.stage !== 'home' || !onFoot || !near(actor, this.homeFront(), RANGE.home)) return null;
        return { a: 'home', by: actor.id };
      case 'machine': {
        const id = req.id ?? 0;
        if (!Number.isInteger(id) || !s.machines[id] || this.shakenMachines.includes(id) || this.wallet < PRICE.machine || !onFoot || !near(actor, this.machineFront(id), RANGE.machine)) return null;
        return { a: 'machine', id, by: actor.id };
      }
      case 'rent': {
        const station = req.station ?? this.nearestStation(actor);
        if (!Number.isInteger(station) || !s.stations[station] || !onFoot || this.wallet < PRICE.bike || !near(actor, this.stationFront(station), RANGE.station)) return null;
        const locked = this.bikes.filter((b) => b.locked && this.slots[b.slot].station === station).sort((a, b) => Math.hypot(a.x - actor.x, a.z - actor.z) - Math.hypot(b.x - actor.x, b.z - actor.z));
        if (!locked.length) return null;
        return { a: 'rent', bike: locked[0].id, by: actor.id };
      }
      case 'mount': {
        const b = this.bikes[req.bike];
        if (!b || b.locked || b.rider !== null || !onFoot || !near(actor, b, RANGE.mount)) return null;
        return { a: 'mount', bike: b.id, by: actor.id };
      }
      case 'park': {
        const b = this.bikeOf(actor.id);
        if (!b || !Number.isFinite(req.x) || !Number.isFinite(req.z) || !Number.isFinite(req.yaw)) return null;
        // The rider reports its own pose; it must be on an open cell near where we last saw it.
        if (!this.L.isOpen(this.L.openCellAt(req.x, req.z)) || Math.hypot(req.x - actor.x, req.z - actor.z) > 4) return null;
        return { a: 'park', bike: b.id, x: +req.x.toFixed(2), z: +req.z.toFixed(2), yaw: +req.yaw.toFixed(3), by: actor.id };
      }
      case 'dock': {
        const station = this.nearestStation(actor);
        const b = this.bikeOf(actor.id),
          slot = this.freeSlot(station);
        if (!b || slot < 0 || !near(actor, this.stationFront(station), RANGE.station + 1)) return null;
        return { a: 'dock', bike: b.id, slot, by: actor.id };
      }
      case 'search': {
        const c = s.ferry.containers[req.id];
        if (!c || ['arrive', 'home', 'bike'].includes(this.stage) || this.searched.includes(c.id) || !onFoot || !near(actor, c, RANGE.search)) return null;
        return { a: 'search', id: c.id, holds: c.holds, by: actor.id };
      }
      case 'take': {
        const it = this.items[req.item];
        if (!it || !it.ground || it.holder !== null || !onFoot || !near(actor, it, RANGE.item)) return null;
        return { a: 'take', item: req.item, by: actor.id };
      }
      case 'place':
        if (this.stage !== 'shrine' || this.holderOf('hairpin') !== actor.id || !onFoot || !near(actor, s.shrine, RANGE.shrine)) return null;
        return { a: 'place', by: actor.id };
      case 'call':
        if (this.stage !== 'call' || this.holderOf('lantern') !== actor.id || !onFoot || !near(actor, s.shrine, RANGE.shrine)) return null;
        return { a: 'call', by: actor.id };
      case 'release': {
        const spot = s.release[req.spot];
        if (
          this.stage !== 'release' ||
          !spot ||
          this.holderOf('lantern') !== actor.id ||
          !this.items.lantern.lit ||
          !onFoot ||
          !near(actor, spot, RANGE.release)
        )
          return null;
        return { a: 'release', spot: spot.id, by: actor.id };
      }
    }
    return null;
  }

  // Host: anyone alive near the landing reveals it (no request needed).
  ferryReached(players) {
    if (this.stage !== 'bike') return null;
    const p = players.find((p) => p.alive && !p.escaped && near(p, this.sites.ferry, RANGE.ferry));
    return p ? { a: 'ferry', by: p.id } : null;
  }

  // Host: what a dying/leaving player leaves behind. x/z is their last valid position.
  dropsFor(id, x, z) {
    const out = [];
    const b = this.bikeOf(id);
    if (b) out.push({ a: 'park', bike: b.id, x: +b.x.toFixed(2), z: +b.z.toFixed(2), yaw: +b.yaw.toFixed(3), by: id });
    this.carried(id).forEach((item, i) => out.push({ a: 'drop', item, x: +(x + i * 0.5).toFixed(2), z: +z.toFixed(2), by: id }));
    return out;
  }

  // Every peer: apply one host event. Returns false when it was already applied.
  apply(ev) {
    const changed = this.reduce(ev);
    if (changed) this.seq++;
    return changed;
  }

  reduce(ev) {
    const it = this.items;
    switch (ev.a) {
      case 'unlock':
        if (this.stage !== 'interiors' || ev.id !== this.house || !this.key || it.key.holder !== ev.by || this.unlocked.includes(ev.id)) return false;
        this.unlocked.push(ev.id);
        this.key = false;
        it.key.holder = null;
        it.key.ground = false;
        this.syncInteriors();
        return true;
      case 'roomSearch': {
        const k = `${ev.id}:${ev.slot}`;
        if (
          this.stage !== 'interiors' ||
          ev.id !== this.house ||
          !this.unlocked.includes(ev.id) ||
          !this.requiredSearches().includes(ev.slot) ||
          this.evidence.includes(k)
        )
          return false;
        this.evidence.push(k);
        this.addJournal(`clue:${ev.id}:${ev.slot}`);
        if (this.requiredSearches().every((slot) => this.evidence.includes(`${this.house}:${slot}`))) {
          this.house++;
          if (this.house === this.L.interiors.length) {
            this.stage = 'assemble';
            this.addJournal('order');
          } else {
            this.key = true;
            it.key.holder = ev.by;
            it.key.ground = false;
            this.addJournal('nextKey');
          }
        }
        return true;
      }
      case 'wrongOrder':
        if (this.stage !== 'assemble') return false;
        return true;
      case 'assemble':
        if (this.stage !== 'assemble') return false;
        this.stage = 'vigil';
        it.lantern.holder = ev.by;
        this.addJournal('lantern');
        this.addJournal('cords');
        return true;
      case 'vigilProgress':
        if (this.stage !== 'vigil') return false;
        this.vigilProgress = ev.progress;
        return true;
      case 'vigil':
        if (this.stage !== 'vigil') return false;
        this.stage = 'shrine';
        this.vigilProgress = 12;
        this.addJournal('shrineKnown');
        return true;
      case 'bag':
        if (this.stage !== 'arrive') return false;
        this.stage = 'home';
        this.dreamAt = ev.at ?? 0;
        it.hairpin.holder = ev.by;
        it.hairpin.ground = false;
        this.addJournal('bag');
        return true;
      case 'home':
        if (this.stage !== 'home') return false;
        this.stage = 'bike';
        this.addJournal('home');
        return true;
      case 'money':
        // Cash drops; the drop id makes it idempotent at the Game layer.
        this.wallet += ev.value;
        this.addJournal('money');
        return true;
      case 'machine': {
        const id = ev.id ?? 0;
        if (!this.sites.machines[id] || this.shakenMachines.includes(id) || this.wallet < PRICE.machine) return false;
        this.shakenMachines.push(id);
        this.shaken = this.shakenMachines.includes(0);
        this.wallet -= PRICE.machine;
        this.addJournal('money');
        return true;
      }
      case 'rent': {
        const b = this.bikes[ev.bike];
        if (!b || !b.locked || this.wallet < PRICE.bike) return false;
        this.wallet -= PRICE.bike;
        b.locked = false;
        b.rider = ev.by;
        b.slot = -1;
        this.addJournal('bike');
        return true;
      }
      case 'mount': {
        const b = this.bikes[ev.bike];
        if (!b || b.locked || b.rider !== null || this.bikeOf(ev.by)) return false;
        b.rider = ev.by;
        return true;
      }
      case 'park': {
        const b = this.bikes[ev.bike];
        if (!b || b.rider !== ev.by) return false;
        b.rider = null;
        b.x = ev.x;
        b.z = ev.z;
        b.yaw = ev.yaw;
        return true;
      }
      case 'dock': {
        const b = this.bikes[ev.bike],
          s = this.slots[ev.slot];
        if (!b || b.rider !== ev.by || !s || this.bikes.some((o) => o.locked && o.slot === ev.slot)) return false;
        b.rider = null;
        b.locked = true;
        b.slot = ev.slot;
        b.x = s.x;
        b.z = s.z;
        b.yaw = s.yaw + Math.PI;
        this.wallet += PRICE.deposit;
        return true;
      }
      case 'ferry':
        if (this.stage !== 'bike') return false;
        this.stage = 'search';
        this.addJournal('ferry');
        return true;
      case 'search': {
        if (this.searched.includes(ev.id) || ['arrive', 'home', 'bike'].includes(this.stage)) return false;
        this.searched.push(ev.id);
        if (ev.holds === 'ledger') this.addJournal('ledger');
        else if (ev.holds === 'key') {
          this.key = true;
          it.key.holder = ev.by;
          it.key.ground = false;
          this.addJournal('key');
        } else {
          this.wallet += PRICE.ferryCash;
          this.addJournal('money');
        }
        if (this.stage === 'search' && this.journal.includes('ledger') && this.key) {
          this.stage = 'interiors';
        }
        return true;
      }
      case 'take': {
        const item = it[ev.item];
        if (!item || !item.ground || item.holder !== null) return false;
        item.holder = ev.by;
        item.ground = false;
        return true;
      }
      case 'drop': {
        const item = it[ev.item];
        if (!item || item.holder !== ev.by) return false;
        item.holder = null;
        item.ground = !(ev.item === 'hairpin' && this.placed);
        item.x = ev.x;
        item.z = ev.z;
        return true;
      }
      case 'place':
        if (this.stage !== 'shrine' || it.hairpin.holder !== ev.by) return false;
        this.placed = true;
        it.hairpin.holder = null;
        it.hairpin.ground = false;
        it.hairpin.x = this.sites.shrine.x;
        it.hairpin.z = this.sites.shrine.z;
        this.stage = 'call';
        this.addJournal('shrine');
        return true;
      case 'call':
        if (this.stage !== 'call' || it.lantern.holder !== ev.by) return false;
        this.incense = true;
        it.lantern.lit = true;
        this.stage = 'release';
        this.addJournal('call');
        return true;
      case 'release':
        if (this.stage !== 'release' || it.lantern.holder !== ev.by) return false;
        it.lantern.holder = null;
        it.lantern.ground = false;
        this.releasedAt = ev.spot;
        this.stage = 'dawn';
        this.addJournal('dawn');
        return true;
    }
    return false;
  }

  requiredSearches() {
    return [0, 2, 4, 1, 3, 5].slice(0, this.evidenceBudget);
  }
  syncInteriors() {
    this.L.interiorUnlocked = new Set(this.unlocked);
  }
  quorum(players) {
    return Math.max(1, Math.min(this.playerCount, players.filter((p) => p.alive && !p.escaped).length, 4));
  }
  pulse(actor, pad, active = true) {
    if (!active) {
      this.cords.delete(actor?.id);
      return;
    }
    const p = this.L.interiors.at(-1)?.pads[pad];
    if (
      this.stage !== 'vigil' ||
      !p ||
      !actor?.alive ||
      actor.hidden !== null ||
      actor.riding != null ||
      !near(actor, p, 1.8) ||
      !this.L.los(actor.x, actor.z, p.x, p.z)
    )
      return;
    this.cords.set(actor.id, { pad, at: this.clock });
  }
  tick(dt, players) {
    this.clock += Math.min(dt, 0.1);
    if (this.stage !== 'vigil') return null;
    const live = players.filter((p) => p.alive && !p.escaped);
    const pads = new Set();
    for (const p of live) {
      const lease = this.cords.get(p.id),
        spot = lease && this.L.interiors.at(-1).pads[lease.pad];
      if (lease && this.clock - lease.at <= 0.65 && p.hidden === null && !p.riding && near(p, spot, 1.8) && this.L.los(p.x, p.z, spot.x, spot.z))
        pads.add(lease.pad);
    }
    const need = this.quorum(players);
    // A death/disconnect changes the quorum, but never preserves partial work.
    if (this.lastQuorum !== undefined && need !== this.lastQuorum) this.vigilProgress = 0;
    this.lastQuorum = need;
    this.vigilProgress = pads.size >= need ? this.vigilProgress + Math.min(dt, 0.1) : 0;
    if (this.vigilProgress >= 12) {
      this.cords.clear();
      return { a: 'vigil' };
    }
    this.vigilEmit += dt;
    if (this.vigilEmit >= 0.25) {
      this.vigilEmit = 0;
      return { a: 'vigilProgress', progress: +this.vigilProgress.toFixed(3) };
    }
    return null;
  }

  snapshot() {
    return {
      playerCount: this.playerCount,
      evidenceBudget: this.evidenceBudget,
      unlocked: [...this.unlocked],
      evidence: [...this.evidence],
      house: this.house,
      key: this.key,
      vigilProgress: this.vigilProgress,
      seq: this.seq,
      stage: this.stage,
      dreamAt: this.dreamAt,
      wallet: this.wallet,
      journal: [...this.journal],
      shaken: this.shaken,
      shakenMachines: [...this.shakenMachines],
      searched: [...this.searched],
      placed: this.placed,
      incense: this.incense,
      releasedAt: this.releasedAt,
      items: JSON.parse(JSON.stringify(this.items)),
      bikes: this.bikes.map((b) => [b.id, +b.x.toFixed(2), +b.z.toFixed(2), +b.yaw.toFixed(3), b.locked ? 1 : 0, b.rider, b.slot]),
    };
  }

  // Client repair after a missed/reordered event: host state wins wholesale.
  restore(s) {
    for (const k of ['playerCount', 'evidenceBudget', 'house', 'key', 'vigilProgress']) this[k] = s[k];
    this.unlocked = [...s.unlocked];
    this.evidence = [...s.evidence];
    this.syncInteriors();
    for (const k of ['seq', 'stage', 'dreamAt', 'wallet', 'shaken', 'placed', 'incense', 'releasedAt']) this[k] = s[k];
    this.journal = [...s.journal];
    this.searched = [...s.searched];
    this.shakenMachines = [...s.shakenMachines];
    this.items = JSON.parse(JSON.stringify(s.items));
    for (const [id, x, z, yaw, locked, rider, slot] of s.bikes) Object.assign(this.bikes[id], { x, z, yaw, locked: !!locked, rider, slot });
  }

  // Navigation only points at what the group already knows.
  targets(playerId) {
    const s = this.sites,
      out = [];
    const add = (key, p) => out.push({ key, x: p.x, z: p.z, cell: this.L.cellAt(p.x, p.z) });
    for (const [name, item] of Object.entries(this.items)) if (item.ground && this.stage !== 'dawn') add(`item:${name}`, item);
    switch (this.stage) {
      case 'arrive':
        add('bag', s.bag);
        break;
      case 'home':
        add('home', this.homeFront());
        break;
      case 'bike':
        if (!this.bikeOf(playerId) && this.wallet >= PRICE.bike) this.sites.stations.forEach((_, i) => {
          if (this.bikes.some((b) => b.locked && this.slots[b.slot].station === i)) add(`station:${i}`, this.stationFront(i));
        });
        add('ferry', s.ferry);
        break;
      case 'search':
        for (const c of s.ferry.containers) if (!this.searched.includes(c.id)) add(`container:${c.id}`, c);
        break;
      case 'interiors': {
        const h = this.L.interiors[this.house];
        if (!this.unlocked.includes(h.id) && this.items.key.ground) break;
        if (!this.unlocked.includes(h.id)) add(`door:${h.id}`, h.door.outside);
        else for (const slot of this.requiredSearches()) if (!this.evidence.includes(`${h.id}:${slot}`)) add(`room:${h.id}:${slot}`, h.searches[slot]);
        break;
      }
      case 'assemble':
        add('desk', this.L.interiors.at(-1).desk);
        break;
      case 'vigil':
        for (const [i, p] of this.L.interiors.at(-1).pads.entries()) add(`cord:${i}`, p);
        break;
      case 'shrine':
      case 'call':
        add('shrine', s.shrine);
        break;
      case 'release':
        for (const r of s.release) add(`release:${r.id}`, r);
        break;
    }
    return out;
  }
}
