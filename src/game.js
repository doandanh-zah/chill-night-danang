import * as THREE from 'three';
import { GRACE_SECONDS, NET_HZ, NOISE, PLAYER, PLAYER_COLORS, partySpawnOffset } from './config.js';
import { generateLevel } from './level.js';
import { World } from './world.js';
import { MonsterAI } from './monsterAI.js';
import { MonsterView, PlayerView } from './characters.js';
import { LocalPlayer } from './player.js';
import { mulberry32 } from './rng.js';
import { t } from './i18n.js';
import { isTouch } from './input.js';
import { NavigationHud } from './navigation.js';
import { MAP_REVEAL_SECONDS } from './drops.js';
import { QuestState, HOLD, PRICE, RANGE } from './quest.js';
import { QuestProps } from './quest-props.js';
import { BIKE, stepBike, dismountSpot, parkedColliders, wrapAngle } from './bike.js';
import { PoseTrack } from './interp.js';

const $ = (id) => document.getElementById(id);

const F_CROUCH = 1;
const F_FLASH = 2;
const F_SPRINT = 16;
const F_BIKE = 32;
// Requests the quest layer validates; everything else is survival/hiding.
const QUEST_REQUESTS = new Set([
  'unlock',
  'roomSearch',
  'assemble',
  'bag',
  'home',
  'machine',
  'rent',
  'mount',
  'park',
  'dock',
  'search',
  'take',
  'place',
  'call',
  'release',
]);
// Interaction kinds that need the button held, with their quest hold duration.
const HOLD_KINDS = {
  unlock: HOLD.unlock,
  roomSearch: HOLD.roomSearch,
  cord: HOLD.cord,
  bag: HOLD.bag,
  home: HOLD.home,
  search: HOLD.search,
  call: HOLD.call,
  release: HOLD.release,
};
// Prompts that only explain why something is not possible yet.
const INFO_KINDS = new Set(['doorNeed', 'machinePoor', 'machineEmpty', 'stationPoor', 'stationEmpty', 'shrineNeed', 'callNeed', 'releaseNeed']);

// One round of "Chuyến đò cuối". The host runs the authoritative simulation
// (ghost, quest, wallet, items, bike ownership, deaths); everyone renders and
// controls their own survivor, including the pose of the bike they ride.
export class Game {
  constructor(opts) {
    Object.assign(this, opts); // renderer, scene, camera, audio, input, human, tex, quality, net, voice, roster, seed, myId, onEnd
    this.isHost = this.net.isHost;
    this.level = generateLevel(this.seed);
    this.world = new World(this.scene, this.level, this.tex, this.quality);
    this.quest = new QuestState(this.level, { playerCount: this.roster.length });
    this.props = new QuestProps(this.world, this.quest);
    this.rng = mulberry32(this.seed ^ 0x9e3779b9);
    this.elapsed = 0;
    this.started = false;
    this.destroyed = false;
    this.timers = new Set();
    this.over = false;
    this.collectedDrops = new Set();
    this.mapUntil = 0;
    this.power = false;
    this.incenseShown = false;
    this.occupied = new Map(); // spotId -> playerId (host)
    this.netT = 0;
    this.snapN = 0;
    this.sentQSeq = -1;
    this.time = 0;
    this.fear = 0;
    this.hit = 0;
    this.deadFx = 0;
    this.spectateIdx = 0;
    this.jumpscare = null;
    this.ambientT = 15 + Math.random() * 20;
    this.growlT = 10;
    this.voiceNoiseT = 0;
    this.msgFeed = $('feed');
    this.awakeShown = false;
    this.riding = null; // local bike simulation {id, pose, noiseAcc, pending}
    this.hold = null; // {kind, id, t, need}
    this.holdNoiseT = 0;
    this.journalOpen = false;
    this.baseLockChange = this.input.onLockChange;
    this.journalLockChange = (locked) => {
      if (!locked && this.journalOpen) return;
      this.baseLockChange?.(locked);
    };
    this.input.onLockChange = this.journalLockChange;
    this.journalSeen = 1;
    this.lastStage = this.quest.stage;

    // Players
    this.players = new Map();
    this.roster.forEach((r, i) => {
      const p = {
        id: r.id,
        name: r.name,
        index: r.index ?? i,
        color: PLAYER_COLORS[(r.index ?? i) % PLAYER_COLORS.length],
        x: 0,
        z: 0,
        yaw: 0,
        pitch: 0,
        flags: F_FLASH,
        hidden: null,
        alive: true,
        escaped: false,
        tx: 0,
        tz: 0,
        tyaw: 0,
        bikeYaw: 0,
        track: new PoseTrack(),
        view: null,
      };
      this.players.set(r.id, p);
    });
    const meIdx = this.players.get(this.myId)?.index ?? 0;
    this.me = new LocalPlayer(this.level, this.camera, this.audio, {
      noise: (x, z, r, spot) => this.noise(x, z, r, spot),
    });
    this.me.spawnOffset(meIdx);
    for (const p of this.players.values()) {
      const [sx, sz] = this.level.center(this.level.spawnCell);
      const offset = partySpawnOffset(p.index);
      p.x = p.tx = sx + offset.x;
      p.z = p.tz = sz + offset.z;
      if (p.id !== this.myId) {
        p.view = new PlayerView(this.human, p.index, p.name, p.color, this.world.lm.uniforms);
        p.view.root.position.set(p.x, this.level.heightAt(p.x, p.z), p.z);
        this.scene.add(p.view.root);
      }
    }
    // Face the most open direction at spawn.
    this.me.yaw = this.bestSpawnYaw();

    // Lights that follow the camera / remote survivors.
    this.flashlight = new THREE.SpotLight(0xfff1d6, 0, 52, 0.6, 0.3, 1);
    this.flashlight.position.set(0.25, -0.2, 0);
    this.camera.add(this.flashlight);
    this.flashlight.target.position.set(0.08, -0.1, -1);
    this.camera.add(this.flashlight.target);
    if (!this.camera.parent) this.scene.add(this.camera);
    this.remoteLights = [];
    if (this.quality !== 'low') {
      for (let i = 0; i < 3; i++) {
        const l = new THREE.SpotLight(0xfff1d6, 0, 46, 0.55, 0.32, 1);
        this.scene.add(l, l.target);
        this.remoteLights.push(l);
      }
    }

    // Entity
    this.ai = this.isHost ? new MonsterAI(this.level, mulberry32(this.seed ^ 0x51ed)) : null;
    this.mview = new MonsterView(this.human);
    this.mview.root.visible = false;
    this.scene.add(this.mview.root);
    this.mon = { x: 0, z: 0, yaw: 0, s: 'dormant', a: 'idle', v: 0, t: null, tx: 0, tz: 0, tyaw: 0, track: new PoseTrack() };
    this.mbreath = this.audio.lullaby();

    this.bikeT = 8 + Math.random() * 10;
    this.wasBurning = false;

    this.buildHud();
    this.navigation = new NavigationHud(this.level);
  }

  bestSpawnYaw() {
    let best = 0;
    let bestD = -1;
    for (let i = 0; i < 8; i++) {
      const yaw = (i / 8) * Math.PI * 2;
      let d = 0;
      while (d < 30 && this.level.los(this.me.x, this.me.z, this.me.x - Math.sin(yaw) * (d + 0.5), this.me.z - Math.cos(yaw) * (d + 0.5))) d += 0.5;
      // The wet bag should be the first thing in view when there is a choice.
      const b = this.quest.sites.bag;
      const toBag = Math.atan2(-(b.x - this.me.x), -(b.z - this.me.z));
      const facing = Math.cos(toBag - yaw);
      const score = d + facing * 12;
      if (score > bestD) {
        bestD = score;
        best = yaw;
      }
    }
    return best;
  }

  // ---------------- lifecycle ----------------

  begin() {
    if (this.started || this.destroyed) return;
    this.started = true;
    for (const p of this.players.values()) p.heard = performance.now() / 1000;
    this.audio.startAmbience();
    this.showFeed(t('introFeed'));
    document.body.classList.add('ingame');
    $('hud').classList.remove('hidden');
    if (isTouch) $('touch').classList.remove('hidden');
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    if (this.input.onLockChange === this.journalLockChange) this.input.onLockChange = this.baseLockChange;
    this.world.dispose();
    this.level.dynamic = [];
    for (const p of this.players.values()) if (p.view) this.scene.remove(p.view.root);
    for (const l of this.remoteLights) this.scene.remove(l, l.target);
    this.scene.remove(this.mview.root);
    this.camera.remove(this.flashlight, this.flashlight.target);
    this.mbreath?.stop();
    this.audio.stopAmbience();
    this.audio.setTension(0, false);
    $('hud').classList.add('hidden');
    $('touch').classList.add('hidden');
    $('hide-overlay').className = 'hidden';
    $('big').className = 'hidden';
    $('journal').classList.add('hidden');
    $('btn-journal').onclick = null;
    $('btn-spectate-next').onclick = null;
    $('btn-spectate-next').onmousedown = null;
    $('btn-spectate-next').classList.add('hidden');
    $('spectate').classList.add('hidden');
    $('fade').style.opacity = 0;
    $('fade').style.background = '#000';
    $('fade').style.transition = 'none';
    document.body.classList.remove('ingame', 'riding', 'spectating');
    this.scene.traverse((o) => {
      if (o.isMesh && o.parent === null) o.geometry?.dispose();
    });
  }

  defer(fn, delay) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (!this.destroyed) fn();
    }, delay);
    this.timers.add(timer);
    return timer;
  }

  get local() {
    return this.players.get(this.myId);
  }

  // ---------------- networking ----------------

  onMessage(msg, from) {
    if (this.isHost) {
      const sender = this.players.get(from);
      if (sender) sender.heard = performance.now() / 1000;
      if (msg.t === 'st') {
        const p = this.players.get(from);
        if (!p || !p.alive || p.escaped) return;
        p.tx = msg.x;
        p.tz = msg.z;
        p.tyaw = msg.yaw;
        p.pitch = msg.pitch;
        p.flags = msg.f;
        p.talk = msg.v;
        p.ts = msg.ts;
        p.rawBy = msg.b !== undefined ? msg.by : undefined;
        p.track.push(msg.ts, msg.x, msg.z, msg.yaw, p.rawBy);
        // Only the rider the host assigned may move a bike.
        const b = this.quest.bikeOf(from);
        if (b && msg.b === b.id) {
          b.x = msg.x;
          b.z = msg.z;
          b.yaw = msg.by;
        }
      } else if (msg.t === 'noise') {
        if (this.ai) this.ai.hear(msg.x, msg.z, msg.r, this.aiCtx(), msg.spot);
      } else if (msg.t === 'req') this.handleRequest(from, msg);
      return;
    }
    if (msg.t === 'snap') this.applySnap(msg);
    else if (msg.t === 'ev') this.handleEvent(msg);
  }

  playerLeft(id) {
    const p = this.players.get(id);
    if (!p) return;
    if (this.isHost && p.alive && !p.escaped) {
      this.hostEvent({ k: 'left', id });
    }
  }

  send(msg) {
    if (this.isHost) return;
    this.net.send(msg);
  }

  hostEvent(ev) {
    ev.t = 'ev';
    this.net.broadcast(ev);
    this.handleEvent(ev);
  }

  request(req) {
    req.t = 'req';
    if (this.isHost) this.handleRequest(this.myId, req);
    else this.net.send(req);
  }

  noise(x, z, r, spot) {
    if (this.isHost) this.ai?.hear(x, z, r, this.aiCtx(), spot);
    else this.net.send({ t: 'noise', x: +x.toFixed(2), z: +z.toFixed(2), r, spot });
  }

  aiCtx() {
    let n = 0;
    for (const p of this.players.values()) if (p.alive && !p.escaped) n++;
    const hunting = this.quest.hunting;
    // Calling her name wakes her even if the group raced through the quiet start.
    const dreamElapsed = this.quest.dreamAt === null ? 0 : Math.max(0, this.elapsed - this.quest.dreamAt);
    return { fuses: this.quest.threat, power: hunting, playerCount: n, elapsed: hunting ? Math.max(dreamElapsed, GRACE_SECONDS) : dreamElapsed };
  }

  // Where the host believes a player is: its own simulation, or the latest report.
  hostPos(p) {
    return p.id === this.myId ? { x: p.x, z: p.z } : { x: p.tx, z: p.tz };
  }

  actor(p) {
    const { x, z } = this.hostPos(p);
    return { id: p.id, x, z, alive: p.alive && !p.escaped, hidden: p.hidden, riding: this.quest.bikeOf(p.id)?.id ?? null };
  }

  // Host validates client actions.
  handleRequest(from, req) {
    const p = this.players.get(from);
    if (!p || !p.alive || p.escaped || this.over) return;
    if (req.k === 'cord') {
      this.quest.pulse(this.actor(p), req.pad, req.active !== false);
      return;
    }
    if (QUEST_REQUESTS.has(req.k)) {
      const ev = this.quest.validate(req, this.actor(p));
      if (ev?.a === 'bag') ev.at = this.elapsed;
      if (ev) this.hostEvent({ k: 'q', ...ev });
      return;
    }
    if (req.k === 'drop') {
      const d = this.level.drops[req.id];
      if (!d || this.collectedDrops.has(d.id) || p.hidden !== null || this.quest.bikeOf(from)) return;
      // Remote x/z are interpolated for visuals; validate the latest reported
      // position so a moving client can pick up items without waiting for that lerp.
      const { x, z } = this.hostPos(p);
      if (Math.hypot(d.x - x, d.z - z) > PLAYER.interactRange + 0.6 || !this.level.los(x, z, d.x, d.z)) return;
      this.hostEvent({ k: 'drop', id: d.id, by: from, until: this.elapsed + MAP_REVEAL_SECONDS });
      if (d.type === 'cash') this.ai?.hear(d.x, d.z, NOISE.pickup, this.aiCtx(), null);
    } else if (req.k === 'hide') {
      const s = this.level.hides[req.spot];
      if (!s || this.occupied.has(s.id) || p.hidden !== null || this.quest.bikeOf(from)) return;
      const { x, z } = this.hostPos(p);
      if (Math.hypot(s.x - x, s.z - z) > 3) return;
      this.hostEvent({ k: 'hide', id: from, spot: s.id });
      this.ai?.hear(s.x, s.z, NOISE.hideDoor, this.aiCtx(), null);
    } else if (req.k === 'unhide') {
      if (p.hidden === null) return;
      const s = this.level.hides[p.hidden];
      this.hostEvent({ k: 'unhide', id: from, spot: p.hidden });
      if (s) this.ai?.hear(s.x, s.z, NOISE.hideDoor, this.aiCtx(), null);
    }
  }

  // Host: a dead or departed player's bike is left parked and carried items fall
  // where they were last valid, so nobody else gets stuck without them.
  hostDropFor(p) {
    let { x, z } = this.hostPos(p);
    if (p.hidden !== null) {
      const s = this.level.hides[p.hidden];
      if (s) ({ exitX: x, exitZ: z } = s);
    }
    const pos = { x, z };
    this.level.collide(pos, PLAYER.radius);
    for (const ev of this.quest.dropsFor(p.id, pos.x, pos.z)) this.hostEvent({ k: 'q', ...ev });
  }

  handleEvent(ev) {
    const p = this.players.get(ev.id);
    switch (ev.k) {
      case 'q': {
        if (this.quest.apply(ev)) this.onQuestEvent(ev);
        break;
      }
      case 'drop': {
        const d = this.level.drops[ev.id];
        if (!d || this.collectedDrops.has(ev.id)) return;
        this.collectedDrops.add(ev.id);
        this.world.drops.get(ev.id).visible = false;
        const n = this.players.get(ev.by)?.name || '';
        if (d.type === 'map') this.mapUntil = Math.max(this.mapUntil, ev.until);
        if (d.type === 'cash') {
          this.quest.apply({ a: 'money', value: d.value, by: ev.by });
          this.audio.play('pickup', { vol: 0.25, rate: 1.3, pos: [d.x, this.level.heightAt(d.x, d.z) + 0.3, d.z] });
          this.showFeed(t('gotCash', { n, v: money(d.value), w: money(this.quest.wallet) }));
          if (this.quest.journal.length > this.journalSeen) this.journalPing();
          break;
        }
        if (ev.by === this.myId) {
          if (d.type === 'water') {
            this.me.stamina = 1;
            this.me.exhausted = false;
          }
          this.audio.play('pickup', { vol: 0.4 });
        }
        this.showFeed(t(d.type === 'map' ? 'gotMap' : 'gotWater', { n }));
        break;
      }
      case 'hide': {
        if (!p) return;
        p.hidden = ev.spot;
        this.occupied.set(ev.spot, ev.id);
        if (ev.id === this.myId) {
          this.cancelHold();
          this.me.enterHide(this.level.hides[ev.spot]);
          $('hide-overlay').className = this.level.hides[ev.spot].type;
        } else {
          const s = this.level.hides[ev.spot];
          this.audio.play(s.type === 'locker' ? 'latch' : 'creak1', { pos: [s.x, this.level.heightAt(s.x, s.z) + 1, s.z], vol: 0.8, reverb: 0.3 });
        }
        break;
      }
      case 'unhide': {
        if (!p) return;
        this.occupied.delete(ev.spot);
        p.hidden = null;
        if (ev.id === this.myId) {
          this.me.exitHide();
          $('hide-overlay').className = 'hidden';
          $('breath').classList.add('hidden');
          $('touch').querySelector('.t-breath')?.classList.add('hidden');
        } else {
          const s = this.level.hides[ev.spot];
          if (s) {
            this.audio.play(s.type === 'locker' ? 'dooropen' : 'creak2', { pos: [s.x, this.level.heightAt(s.x, s.z) + 1, s.z], vol: 0.8, reverb: 0.3 });
            p.x = p.tx = s.exitX;
            p.z = p.tz = s.exitZ;
            p.track.reset();
          }
        }
        break;
      }
      case 'open': {
        const s = this.level.hides[ev.spot];
        if (s) this.audio.play('metalhit', { pos: [s.x, this.level.heightAt(s.x, s.z) + 1, s.z], vol: 1, reverb: 0.6, rate: 0.8 });
        break;
      }
      case 'kill': {
        if (!p || !p.alive) return;
        if (this.isHost) this.hostDropFor(p);
        p.alive = false;
        if (p.hidden !== null) this.occupied.delete(p.hidden);
        if (ev.id === this.myId) {
          this.endRidingLocal();
          this.cancelHold();
          this.startJumpscare();
        } else {
          this.audio.play('fscream2', { pos: [p.x, this.level.heightAt(p.x, p.z) + 1.5, p.z], vol: 1.2, rate: 0.9, reverb: 0.8, ref: 5 });
          this.showFeed(t('caught', { n: p.name }), true);
          if (p.view) p.view.root.visible = false;
        }
        p.hidden = null;
        break;
      }
      case 'escape': {
        if (!p || p.escaped) return;
        p.escaped = true;
        this.showFeed(t('escaped', { n: p.name }));
        if (ev.id === this.myId) {
          this.endRidingLocal();
          this.localEscaped();
        } else if (p.view) p.view.root.visible = false;
        break;
      }
      case 'left': {
        if (!p) return;
        if (this.isHost) this.hostDropFor(p);
        p.alive = false;
        if (p.hidden !== null) this.occupied.delete(p.hidden);
        p.hidden = null;
        if (p.view) p.view.root.visible = false;
        this.voice?.drop(ev.id);
        this.showFeed(t('left', { n: p.name }));
        break;
      }
      case 'wake': {
        this.world.disturb = 1;
        this.audio.play('femalecry', { vol: 0.4, rate: 1, duration: 5, attack: 0.3, release: 0.8, reverb: 0.35 });
        this.showFeed(t('awake'), true);
        this.awakeShown = true;
        break;
      }
      case 'msfx': {
        // The target already hears the gated laugh with its chase score.
        if (ev.name === 'femalelaugh' && ev.target === this.myId) break;
        const muffled = !this.level.los(this.camera.position.x, this.camera.position.z, this.mon.x, this.mon.z);
        const female = ev.name === 'femalecry' || ev.name === 'femalelaugh';
        this.audio.play(ev.name, {
          pos: [this.mon.x, this.level.heightAt(this.mon.x, this.mon.z) + 2.2, this.mon.z],
          vol: ev.vol ?? (female ? 0.4 : 1),
          rate: female ? 1 : ev.rate ?? 1,
          duration: female ? (ev.name === 'femalelaugh' ? 6.3 : 5) : undefined,
          attack: female ? 0.15 : undefined,
          release: female ? 0.5 : undefined,
          reverb: female ? 0.3 : 0.8,
          muffled,
          ref: 3,
        });
        break;
      }
      case 'over': {
        this.finish(ev);
        break;
      }
    }
    if (this.isHost) this.checkOver();
  }

  // Feedback for a quest event that changed state (runs once per peer).
  onQuestEvent(ev) {
    const q = this.quest,
      L = this.level,
      s = q.sites;
    const who = this.players.get(ev.by)?.name || '?';
    const mine = ev.by === this.myId;
    const at = (p, y = 1) => [p.x, L.heightAt(p.x, p.z) + y, p.z];
    // Hook for A's ritual/organic sound set: audio.questCue(action, info) returning
    // true replaces these placeholder one-shots from the existing sample bank.
    const custom = !!this.audio.questCue?.(ev.a, { ev, mine, stage: q.stage, sites: s });
    const play = (name, opts) => custom || this.audio.play(name, opts);
    switch (ev.a) {
      case 'unlock':
      case 'roomSearch':
      case 'assemble':
      case 'wrongOrder':
      case 'vigil': {
        const h = L.interiors[ev.id] || L.interiors.at(-1),
          p = ev.a === 'unlock' ? h.door : h.desk;
        play(ev.a === 'wrongOrder' ? 'bell' : 'creak2', { vol: 0.65, pos: at(p), reverb: 0.4 });
        if (this.isHost) this.ai?.hear(p.x, p.z, ev.a === 'wrongOrder' ? 35 : 10, this.aiCtx(), null);
        this.showFeed(t(`event_${ev.a}`, { n: who, h: (ev.id ?? L.interiors.length - 1) + 1 }));
        this.puzzleChoices = [];
        break;
      }
      case 'bag':
        L.enterDream();
        play('creak2', { vol: 0.5, rate: 1.4, pos: at(s.bag, 0.3) });
        this.showFeed(t('gotBag', { n: who }));
        break;
      case 'home':
        play('latch', { vol: 0.4, pos: at(s.home) });
        play('creak1', { vol: 0.2, rate: 0.7, pos: at(s.home) });
        this.showFeed(t('gotHome'));
        break;
      case 'machine':
        { const machine = s.machines[ev.id ?? 0];
        play('metallight', { vol: 0.35, rate: 1.5, pos: at(machine, 0.2) });
        if (this.isHost) this.ai?.hear(machine.x, machine.z, 3, this.aiCtx(), null); }
        if (mine) {
          this.me.stamina = 1;
          this.me.exhausted = false;
        }
        this.showFeed(t('gotMachine', { n: who, v: money(PRICE.machine), w: money(q.wallet) }));
        break;
      case 'rent':
        play('latch', { vol: 0.7, pos: at(q.bikes[ev.bike]) });
        this.showFeed(t('rented', { n: who, w: money(q.wallet) }));
        if (mine) this.startRidingLocal(ev.bike);
        break;
      case 'mount':
        play('metallight', { vol: 0.4, rate: 1.2, pos: at(q.bikes[ev.bike], 0.6) });
        if (mine) this.startRidingLocal(ev.bike);
        break;
      case 'park':
        if (mine) this.finishDismount(q.bikes[ev.bike]);
        break;
      case 'dock':
        play('latch', { vol: 0.7, pos: at(q.bikes[ev.bike]) });
        this.showFeed(t('docked', { n: who, v: money(PRICE.deposit), w: money(q.wallet) }));
        if (mine) this.finishDismount(q.bikes[ev.bike], true);
        break;
      case 'ferry':
        play('weird3', { vol: 0.5, rate: 0.6, reverb: 1, muffled: true, pos: at(s.ferry, 1.5) });
        this.showFeed(t('ferryFound'), true);
        break;
      case 'search': {
        const c = s.ferry.containers[ev.id];
        play(c.shape === 'cabinet' ? 'creak1' : c.shape === 'boat' ? 'metallight' : 'creak2', { vol: 0.8, pos: at(c, 0.5), reverb: 0.3 });
        if (this.isHost) this.ai?.hear(c.x, c.z, 9, this.aiCtx(), null);
        this.showFeed(t(`found_${ev.holds}`, { n: who, w: money(q.wallet) }));
        break;
      }
      case 'take':
        if (mine) play('pickup', { vol: 0.45 });
        this.showFeed(t('took', { n: who, i: t(`item_${ev.item}`) }));
        break;
      case 'drop':
        this.showFeed(t('itemDropped', { n: who, i: t(`item_${ev.item}`) }), true);
        break;
      case 'place':
        play('bell', { vol: 0.22, rate: 0.85, pos: at(s.shrine, 1.1), reverb: 0.4 });
        this.showFeed(t('placed', { n: who }));
        break;
      case 'call':
        this.world.collectFuse(0);
        this.incenseShown = true;
        this.world.disturb = 1;
        L.drainLights(5);
        L.drainLights(6);
        play('click', { vol: 0.7, rate: 0.8, pos: at(s.shrine, 1.1) });
        play('moan4', { vol: 1, rate: 0.75, reverb: 1 });
        play('squeal', { vol: 0.7, rate: 0.7, reverb: 1 });
        if (this.isHost) this.ai?.hear(s.shrine.x, s.shrine.z, 80, this.aiCtx(), null);
        this.showFeed(t('called', { n: who }), true);
        this.defer(() => this.showFeed(t('hunt')), 2500);
        break;
      case 'release':
        this.power = true;
        this.world.setPower(true);
        this.world.disturb = 1;
        play('bell', { vol: 0.4, rate: 0.7, reverb: 0.6 });
        play('moan1', { vol: 0.5, rate: 1.1, reverb: 1, muffled: true });
        this.showFeed(t('released', { n: who }));
        if (this.isHost) for (const pl of this.players.values()) if (pl.alive && !pl.escaped) this.hostEvent({ k: 'escape', id: pl.id });
        break;
    }
    if (q.stage !== this.lastStage) {
      this.lastStage = q.stage;
      L.drainLights(q.threat);
      if (q.stage !== 'dawn') this.defer(() => this.showFeed(`→ ${this.objectiveText()}`), 900);
    }
    if (q.journal.length > this.journalSeen) this.journalPing();
  }

  checkOver() {
    if (this.over || !this.isHost) return;
    let active = 0;
    let escaped = 0;
    for (const p of this.players.values()) {
      if (p.escaped) escaped++;
      else if (p.alive) active++;
    }
    if (active > 0) return;
    this.over = true;
    const names = [...this.players.values()].filter((p) => p.escaped).map((p) => p.name);
    const ev = { t: 'ev', k: 'over', win: escaped > 0, time: Math.round(this.elapsed), escaped: names, total: this.players.size };
    this.defer(() => {
      this.net.broadcast(ev);
      this.finish(ev);
    }, 2500);
  }

  finish(ev) {
    this.over = true;
    if (this.finished) return;
    this.finished = true;
    this.audio.setTension(0, false);
    this.onEnd?.(ev);
  }

  // Host -> clients state, ~15 Hz. The quest snapshot is resent whenever it
  // changed and once a second, so a dropped/reordered event self-repairs.
  makeSnap() {
    const ps = [],
      ts = Math.round(performance.now());
    for (const p of this.players.values()) {
      const local = p.id === this.myId;
      // Each pose keeps its author's timestamp (and bike yaw) so receivers can
      // replay it evenly, even though the host re-samples clients here.
      const by = local ? this.riding?.pose.yaw : p.rawBy;
      ps.push([
        p.id,
        +(local ? p.x : p.tx).toFixed(2),
        +(local ? p.z : p.tz).toFixed(2),
        +(local ? p.yaw : p.tyaw).toFixed(2),
        +p.pitch.toFixed(2),
        p.flags,
        p.hidden ?? -1,
        p.alive ? 1 : 0,
        p.escaped ? 1 : 0,
        p.talk ? 1 : 0,
        local ? ts : (p.ts ?? 0),
        by === undefined ? null : +by.toFixed(3),
      ]);
    }
    const snap = {
      t: 'snap',
      ts,
      e: +this.elapsed.toFixed(2),
      m: this.ai.active ? this.ai.snapshot() : null,
      p: ps,
      drops: [...this.collectedDrops],
      mapUntil: this.mapUntil,
    };
    snap.bk = this.quest.bikes.filter((b) => b.rider !== null).map((b) => [b.id, +b.x.toFixed(2), +b.z.toFixed(2), +b.yaw.toFixed(3), b.rider]);
    if (this.quest.seq !== this.sentQSeq || this.snapN++ % NET_HZ === 0) {
      snap.q = this.quest.snapshot();
      this.sentQSeq = this.quest.seq;
    }
    return snap;
  }

  applySnap(s) {
    this.elapsed = s.e;
    for (const id of s.drops || [])
      if (!this.collectedDrops.has(id)) {
        this.collectedDrops.add(id);
        const mesh = this.world.drops.get(id);
        if (mesh) mesh.visible = false;
      }
    this.mapUntil = Math.max(this.mapUntil, s.mapUntil || 0);
    if (s.q && s.q.seq > this.quest.seq) {
      this.quest.restore(s.q);
      if (this.quest.stage !== 'arrive') this.level.enterDream();
      this.reconcileRiding();
      this.lastStage = this.quest.stage;
    }
    for (const [id, x, z, yaw, rider] of s.bk || []) {
      if (rider === this.myId) continue;
      const b = this.quest.bikes[id];
      if (b && b.rider === rider) Object.assign(b, { x, z, yaw });
    }
    if (s.m) {
      // She re-formed elsewhere (director warp): jump there instead of gliding through walls.
      if (s.m.w !== undefined && s.m.w !== this.mon.w) {
        this.mon.w = s.m.w;
        this.mon.x = s.m.x;
        this.mon.z = s.m.z;
        this.mon.track.reset();
      }
      if (this.mon.s === 'dormant') {
        this.mon.x = s.m.x;
        this.mon.z = s.m.z;
        this.mon.track.reset();
      }
      this.mon.track.push(s.ts, s.m.x, s.m.z, s.m.yaw);
      this.mon.tx = s.m.x;
      this.mon.tz = s.m.z;
      this.mon.tyaw = s.m.yaw;
      this.mon.s = s.m.s;
      this.mon.a = s.m.a;
      this.mon.v = s.m.v;
      this.mon.t = s.m.t;
      this.mon.h = s.m.h;
    }
    for (const [id, x, z, yaw, pitch, flags, hidden, alive, escaped, talk, ts, by] of s.p) {
      const p = this.players.get(id);
      if (!p || id === this.myId) continue;
      p.tx = x;
      p.tz = z;
      p.tyaw = yaw;
      p.track.push(ts, x, z, yaw, by ?? undefined);
      p.pitch = pitch;
      p.flags = flags;
      p.talk = talk;
      // Authority on life state comes through events; snapshots only repair drift.
      if (!alive && p.alive) p.alive = false;
      if (escaped && !p.escaped) p.escaped = true;
      p.hidden = hidden >= 0 ? hidden : null;
    }
  }

  // After a wholesale quest restore, make the local bike state agree with the host.
  reconcileRiding() {
    const mine = this.quest.bikeOf(this.myId);
    if (this.riding && (!mine || mine.id !== this.riding.id)) this.endRidingLocal(true);
    else if (!this.riding && mine && this.local.alive && !this.local.escaped) this.startRidingLocal(mine.id);
  }

  // ---------------- bicycle (local rider) ----------------

  startRidingLocal(id) {
    const b = this.quest.bikes[id];
    if (!b || this.riding?.id === id) return;
    this.cancelHold();
    this.riding = { id, pose: { x: b.x, z: b.z, yaw: b.yaw, speed: 0 }, noiseAcc: 0, pending: 0, steer: 0, travel: 0 };
    this.me.crouch = false;
    this.me.x = b.x;
    this.me.z = b.z;
    this.me.yaw = b.yaw;
    this.me.pitch = Math.min(this.me.pitch, -0.05);
    document.body.classList.add('riding');
  }

  // Leave the saddle: move the survivor to a safe spot beside the parked bike.
  finishDismount(b, docked = false) {
    if (!this.riding) return;
    const spot = (docked ? dismountSpot(this.level, { ...b, yaw: b.yaw }) : this.riding.spot) || dismountSpot(this.level, b) || { x: b.x, z: b.z };
    this.endRidingLocal();
    this.me.x = spot.x;
    this.me.z = spot.z;
    this.level.collide(this.me, PLAYER.radius);
  }

  endRidingLocal(keepPosition = false) {
    if (!this.riding) return;
    if (!keepPosition) {
      this.me.x = this.riding.pose.x;
      this.me.z = this.riding.pose.z;
    }
    this.riding = null;
    this.me.eye = PLAYER.eye;
    this.me.lean = 0;
    this.me.speed = 0;
    this.me.vx = this.me.vz = 0;
    document.body.classList.remove('riding');
    $('bike-hud').classList.add('hidden');
  }

  requestDismount() {
    const r = this.riding;
    if (!r || r.pending > 0) return;
    const spot = dismountSpot(this.level, r.pose);
    if (!spot) {
      this.audio.play('uierror', { vol: 0.4 });
      this.showFeed(t('noDismount'));
      return;
    }
    r.spot = spot;
    r.pending = 1.5;
    r.pose.speed = 0;
    this.request({ k: 'park', x: r.pose.x, z: r.pose.z, yaw: r.pose.yaw });
  }

  updateRiding(dt) {
    const r = this.riding,
      b = this.quest.bikes[r.id],
      mv = this.input.move;
    r.pending = Math.max(0, r.pending - dt);
    const frozen = r.pending > 0;
    const wantSprint = this.input.sprint && mv.y < -0.3 && !this.me.exhausted && this.me.stamina > 0 && !frozen;
    if (wantSprint) {
      this.me.stamina = Math.max(0, this.me.stamina - dt / (PLAYER.staminaSeconds * 1.4));
      if (this.me.stamina === 0) this.me.exhausted = true;
    } else {
      this.me.stamina = Math.min(1, this.me.stamina + dt / PLAYER.staminaRegenSeconds);
      if (this.me.stamina > 0.35) this.me.exhausted = false;
    }
    const before = r.pose.yaw;
    r.steer += ((frozen ? 0 : mv.x) - r.steer) * Math.min(1, dt * 10);
    r.pose.y = this.me.groundY;
    const res = stepBike(this.level, r.pose, { throttle: frozen ? -1 : -mv.y, steer: r.steer, sprint: wantSprint }, dt);
    // Keep the view relative to the handlebars, with a limited free look.
    // (stepBike keeps the bike yaw wrapped, so take the short way round.)
    this.me.yaw += wrapAngle(r.pose.yaw - before);
    const off = wrapAngle(this.me.yaw - r.pose.yaw);
    if (Math.abs(off) > 2.1) this.me.yaw -= off - Math.sign(off) * 2.1;
    // Lean the view a touch into the turn, more the faster we carve it.
    const lean = Math.max(-0.07, Math.min(0.07, -(r.pose.turn || 0) * Math.abs(r.pose.speed) * 0.011));
    this.me.lean += (lean - this.me.lean) * Math.min(1, dt * 4);
    this.me.x = r.pose.x;
    this.me.z = r.pose.z;
    this.me.settle(dt);
    this.me.eye += (BIKE.eye - this.me.eye) * Math.min(1, dt * 6);
    this.me.speed = 0;
    this.me.sprinting = wantSprint;
    Object.assign(b, { x: r.pose.x, z: r.pose.z, yaw: r.pose.yaw });
    // Chain, tyres and the odd rattle carry; hard pedalling carries further.
    r.noiseAcc += res.moved;
    r.travel += res.moved;
    if (r.noiseAcc > BIKE.noiseEvery) {
      r.noiseAcc = 0;
      if (!this.audio.questCue?.('bike-chain', { sprint: wantSprint, speed: r.pose.speed }))
        this.audio.play('click', { vol: 0.12, rate: 2.2 + Math.random() * 0.4 });
      this.noise(r.pose.x, r.pose.z, wantSprint ? NOISE.sprintStep - 2 : NOISE.walkStep + 2, null);
    }
    if (res.crashed) {
      if (!this.audio.questCue?.('bike-crash', { speed: r.pose.speed })) this.audio.play('metalhit', { vol: 0.9, rate: 1.2, reverb: 0.3 });
      this.noise(r.pose.x, r.pose.z, 10, null);
      this.me.shake = 0.8;
      this.hit = Math.max(this.hit, 0.35);
    } else if (res.bumped && !this.audio.questCue?.('bike-bump', {})) this.audio.play('metallight', { vol: 0.5, rate: 1.3 });
    this.me.shake = Math.max(0, this.me.shake - dt * 2);
    this.me.applyCamera(this.time);
    const hud = $('bike-hud');
    hud.classList.remove('hidden');
    hud.querySelector('b').textContent = `${Math.round(Math.abs(r.pose.speed) * 3.6)} km/h`;
  }

  // ---------------- per-frame ----------------

  update(dt, actions) {
    this.time += dt;
    if (!this.started) return;
    if (this.isHost && !this.over) this.elapsed += dt;
    else if (!this.isHost) this.elapsed += dt;
    const me = this.local;
    const alive = me.alive && !me.escaped;
    if (alive && !this.jumpscare && actions.map) this.navigation.open = !this.navigation.open;
    if (actions.journal) this.toggleJournal();
    // Parked bikes are solid for people and other bikes; the ridden one is not.
    this.level.dynamic = parkedColliders(this.quest.bikes);

    // Local input
    const [lx, ly] = this.input.takeLook();
    if (alive && !this.jumpscare) {
      this.me.look(lx, ly);
      if (this.riding) {
        if (actions.interact) this.interact();
        // On a solo host the dismount is applied synchronously inside interact().
        if (this.riding) this.updateRiding(dt);
      } else {
        if (actions.crouch && !this.me.hidden) this.me.toggleCrouch();
        const near = this.monsterDistance() < 7.5 && this.mview.root.visible;
        this.me.update(dt, this.input, this.time, near);
        if (actions.interact) this.interact();
        this.updateHold(dt);
      }
      if (actions.flash) this.me.toggleFlash();
      me.x = this.me.x;
      me.gy = this.me.groundY;
      me.z = this.me.z;
      me.yaw = this.me.yaw;
      me.pitch = this.me.pitch;
      me.flags = this.me.flags | (this.riding ? F_BIKE : 0);
      me.talk = this.voice?.level > 0.12;
    } else if (!this.jumpscare && actions.next) this.spectateIdx++;
    if (actions.mute && this.voice) {
      this.voice.setMuted(!this.voice.muted);
      $('mic-ind').classList.toggle('muted', this.voice.muted);
      document.querySelector('[data-act="mic"]')?.classList.toggle('on', !this.voice.muted);
    }

    // Voice loudness is noise too.
    this.voiceNoiseT -= dt;
    if (this.voice && alive && this.voiceNoiseT <= 0) {
      const lv = this.voice.sample();
      $('mic-ind').classList.toggle('talk', lv > 0.12);
      if (lv > 0.3) {
        this.voiceNoiseT = 0.5;
        const src = this.me.hidden;
        this.noise(src ? src.x : me.x, src ? src.z : me.z, 3 + lv * 11, src ? src.id : null);
      } else this.voiceNoiseT = 0.1;
    }

    // Replay remote survivors slightly in the past (interp.js), so their
    // walking and riding stays even when network packets arrive bunched.
    const k = 1 - Math.exp(-dt * 10),
      nowMs = performance.now();
    for (const p of this.players.values()) {
      if (p.id === this.myId) continue;
      if (p.track.sample(p, nowMs, dt)) continue;
      p.x += (p.tx - p.x) * k;
      p.z += (p.tz - p.z) * k;
      p.yaw += angleDiff(p.tyaw, p.yaw) * k;
    }
    if (this.isHost) {
      if (!this.over) {
        // A peer whose tab died may never fire PeerJS 'close'; silence means gone,
        // so its bike and quest items are released instead of stuck forever.
        // Wall clock, not game time: dt is clamped when the host's frame rate drops.
        const now = performance.now() / 1000;
        for (const p of this.players.values())
          if (p.id !== this.myId && p.alive && !p.escaped && now - (p.heard ?? now) > SILENT_SECONDS) {
            this.hostEvent({ k: 'left', id: p.id });
            this.net.kick?.(p.id);
          }
        const list = [...this.players.values()].map((p) => ({
          id: p.id,
          x: p.id === this.myId ? p.x : p.tx,
          z: p.id === this.myId ? p.z : p.tz,
          alive: p.alive,
          escaped: p.escaped,
          hidden: p.hidden,
          crouch: !!(p.flags & F_CROUCH),
          // A bike lamp is always on; riders are easier to spot.
          flash: !!(p.flags & F_FLASH) || !!(p.flags & F_BIKE),
          riding: !!this.quest.bikeOf(p.id),
        }));
        this.ai.update(dt, list, this.aiCtx());
        const progress = this.quest.tick(dt, list);
        if (progress) this.hostEvent({ k: 'q', ...progress });
        const reached = this.quest.ferryReached(list);
        if (reached) this.hostEvent({ k: 'q', ...reached });
        if (this.ai.active && this.ai.state === 'wander') {
          this.growlT -= dt;
          if (this.growlT <= 0) {
            this.growlT = 8 + this.rng() * 14;
            this.ai.emit({ type: 'sfx', name: 'growl', rate: 0.55 + this.rng() * 0.2 });
          }
        }
        for (const e of this.ai.takeEvents()) {
          if (e.type === 'kill') this.hostEvent({ k: 'kill', id: e.id, spot: e.spot });
          else if (e.type === 'wake') this.hostEvent({ k: 'wake' });
          else if (e.type === 'open') this.hostEvent({ k: 'open', spot: e.spot });
          else if (e.type === 'sfx') {
            // Generic AI cues use the prepared female horror performances.
            const n = e.name === 'growl' ? 'femalecry' : e.name === 'roar' ? 'femalelaugh' : e.name;
            this.hostEvent({ k: 'msfx', name: n, rate: e.rate, target: this.ai.targetId });
          }
        }
        const sn = this.ai.snapshot();
        Object.assign(this.mon, { x: sn.x, z: sn.z, yaw: sn.yaw, s: sn.s, a: sn.a, v: sn.v, t: sn.t, h: sn.h });
      }
    } else {
      if (this.mon.s !== 'dormant' && !this.mon.track.sample(this.mon, nowMs, dt)) {
        this.mon.x += (this.mon.tx - this.mon.x) * k;
        this.mon.z += (this.mon.tz - this.mon.z) * k;
        this.mon.yaw += angleDiff(this.mon.tyaw, this.mon.yaw) * k;
      }
    }

    // Network send
    this.netT -= dt;
    if (this.netT <= 0) {
      this.netT = 1 / NET_HZ;
      if (this.isHost) this.net.broadcast(this.makeSnap());
      else if (alive) {
        const st = { t: 'st', ts: Math.round(performance.now()), x: +me.x.toFixed(2), z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(2), pitch: +me.pitch.toFixed(2), f: me.flags, v: me.talk ? 1 : 0 };
        if (this.riding) {
          st.b = this.riding.id;
          st.by = +this.riding.pose.yaw.toFixed(3);
        }
        this.net.send(st);
      }
    }

    this.updateMonsterView(dt);
    if (!alive && !this.jumpscare) this.updateSpectator(dt);
    this.updateJumpscare(dt);

    // Lights & world
    if (this.quest.incense && !this.incenseShown) {
      this.incenseShown = true;
      this.world.collectFuse(0);
    }
    if (this.quest.stage === 'dawn' && !this.power) {
      this.power = true;
      this.world.setPower(true);
    }
    // The peripheral white figure (A's local apparition) gets a sting the moment
    // it appears, positioned where it stands; fear jumps so the heartbeat answers.
    const ap = this.world.apparitions;
    if (ap?.active && ap.active !== this.seenApparition) {
      this.seenApparition = ap.active;
      const p = ap.root.position;
      if (this.audio.event?.('apparition', { pos: [p.x, p.y + 1.5, p.z], ref: 10, maxDistance: 90 })) this.fear = Math.max(this.fear, 0.45);
    }
    this.props.update(this.time, dt, this.players, this.myId, this.riding ? { ...this.riding.pose, steer: this.riding.steer, y: this.me.groundY } : null);
    // After props.update so riders sit on this frame's bike pose.
    this.updateRemoteViews(dt);
    this.world.monsterPos = this.mon.s !== 'dormant' ? this.mon : null;
    this.world.update(this.time, this.camera.position);
    const watched = !alive && !this.jumpscare ? this.spectateTarget() : null;
    const flashOn = !this.jumpscare && (alive ? this.me.flash && !this.me.hidden : watched && watched.hidden === null && !!(watched.flags & F_FLASH));
    this.flashlight.intensity = flashOn ? 46 * (0.94 + Math.random() * 0.06) : 0;
    const riverX = this.level.bridge ? Math.min(Math.abs(this.camera.position.x - this.level.bridge.x0), Math.abs(this.camera.position.x - this.level.bridge.x1)) : 99;
    const onRiver = this.camera.position.x > this.level.bridge.x0 && this.camera.position.x < this.level.bridge.x1;
    this.audio.setRiver(onRiver ? 1 : Math.max(0, 1 - riverX / 14));

    this.updateAudio(dt);
    this.updateHud(dt);
  }

  // ---------------- interaction ----------------

  interact() {
    const target = this.interactTarget;
    if (!target) return;
    if (HOLD_KINDS[target.kind]) {
      // Starts on press; updateHold() completes it while the button stays down.
      this.hold = { kind: target.kind, id: target.id, t: 0, need: HOLD_KINDS[target.kind] };
      this.holdNoiseT = 0;
      return;
    }
    switch (target.kind) {
      case 'assemble':
        this.puzzleChoices = [];
        this.setJournalOpen(true);
        return;
      case 'drop':
        return this.request({ k: 'drop', id: target.id });
      case 'hide':
        return this.request({ k: 'hide', spot: target.id });
      case 'unhide':
        return this.request({ k: 'unhide' });
      case 'machine':
        return this.request({ k: 'machine', id: target.id });
      case 'rent':
        return this.request({ k: 'rent', station: target.id });
      case 'mount':
        return this.request({ k: 'mount', bike: target.id });
      case 'take':
        return this.request({ k: 'take', item: target.id });
      case 'place':
        return this.request({ k: 'place' });
      case 'dock':
        return this.request({ k: 'dock' });
      case 'dismount':
        return this.requestDismount();
    }
    if (INFO_KINDS.has(target.kind)) this.audio.play('uierror', { vol: 0.4 });
  }

  cancelHold() {
    if (this.hold?.kind === 'cord') this.request({ k: 'cord', active: false });
    this.hold = null;
    $('hold').classList.add('hidden');
  }

  updateHold(dt) {
    const h = this.hold;
    if (!h) return;
    const it = this.findInteractTarget();
    if (!this.input.interactHeld || !it || it.kind !== h.kind || it.id !== h.id || this.me.hidden) return this.cancelHold();
    h.t += dt;
    if (h.kind === 'cord') {
      h.pulse = (h.pulse || 0) - dt;
      if (h.pulse <= 0) {
        h.pulse = 0.2;
        this.request({ k: 'cord', pad: h.id });
      }
      const bar = $('hold');
      bar.classList.remove('hidden');
      bar.firstElementChild.style.width = `${Math.min(100, (this.quest.vigilProgress / 12) * 100)}%`;
      return;
    }
    // Rummaging and calling out are loud; the ritual call is loudest.
    this.holdNoiseT -= dt;
    if (this.holdNoiseT <= 0 && (h.kind === 'search' || h.kind === 'roomSearch' || h.kind === 'call')) {
      this.holdNoiseT = 0.8;
      this.noise(this.me.x, this.me.z, h.kind === 'call' ? 22 : 7, null);
      if (h.kind === 'call' && !this.audio.questCue?.('call-hold', { t: h.t, need: h.need }))
        this.audio.play('weird1', { vol: 0.25, rate: 0.5 + h.t * 0.05, reverb: 1 });
    }
    const bar = $('hold');
    bar.classList.remove('hidden');
    bar.firstElementChild.style.width = `${Math.min(100, (h.t / h.need) * 100)}%`;
    if (h.t >= h.need) {
      this.cancelHold();
      if (h.kind === 'unlock') this.request({ k: 'unlock', id: h.id });
      else if (h.kind === 'roomSearch') this.request({ k: 'roomSearch', id: this.quest.house, slot: h.id });
      else if (h.kind === 'bag') this.request({ k: 'bag' });
      else if (h.kind === 'home') this.request({ k: 'home' });
      else if (h.kind === 'search') this.request({ k: 'search', id: h.id });
      else if (h.kind === 'call') this.request({ k: 'call' });
      else if (h.kind === 'release') this.request({ k: 'release', spot: h.id });
    }
  }

  findInteractTarget() {
    if (this.me.hidden) return { kind: 'unhide' };
    const q = this.quest,
      s = q.sites;
    if (this.riding) {
      const station = q.nearestStation(this.me), front = q.stationFront(station);
      // Offer the return only after a ride, so E right after renting means "get off".
      if (this.riding.travel > 8 && Math.hypot(front.x - this.me.x, front.z - this.me.z) < RANGE.station && q.freeSlot(station) >= 0) return { kind: 'dock' };
      return { kind: 'dismount' };
    }
    const fx = -Math.sin(this.me.yaw);
    const fz = -Math.cos(this.me.yaw);
    let best = null;
    let bestScore = Infinity;
    const consider = (kind, id, x, z, range) => {
      const dx = x - this.me.x;
      const dz = z - this.me.z;
      const d = Math.hypot(dx, dz);
      if (d > range) return;
      const dot = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
      if (dot < 0.35) return;
      const score = d * (2 - dot);
      if (score < bestScore && this.level.los(this.me.x, this.me.z, x - (dx / (d || 1)) * 0.45, z - (dz / (d || 1)) * 0.45)) {
        bestScore = score;
        best = { kind, id };
      }
    };
    const R = PLAYER.interactRange;
    for (const d of this.level.drops) if (!this.collectedDrops.has(d.id)) consider('drop', d.id, d.x, d.z, R + 0.3);
    for (const h of this.level.hides) if (!this.occupied.has(h.id)) consider('hide', h.id, h.x, h.z, R + 0.4);
    if (q.stage === 'arrive') consider('bag', 0, s.bag.x, s.bag.z, RANGE.bag - 0.2);
    if (q.stage === 'home') { const h = q.homeFront(); consider('home', 0, h.x, h.z, RANGE.home - 0.2); }
    s.machines.forEach((m, i) => {
      const kind = q.shakenMachines.includes(i) ? 'machineEmpty' : q.wallet >= PRICE.machine ? 'machine' : 'machinePoor';
      consider(kind, i, m.x, m.z, RANGE.machine + 0.3);
    });
    s.stations.forEach((station, i) => { if (q.bikes.some((b) => b.locked && q.slots[b.slot].station === i)) {
      const kind = q.wallet >= PRICE.bike ? 'rent' : 'stationPoor';
      consider(kind, i, station.x, station.z, RANGE.station);
    } });
    for (const b of q.bikes) if (!b.locked && b.rider === null) consider('mount', b.id, b.x, b.z, RANGE.mount - 0.2);
    if (!['arrive', 'home', 'bike'].includes(q.stage)) for (const c of s.ferry.containers) if (!q.searched.includes(c.id)) consider('search', c.id, c.x, c.z, RANGE.search);
    for (const [name, it] of Object.entries(q.items)) if (it.ground) consider('take', name, it.x, it.z, RANGE.item - 0.2);
    if (q.stage === 'interiors') {
      const h = this.level.interiors[q.house];
      if (!q.unlocked.includes(h.id)) consider(q.holderOf('key') === this.myId ? 'unlock' : 'doorNeed', h.id, h.door.outside.x, h.door.outside.z, 2.8);
      else
        for (const slot of q.requiredSearches()) {
          const p = h.searches[slot];
          if (!q.evidence.includes(`${h.id}:${slot}`)) consider('roomSearch', slot, p.x, p.z, 2.0);
        }
    }
    if (q.stage === 'assemble') {
      const p = this.level.interiors.at(-1).desk;
      consider('assemble', 0, p.x, p.z, 2.2);
    }
    if (q.stage === 'vigil') for (const [i, p] of this.level.interiors.at(-1).pads.entries()) consider('cord', i, p.x, p.z, 1.6);
    if (q.stage === 'shrine') consider(q.holderOf('hairpin') === this.myId ? 'place' : 'shrineNeed', 0, s.shrine.x, s.shrine.z, RANGE.shrine - 0.2);
    if (q.stage === 'call') consider(q.holderOf('lantern') === this.myId ? 'call' : 'callNeed', 0, s.shrine.x, s.shrine.z, RANGE.shrine - 0.2);
    if (q.stage === 'release')
      for (const r of s.release) consider(q.holderOf('lantern') === this.myId ? 'release' : 'releaseNeed', r.id, r.x, r.z, RANGE.release - 0.2);
    return best;
  }

  promptText(it) {
    const q = this.quest;
    const holder = (item) => this.players.get(q.holderOf(item))?.name || t('nobody');
    switch (it.kind) {
      case 'roomSearch':
        return t('prompt_roomSearch', { r: Math.floor(it.id / 2) + 1 });
      case 'doorNeed':
        return t('prompt_doorNeed', { n: holder('key') });
      case 'unlock':
        return t('prompt_unlock', { h: it.id + 1 });
      case 'cord':
        return t('prompt_cord', { n: q.quorum([...this.players.values()]) });
      case 'drop': {
        const d = this.level.drops[it.id];
        return d.type === 'cash' ? t('pickCash', { v: money(d.value) }) : t(d.type === 'map' ? 'pickMap' : 'pickWater');
      }
      case 'hide':
        return this.level.hides[it.id].type === 'locker' ? t('hideLocker') : t('hideDesk');
      case 'unhide':
        return t('leaveHide');
      case 'rent':
        return t('promptRent', { v: money(PRICE.bike), w: money(q.wallet) });
      case 'stationPoor':
        return t('promptPoor', { v: money(PRICE.bike), w: money(q.wallet) });
      case 'mount':
        return t('promptMount');
      case 'dock':
        return t('promptDock', { v: money(PRICE.deposit) });
      case 'dismount':
        return t('promptDismount');
      case 'take':
        return t('promptTake', { i: t(`item_${it.id}`) });
      case 'shrineNeed':
        return t('promptShrineNeed', { n: holder('hairpin') });
      case 'callNeed':
        return t('promptCallNeed', { n: holder('lantern') });
      case 'releaseNeed':
        return t('promptReleaseNeed', { n: holder('lantern') });
      case 'search': {
        const shape = q.sites.ferry.containers[it.id].shape;
        return t('promptSearch', { o: t(`shape_${shape}`) });
      }
      default:
        return t(`prompt_${it.kind}`);
    }
  }

  monsterDistance() {
    if (this.mon.s === 'dormant') return Infinity;
    return Math.hypot(this.mon.x - this.camera.position.x, this.mon.z - this.camera.position.z);
  }

  updateRemoteViews(dt) {
    let li = 0;
    for (const p of this.players.values()) {
      const v = p.view;
      if (!v) continue;
      const visible = p.alive && !p.escaped && p.hidden === null;
      v.root.visible = visible;
      if (!visible) continue;
      const gy = (p.gy = this.level.surfaceAt(p.x, p.z, p.gy));
      const crouch = p.flags & F_CROUCH;
      // Riders sit on the rendered bike (posed by props.update this frame).
      const bike = p.flags & F_BIKE ? this.props.bikeViewOf(p.id) : null;
      const lit = v.pose({
        dt,
        x: p.x,
        y: gy,
        z: p.z,
        yaw: p.yaw,
        pitch: p.pitch,
        bikeYaw: p.bikeYaw,
        crouch,
        flash: !!(p.flags & F_FLASH),
        bike,
        eye: this.camera.position,
      });
      const watched = (!this.local.alive || this.local.escaped) && this.spectateTarget()?.id === p.id && !this.jumpscare;
      if (watched) v.root.visible = false;
      if (lit && !watched && li < this.remoteLights.length) {
        const l = this.remoteLights[li++];
        l.position.copy(v.lightOrigin);
        l.target.position.copy(v.lightOrigin).addScaledVector(v.lightDir, 5);
        l.intensity = bike ? 34 : 42;
      }
    }
    for (; li < this.remoteLights.length; li++) this.remoteLights[li].intensity = 0;
  }

  updateMonsterView(dt) {
    const mv = this.mview;
    const m = this.mon;
    if (m.s === 'dormant') {
      mv.root.visible = false;
      return;
    }
    if (this.jumpscare) return;
    mv.root.visible = true;
    m.gy = this.level.surfaceAt(m.x, m.z, m.gy);
    mv.root.position.set(m.x, m.gy, m.z);
    mv.root.rotation.y = m.yaw;
    // She glides: one hanging idle pose, leaning further into faster movement.
    const target = m.a === 'run' ? 1 : m.a === 'walk' ? 0.3 : 0;
    mv.speedFactor += (target - mv.speedFactor) * Math.min(1, dt * 3);
    mv.play('idle', 0.4, 0.5);
    mv.update(dt);
  }

  spectateTarget() {
    const list = [...this.players.values()].filter((p) => p.alive && !p.escaped && p.id !== this.myId);
    if (!list.length) return null;
    return list[((this.spectateIdx % list.length) + list.length) % list.length];
  }

  updateSpectator() {
    const p = this.spectateTarget();
    const lbl = $('spectate');
    lbl.classList.remove('hidden');
    document.body.classList.add('spectating');
    $('btn-spectate-next').classList.toggle('hidden', !p);
    if (!p) {
      lbl.textContent = t('spectateWaiting');
      return;
    }
    lbl.innerHTML = `${t('spectating', { n: escapeHtml(p.name) })}<small>${t('nextHint')}</small>`;
    const crouch = p.flags & F_CROUCH;
    if (p.hidden !== null && this.level.hides[p.hidden]) {
      const s = this.level.hides[p.hidden];
      const back = s.type === 'locker' ? 0.05 : -0.15;
      this.camera.position.set(s.x + s.nx * back, this.level.heightAt(s.x, s.z) + (s.type === 'locker' ? 1.55 : 0.42), s.z + s.nz * back);
      $('hide-overlay').className = s.type;
    } else {
      // Follow their eyes: a trailing camera could land behind a wall in a
      // narrow room, while the dead player's flashlight was always disabled.
      const eye = p.flags & F_BIKE ? BIKE.eye : crouch ? PLAYER.crouchEye : PLAYER.eye;
      this.camera.position.set(p.x, eye + (p.gy ?? this.level.heightAt(p.x, p.z)), p.z);
      $('hide-overlay').className = 'hidden';
    }
    this.camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
  }

  startJumpscare() {
    if (this.journalOpen) this.setJournalOpen(false);
    this.navigation.open = false;
    this.me.hidden = null;
    this.jumpscare = { t: 0 };
    this.input.resetTouchState();
    const mv = this.mview;
    mv.root.visible = true;
    const cam = this.camera;
    const fx = -Math.sin(this.me.yaw);
    const fz = -Math.cos(this.me.yaw);
    mv.root.position.set(cam.position.x + fx * 0.75, cam.position.y - MONSTER_FACE_Y, cam.position.z + fz * 0.75);
    mv.root.rotation.y = Math.atan2(-fx, -fz);
    mv.play('attack', 0.05, 1.2);
    this.me.pitch = 0.12;
    this.me.camOverride = false;
    mv.reveal(true);
    mv.speedFactor = 1;
    this.audio.play('fscream1', { vol: 1.8, rate: 0.95, reverb: 0.6 });
    this.audio.play('squeal', { vol: 1.0, rate: 1.1 });
    this.audio.play('glitch3', { vol: 0.8 });
    this.hit = 1;
    $('hide-overlay').className = 'hidden';
    $('breath').classList.add('hidden');
  }

  updateJumpscare(dt) {
    const j = this.jumpscare;
    if (!j) return;
    j.t += dt;
    const cam = this.camera;
    this.mview.update(dt);
    if (j.t < 1.4) {
      this.me.shake = 1.5;
      this.me.applyCamera(this.time);
      // Lunge in.
      const fx = -Math.sin(this.me.yaw);
      const fz = -Math.cos(this.me.yaw);
      const d = Math.max(0.35, 0.75 - j.t * 0.6);
      this.mview.root.position.x = cam.position.x + fx * d;
      this.mview.root.position.z = cam.position.z + fz * d;
      this.hit = Math.max(this.hit, 0.6 + Math.random() * 0.4);
    } else if (j.t < 1.5) {
      $('fade').style.transition = 'none';
      $('fade').style.opacity = 1;
      this.mview.root.visible = false;
      this.mview.reveal(false);
      this.me.shake = 0;
    } else if (j.t < 4.2) {
      if (!j.shown) {
        j.shown = true;
        const big = $('big');
        big.textContent = t('youDied');
        big.className = '';
        this.audio.play('glitch1', { vol: 0.4 });
      }
    } else {
      $('big').className = 'hidden';
      $('fade').style.transition = 'opacity 0.8s';
      $('fade').style.opacity = 0;
      this.jumpscare = null;
      this.deadFx = 1;
    }
  }

  localEscaped() {
    this.me.hidden = null;
    this.cancelHold();
    // The result panel owns the conclusion. No delayed DOM writes from this
    // round may cover the result or a replay started from its menu.
  }

  updateAudio(dt) {
    this.audio.updateListener(this.camera);
    const d = this.monsterDistance();
    const m = this.mon;
    const meAlive = this.local.alive && !this.local.escaped;
    // Positional crying while she is calm; laughter takes over in pursuit.
    const pursuing = ['alert', 'chase', 'grab', 'feed'].includes(m.s);
    if (this.mbreath) {
      if (d < 32 && meAlive && !this.over && !this.jumpscare && !pursuing) {
        this.mbreath.setPos(m.x, this.level.heightAt(m.x, m.z) + 1.6, m.z);
        this.mbreath.setVol(1 - d / 32);
        this.mbreath.setMuffled(!this.level.los(this.camera.position.x, this.camera.position.z, m.x, m.z));
      } else this.mbreath.setVol(0);
    }
    // Fear
    let fear = 0;
    if (meAlive && d < 18) {
      const vis = this.level.los(this.camera.position.x, this.camera.position.z, m.x, m.z);
      fear = (1 - d / 18) * (vis ? 1 : 0.55);
    }
    const chasingMe = m.s === 'chase' && m.t === this.myId;
    if (chasingMe) fear = Math.max(fear, 0.65);
    if (meAlive && this.quest.hunting) fear = Math.max(fear, 0.3);
    this.fear += (fear - this.fear) * Math.min(1, dt * 2);
    const targeted = (m.s === 'alert' || m.s === 'chase') && m.t === this.myId;
    const grabbed = m.s === 'grab' && this.local.hidden !== null && m.h === this.local.hidden;
    this.audio.setTension(this.fear, meAlive && !this.over && !this.jumpscare && (targeted || grabbed));
    this.audio.updateMusic(!meAlive || this.over || !!this.jumpscare || targeted || grabbed || this.fear > 0.28);
    if (meAlive) this.audio.heartbeat(dt, this.fear);

    // Objective bells are one-shot event feedback, never a repeating locator.
    // Dragon fire bursts roar.
    const burning = this.world.dragon.fireLevel > 0.5;
    if (burning && !this.wasBurning) {
      const mo = this.world.dragon.mouth;
      this.audio.fireWhoosh(mo.x, mo.y, mo.z);
    }
    this.wasBurning = burning;
    // Distant unsettling sounds
    this.ambientT -= dt;
    if (this.ambientT <= 0) {
      this.ambientT = 20 + Math.random() * 35;
      const a = Math.random() * Math.PI * 2;
      const r = 20 + Math.random() * 15;
      const bridge = this.level.bridge;
      const bankX = Math.abs(this.camera.position.x - bridge.x0) < Math.abs(this.camera.position.x - bridge.x1) ? bridge.x0 : bridge.x1;
      const nearRiver = this.camera.position.x > bridge.x0 - 45 && this.camera.position.x < bridge.x1 + 45;
      if (meAlive && !this.over && !pursuing && nearRiver && d > 32) {
        const z = this.camera.position.z + Math.sin(a) * 12;
        this.audio.play('femalecry', {
          pos: [bankX, this.level.heightAt(bankX, z) + 1.6, z],
          vol: 0.4, rate: 1, duration: 9, attack: 0.5, release: 1.2,
          reverb: 0.35, ref: 8, maxDistance: 90,
        });
      } else if (meAlive && !this.over && !pursuing && !nearRiver) {
        this.audio.play(`bark${1 + ((Math.random() * 2) | 0)}`, {
          pos: [this.camera.position.x + Math.cos(a) * r, 2, this.camera.position.z + Math.sin(a) * r],
          vol: 0.4, rate: 0.85 + Math.random() * 0.2, reverb: 0.3, muffled: true, ref: 8,
        });
      }
    }
    this.bikeT -= dt;
    if (this.bikeT <= 0 && this.quest.stage === 'arrive') {
      this.bikeT = 15 + Math.random() * 25;
      const a = Math.random() * Math.PI * 2;
      const r = 60 + Math.random() * 40;
      this.audio.motorbike(this.camera.position.x + Math.cos(a) * r, this.camera.position.z + Math.sin(a) * r, -Math.sin(a) * 14, Math.cos(a) * 14);
    }
    this.hit = Math.max(0, this.hit - dt * 1.5);
    this.deadFx = meAlive ? 0 : Math.max(this.deadFx, this.jumpscare ? 0 : 0.6);
  }

  // ---------------- HUD ----------------

  buildHud() {
    const next = $('btn-spectate-next');
    next.onmousedown = e => e.stopPropagation();
    next.onclick = () => {
      if (!isTouch && this.input.enabled && !this.jumpscare && (!this.local.alive || this.local.escaped)) this.spectateIdx++;
    };
    $('feed').innerHTML = '';
    $('spectate').classList.add('hidden');
    $('mic-ind').classList.toggle('hidden', !this.voice?.stream);
    $('mic-ind').classList.toggle('muted', !!this.voice?.muted);
    $('journal').classList.add('hidden');
    $('hold').classList.add('hidden');
    $('bike-hud').classList.add('hidden');
    $('btn-journal').onclick = (e) => {
      e.stopPropagation();
      this.toggleJournal();
    };
    this.updateInventory();
    this.updateObjective();
  }

  setJournalOpen(open) {
    this.journalOpen = open;
    if (open) {
      this.cancelHold();
      this.input.resetTouchState();
      this.input.keys?.clear();
      this.input.releaseLock?.();
    } else if (!isTouch) this.input.requestLock?.();
    this.journalSeen = this.quest.journal.length;
    $('btn-journal').classList.remove('new');
    this.renderJournal();
    if (open && this.quest.stage === 'assemble') $('journal').querySelector('[data-choice]')?.focus({ preventScroll: true });
  }

  toggleJournal() {
    if (!this.local.alive || this.local.escaped || this.jumpscare) return;
    this.setJournalOpen(!this.journalOpen);
  }

  journalPing() {
    if (!this.journalOpen) $('btn-journal').classList.add('new');
    else this.renderJournal();
  }

  renderJournal() {
    const el = $('journal');
    const focused = document.activeElement?.dataset?.choice;
    el.ontouchstart = el.ontouchmove = el.ontouchend = (e) => e.stopPropagation();
    el.onkeydown = (e) => {
      if (['Tab', 'Enter', ' '].includes(e.key)) e.stopPropagation();
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        this.setJournalOpen(false);
      }
    };
    el.classList.toggle('hidden', !this.journalOpen);
    if (!this.journalOpen) return;
    const entries = [...this.quest.journal]
      .reverse()
      .map((id) => {
        if (id.startsWith('clue:')) {
          const [, h, slot] = id.split(':');
          return `<article><h3>${escapeHtml(t('clueTitle', { h: +h + 1, r: Math.floor(+slot / 2) + 1 }))}</h3><p>${escapeHtml(t(`clue_${slot}`))}</p></article>`;
        }
        return `<article><h3>${escapeHtml(t(`jt_${id}`))}</h3><p>${escapeHtml(t(`j_${id}`))}</p></article>`;
      })
      .join('');
    const puzzle =
      this.quest.stage === 'assemble'
        ? `<section class="quest-puzzle"><p>${escapeHtml(t('puzzleHint'))}</p><p>${(this.puzzleChoices || []).map((k) => escapeHtml(t(`choice_${k}`))).join(' → ')}</p><div>${['bell', 'depart', 'sink'].map((k) => `<button type="button" data-choice="${k}">${escapeHtml(t(`choice_${k}`))}</button>`).join('')}<button type="button" data-choice="reset">${escapeHtml(t('resetOrder'))}</button></div></section>`
        : '';
    el.innerHTML = `<header><strong>${escapeHtml(t('journal'))}</strong><small>${escapeHtml(t('journalHint'))}</small></header><div class="now">${escapeHtml(this.objectiveText())}</div>${puzzle}${entries}`;
    for (const button of el.querySelectorAll('[data-choice]'))
      button.onclick = (e) => {
        e.stopPropagation();
        const k = button.dataset.choice;
        if (k === 'reset') this.puzzleChoices = [];
        else if (!(this.puzzleChoices || []).includes(k)) (this.puzzleChoices ||= []).push(k);
        if (this.puzzleChoices.length === 3) {
          this.request({ k: 'assemble', order: this.puzzleChoices.join(',') });
          this.puzzleChoices = [];
          this.setJournalOpen(false);
        }
        this.renderJournal();
      };
    if (focused) el.querySelector(`[data-choice="${focused}"]`)?.focus({ preventScroll: true });
  }

  objectiveText() {
    const q = this.quest;
    const holder = (item) => this.players.get(q.holderOf(item))?.name;
    switch (q.stage) {
      case 'interiors':
        return t('obj_interiors', {
          h: q.house + 1,
          total: this.level.interiors.length,
          c: q.evidence.filter((k) => k.startsWith(`${q.house}:`)).length,
          need: q.evidenceBudget,
        });
      case 'vigil':
        return t('obj_vigil', { n: q.quorum([...this.players.values()]), s: Math.floor(q.vigilProgress) });
      case 'bike':
        return t('obj_bike', { w: money(q.wallet) });
      case 'search':
        return t('obj_search', { c: q.searched.length });
      case 'shrine':
        return holder('hairpin') ? t('obj_shrine', { n: holder('hairpin') }) : t('obj_shrineLost');
      case 'call':
        return holder('lantern') ? t('obj_call', { n: holder('lantern') }) : t('obj_lanternLost');
      case 'release':
        return holder('lantern') ? t('obj_release', { n: holder('lantern') }) : t('obj_lanternLost');
      default:
        return t(`obj_${q.stage}`);
    }
  }

  updateObjective() {
    const o = $('objective');
    let text = this.objectiveText();
    const grace = this.aiCtx().elapsed;
    if (this.quest.stage !== 'arrive' && grace < GRACE_SECONDS && this.quest.stage !== 'dawn') text += ` · ${t('graceLeft', { s: Math.ceil(GRACE_SECONDS - grace) })}`;
    if (o.textContent !== text) o.textContent = text;
  }

  updateInventory() {
    const q = this.quest;
    const mine = q.carried(this.myId).map((k) => (k === 'lantern' && q.items.lantern.lit ? t('item_lanternLit') : t(`item_${k}`)));
    const html = `<span class="cash">${money(q.wallet)}</span>${mine.map((m) => `<span>${escapeHtml(m)}</span>`).join('')}`;
    const el = $('inv');
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  showFeed(text, danger = false) {
    const d = document.createElement('div');
    d.textContent = text;
    if (danger) d.style.color = 'var(--danger)';
    this.msgFeed.appendChild(d);
    this.defer(() => d.remove(), 6000);
  }

  updateHud() {
    const me = this.local;
    const alive = me.alive && !me.escaped;
    // The E target stays per-frame (presses act on it); only the DOM text and
    // bars are refreshed at 20 Hz, since per-frame DOM writes cost phones heat.
    this.interactTarget = alive && !this.jumpscare ? this.findInteractTarget() : null;
    if (this.time < (this.hudNext || 0)) return;
    this.hudNext = this.time + 0.05;
    this.navigation.update(this);
    const sec = Math.floor(this.elapsed);
    $('clock').textContent = `${String((sec / 60) | 0).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    this.updateObjective();
    this.updateInventory();
    if (this.journalOpen && this.time - (this.journalT || 0) > 0.5) {
      this.journalT = this.time;
      this.renderJournal();
    }
    const prompt = $('prompt');
    const breathBtn = $('touch').querySelector('.t-breath');
    if (alive && !this.jumpscare) {
      const it = this.interactTarget;
      const label = it ? this.promptText(it) : '';
      const holdable = it && HOLD_KINDS[it.kind];
      const key = holdable ? t(isTouch ? 'holdTouch' : 'holdKey') : 'E';
      const showBreath = this.me.hidden && this.monsterDistance() < 9;
      let html = label ? (isTouch ? escapeHtml(holdable ? `${label} · ${key}` : label) : `<kbd>${escapeHtml(key)}</kbd>${escapeHtml(label)}`) : '';
      if (it && INFO_KINDS.has(it.kind)) html = `<span class="info">${escapeHtml(label)}</span>`;
      if (showBreath && !this.me.holding) html += `<br><small>${isTouch ? t('holdBreathTouch') : t('holdBreath')}</small>`;
      if (prompt.innerHTML !== html) prompt.innerHTML = html;
      const st = $('stamina');
      st.style.opacity = this.me.stamina < 0.99 && !this.me.hidden ? 1 : 0;
      st.firstElementChild.style.width = `${this.me.stamina * 100}%`;
      st.firstElementChild.style.background = this.me.exhausted ? 'var(--danger)' : '';
      const br = $('breath');
      br.classList.toggle('hidden', !this.me.hidden);
      br.querySelector('div > div').style.width = `${this.me.breath * 100}%`;
      breathBtn?.classList.toggle('hidden', !this.me.hidden);
      breathBtn?.classList.toggle('on', this.me.holding);
      $('crosshair').style.display = this.me.hidden ? 'none' : '';
      $('spectate').classList.add('hidden');
    } else {
      prompt.innerHTML = '';
      $('stamina').style.opacity = 0;
      $('breath').classList.add('hidden');
      $('bike-hud').classList.add('hidden');
      breathBtn?.classList.add('hidden');
      $('crosshair').style.display = 'none';
    }
    const interactBtn = $('touch').querySelector('.t-interact');
    if (interactBtn) interactBtn.style.opacity = alive && this.interactTarget ? 1 : 0.35;
  }
}

// Host drops a client that has sent nothing (state is sent at NET_HZ) for this long.
const SILENT_SECONDS = 10;

// Height of the entity's face above its feet, for the jumpscare framing.
const MONSTER_FACE_Y = 1.72;

function angleDiff(a, b) {
  return wrapAngle(a - b);
}

export function money(v) {
  return `${Math.round(v).toLocaleString('vi-VN')}đ`;
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
