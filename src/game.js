import * as THREE from 'three';
import { FUSE_COUNT, GRACE_SECONDS, NET_HZ, NOISE, PLAYER, PLAYER_COLORS } from './config.js';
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

const $ = (id) => document.getElementById(id);

const F_CROUCH = 1;
const F_FLASH = 2;
const F_SPRINT = 16;

// One round of Level 0. The host runs the authoritative simulation (entity, fuses,
// deaths); everyone renders and controls their own survivor.
export class Game {
  constructor(opts) {
    Object.assign(this, opts); // renderer, scene, camera, audio, input, human, tex, quality, net, voice, roster, seed, myId, onEnd
    this.isHost = this.net.isHost;
    this.level = generateLevel(this.seed);
    this.world = new World(this.scene, this.level, this.tex, this.quality);
    this.rng = mulberry32(this.seed ^ 0x9e3779b9);
    this.elapsed = 0;
    this.started = false;
    this.over = false;
    this.fuses = new Set();
    this.collectedDrops = new Set();
    this.mapUntil = 0;
    this.power = false;
    this.occupied = new Map(); // spotId -> playerId (host)
    this.netT = 0;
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
      const a = (p.index / 4) * Math.PI * 2;
      p.x = p.tx = sx + Math.cos(a) * 0.9;
      p.z = p.tz = sz + Math.sin(a) * 0.9;
      if (p.id !== this.myId) {
        p.view = new PlayerView(this.human, p.index, p.name, p.color, this.world.lm.uniforms);
        p.view.root.position.set(p.x, this.level.heightAt(p.x, p.z), p.z);
        this.scene.add(p.view.root);
      }
    }
    // Face the most open direction at spawn.
    this.me.yaw = this.bestSpawnYaw();

    // Lights that follow the camera / remote survivors.
    this.flashlight = new THREE.SpotLight(0xfff1d6, 0, 26, 0.5, 0.55, 1.4);
    this.flashlight.position.set(0.25, -0.2, 0);
    this.camera.add(this.flashlight);
    this.flashlight.target.position.set(0.1, -0.15, -1);
    this.camera.add(this.flashlight.target);
    if (!this.camera.parent) this.scene.add(this.camera);
    this.remoteLights = [];
    if (this.quality !== 'low') {
      for (let i = 0; i < 3; i++) {
        const l = new THREE.SpotLight(0xfff1d6, 0, 20, 0.5, 0.6, 1.4);
        this.scene.add(l, l.target);
        this.remoteLights.push(l);
      }
    }

    // Entity
    this.ai = this.isHost ? new MonsterAI(this.level, mulberry32(this.seed ^ 0x51ed)) : null;
    this.mview = new MonsterView(this.human);
    this.mview.root.visible = false;
    this.scene.add(this.mview.root);
    this.mon = { x: 0, z: 0, yaw: 0, s: 'dormant', a: 'idle', v: 0, t: null, tx: 0, tz: 0, tyaw: 0 };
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
      if (d > bestD) {
        bestD = d;
        best = yaw;
      }
    }
    return best;
  }

  // ---------------- lifecycle ----------------

  begin() {
    this.started = true;
    this.audio.startAmbience();
    this.showFeed(t('find'));
    document.body.classList.add('ingame');
    $('hud').classList.remove('hidden');
    if (isTouch) $('touch').classList.remove('hidden');
    for (const id of this.players.keys()) this.voice?.setFlat(id, false);
  }

  destroy() {
    this.world.dispose();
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
    $('fade').style.opacity = 0;
    document.body.classList.remove('ingame');
    for (const id of this.players.keys()) this.voice?.setFlat(id, true);
    this.scene.traverse((o) => {
      if (o.isMesh && o.parent === null) o.geometry?.dispose();
    });
  }

  get local() {
    return this.players.get(this.myId);
  }

  // ---------------- networking ----------------

  onMessage(msg, from) {
    if (this.isHost) {
      if (msg.t === 'st') {
        const p = this.players.get(from);
        if (!p || !p.alive || p.escaped) return;
        p.tx = msg.x;
        p.tz = msg.z;
        p.tyaw = msg.yaw;
        p.pitch = msg.pitch;
        p.flags = msg.f;
        p.talk = msg.v;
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
    return { fuses: this.fuses.size, power: this.power, playerCount: n, elapsed: this.elapsed };
  }

  // Host validates client actions.
  handleRequest(from, req) {
    const p = this.players.get(from);
    if (!p || !p.alive || p.escaped || this.over) return;
    if (req.k === 'drop') {
      const d=this.level.drops[req.id];
      if(!d||this.collectedDrops.has(d.id)||p.hidden!==null)return;
      // Remote x/z are interpolated for visuals; validate the latest reported
      // position so a moving client can pick up items without waiting for that lerp.
      const x=from===this.myId?p.x:p.tx,z=from===this.myId?p.z:p.tz;
      if(Math.hypot(d.x-x,d.z-z)>PLAYER.interactRange+0.6||!this.level.los(x,z,d.x,d.z))return;
      this.hostEvent({k:'drop',id:d.id,by:from,until:this.elapsed+MAP_REVEAL_SECONDS});
    } else if (req.k === 'fuse') {
      const f = this.level.fuses[req.id];
      if (!f || this.fuses.has(f.id)) return;
      if (Math.hypot(f.x - p.x, f.z - p.z) > PLAYER.interactRange + 1.5) return;
      this.hostEvent({ k: 'fuse', id: f.id, by: from });
      this.ai?.hear(f.x, f.z, NOISE.pickup, this.aiCtx(), null);
      if (this.fuses.size >= FUSE_COUNT && !this.power) this.hostEvent({ k: 'power' });
    } else if (req.k === 'hide') {
      const s = this.level.hides[req.spot];
      if (!s || this.occupied.has(s.id) || p.hidden !== null) return;
      if (Math.hypot(s.x - p.x, s.z - p.z) > 3) return;
      this.hostEvent({ k: 'hide', id: from, spot: s.id });
      this.ai?.hear(s.x, s.z, NOISE.hideDoor, this.aiCtx(), null);
    } else if (req.k === 'unhide') {
      if (p.hidden === null) return;
      const s = this.level.hides[p.hidden];
      this.hostEvent({ k: 'unhide', id: from, spot: p.hidden });
      if (s) this.ai?.hear(s.x, s.z, NOISE.hideDoor, this.aiCtx(), null);
    } else if (req.k === 'escape') {
      if (!this.power) return;
      const e = this.level.exit;
      if (Math.hypot(e.x - p.x, e.z - p.z) > 3) return;
      this.hostEvent({ k: 'escape', id: from });
    }
  }

  handleEvent(ev) {
    const p = this.players.get(ev.id);
    switch (ev.k) {
      case 'drop': {
        const d=this.level.drops[ev.id];
        if(!d||this.collectedDrops.has(ev.id))return;
        this.collectedDrops.add(ev.id);
        this.world.drops.get(ev.id).visible=false;
        if(d.type==='map')this.mapUntil=Math.max(this.mapUntil,ev.until);
        if(ev.by===this.myId){
          if(d.type==='water'){this.me.stamina=1;this.me.exhausted=false;}
          this.audio.play('pickup',{vol:0.4});
        }
        this.showFeed(t(d.type==='map'?'gotMap':'gotWater',{n:this.players.get(ev.by)?.name||''}));
        break;
      }
      case 'fuse': {
        if (this.fuses.has(ev.id)) return;
        this.fuses.add(ev.id);
        this.world.collectFuse(ev.id);
        const f = this.level.fuses[ev.id];
        const by = this.players.get(ev.by);
        // Lighter flick, then the altar's little bell.
        this.audio.play('click', { vol: 0.7, rate: 0.8, pos: [f.x, this.level.heightAt(f.x, f.z) + 1, f.z] });
        this.audio.play('bell', { vol: 0.28, rate: 1, pos: [f.x, this.level.heightAt(f.x, f.z) + 1, f.z], reverb: 0.2 });
        if (ev.by === this.myId) this.audio.play('pickup', { vol: 0.5 });
        this.showFeed(t('gotFuse', { n: by?.name ?? '?', c: this.fuses.size }));
        this.level.drainLights(this.fuses.size);
        this.world.disturb = 0.6;
        this.audio.play(`glitch${1 + ((Math.random() * 4) | 0)}`, { vol: 0.25 });
        this.updateFuseHud();
        break;
      }
      case 'power': {
        this.power = true;
        this.world.setPower(true);
        this.world.disturb = 1;
        this.audio.play('bell', { vol: 0.45, rate: 0.7, reverb: 0.3 });
        this.audio.play('squeal', { vol: 0.9, rate: 0.8, reverb: 1 });
        this.showFeed(t('power'));
        setTimeout(() => this.showFeed(t('hunt')), 2500);
        this.updateObjective();
        break;
      }
      case 'hide': {
        if (!p) return;
        p.hidden = ev.spot;
        this.occupied.set(ev.spot, ev.id);
        if (ev.id === this.myId) {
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
        p.alive = false;
        if (p.hidden !== null) this.occupied.delete(p.hidden);
        if (ev.id === this.myId) this.startJumpscare();
        else {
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
        this.audio.play('dooropen', { pos: [this.level.exit.x, this.level.heightAt(this.level.exit.x, this.level.exit.z) + 1, this.level.exit.z], vol: 1, reverb: 0.5 });
        this.showFeed(t('escaped', { n: p.name }));
        if (ev.id === this.myId) this.localEscaped();
        else if (p.view) p.view.root.visible = false;
        break;
      }
      case 'left': {
        if (!p) return;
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
        this.audio.play('moan2', { vol: 0.8, rate: 0.85, reverb: 1, muffled: true });
        this.audio.play('glitch2', { vol: 0.3 });
        this.showFeed(t('awake'), true);
        this.awakeShown = true;
        break;
      }
      case 'msfx': {
        const muffled = !this.level.los(this.camera.position.x, this.camera.position.z, this.mon.x, this.mon.z);
        this.audio.play(ev.name, { pos: [this.mon.x, this.level.heightAt(this.mon.x, this.mon.z) + 2.2, this.mon.z], vol: ev.vol ?? 1, rate: ev.rate ?? 1, reverb: 0.8, muffled, ref: 3 });
        break;
      }
      case 'over': {
        this.finish(ev);
        break;
      }
    }
    if (this.isHost) this.checkOver();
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
    setTimeout(() => {
      this.net.broadcast(ev);
      this.finish(ev);
    }, 2500);
  }

  finish(ev) {
    this.over = true;
    if (this.finished) return;
    this.finished = true;
    this.onEnd?.(ev);
  }

  // Host -> clients state, ~15 Hz.
  makeSnap() {
    const ps = [];
    for (const p of this.players.values()) {
      const local = p.id === this.myId;
      ps.push([p.id, +(local ? p.x : p.tx).toFixed(2), +(local ? p.z : p.tz).toFixed(2), +(local ? p.yaw : p.tyaw).toFixed(2), +p.pitch.toFixed(2), p.flags, p.hidden ?? -1, p.alive ? 1 : 0, p.escaped ? 1 : 0, p.talk ? 1 : 0]);
    }
    return { t: 'snap', e: +this.elapsed.toFixed(2), m: this.ai.active ? this.ai.snapshot() : null, p: ps, drops:[...this.collectedDrops], mapUntil:this.mapUntil };
  }

  applySnap(s) {
    this.elapsed = s.e;
    for(const id of s.drops||[])if(!this.collectedDrops.has(id)){
      this.collectedDrops.add(id);const mesh=this.world.drops.get(id);if(mesh)mesh.visible=false;
    }
    this.mapUntil=Math.max(this.mapUntil,s.mapUntil||0);
    if (s.m) {
      if (this.mon.s === 'dormant') {
        this.mon.x = s.m.x;
        this.mon.z = s.m.z;
      }
      this.mon.tx = s.m.x;
      this.mon.tz = s.m.z;
      this.mon.tyaw = s.m.yaw;
      this.mon.s = s.m.s;
      this.mon.a = s.m.a;
      this.mon.v = s.m.v;
      this.mon.t = s.m.t;
    }
    for (const [id, x, z, yaw, pitch, flags, hidden, alive, escaped, talk] of s.p) {
      const p = this.players.get(id);
      if (!p || id === this.myId) continue;
      p.tx = x;
      p.tz = z;
      p.tyaw = yaw;
      p.pitch = pitch;
      p.flags = flags;
      p.talk = talk;
      // Authority on life state comes through events; snapshots only repair drift.
      if (!alive && p.alive) p.alive = false;
      if (escaped && !p.escaped) p.escaped = true;
      p.hidden = hidden >= 0 ? hidden : null;
    }
  }

  // ---------------- per-frame ----------------

  update(dt, actions) {
    this.time += dt;
    if (!this.started) return;
    if (this.isHost && !this.over) this.elapsed += dt;
    else if (!this.isHost) this.elapsed += dt;
    const me = this.local;
    const alive = me.alive && !me.escaped;
    if(actions.map)this.navigation.open=!this.navigation.open;

    // Local input
    const [lx, ly] = this.input.takeLook();
    if (alive && !this.jumpscare) {
      this.me.look(lx, ly);
      if (actions.crouch && !this.me.hidden) this.me.toggleCrouch();
      if (actions.flash) this.me.toggleFlash();
      const near = this.monsterDistance() < 7.5 && this.mview.root.visible;
      this.me.update(dt, this.input, this.time, near);
      if (actions.interact) this.interact();
      me.x = this.me.x;
      me.z = this.me.z;
      me.yaw = this.me.yaw;
      me.pitch = this.me.pitch;
      me.flags = this.me.flags;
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

    // Host simulation
    // Smooth remote survivors toward their latest reported state.
    const k = 1 - Math.exp(-dt * 10);
    for (const p of this.players.values()) {
      if (p.id === this.myId) continue;
      p.x += (p.tx - p.x) * k;
      p.z += (p.tz - p.z) * k;
      p.yaw += angleDiff(p.tyaw, p.yaw) * k;
    }
    if (this.isHost) {
      if (!this.over) {
        const list = [...this.players.values()].map((p) => ({ id: p.id, x: p.id === this.myId ? p.x : p.tx, z: p.id === this.myId ? p.z : p.tz, alive: p.alive, escaped: p.escaped, hidden: p.hidden, crouch: !!(p.flags & F_CROUCH), flash: !!(p.flags & F_FLASH) }));
        this.ai.update(dt, list, this.aiCtx());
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
            // The AI speaks in generic cues; the ghost answers with moans and a shriek.
            const n = e.name === 'growl' ? `moan${1 + ((this.rng() * 5) | 0)}` : e.name === 'roar' ? 'squeal' : e.name;
            this.hostEvent({ k: 'msfx', name: n, rate: e.rate });
          }
        }
        const sn = this.ai.snapshot();
        Object.assign(this.mon, { x: sn.x, z: sn.z, yaw: sn.yaw, s: sn.s, a: sn.a, v: sn.v, t: sn.t });
      }
    } else {
      if (this.mon.s !== 'dormant') {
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
      else if (alive) this.net.send({ t: 'st', x: +me.x.toFixed(2), z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(2), pitch: +me.pitch.toFixed(2), f: me.flags, v: me.talk ? 1 : 0 });
    }

    this.updateRemoteViews(dt);
    this.updateMonsterView(dt);
    if (!alive && !this.jumpscare) this.updateSpectator(dt);
    this.updateJumpscare(dt);

    // Lights & world
    this.world.monsterPos = this.mon.s !== 'dormant' ? this.mon : null;
    this.world.update(this.time, this.camera.position);
    const flashOn = alive && this.me.flash && !this.me.hidden && !this.jumpscare;
    this.flashlight.intensity = flashOn ? 24 * (0.92 + Math.random() * 0.08) : 0;
    const riverX = this.level.bridge ? Math.min(Math.abs(this.camera.position.x - this.level.bridge.x0), Math.abs(this.camera.position.x - this.level.bridge.x1)) : 99;
    const onRiver = this.camera.position.x > this.level.bridge.x0 && this.camera.position.x < this.level.bridge.x1;
    this.audio.setRiver(onRiver ? 1 : Math.max(0, 1 - riverX / 14));

    this.updateAudio(dt);
    this.updateHud(dt);
  }

  interact() {
    const target = this.interactTarget;
    if (!target) return;
    if (target.kind === 'fuse') this.request({ k: 'fuse', id: target.id });
    else if (target.kind === 'drop') this.request({ k: 'drop', id: target.id });
    else if (target.kind === 'hide') this.request({ k: 'hide', spot: target.id });
    else if (target.kind === 'unhide') this.request({ k: 'unhide' });
    else if (target.kind === 'exit') this.request({ k: 'escape' });
    else if (target.kind === 'locked') this.audio.play('uierror', { vol: 0.4 });
  }

  findInteractTarget() {
    if (this.me.hidden) return { kind: 'unhide' };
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
    for (const f of this.level.fuses) if (!this.fuses.has(f.id)) consider('fuse', f.id, f.x, f.z, PLAYER.interactRange + 0.3);
    for(const d of this.level.drops)if(!this.collectedDrops.has(d.id))consider('drop',d.id,d.x,d.z,PLAYER.interactRange+0.3);
    for (const s of this.level.hides) if (!this.occupied.has(s.id)) consider('hide', s.id, s.x, s.z, PLAYER.interactRange + 0.4);
    const e = this.level.exit;
    consider(this.power ? 'exit' : 'locked', 0, e.x, e.z, 2.6);
    return best;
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
      const px = v.root.position.x;
      const pz = v.root.position.z;
      const gy = this.level.heightAt(p.x, p.z);
      v.root.position.set(p.x, gy, p.z);
      const sp = Math.hypot(p.x - px, p.z - pz) / Math.max(dt, 1e-4);
      p.spd = (p.spd ?? 0) * 0.85 + sp * 0.15;
      v.root.rotation.y = p.yaw + Math.PI;
      const crouch = p.flags & F_CROUCH;
      v.model.scale.y = v.model.scale.x * (crouch ? 0.72 : 1);
      if (p.spd > 3.9) v.play('run', 0.2, 1);
      else if (p.spd > 0.3) v.play('walk', 0.2, crouch ? 0.6 : Math.min(1.4, p.spd / 2.4));
      else v.play('idle', 0.3);
      v.update(dt);
      const flash = !!(p.flags & F_FLASH);
      v.beam.visible = flash;
      v.beam.rotation.x = -p.pitch;
      v.beam.position.y = crouch ? 1.05 : 1.45;
      if (flash && li < this.remoteLights.length) {
        const l = this.remoteLights[li++];
        const fx = -Math.sin(p.yaw) * Math.cos(p.pitch);
        const fz = -Math.cos(p.yaw) * Math.cos(p.pitch);
        const fy = Math.sin(p.pitch);
        const hy = (crouch ? 1.0 : 1.4) + gy;
        l.position.set(p.x + fx * 0.3, hy, p.z + fz * 0.3);
        l.target.position.set(p.x + fx * 5, hy + fy * 5, p.z + fz * 5);
        l.intensity = 30;
      }
      // Proximity voice placement.
      if (this.voice) {
        const head = { x: p.x, y: (crouch ? 1.0 : 1.6) + gy, z: p.z };
        const occ = !this.level.los(this.camera.position.x, this.camera.position.z, p.x, p.z);
        this.voice.position(p.id, head, null, 1, occ);
      }
    }
    for (; li < this.remoteLights.length; li++) this.remoteLights[li].intensity = 0;
    // Voice gain for dead/escaped speakers.
    if (this.voice) {
      const meAlive = this.local.alive && !this.local.escaped;
      for (const p of this.players.values()) {
        if (p.id === this.myId) continue;
        const pAlive = p.alive && !p.escaped;
        if (pAlive) continue;
        // The dead can talk among themselves; survivors cannot hear them.
        if (!meAlive) this.voice.position(p.id, null, this.camera.position, 1, false);
        else this.voice.position(p.id, null, this.camera.position, 0, false);
      }
    }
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
    mv.root.position.set(m.x, this.level.heightAt(m.x, m.z), m.z);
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
    if (!p) {
      lbl.innerHTML = '';
      return;
    }
    lbl.innerHTML = `${t('spectating', { n: escapeHtml(p.name) })}<small>${t('nextHint')}</small>`;
    const crouch = p.flags & F_CROUCH;
    if (p.hidden !== null) {
      const s = this.level.hides[p.hidden];
      this.camera.position.set(s.x + s.nx * 0.05, this.level.heightAt(s.x, s.z) + (s.type === 'locker' ? 1.55 : 0.42), s.z + s.nz * 0.05);
      this.camera.rotation.set(0, Math.atan2(-s.nx, -s.nz), 0, 'YXZ');
      $('hide-overlay').className = s.type;
    } else {
      // Over-the-shoulder follow.
      const back = 1.6;
      const fx = -Math.sin(p.yaw);
      const fz = -Math.cos(p.yaw);
      const target = { x: p.x - fx * back, z: p.z - fz * back };
      this.level.collide(target, 0.25);
      this.camera.position.set(target.x, (crouch ? 1.4 : 2.0) + this.level.heightAt(p.x, p.z), target.z);
      this.camera.rotation.set(p.pitch * 0.6 - 0.18, p.yaw, 0, 'YXZ');
      $('hide-overlay').className = 'hidden';
    }
  }

  startJumpscare() {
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
    $('fade').style.transition = 'opacity 0.4s';
    $('fade').style.background = '#fff';
    $('fade').style.opacity = 1;
    const big = $('big');
    setTimeout(() => {
      big.textContent = t('youEscaped');
      big.className = 'good';
      $('fade').style.background = '#000';
    }, 500);
    setTimeout(() => {
      big.className = 'hidden';
      $('fade').style.opacity = 0;
    }, 3500);
  }

  updateAudio(dt) {
    this.audio.updateListener(this.camera);
    const d = this.monsterDistance();
    const m = this.mon;
    const meAlive = this.local.alive && !this.local.escaped;
    // Monster breathing loop
    if (this.mbreath) {
      if (d < 20 && !this.jumpscare) {
        this.mbreath.setPos(m.x, this.level.heightAt(m.x, m.z) + 1.6, m.z);
        this.mbreath.setVol(1 - d / 20);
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
    if (meAlive && this.power) fear = Math.max(fear, 0.3);
    this.fear += (fear - this.fear) * Math.min(1, dt * 2);
    this.audio.setTension(this.fear, meAlive && (chasingMe || (m.s === 'chase' && d < 14)));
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
      const roll = Math.random();
      const name = roll < 0.4 ? `bark${1 + ((Math.random() * 2) | 0)}` : roll < 0.6 ? 'howl' : `weird${1 + ((Math.random() * 5) | 0)}`;
      this.audio.play(name, { pos: [this.camera.position.x + Math.cos(a) * r, 2, this.camera.position.z + Math.sin(a) * r], vol: 0.6, rate: 0.45 + Math.random() * 0.3, reverb: 1, muffled: true, ref: 8 });
    }
    this.bikeT -= dt;
    if (this.bikeT <= 0) {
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
    const f = $('fuses');
    f.innerHTML = '';
    for (let i = 0; i < FUSE_COUNT; i++) f.appendChild(document.createElement('i'));
    $('feed').innerHTML = '';
    $('spectate').classList.add('hidden');
    $('mic-ind').classList.toggle('hidden', !this.voice?.stream);
    $('mic-ind').classList.toggle('muted', !!this.voice?.muted);
    this.updateFuseHud();
    this.updateObjective();
  }

  updateFuseHud() {
    [...$('fuses').children].forEach((el, i) => el.classList.toggle('on', i < this.fuses.size));
  }

  updateObjective() {
    const o = $('objective');
    if (this.power) o.textContent = t('power');
    else if (this.elapsed < GRACE_SECONDS) o.textContent = t('graceLeft', { s: Math.ceil(GRACE_SECONDS - this.elapsed) });
    else o.textContent = t('find');
  }

  showFeed(text, danger = false) {
    const d = document.createElement('div');
    d.textContent = text;
    if (danger) d.style.color = 'var(--danger)';
    this.msgFeed.appendChild(d);
    setTimeout(() => d.remove(), 6000);
  }

  updateHud() {
    this.navigation.update(this);
    const me = this.local;
    const alive = me.alive && !me.escaped;
    const sec = Math.floor(this.elapsed);
    $('clock').textContent = `${String((sec / 60) | 0).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    this.updateObjective();
    const prompt = $('prompt');
    const breathBtn = $('touch').querySelector('.t-breath');
    if (alive && !this.jumpscare) {
      this.interactTarget = this.findInteractTarget();
      const it = this.interactTarget;
      let label = '';
      if (it) {
        label =
          it.kind === 'drop'
            ? t(this.level.drops[it.id].type==='map'?'pickMap':'pickWater')
            : it.kind === 'fuse'
            ? t('pickFuse')
            : it.kind === 'hide'
              ? this.level.hides[it.id].type === 'locker'
                ? t('hideLocker')
                : t('hideDesk')
              : it.kind === 'unhide'
                ? t('leaveHide')
                : it.kind === 'exit'
                  ? t('escape')
                  : t('exitLocked');
      }
      const showBreath = this.me.hidden && this.monsterDistance() < 9;
      prompt.innerHTML = label ? (isTouch ? escapeHtml(label) : `<kbd>E</kbd>${escapeHtml(label)}`) : '';
      if (showBreath && !this.me.holding) prompt.innerHTML += `<br><small>${isTouch ? t('holdBreathTouch') : t('holdBreath')}</small>`;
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
      breathBtn?.classList.add('hidden');
      $('crosshair').style.display = 'none';
    }
    const interactBtn = $('touch').querySelector('.t-interact');
    if (interactBtn) interactBtn.style.opacity = alive && this.interactTarget ? 1 : 0.35;
  }
}

// Height of the entity's face above its feet, for the jumpscare framing.
const MONSTER_FACE_Y = 1.72;

function angleDiff(a, b) {
  return ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
