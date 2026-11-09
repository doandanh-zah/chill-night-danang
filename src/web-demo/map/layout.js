// Verified against actual Unity ce0e0b3, Assets/Scripts/QuestState.cs.
// Coordinates are game metres: x east, z south; Unity renders (x,y,-z).
export const UNITY_MAP_COMMIT = 'ce0e0b3c00a4227a82afd5b547e50f9fdb5a4347';
export const UNITY_CITY_SEED = 48271;
const p = (x, z) => Object.freeze({ x, z });
export const NIGHT1_MAP = Object.freeze({
  spawn: p(470.9, 562), view: p(482, 640), clearView: p(494, 628), saja: p(462, 612),
  safeRadius: 6,
  stalls: Object.freeze([p(450, 548), p(452, 436), p(452, 324)]),
  cluePool: Object.freeze([p(410, 380), p(420, 444), p(396, 500), p(452, 472), p(452, 384), p(452, 300), p(410, 298), p(472, 345), p(472, 480)]),
  patrolPool: Object.freeze([
    [p(452, 512), p(452, 404)], [p(452, 420), p(452, 312)], [p(398, 372), p(424, 452)],
    [p(472, 300), p(472, 420)], [p(390, 298), p(440, 298)], [p(472, 430), p(472, 520)],
  ].map(Object.freeze)),
  release: Object.freeze([294, 366, 398].map((z, id) => Object.freeze({ id, x: 474.9, z, nx: -1, nz: 0 }))),
});

// Keep random-round quest state out of static geography. Unity loads the same
// baked city for every round; only clue selection, patrols and souls are seeded.
export function prepareNight1Map(level) {
  level.night1 = NIGHT1_MAP;
  level.fuses.length = 0;
  level.props = level.props.filter(p => p.type !== 'quest-container');
  // Counter + awning poles: same footprints as the visible stall. The stools
  // are low decoration; interaction/recovery happens beside the counter.
  for (const [id, s] of NIGHT1_MAP.stalls.entries()) {
    level.props.push({ type: 'night1-stall', ...s, id, w: 1.8, d: 0.8 });
    for (const x of [-0.9, 0.9]) level.props.push({ type: 'night1-stall-pole', x: s.x + x, z: s.z + 0.4, r: 0.03 });
  }
}

export function finishNight1Map(level) {
  level.spawn = { ...NIGHT1_MAP.spawn };
  level.spawnCell = level.cellAt(level.spawn.x, level.spawn.z);
  level.quest.release = NIGHT1_MAP.release.map(p => ({ ...p, cell: level.cellAt(p.x, p.z) }));
  // Collide clue actors as Unity does; never move a building to fit an NPC.
  level.night1 = { ...NIGHT1_MAP, cluePool: NIGHT1_MAP.cluePool.map(p => {
    const site = { ...p };
    level.collide(site, 0.5);
    return site;
  }) };
}
