import * as THREE from 'three';
import { NET_HZ, NOISE, PLAYER, PLAYER_COLORS, partySpawnOffset } from './config.js';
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
import { createVietnamStreetLife } from './web-demo/vietnam/index.js';
import { getLang } from './i18n.js';
import { validPose, validNoise, validRequest } from './web-demo/gameplay/packets.js';
import { NightView } from './web-demo/gameplay/night-view.js';
import { SOULS, objective, clue, journal, nt } from './web-demo/gameplay/text.js';
import { NIGHT1_STALLS, night1Mode, night1TimedOut, advanceNight1Stare, lookingAtNight1Ghost, night1FaintOutcome } from './night1-rules.js';
import { SPAWN, VIEW, CLUE_KINDS } from './quest.js';
import { PoseTrack } from './interp.js';

const $ = (id) => document.getElementById(id);

const F_CROUCH = 1;
const F_FLASH = 2;
const F_SPRINT = 16;
const F_BIKE = 32;
// Requests the quest layer validates; everything else is survival/hiding.
const QUEST_REQUESTS = new Set(['machine','rent','mount','park','dock','take','clue','lantern','light','name','stare']);
// Interaction kinds that need the button held, with their quest hold duration.
const HOLD_KINDS = { clue: HOLD.clue, light: HOLD.light };
// Prompts that only explain why something is not possible yet.
const INFO_KINDS = new Set(['stationPoor', 'stationEmpty', 'machinePoor', 'machineEmpty', 'shrineNeed', 'callNeed', 'releaseNeed']);

// One Night 1 round. The host owns quest, fear, recovery and bike ownership;
// everyone renders and
// controls their own survivor, including the pose of the bike they ride.
export class Game {
  constructor(opts) {
    Object.assign(this, opts); // renderer, scene, camera, audio, input, human, tex, quality, net, voice, roster, seed, myId, onEnd
    this.isHost = this.net.isHost;
    this.level = generateLevel(this.seed);
    this.world = new World(this.scene, this.level, this.tex, this.quality);
    this.quest = new QuestState(this.level, this.roster.length, this.mode || 'casual', this.seed);
    this.props = new QuestProps(this.world, this.quest);
    this.nightView = new NightView(this.world, this.quest);
    this.stares = []; this.wakeSeen = {}; this.captionUntil = 0; this.eventSerial = 0;
    this.rng = mulberry32(this.seed ^ 0x9e3779b9);
    this.elapsed = 0;
    this.started = false;
    this.over = false;
    this.collectedDrops = new Set();
    this.mapUntil = 0;
    this.power = false;
    this.incenseShown = false;
    this.occupied = new Map(); // host authority, mirrored by snapshots for client prompts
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
    this.me.x=SPAWN.x; this.me.z=SPAWN.z;
    this.me.spawnOffset(meIdx);
    for (const p of this.players.values()) {
      const [sx, sz] = [SPAWN.x, SPAWN.z];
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
    this.mon = { x: 0, z: 0, yaw: 0, s: 'dormant', a: 'idle', v: 0, t: null, tx: 0, tz: 0, tyaw: 0, track: new PoseTrack() };
    this.mbreath = this.audio.lullaby();

    this.bikeT = 8 + Math.random() * 10;
    this.wasBurning = false;

    this.buildHud();
    this.navigation = new NavigationHud(this.level);
    this.street = createVietnamStreetLife({scene:this.scene,seed:this.seed,isHost:this.isHost,anchors:{bao:[[451,560],[451,584],[451,608]],rowdy:[450,550],rest:[450,550]},heightAt:(x,z)=>this.level.visualHeightAt(x,z),audio:this.audio,quality:this.quality,language:getLang,reducedMotion:matchMedia('(prefers-reduced-motion:reduce)').matches,onEvent:event=>this.net.broadcast({t:'ev',k:'street',round:this.seed,event}),onCaption:c=>{$('night-street-caption').textContent=c?.text||'';}});
    this.street.spawn({now:0,stage:this.quest.stage});
  }

  bestSpawnYaw() { return Math.atan2(-(VIEW.x-this.me.x),-(VIEW.z-this.me.z)); }

  // ---------------- lifecycle ----------------

  begin() {
    this.camera.fov=innerWidth/innerHeight<1?85:72;this.camera.updateProjectionMatrix();
    this.me.camOverride=false;this.me.applyCamera(this.time);
    this.started = true;
    for (const p of this.players.values()) p.heard = performance.now() / 1000;
    this.audio.startAmbience();
    this.caption(nt('introFeed'));
    document.body.classList.add('ingame');
    $('hud').classList.remove('hidden');
    if (isTouch) $('touch').classList.remove('hidden');
  }

  destroy() {
    if(this.destroyed)return;
    this.destroyed=true;
    this.hideNaming(false);
    this.street?.dispose();$('night-street-caption').textContent='';
    $('night-skip').onclick=null;
    this.world.dispose();
    this.level.dynamic = [];
    for (const p of this.players.values()) if (p.view) {
      this.scene.remove(p.view.root);
      p.view.dispose();
    }
    for (const l of this.remoteLights) this.scene.remove(l, l.target);
    this.scene.remove(this.mview.root);
    this.mview.dispose();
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
    $('fade').style.opacity = 0;
    $('night-rim').style.opacity=0;
    document.body.classList.remove('ingame', 'riding');

  }

  get local() {
    return this.players.get(this.myId);
  }

  // ---------------- networking ----------------

  onMessage(msg, from) {
    if(!msg || typeof msg !== 'object' || Array.isArray(msg) || (msg.round !== undefined && msg.round !== this.seed))return;
    if (this.isHost) {
      const sender = this.players.get(from);
      if (msg.t === 'st') {
        const p = this.players.get(from);
        if (!p || !p.alive || p.escaped || (this.quest.wakes[from]?.until??0)>this.elapsed) return;
        if(!validPose(msg,this.level,this.quest.bikeOf(from)))return;
        p.heard=performance.now()/1000;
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
        if (!sender?.alive || sender.escaped || !validNoise(msg,this.level))return;
        const pos=this.hostPos(sender);
        if(Math.hypot(msg.x-pos.x,msg.z-pos.z)>8)return;
        this.ai?.hear(msg.x, msg.z, msg.r, this.aiCtx(), msg.spot??null);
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
    this.net.send({...msg,round:this.seed});
  }

  hostEvent(ev) {
    ev.t = 'ev';
    ev.round=this.seed;
    if(ev.k==='q') ev.eid = `${this.seed}:${++this.eventSerial}`;
    this.net.broadcast(ev);
    this.handleEvent(ev);
  }

  request(req) {
    req.t = 'req';
    req.round=this.seed;
    if (this.isHost) this.handleRequest(this.myId, req);
    else this.net.send(req);
  }

  noise(x, z, r, spot) {
    if (this.isHost) this.ai?.hear(x, z, r, this.aiCtx(), spot);
    else this.net.send({ t: 'noise', round:this.seed, x: +x.toFixed(2), z: +z.toFixed(2), r, spot:spot??null });
  }

  aiCtx() {
    return { stage:this.quest.stage, mode:this.quest.mode, elapsed:this.elapsed, dreamAt:this.quest.dreamAt };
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
    if (!p || !p.alive || p.escaped || this.over || (this.quest.wakes[from]?.until??0)>this.elapsed) return;
    if(!validRequest(req,this.level,this.quest))return;
    if (QUEST_REQUESTS.has(req.k)) {
      const ev = this.quest.validate(req, this.actor(p), this.elapsed);

      if (ev) { this.hostEvent({ k: 'q', ...ev }); if(this.quest.breaths(from)===0) this.hostFaint(p,false); }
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
      case 'street': this.street?.applyEvent(ev.event); break;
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
      case 'kill': { if(this.isHost&&p) this.hostFaint(p,true); break; }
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

  // Feedback for a quest event that changed state (runs once per peer).
  onQuestEvent(ev) {
    const q=this.quest, mine=ev.by===this.myId;
    switch(ev.a){
      case 'show': this.caption(nt('show_feed'));break;
      case 'dark': this.blackout();this.caption(nt('saja_1'));break;
      case 'stall': this.caption(nt('coba_2'));break;
      case 'clue': this.caption(clue(q,ev.id));break;
      case 'lantern': this.caption(nt('lantern_got',{n:this.players.get(ev.by)?.name||''}));break;
      case 'light': this.caption(nt('light_feed',{n:this.players.get(ev.by)?.name||''}));break;
      case 'name':
        this.hideNaming();
        if(ev.ok) {this.caption(nt('face_'+q.vongId));this.saveName();}
        else {if(mine&&q.breaths(this.myId)>0)this.namingRetryAt=this.elapsed+1.05;this.caption(nt('named_wrong',{n:this.players.get(ev.by)?.name||'',v:SOULS[['hanh','loc','sunja','donghyun'][q.options[ev.pick]]].name}));if(this.isHost)this.ai.hear(this.quest.river.x,this.quest.river.z,120,this.aiCtx());}
        break;
      case 'stare': if(mine){this.hit=.35;this.caption(nt('stare_mine',{b:q.breaths(this.myId)}));}break;
      case 'faint': this.applyWake(ev.by,q.wakes[ev.by]);break;
      case 'rent': case 'mount': if(mine)this.startRidingLocal(ev.bike);break;
      case 'park': if(mine)this.finishDismount(q.bikes[ev.bike]);break;
      case 'dock': if(mine)this.finishDismount(q.bikes[ev.bike],true);break;
      case 'machine': if(mine){this.me.stamina=1;this.me.exhausted=false;}break;
      case 'drop': this.showFeed('Hoa đăng được đặt lại bên đường.');break;
      case 'take': this.showFeed('Đã nhận lại hoa đăng.');break;
    }
    this.lastStage=q.stage;
    if(q.journal.length>this.journalSeen)this.journalPing();
  }

  // No elimination in Night 1. Timeout and the completed dawn are the only endings.
  checkOver() {}

  hostFaint(p,caught) {
    if(!this.isHost||(this.quest.wakes[p.id]?.until??0)>this.elapsed)return;
    const result=night1FaintOutcome({actor:this.actor(p),caught,breaths:this.quest.breaths(p.id),jumpscaresLeft:this.quest.jumpBudget[p.id]??night1Mode(this.quest.mode).jumpscares,mode:this.quest.mode,pursuer:{active:this.ai.active,x:this.ai.x,z:this.ai.z}});
    if(!result)return;
    const b=this.quest.bikeOf(p.id);
    if(b)this.hostEvent({k:'q',a:'park',bike:b.id,x:b.x,z:b.z,yaw:b.yaw,by:p.id});
    this.level.collide(result,PLAYER.radius);
    this.hostEvent({k:'q',a:'faint',by:p.id,at:this.elapsed,...result});
    if(caught)this.ai.retreat();
  }
  applyWake(id,wake) {
    if(!wake||this.wakeSeen[id]===wake.serial)return;
    this.wakeSeen[id]=wake.serial;
    const p=this.players.get(id); if(!p)return;
    if(p.hidden!==null)this.occupied.delete(p.hidden);p.hidden=null;
    Object.assign(p,{x:wake.x,z:wake.z,tx:wake.x,tz:wake.z});p.track.reset();
    if(id===this.myId){
      this.endRidingLocal(true);this.cancelHold();this.hideNaming(false);this.me.hidden=null;
      Object.assign(this.me,{vx:0,vz:0,stamina:1,exhausted:false});
      this.faintState=wake;
      if(wake.lunge)this.audio.play('squeal',{vol:.7,rate:.8});
      this.faintUntil=wake.until;this.input.resetTouchState();this.input.keys.clear();this.input.edges.clear();
      $('hide-overlay').className='hidden';this.caption(nt('woke'));
    }
  }
  saveName(){
    if(this.savedName)return;this.savedName=true;
    try{const parsed=JSON.parse(localStorage.getItem('cnd.namebook')||'[]');const ids=new Set((Array.isArray(parsed)?parsed:[]).filter(id=>Object.hasOwn(SOULS,id)));ids.add(this.quest.vongId);localStorage.setItem('cnd.namebook',JSON.stringify([...ids]));this.nameCount=ids.size;}catch{this.nameCount=0;this.storageUnavailable=true;}
  }
  blackout(){if(this.blackedOut)return;this.blackedOut=true;if(this.world.setBlackout)this.world.setBlackout(true);else{this.level.enterDream();this.world.setPower(false);if(this.scene.fog)this.scene.fog.density*=2.4;}}
  caption(text){this.captionUntil=this.elapsed+20;this.captionFull=text;const words=text.split(/\s+/);this.captionPages=[];let page='';for(const w of words){if(page.length+w.length>112&&page){this.captionPages.push(page);page='';}page+=(page?' ':'')+w;}if(page)this.captionPages.push(page);this.captionAt=this.elapsed;$('night-caption').textContent=this.captionPages[0]||'';}
  hideNaming(restorePointer=true){const was=this.naming;this.naming=false;$('night-naming').classList.add('hidden');if(was&&restorePointer&&!isTouch&&this.input.enabled)this.input.requestLock();}
  openNaming(){
    if(this.naming||this.quest.stage!=='call'||this.quest.holderOf('lantern')!==this.myId)return;
    this.naming=true;this.input.resetTouchState();this.input.keys.clear();this.input.edges.clear();this.input.releaseLock();const box=$('night-naming');box.querySelector('h2').textContent=nt('name_title');box.querySelector('p').textContent=nt('name_hint');box.classList.remove('hidden');
    box.querySelector('div').replaceChildren(...this.quest.options.map((v,pick)=>{
      const b=document.createElement('button');b.className='btn';b.textContent=`${pick+1}. ${SOULS[['hanh','loc','sunja','donghyun'][v]].name}`;
      b.onclick=()=>{this.hideNaming();this.request({k:'name',pick});};return b;
    }));
    box.querySelector('button').focus({preventScroll:true});
  }
  updateNight(dt){
    const q=this.quest,show=q.stage==='prologue'&&q.showAt>=0,t=show?this.elapsed-q.showAt:-1;
    const cut=show&&t>=2.5&&t<15;
    this.world.setNight1State?.({stage:q.stage,showTime:t,dawn:q.stage==='dawn'?Math.min(1,Math.max(0,(this.elapsed-q.dawnAt)/7)):0});
    const dawn=q.stage==='dawn';
    this.me.camOverride=cut||dawn;
    if(cut){
      if(t<8.5){const k=(t-2.5)/6,head=new THREE.Vector3(1054.4,23.5,585.8);this.camera.position.copy(head).add(new THREE.Vector3(-.45,-.04,.89).normalize().multiplyScalar(58-13*k));this.camera.lookAt(head.clone().add(new THREE.Vector3(9,0,0)));this.camera.fov=30;}
      else{this.camera.position.set(452,34-(t-8.5)*.6,700);this.camera.lookAt(790,10,594.354);this.camera.fov=45;}
      this.camera.updateProjectionMatrix();
    }else if(this.wasCut){this.camera.fov=innerWidth/innerHeight<1?85:72;this.camera.updateProjectionMatrix();this.me.applyCamera(this.time);}
    if(dawn){const k=Math.min(1,Math.max(0,(this.elapsed-q.dawnAt)/7)),head=new THREE.Vector3(1054.4,23.5,585.8);this.camera.position.copy(head).add(new THREE.Vector3(-.5,.1,.86).normalize().multiplyScalar(80-10*k));this.camera.lookAt(head.clone().add(new THREE.Vector3(9,0,0)));this.camera.fov=28;this.camera.updateProjectionMatrix();}
    this.wasCut=cut;
    $('night-skip').classList.toggle('hidden',!show||!this.net.solo);
    if(show){const beat=t<4?0:t<8.5?1:t<14?2:3;if(this.showBeat!==beat){this.showBeat=beat;this.caption(nt('show_'+(beat+1)));}if(t>=14)this.blackout();}
    if(this.elapsed>this.captionUntil)$('night-caption').textContent='';else if(this.captionPages?.length)$('night-caption').textContent=this.captionPages[Math.max(0,Math.min(this.captionPages.length-1,Math.floor((this.elapsed-this.captionAt)/(20/this.captionPages.length))))];
    if(q.dark&&!this.blackedOut)this.blackout();
    if(q.stage==='dawn'&&!this.world.night1){
      this.saveName();const k=Math.pow(Math.min(1,Math.max(0,(this.elapsed-q.dawnAt)/7)),1.8);
      this.scene.background?.setRGB(.03+.32*k,.04+.4*k,.07+.48*k);if(this.scene.fog){this.scene.fog.color.setRGB(.06+.4*k,.08+.43*k,.12+.45*k);this.scene.fog.density=.00054*2.4*(1-.55*k);}
    }
    for(const [id,w] of Object.entries(q.wakes))this.applyWake(id,w);
    const faint=Math.max(0,(this.faintUntil??0)-this.elapsed);$('fade').style.opacity=faint?Math.min(.9,faint):0;
    this.nightView.update(this.elapsed,this.mon,this.camera,this.me.flash,[...this.players.values()].map(p=>p.id===this.myId?{...p,x:this.me.x,z:this.me.z}:p),dt);
    const forward=new THREE.Vector3();this.camera.getWorldDirection(forward);let rim=0;
    q.patrols.forEach((_,id)=>{
      const pos=this.nightView.eggs[id].position.clone();pos.y+=1.62;
      if(q.dark&&!faint&&!cut&&!this.journalOpen&&Math.hypot(pos.x-this.me.x,pos.z-this.me.z)<14&&this.elapsed>=(this.crackAt??0)){
        this.crackAt=this.elapsed+7;const rel=angleDiff(Math.atan2(-(pos.x-this.me.x),-(pos.z-this.me.z)),this.me.yaw);
        const side=Math.abs(rel)<.6?'ahead':Math.abs(rel)>2.4?'behind':rel>0?'left':'right';
        this.audio.play('creak1',{pos:[pos.x,pos.y,pos.z],vol:.5,rate:1.6,ref:8});this.showFeed(nt('sub_crack',{d:nt('dir_'+side)}));
      }
      this.stares[id]=advanceNight1Stare(this.stares[id],dt,{looking:lookingAtNight1Ghost({player:this.me,camera:this.camera.position,forward,ghost:pos,los:this.level.los.bind(this.level),mode:q.mode}),dark:q.dark,controlled:this.input.enabled&&!faint&&!cut&&!dawn&&!this.naming&&!this.journalOpen,mode:q.mode});
      rim=Math.max(rim,this.stares[id].progress);if(this.stares[id].trigger)this.request({k:'stare',id});
    });
    $('night-rim').style.opacity=rim*.8;
    this.street?.update({now:this.elapsed,stage:q.stage,players:[...this.players.values()].filter(p=>p.alive).map(p=>({...this.actor(p),fainted:(q.wakes[p.id]?.until??0)>this.elapsed})),listener:{x:this.camera.position.x,z:this.camera.position.z},showActive:show,chaseActive:this.mon.s==='chase',captionsBusy:this.elapsed<this.captionUntil});
    if(this.faintState){const w=this.faintState;if(this.elapsed<w.until){if(w.lunge&&this.elapsed-w.at<.7){const dir=new THREE.Vector3();this.camera.getWorldDirection(dir);this.nightView.keeper.position.copy(this.camera.position).addScaledVector(dir,Math.max(.5,1.5-(this.elapsed-w.at)*1.4));this.nightView.keeper.position.y-=1.6;this.nightView.keeper.visible=true;}}else{Object.assign(this.me,{x:w.x,z:w.z,vx:0,vz:0});this.me.groundY=this.me.camY=this.level.heightAt(w.x,w.z);this.me.applyCamera(this.time);this.faintState=null;}}
    if(this.namingRetryAt&&this.elapsed>=this.namingRetryAt){this.namingRetryAt=0;if(!faint&&q.holderOf('lantern')===this.myId&&Math.hypot(this.me.x-q.riverFront().x,this.me.z-q.riverFront().z)<=RANGE.river+2)this.openNaming();}
    if(this.naming&&(q.stage!=='call'||q.holderOf('lantern')!==this.myId||faint))this.hideNaming();
    if(!this.isHost||this.over)return;
    const actors=[...this.players.values()].map(p=>this.actor(p));
    const event=q.showDue(actors,this.elapsed)||q.darkDue(this.elapsed)||q.stallReached(actors);
    if(event)this.hostEvent({k:'q',...event});
    if(night1TimedOut(this.aiCtx()))this.hostEvent({k:'over',win:false,time:Math.round(this.elapsed),escaped:[],total:this.players.size});
    if(q.stage==='dawn'&&this.elapsed-q.dawnAt>=8.6)this.hostEvent({k:'over',win:true,time:Math.round(this.elapsed),escaped:[...this.players.values()].filter(p=>p.alive).map(p=>p.name),total:this.players.size,vong:q.vongId});
  }

  finish(ev) {
    this.over = true;
    if (this.finished) return;
    this.finished = true;
    this.onEnd?.(ev);
  }

  // Host -> clients state, ~15 Hz. The quest snapshot is resent whenever it
  // changed and once a second, so a dropped/reordered event self-repairs.
  makeSnap(full = false) {
    const ps = [],
      ts = Math.round(performance.now());
    for (const p of this.players.values()) {
      const local = p.id === this.myId;
      // Each pose keeps its author's timestamp (and bike yaw) so receivers can
      // replay it evenly, even though the host re-samples clients here.
      const by = local ? this.riding?.pose.yaw : p.rawBy;
      ps.push([p.id, +(local ? p.x : p.tx).toFixed(2), +(local ? p.z : p.tz).toFixed(2), +(local ? p.yaw : p.tyaw).toFixed(2), +p.pitch.toFixed(2), p.flags, p.hidden ?? -1, p.alive ? 1 : 0, p.escaped ? 1 : 0, p.talk ? 1 : 0, local ? ts : (p.ts ?? 0), by === undefined ? null : +by.toFixed(3)]);
    }
    const snap = { t: 'snap', round:this.seed, ts, e: +this.elapsed.toFixed(2), m: this.ai.active ? this.ai.snapshot() : null, p: ps, drops: [...this.collectedDrops], mapUntil: this.mapUntil };
    snap.bk = this.quest.bikes.filter((b) => b.rider !== null).map((b) => [b.id, +b.x.toFixed(2), +b.z.toFixed(2), +b.yaw.toFixed(3), b.rider]);
    if (full || this.quest.seq !== this.sentQSeq || this.snapN++ % NET_HZ === 0) {
      snap.q = this.quest.snapshot();
      snap.street=this.street?.snapshot();
      this.sentQSeq = this.quest.seq;
    }
    return snap;
  }

  applySnap(s) {
    // A replacement data channel can overtake an old snapshot. Equal stamps
    // remain valid: two host states may be sent within the same millisecond.
    if (Number.isFinite(s.ts)) {
      if (s.ts < (this.lastSnapTs ?? -Infinity)) return;
      this.lastSnapTs = s.ts;
    }
    this.elapsed = s.e;
    for (const id of s.drops || [])
      if (!this.collectedDrops.has(id)) {
        this.collectedDrops.add(id);
        const mesh = this.world.drops.get(id);
        if (mesh) mesh.visible = false;
      }
    this.mapUntil = Math.max(this.mapUntil, s.mapUntil || 0);
    if(s.street)this.street?.restore(s.street);
    if (s.q && s.q.seq > this.quest.seq) {
      this.quest.restore(s.q);
      if (this.quest.dark) this.blackout();
      if(this.quest.stage==='dawn')this.saveName();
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
    }
    const occupied = new Map();
    for (const [id, x, z, yaw, pitch, flags, hidden, alive, escaped, talk, ts, by] of s.p) {
      const p = this.players.get(id);
      if (!p) continue;
      const nextHidden = Number.isInteger(hidden) && hidden >= 0 && this.level.hides[hidden] ? hidden : null;
      if (alive && !escaped && nextHidden !== null) occupied.set(nextHidden, id);
      if (id === this.myId) {
        // Walking/bike poses stay local, but hiding belongs to the host. Repair
        // lost hide/unhide events through the same controller/overlay handlers.
        if (p.hidden !== nextHidden || (this.me.hidden?.id ?? null) !== nextHidden) {
          this.handleEvent({ k: nextHidden === null ? 'unhide' : 'hide', id,
            spot: nextHidden ?? p.hidden ?? this.me.hidden?.id });
        }
        continue;
      }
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
      p.hidden = nextHidden;
    }
    this.occupied = occupied;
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
      if (!this.audio.questCue?.('bike-chain', { sprint: wantSprint, speed: r.pose.speed })) this.audio.play('click', { vol: 0.12, rate: 2.2 + Math.random() * 0.4 });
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
    if(actions.next&&this.net.solo&&this.input.enabled&&this.quest.stage==='prologue'&&this.quest.showAt>=0)this.hostEvent({k:'q',a:'dark',at:this.elapsed,by:this.myId});
    if (actions.map) this.navigation.open = !this.navigation.open;
    if (actions.journal || (actions.menu&&this.journalOpen)) this.toggleJournal();
    // Parked bikes are solid for people and other bikes; the ridden one is not.
    this.level.dynamic = parkedColliders(this.quest.bikes);

    // Local input
    const [lx, ly] = this.input.takeLook();
    if (alive && this.input.enabled && !this.jumpscare && !this.me.camOverride && !this.naming && !this.journalOpen && !(this.faintUntil>this.elapsed)) {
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
        // Net owns the bounded reconnect/leave window. A second game-level
        // silence kick would eject a peer before S03 can repair its data link.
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
          faintUntil:this.quest.wakes[p.id]?.until??0,
        }));
        this.ai.update(dt, list, this.aiCtx());

        if (this.ai.active && this.ai.state === 'wander') {
          this.growlT -= dt;
          if (this.growlT <= 0) {
            this.growlT = 8 + this.rng() * 14;
            this.ai.emit({ type: 'sfx', name: 'growl', rate: 0.55 + this.rng() * 0.2 });
          }
        }
        for (const e of this.ai.takeEvents()) {
          if (e.type === 'faint') this.hostFaint(this.players.get(e.id),true);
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
        const st = { t: 'st', round:this.seed, ts: Math.round(performance.now()), x: +me.x.toFixed(2), z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(2), pitch: +me.pitch.toFixed(2), f: me.flags, v: me.talk ? 1 : 0 };
        if (this.riding) {
          st.b = this.riding.id;
          st.by = +this.riding.pose.yaw.toFixed(3);
        }
        this.net.send(st);
      }
    }

    this.updateNight(dt);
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
      // Dawn lighting is applied by the Night 1 world hook; no repeating fire show.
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
    const flashOn = alive && this.me.flash && !this.me.hidden && !this.jumpscare;
    this.flashlight.intensity = flashOn ? 24 * (0.92 + Math.random() * 0.08) : 0;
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
      case 'lantern': return this.request({k:'lantern'});
      case 'name': return this.openNaming();
      case 'dock':
        return this.request({ k: 'dock' });
      case 'dismount':
        return this.requestDismount();
    }
    if (INFO_KINDS.has(target.kind)) this.audio.play('uierror', { vol: 0.4 });
  }

  cancelHold() {
    this.hold = null;
    $('hold').classList.add('hidden');
  }

  updateHold(dt) {
    const h = this.hold;
    if (!h) return;
    const it = this.findInteractTarget();
    if (!this.input.interactHeld || !it || it.kind !== h.kind || it.id !== h.id || this.me.hidden) return this.cancelHold();
    h.t += dt;
    // Rummaging and calling out are loud; the ritual call is loudest.
    this.holdNoiseT -= dt;
    if (this.holdNoiseT <= 0 && (h.kind === 'search' || h.kind === 'call')) {
      this.holdNoiseT = 0.8;
      this.noise(this.me.x, this.me.z, h.kind === 'call' ? 22 : 7, null);
      if (h.kind === 'call' && !this.audio.questCue?.('call-hold', { t: h.t, need: h.need })) this.audio.play('weird1', { vol: 0.25, rate: 0.5 + h.t * 0.05, reverb: 1 });
    }
    const bar = $('hold');
    bar.classList.remove('hidden');
    bar.firstElementChild.style.width = `${Math.min(100, (h.t / h.need) * 100)}%`;
    if (h.t >= h.need) {
      this.cancelHold();
      this.request({k:h.kind,id:h.id});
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
    s.machines.forEach((m, i) => {
      const kind = q.shakenMachines.includes(i) ? 'machineEmpty' : q.wallet >= PRICE.machine ? 'machine' : 'machinePoor';
      consider(kind, i, m.x, m.z, RANGE.machine + 0.3);
    });
    s.stations.forEach((station, i) => { if (q.bikes.some((b) => b.locked && q.slots[b.slot].station === i)) {
      const kind = q.wallet >= PRICE.bike ? 'rent' : 'stationPoor';
      consider(kind, i, station.x, station.z, RANGE.station);
    } });
    for (const b of q.bikes) if (!b.locked && b.rider === null) consider('mount', b.id, b.x, b.z, RANGE.mount - 0.2);
    for(const [name,it] of Object.entries(q.items))if(it.ground)consider('take',name,it.x,it.z,RANGE.item);
    if(q.stage==='seek')q.clues.forEach((p,id)=>{if(!q.found.includes(id))consider('clue',id,p.x,p.z,RANGE.clue);});
    if(q.stage==='lantern'){
      if(q.holderOf('lantern')===null&&!q.items.lantern.ground)consider('lantern',0,NIGHT1_STALLS[0].x,NIGHT1_STALLS[0].z,RANGE.stall);
      else if(q.holderOf('lantern')===this.myId){const p=q.riverFront();consider('light',0,p.x,p.z,RANGE.river);}
    }
    if(q.stage==='call'&&q.holderOf('lantern')===this.myId){const p=q.riverFront();consider('name',0,p.x,p.z,RANGE.river+2);}
    return best;
  }

  promptText(it) {
    const q = this.quest;
    const holder = (item) => this.players.get(q.holderOf(item))?.name || t('nobody');
    switch (it.kind) {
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
      case 'clue': return nt('prompt_clue');
      case 'light': return nt('prompt_light');
      case 'lantern': return nt('prompt_lantern');
      case 'name': return nt('prompt_name');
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
      const lit = v.pose({ dt, x: p.x, y: gy, z: p.z, yaw: p.yaw, pitch: p.pitch, bikeYaw: p.bikeYaw, crouch, flash: !!(p.flags & F_FLASH), bike, eye: this.camera.position });
      if (lit && li < this.remoteLights.length) {
        const l = this.remoteLights[li++];
        l.position.copy(v.lightOrigin);
        l.target.position.copy(v.lightOrigin).addScaledVector(v.lightDir, 5);
        l.intensity = bike ? 22 : 30;
      }
    }
    for (; li < this.remoteLights.length; li++) this.remoteLights[li].intensity = 0;
  }

  updateMonsterView() { this.mview.root.visible=false; }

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
      this.camera.position.set(target.x, (crouch ? 1.4 : 2.0) + (p.gy ?? this.level.heightAt(p.x, p.z)), target.z);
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
    this.cancelHold();
    // The result panel owns the conclusion. No delayed DOM writes from this
    // round may cover the result or a replay started from its menu.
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
    if (meAlive && this.quest.hunting) fear = Math.max(fear, 0.3);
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
    if (this.bikeT <= 0 && this.quest.stage === 'prologue') {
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
    $('night-skip').onclick=()=>{if(this.net.solo&&this.quest.stage==='prologue'&&this.quest.showAt>=0)this.hostEvent({k:'q',a:'dark',at:this.elapsed,by:this.myId});};
  }

  toggleJournal() {
    this.journalOpen = !this.journalOpen;
    this.journalSeen = this.quest.journal.length;
    $('btn-journal').classList.remove('new');
    this.renderJournal();
    this.input.resetTouchState();this.input.keys.clear();this.input.edges.clear();
    if(this.journalOpen){this.input.releaseLock();$('journal').focus({preventScroll:true});}
    else if(!isTouch&&this.input.enabled)this.input.requestLock();
  }

  journalPing() {
    if (!this.journalOpen) $('btn-journal').classList.add('new');
    else this.renderJournal();
  }

  renderJournal() {
    const el = $('journal');
    el.classList.toggle('hidden', !this.journalOpen);
    if (!this.journalOpen) return;
    const q=this.quest;
    let saved=[];try{const parsed=JSON.parse(localStorage.getItem('cnd.namebook')||'[]');saved=Array.isArray(parsed)?parsed:[];}catch{}
    const book=Object.entries(SOULS).map(([id,v])=>`<p>${saved.includes(id)?escapeHtml(v.name):escapeHtml(nt('soTen_blank'))}</p>`).join('');
    const entries=[...q.journal].reverse().map(id=>{
      const kind=CLUE_KINDS.indexOf(id.replace('clue_','')),c=q.clues.findIndex(c=>c.kind===kind);
      return `<article><p>${escapeHtml(c>=0&&id.startsWith('clue_')?clue(q,c):id==='face'?nt('face_'+q.vongId):journal(id))}</p></article>`;
    }).join('');
    el.innerHTML=`<header><strong>Sổ tay đêm</strong><small>J · đóng / mở</small></header><div class="now">${escapeHtml(this.objectiveText())}</div>${entries}<article><h3>${escapeHtml(nt('jt_soTen'))}</h3>${book}</article>`;
  }
  objectiveText() { return objective(this.quest,this.players.get(this.quest.holderOf('lantern'))?.name||''); }
  updateObjective() {
    const q=this.quest;$('objective').textContent=this.objectiveText();
    $('night-hint').textContent=['dark','seek'].includes(q.stage)?nt('hint_egg'):'';
  }

  updateInventory() {
    const q = this.quest;
    const mine = q.carried(this.myId).map((k) => (k === 'lantern' && q.items.lantern.lit ? t('item_lanternLit') : t(`item_${k}`)));
    const html = `<span aria-label="Hơi thở ${q.breaths(this.myId)}/3">${'●'.repeat(q.breaths(this.myId))}${'○'.repeat(3-q.breaths(this.myId))}</span><span class="cash">${money(q.wallet)}</span>${mine.map((m) => `<span>${escapeHtml(m)}</span>`).join('')}`;
    const el = $('inv');
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  showFeed(text, danger = false) {
    const d = document.createElement('div');
    d.textContent = text;
    if (danger) d.style.color = 'var(--danger)';
    this.msgFeed.appendChild(d);
    setTimeout(() => d.remove(), 6000);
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
    const q=this.quest,grace=q.dark?Math.max(0,night1Mode(q.mode).graceSeconds-(this.elapsed-q.dreamAt)):0;
    $('clock').textContent=(q.stage==='prologue'&&q.showAt<0?'20:55':'21:00')+(grace>0?` · ân hạn ${Math.ceil(grace)}s`:'')+(q.dark?` · còn ${Math.max(0,Math.ceil((night1Mode(q.mode).nightSeconds-this.elapsed+q.dreamAt)/60))} phút`:'');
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
