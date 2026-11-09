import { BIKE_SLOTS, sideOf } from './quest-sites.js';
import { mulberry32 } from './rng.js';
import { NIGHT1_STALLS, NIGHT1_BREATHS, canAcceptNight1Stare, loseNight1Breath } from './night1-rules.js';
export { GAMEPLAY_VERSION } from './config.js';
export const STAGES = ['prologue', 'dark', 'seek', 'lantern', 'call', 'dawn'];
export const THREAT = { prologue: 0, dark: 1, seek: 2, lantern: 3, call: 5, dawn: 0 };
export const PRICE = { bike: 10000, deposit: 5000, machine: 5000 };
export const HOLD = { clue: 2, light: 2.5 };
export const RANGE = { machine: 2.4, station: 4.2, mount: 2.6, item: 2.4, view: 9, stall: 4.5, clue: 2.6, river: 3.4 };
export const SPAWN = { x: 470.9, z: 562 }, VIEW = { x: 482, z: 640 }, SAJA_AT = { x: 462, z: 612 };
export const VONG = ['hanh', 'loc', 'sunja', 'donghyun']; // stable wire IDs; Vietnam-first identities live in narrative data
export const CLUE_KINDS = ['name', 'memory', 'food'];
const CLUE_POOL = [[410,380],[420,444],[396,500],[452,472],[452,384],[452,300],[410,298],[472,345],[472,480]];
const PATROL_POOL = [[452,512,452,404],[452,420,452,312],[398,372,424,452],[472,300,472,420],[390,298,440,298],[472,430,472,520]];
const near = (a, b, r) => Math.hypot(a.x-b.x, a.z-b.z) <= r;
const copy = (a) => JSON.parse(JSON.stringify(a));

// Host validates requests; every peer reduces only host events and repairs via snapshots.
export class QuestState {
  constructor(level, playerCount = 1, mode = 'casual', seed = 0) {
    this.L = level; this.sites = level.quest; this.mode = mode; this.seed = seed;
    this.stage = 'prologue'; this.showAt = -1; this.dreamAt = null; this.dawnAt = -1;
    this.seq = 0; this.wallet = PRICE.bike * Math.max(1, Math.min(8, playerCount));
    this.journal = ['intro']; this.shakenMachines = []; this.found = []; this.wrongs = 0;
    this.breath = {}; this.stareAllowed = {}; this.nameAllowed = {}; this.wakes = {}; this.jumpBudget = {}; this.eventIds = new Set();
    this.items = { lantern: { holder: null, ground: false, lit: false, x: 0, z: 0 } };
    this.slots = this.sites.stations.flatMap((station, stationId) => {
      const { ax, az } = sideOf(station);
      return BIKE_SLOTS.map(o => ({ x: station.x+ax*o+station.nx*.55, z: station.z+az*o+station.nz*.55, yaw: Math.atan2(station.nx, station.nz), station: stationId }));
    });
    this.bikes = this.slots.map((s,id) => ({ id, x:s.x, z:s.z, yaw:s.yaw+Math.PI, locked:true, rider:null, slot:id }));
    const rng = mulberry32(seed ^ 0x19970);
    this.vong = rng.int(VONG.length);
    this.options = rng.shuffle([...VONG.keys()].filter(i=>i!==this.vong)).slice(0,2);
    this.options.splice(rng.int(3), 0, this.vong);
    const kinds = rng.shuffle([0,1,2]); this.clues = [];
    for (const [x,z] of rng.shuffle([...CLUE_POOL])) {
      if (this.clues.length===3) break;
      if (this.clues.some(c=>near(c,{x,z},30))) continue;
      const p = {x,z}; level.collide(p,.5);
      this.clues.push({...p, kind:kinds[this.clues.length]});
    }
    this.patrols = rng.shuffle([...PATROL_POOL]).slice(0,3).map(([ax,az,bx,bz])=>({ax,az,bx,bz,offset:rng()*60,speed: .65+rng()*.25,pause:3.5}));
    this.river = copy(this.sites.release[rng.int(this.sites.release.length)]);
  }
  get threat() { return THREAT[this.stage] ?? 0; }
  get hunting() { return this.stage==='call'; }
  get dark() { return ['dark','seek','lantern','call'].includes(this.stage); }
  get vongId() { return VONG[this.vong]; }
  breaths(id) { return this.breath[id] ?? NIGHT1_BREATHS; }
  holderOf(item) { return this.items[item]?.holder ?? null; }
  carried(id) { return Object.keys(this.items).filter(k=>this.items[k].holder===id); }
  bikeOf(id) { return this.bikes.find(b=>b.rider===id) || null; }
  riverFront() { const r=this.river; return {x:r.x+r.nx*1.2,z:r.z+r.nz*1.2}; }
  eggAt(id,t) {
    const p=this.patrols[id], len=Math.max(1,Math.hypot(p.bx-p.ax,p.bz-p.az)), walk=len/p.speed;
    let u=((t+p.offset)%(2*(walk+p.pause))), back=u>=walk+p.pause;
    if(back) u-=walk+p.pause;
    let k=Math.min(1,u/walk); if(back) k=1-k;
    const pos={x:p.ax+(p.bx-p.ax)*k,z:p.az+(p.bz-p.az)*k,yaw:Math.atan2(-(p.bx-p.ax),-(p.bz-p.az))+(back?Math.PI:0)};
    if(u>=walk)pos.yaw+=Math.sin((u-walk)/p.pause*Math.PI)*2.2; return pos;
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

  validate(req, actor, now = 0) {
    if (!actor?.alive || actor.hidden != null || this.stage==='dawn' || (this.wakes[actor.id]?.until ?? 0)>now) return null;
    const s=this.sites, onFoot=actor.riding==null;
    switch(req.k) {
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
      case 'take': {
        const it=this.items[req.item];
        return it?.ground && it.holder===null && onFoot && near(actor,it,RANGE.item) ? {a:'take',item:req.item,by:actor.id} : null;
      }
      case 'clue':
        return this.stage==='seek' && Number.isInteger(req.id) && this.clues[req.id] && !this.found.includes(req.id) && onFoot && near(actor,this.clues[req.id],RANGE.clue) ? {a:'clue',id:req.id,by:actor.id} : null;
      case 'lantern':
        return this.stage==='lantern' && this.holderOf('lantern')===null && !this.items.lantern.ground && onFoot && near(actor,NIGHT1_STALLS[0],RANGE.stall) ? {a:'lantern',by:actor.id} : null;
      case 'light':
        return this.stage==='lantern' && this.holderOf('lantern')===actor.id && onFoot && near(actor,this.riverFront(),RANGE.river) ? {a:'light',by:actor.id} : null;
      case 'name':
        return this.stage==='call' && Number.isInteger(req.pick) && req.pick>=0 && req.pick<3 && this.holderOf('lantern')===actor.id && onFoot && now>=(this.nameAllowed[actor.id]??0) && near(actor,this.riverFront(),RANGE.river+2) ? {a:'name',pick:req.pick,ok:this.options[req.pick]===this.vong,by:actor.id,at:now} : null;
      case 'stare': {
        if(!Number.isInteger(req.id)||!this.patrols[req.id]) return null;
        return canAcceptNight1Stare({actor,ghost:this.eggAt(req.id,now),breaths:this.breaths(actor.id),stage:this.stage,now,nextAllowedAt:this.stareAllowed[actor.id+':'+req.id]??0,los:this.L.los.bind(this.L),mode:this.mode}) ? {a:'stare',id:req.id,by:actor.id,at:now} : null;
      }
    }
    return null;
  }
  showDue(players,now) {
    if(this.stage!=='prologue'||this.showAt>=0) return null;
    const p=players.find(p=>p.alive&&near(p,VIEW,RANGE.view));
    return p||now>=75 ? {a:'show',by:p?.id??null,at:now} : null;
  }
  darkDue(now) { return this.stage==='prologue'&&this.showAt>=0&&now>=this.showAt+21 ? {a:'dark',by:null,at:now} : null; }
  stallReached(players) { const p=players.find(p=>p.alive&&near(p,NIGHT1_STALLS[0],RANGE.stall)); return this.stage==='dark'&&p ? {a:'stall',by:p.id} : null; }
  dropsFor(id, x, z) {
    const out = [];
    const b = this.bikeOf(id);
    if (b) out.push({ a: 'park', bike: b.id, x: +b.x.toFixed(2), z: +b.z.toFixed(2), yaw: +b.yaw.toFixed(3), by: id });
    this.carried(id).forEach((item, i) => out.push({ a: 'drop', item, x: +(x + i * 0.5).toFixed(2), z: +z.toFixed(2), by: id }));
    return out;
  }

  apply(ev) {
    if (ev.eid != null && this.eventIds.has(ev.eid)) return false;
    const changed=this.reduce(ev);
    if(changed) { this.seq++; if(ev.eid!=null) {this.eventIds.add(ev.eid);if(this.eventIds.size>256)this.eventIds.delete(this.eventIds.values().next().value);} }
    return changed;
  }
  reduce(ev) {
    const it=this.items;
    switch(ev.a) {
      case 'show': if(this.stage!=='prologue'||this.showAt>=0) return false; this.showAt=ev.at; return true;
      case 'dark': if(this.stage!=='prologue') return false; this.stage='dark'; this.dreamAt=ev.at; this.addJournal('dark'); return true;
      case 'stall': if(this.stage!=='dark') return false; this.stage='seek'; this.addJournal('coba'); return true;
      case 'clue':
        if(this.stage!=='seek'||!this.clues[ev.id]||this.found.includes(ev.id)) return false;
        this.found.push(ev.id); this.addJournal('clue_'+CLUE_KINDS[this.clues[ev.id].kind]);
        if(this.found.length===3) { this.stage='lantern'; this.addJournal('hoadang'); } return true;
      case 'lantern':
        if(this.stage!=='lantern'||it.lantern.holder!==null||it.lantern.ground) return false;
        it.lantern.holder=ev.by; return true;
      case 'light':
        if(this.stage!=='lantern'||it.lantern.holder!==ev.by) return false;
        it.lantern.lit=true; this.stage='call'; this.addJournal('call'); return true;
      case 'name':
        if(this.stage!=='call'||it.lantern.holder!==ev.by) return false;
        this.nameAllowed[ev.by]=ev.at+1;
        if(ev.ok) { this.stage='dawn'; this.dawnAt=ev.at; it.lantern.holder=null; it.lantern.ground=false; this.addJournal('face'); }
        else { this.wrongs++; this.breath[ev.by]=loseNight1Breath(this.breaths(ev.by)).breaths; } return true;
      case 'stare':
        if(!this.dark||this.breaths(ev.by)<=0) return false;
        this.breath[ev.by]=loseNight1Breath(this.breaths(ev.by)).breaths;
        this.stareAllowed[ev.by+':'+ev.id]=ev.at+3; return true;
      case 'faint': this.breath[ev.by]=3; this.wakes[ev.by]={x:ev.x,z:ev.z,until:ev.at+ev.wakeAfter,at:ev.at,lunge:!!ev.lunge,serial:ev.eid??this.seq+1}; this.jumpBudget[ev.by]=ev.jumpscaresLeft; return true;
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
      case 'take': {
        const item=it[ev.item]; if(!item?.ground||item.holder!==null) return false;
        item.holder=ev.by; item.ground=false; return true;
      }
      case 'drop': {
        const item=it[ev.item]; if(!item||item.holder!==ev.by) return false;
        item.holder=null; item.ground=true; item.x=ev.x; item.z=ev.z; return true;
      }
    }
    return false;
  }
  snapshot() {
    const out={};
    for(const k of ['seq','stage','showAt','dreamAt','dawnAt','wallet','journal','shakenMachines','found','wrongs','breath','stareAllowed','nameAllowed','wakes','jumpBudget','items','bikes','vong','options','clues','patrols','river','mode','seed']) out[k]=copy(this[k]);
    out.eventIds=[...this.eventIds]; return out;
  }
  restore(s) { for(const [k,v] of Object.entries(s)) if(k!=='eventIds') this[k]=copy(v); this.eventIds=new Set(s.eventIds??[]); }
  targets(playerId) {
    const out=[], add=(key,p)=>out.push({key,x:p.x,z:p.z,cell:this.L.openCellAt(p.x,p.z)});
    for(const [name,it] of Object.entries(this.items)) if(it.ground&&this.stage!=='dawn') add('item:'+name,it);
    if(this.stage==='prologue'&&this.showAt<0) add('view',VIEW);
    if(this.stage==='dark') add('stall',NIGHT1_STALLS[0]);
    if(this.stage==='seek') this.clues.forEach((p,id)=>{if(!this.found.includes(id))add('clue:'+id,p);});
    if(this.stage==='lantern') { if(this.holderOf('lantern')===null&&!this.items.lantern.ground)add('stall',NIGHT1_STALLS[0]); else if(this.holderOf('lantern')===playerId)add('river',this.riverFront()); }
    if(this.stage==='call')add('river',this.riverFront());
    return out;
  }
}
