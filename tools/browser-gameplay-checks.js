import { objectiveField, routeFrom } from '../src/navigation.js';
const ensure = (ok, message) => {
  if (!ok) throw new Error(message);
};
export function verifyGameplay(g) {
  const wasStarted = g.started,
    oldElapsed = g.elapsed;
  g.started = false;
  const original = { x: g.me.x, z: g.me.z, yaw: g.me.yaw, stamina: g.me.stamina, exhausted: g.me.exhausted,
    vx:g.me.vx,vz:g.me.vz,speed:g.me.speed,bob:g.me.bob,stepAcc:g.me.stepAcc };
  try {
    // At the start the only known objective is the wet bag (quest.targets()).
    const targets = g.quest.targets(),
      field = objectiveField(g.level, targets),
      cell = g.level.spawnCell,
      path = routeFrom(field, cell);
    const bfs = g.level.bfs(cell),
      shortest = Math.min(...targets.map((f) => bfs[f.cell]));
    ensure(targets.length === 1 && targets[0].key === 'bag', 'Guidance only knows the starting bag');
    ensure(
      field.dist[cell] === shortest && path.every((c) => g.level.isOpen(c)),
      'Guidance follows the walkable route to the bag',
    );
    const counts = {};
    g.scene.traverse((o) => {
      if (o.name === 'Cầu Sông Hàn') counts.han = (counts.han || 0) + 1;
    });
    ensure(counts.han === 1, 'Exactly one Han Bridge in the complete scene, after disposing attract mode');
    // Walk with the actual player controller/collision; no teleport to the bag.
    const bag=field.targets[field.owner[cell]];
    let waypoint=1,walked=0;
    for(let i=0;i<600&&Math.hypot(g.me.x-bag.x,g.me.z-bag.z)>1.6;i++){
      const [x,z]=g.level.center(path[Math.min(waypoint,path.length-1)]);
      if(Math.hypot(g.me.x-x,g.me.z-z)<0.4&&waypoint<path.length-1){waypoint++;continue;}
      g.me.yaw=Math.atan2(-(x-g.me.x),-(z-g.me.z));
      const ox=g.me.x,oz=g.me.z;
      g.me.update(0.05,{move:{x:0,y:-1},sprint:false,holdBreath:false},g.time,false);
      walked+=Math.hypot(g.me.x-ox,g.me.z-oz);
    }
    ensure(Math.hypot(g.me.x-bag.x,g.me.z-bag.z)<=1.6,'Starting bag reachable by simulated walking with real collisions');
    g.me.yaw=Math.atan2(-(bag.x-g.me.x),-(bag.z-g.me.z));
    ensure(g.findInteractTarget()?.kind==='bag','Walking ends at the open-bag prompt');
    Object.assign(g.me,original);
    const map = g.level.drops.find((d) => d.type === 'map');
    g.handleRequest(g.myId, { k: 'drop', id: map.id });
    ensure(!g.collectedDrops.has(map.id), 'Cannot collect a distant map');
    const collect = (d) => {
      g.me.x = d.x;
      g.me.z = d.z + 0.8;
      g.me.yaw = 0;
      g.local.x = g.me.x;
      g.local.z = g.me.z;
      g.interactTarget = g.findInteractTarget();
      ensure(
        g.interactTarget?.kind === 'drop' && g.interactTarget.id === d.id,
        'Pickups are found through real interaction targeting',
      );
      g.interact();
      ensure(g.collectedDrops.has(d.id) && !g.world.drops.get(d.id).visible, 'Pickup consumed once and removed from scene');
    };
    collect(map);
    const until = g.mapUntil;
    ensure(until > g.elapsed, 'Paper map shows hiding places for a timed interval');
    g.handleRequest(g.myId, { k: 'drop', id: map.id });
    ensure(g.mapUntil === until, 'Duplicate requests do not extend the map effect');
    const water = g.level.drops.find((d) => d.type === 'water');
    g.me.stamina = 0.1;
    g.me.exhausted = true;
    collect(water);
    ensure(g.me.stamina === 1 && !g.me.exhausted, 'Water refills stamina and clears exhaustion');
    g.navigation.open = true;
    g.navigation.nextUpdate = 0;
    g.navigation.update(g);
    ensure(document.querySelector('#route-panel').classList.contains('hidden') === false, 'Map opens on desktop/touch');
    ensure(document.querySelector('#nav-status').textContent.includes('90'), 'Reveal countdown visible');
    g.elapsed = g.mapUntil + 1;
    g.navigation.nextUpdate = 0;
    g.navigation.update(g);
    ensure(
      !/Paper map|Bản đồ giấy/.test(document.querySelector('#nav-status').textContent),
      'Map reveal expires',
    );
    return {
      nearestRouteCells: shortest,
      walkedToBagMeters:Math.round(walked),
      hanBridgeCount: counts.han,
      drops: g.level.drops.length,
      mapPicked: true,
      waterRefilled: true,
      distantPickupRejected: true,
      duplicatePickupRejected: true,
      mapExpires: true,
    };
  } finally {
    g.started = wasStarted;
    g.elapsed = oldElapsed;
    Object.assign(g.me, original);
    g.local.x = g.me.x;
    g.local.z = g.me.z;
    g.navigation.nextUpdate = 0;
  }
}
