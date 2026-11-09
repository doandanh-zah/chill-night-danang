import assert from 'node:assert/strict';
import { createStreetEvents, eventPose, eventCues, DEFAULT_ANCHORS, STREET_BUDGET } from './events.js';
import { NIGHT1_STRINGS, VONGS, STREET_LINES, subtitlePages } from './content.js';
import { fictionalSign } from './signage.js';
let checks = 0;
const check = (condition, label) => { assert(condition, label); checks++; };
const ctx = (now, stage = 'prologue', extra = {}) => ({ now, stage, players: [{ id: 'a', x: 460, z: 560 }], ...extra });
for (const seed of [0, 1, 48271, -123, 2147483647]) {
  const log = [], host = createStreetEvents({ seed, isHost: true, onEvent: e => log.push(e) }), copy = createStreetEvents({ seed, isHost: true });
  host.spawn(); copy.spawn();
  for (let now = 0; now < 260; now++) { host.update(ctx(now)); copy.update(ctx(now)); check(JSON.stringify(host.snapshot()) === JSON.stringify(copy.snapshot()), 'same seed/time/context deterministic'); }
  check(host.snapshot().counts.bao === 1, 'one pre-show vendor pass per round');
  check(log.length === 2, 'one start/finish; no frame messages');
  check(JSON.stringify(host.snapshot()).length < STREET_BUDGET.snapshotBytes, 'bounded snapshot');
  host.dispose(); check(host.snapshot() === null, 'disposed state removed');
}
const events = [], host = createStreetEvents({ seed: 48271, isHost: true, onEvent: e => events.push(e) });
host.spawn(); host.update(ctx(10));
const start = events[0], event = host.active;
check(event.kind === 'bao', 'host starts cart near player');
const p0 = eventPose(event, event.at), p1 = eventPose(event, event.at + event.duration);
check(Math.hypot(p1.x - p0.x, p1.z - p0.z) === 48, 'cart traverses full 48m route');
const client = createStreetEvents({ seed: 48271 }); client.spawn();
check(client.update(ctx(10)) === null && !client.active, 'clients cannot schedule');
check(client.applyEvent(start), 'client accepts host event');
check(!client.applyEvent(start), 'duplicate rejected');
check(JSON.stringify(client.snapshot()) === JSON.stringify(start.state), 'host/client snapshot equality');
const late = createStreetEvents({ seed: 48271 }); check(late.restore(host.snapshot()), 'late join restore');
check(JSON.stringify(eventPose(late.active, 28)) === JSON.stringify(eventPose(host.active, 28)), 'late join same cart position');
check(!late.restore({ ...host.snapshot(), seed: 5 }), 'different room seed rejected');
check(!late.restore({ ...host.snapshot(), version: 'old' }), 'different protocol rejected');
check(!late.restore({ ...host.snapshot(), active: { ...event, path: [[NaN, 0]] } }), 'malformed path rejected');
check(!late.restore({ ...host.snapshot(), active: { ...event, path: [[0, 0]] } }), 'cart requires two route points');
check(!late.restore({ ...host.snapshot(), unknown: 'x'.repeat(3000) }), 'oversized snapshot rejected');
const missingActive = host.snapshot(); delete missingActive.active;
check(!late.restore(missingActive), 'missing active state rejected');
check(!late.restore({ ...host.snapshot(), active: false }), 'active must be event or explicit null');
check(!late.restore({ ...host.snapshot(), stageAt: 11 }), 'future stage timestamp rejected');
check(!late.restore({ ...host.snapshot(), dwell: { key: '["a","b"]', at: 11 } }), 'future co-op dwell rejected');
check(!late.restore({ ...host.snapshot(), active: { ...event, stage: 'seek' } }), 'event stage must match snapshot');
check(!late.restore({ ...host.snapshot(), now: event.at + event.duration }), 'expired active event rejected');
host.update(ctx(11, 'prologue', { showActive: true })); check(!host.active, 'show cancels street event');
client.applyEvent(events.at(-1)); check(!client.active, 'cancel shared with client');
for (const gate of ['showActive', 'chaseActive', 'captionsBusy']) {
  const h = createStreetEvents({ seed: 2, isHost: true }); h.spawn(); h.update(ctx(12, 'prologue', { [gate]: true })); check(!h.active, `${gate} blocks start`);
}
for (const stage of ['dark', 'lantern', 'call']) {
  const h = createStreetEvents({ seed: 2, isHost: true }); h.spawn(); h.update(ctx(12)); h.update(ctx(13, stage)); check(!h.active, `${stage} interrupts event`);
}
const pair = [{ id: 'a', x: 450, z: 548 }, { id: 'b', x: 450, z: 548 }];
const rest = createStreetEvents({ seed: 1, isHost: true }); rest.spawn({ stage: 'seek' });
rest.update(ctx(12, 'seek', { players: pair })); check(!rest.active, 'pair must dwell');
rest.update(ctx(15.9, 'seek', { players: pair })); check(!rest.active, 'no early co-op beat');
rest.update(ctx(16, 'seek', { players: pair })); check(rest.active.kind === 'rest', 'two unique players dwell four seconds');
rest.update(ctx(26, 'seek', { players: pair })); check(!rest.active, 'rest finishes');
rest.update(ctx(27, 'seek', { players: pair })); check(!rest.active, 'global cooldown prevents pileup');
const fake = createStreetEvents({ seed: 1, isHost: true }); fake.spawn({ stage: 'seek' }); fake.restore({ ...fake.snapshot(), counts: { bao: 1, rowdy: 0, rest: 0 } });
fake.update(ctx(12, 'seek', { players: [pair[0], pair[0]] })); fake.update(ctx(16, 'seek', { players: [pair[0], pair[0]] })); check(!fake.active, 'one player cannot impersonate pair via duplicate id');
fake.update(ctx(17, 'seek', { players: [{ ...pair[0], id: 'a|b' }] })); fake.update(ctx(21, 'seek', { players: [{ ...pair[0], id: 'a|b' }] })); check(!fake.active, 'player id delimiters cannot fake a pair');
const rowdy = createStreetEvents({ seed: 1, isHost: true }); rowdy.spawn({ stage: 'seek' }); rowdy.restore({ ...rowdy.snapshot(), counts: { bao: 1, rowdy: 0, rest: 0 } }); rowdy.update(ctx(22, 'seek', { players: [{ id: 'a', x: 443, z: 548 }] })); check(rowdy.active.kind === 'rowdy', 'contextual rowdy beat only near anchor');
check(!rowdy.restore({ ...rowdy.snapshot(), counts: { bao: 999, rowdy: 1, rest: 0 } }), 'unbounded counts rejected');
const before = JSON.stringify(rowdy.snapshot()); rowdy.update(ctx(21, 'seek')); check(JSON.stringify(rowdy.snapshot()) === before, 'backwards clock ignored');
// Gameplay-shaped clock: intro caption, 21s show, dark, Cô Ba caption,
// then a quiet seek window. No quest clock is paused to force an encounter.
for (const seed of [0, 1, 48271]) {
  const log = [], h = createStreetEvents({ seed, isHost: true, onEvent: e => log.push(e) }); h.spawn();
  h.update(ctx(20, 'prologue', { captionsBusy: true }));
  h.update(ctx(30, 'prologue', { showActive: true }));
  h.update(ctx(51, 'dark')); h.update(ctx(55, 'seek', { captionsBusy: true }));
  h.update(ctx(74.9, 'seek', { captionsBusy: true }));
  check(!h.active && h.snapshot().counts.bao === 0, 'busy prologue/arrival intentionally skip vendor');
  h.update(ctx(75, 'seek', { players: [{ id: 'a', x: 450, z: 550 }] }));
  check(h.active?.kind === 'bao' && h.active.stage === 'seek', 'missed prologue gets quiet seek fallback');
  check(h.active.path[0][1] === 560, 'host picks endpoint near actual safe-stall actor');
  check(eventCues(h.active)[0].key === 'bao_seek' && eventCues(h.active)[1].key === 'bao_seek_reply', 'fallback dialogue knows the show already failed');
  const peer = createStreetEvents({ seed }); peer.spawn(); check(peer.applyEvent(log.at(-1)), 'fallback event is self-contained for a late peer');
  check(JSON.stringify(eventPose(h.active, 76)) === JSON.stringify(eventPose(peer.active, 76)), 'fallback pose same across peers');
  h.update(ctx(76, 'seek', { players: [{ id: 'a', x: 450, z: 550 }] }));
  check(h.snapshot().counts.rowdy === 0 && h.snapshot().counts.bao === 1, 'fallback cannot overlap rowdy or duplicate vendor');
  h.update(ctx(115, 'seek')); h.update(ctx(116, 'seek', { players: [{ id: 'a', x: 450, z: 550 }] }));
  check(!h.active, 'global cooldown applies after fallback');
  h.update(ctx(240, 'seek', { players: [{ id: 'a', x: 450, z: 550 }] }));
  check(h.active?.kind === 'rowdy', 'rowdy remains available after cooldown');
  check(log.filter(e => e.kind === 'start' && e.state.active.kind === 'bao').length === 1, 'one vendor across prologue and seek');
}
for (const gate of ['captionsBusy', 'chaseActive', 'showActive']) {
  const h = createStreetEvents({ seed: 3, isHost: true }); h.spawn({ stage: 'seek' });
  h.update(ctx(30, 'seek', { [gate]: true })); check(!h.active, `fallback respects ${gate}`);
}
const distant = createStreetEvents({ seed: 3, isHost: true }); distant.spawn({ stage: 'seek' });
distant.update(ctx(30, 'seek', { players: [{ id: 'a', x: 1000, z: 1000 }] })); check(!distant.active, 'optional fallback can be skipped away from route');
const north = createStreetEvents({ seed: 3, isHost: true }); north.spawn({ stage: 'seek' });
north.update(ctx(20, 'seek', { players: [{ id: 'a', x: 451, z: 608 }] })); check(north.active.path[0][1] === 608, 'opposite approach selects opposite endpoint');
const interrupted = createStreetEvents({ seed: 4, isHost: true }); interrupted.spawn({ stage: 'seek' });
interrupted.update(ctx(12, 'seek')); interrupted.update(ctx(13, 'seek', { chaseActive: true }));
interrupted.update(ctx(240, 'seek')); check(interrupted.snapshot().counts.bao === 1 && interrupted.active?.kind !== 'bao', 'interrupted optional vendor is not forced to replay');
const heard = createStreetEvents({ seed: 5, isHost: true }); heard.spawn(); heard.update(ctx(10)); heard.update(ctx(50));
heard.update(ctx(200, 'seek')); heard.update(ctx(212, 'seek')); check(!heard.active && heard.snapshot().counts.bao === 1, 'already-heard prologue vendor never repeats as fallback');
check(VONGS.map(v => v.id).join() === 'hanh,loc,sunja,donghyun', 'stable quest/name-book ids');
check(Object.keys(NIGHT1_STRINGS.vi).length === 110 && Object.keys(NIGHT1_STRINGS.en).length === 110, '110 keys in each active language');
for (const [lang, table] of Object.entries(NIGHT1_STRINGS)) for (const [key, value] of Object.entries(table)) {
  check(!/Korea|Korean|hanbok|\bgat\b|Sun-ja|Dong-hyun|Jeoseung|dalgyal|tteok|kimbap|Baekjung|Seoul|[\uac00-\ud7af]/i.test(value), `Vietnam content: ${lang}.${key}`);
  check(subtitlePages(value).every(p => p.length <= 112), `subtitle page budget: ${lang}.${key}`);
  const vars = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join();
  check(vars(value) === vars(NIGHT1_STRINGS.vi[key]), `translation variable contract ${key}`);
}
for (const [lang, table] of Object.entries(STREET_LINES)) for (const [key, value] of Object.entries(table)) {
  check(value.length <= 112, `street cue length ${lang}.${key}`);
  check(!/[\uac00-\ud7af]|Korea|Korean|hanbok|tteok|kimbap/i.test(value), `street cue Vietnam content ${lang}.${key}`);
}
for (const v of VONGS) for (const l of ['vi', 'en']) check(NIGHT1_STRINGS[l][`vong_${v.id}`] === v.name, 'same name in choice and clues');
check(fictionalSign('a', 'cafe', 'BRAND EXAMPLE') === fictionalSign('a', 'cafe', 'SOME OTHER BRAND'), 'sign identity ignores source brand');
check(!fictionalSign('a', 'shop', 'REAL BRAND').includes('REAL BRAND'), 'source shop name absent');
console.log(JSON.stringify({ pass: true, checks, seeds: 5, contentKeys: 110, version: 'vietnam-street-v1', snapshotBytes: JSON.stringify(start.state).length, anchors: DEFAULT_ANCHORS }, null, 2));
