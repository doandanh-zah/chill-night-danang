// Browser-only verification using the real Web Audio graph and Game.updateAudio.
const ensure = (ok, message) => {
  if (!ok) throw new Error(message);
};
export async function verifyAmbienceSpectrum() {
  const { AudioEngine } = await import('../src/audio.js');
  async function render(replay, muted = false, chasing = false) {
    const ctx = new OfflineAudioContext(2, 48000 * 3, 48000);
    const Original = window.AudioContext;
    let engine;
    try {
      window.AudioContext = function () {
        return ctx;
      };
      engine = new AudioEngine();
    } finally {
      window.AudioContext = Original;
    }
    engine.setVolume(0.8);
    engine.startAmbience();
    if (muted) engine.setAmbientVolume(0);
    if (chasing) engine.setTension(0.8, true);
    if (replay) {
      engine.stopAmbience();
      engine.startAmbience();
    }
    const buffer = await ctx.startRendering();
    const samples = buffer.getChannelData(0).slice(-4096);
    const rms = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
    // Measure the old electronic chirp frequencies in rendered audio, including
    // nearby bins for AM sidebands. Noise is allowed; sustained tones are not.
    const amplitude = (frequency) => {
      let re = 0,
        im = 0;
      for (let i = 0; i < samples.length; i++) {
        const a = (i * frequency * 2 * Math.PI) / 48000;
        re += samples[i] * Math.cos(a);
        im += samples[i] * Math.sin(a);
      }
      return (2 * Math.hypot(re, im)) / samples.length;
    };
    const peak = Math.max(...[3900, 4300, 4750].flatMap((f) => [-10, 0, 10].map((d) => amplitude(f + d))));
    if (!muted) ensure(rms > 0.0001 && rms < 0.06, 'Night ambience is audible and within its quiet baseline');
    if (!chasing) ensure(peak < 0.0005, 'No sustained high-frequency electronic ringtone in quiet ambience');
    return { rms, oldRingtoneBandPeak: peak };
  }
  const first = await render(false),
    replay = await render(true),
    muted = await render(false, true),
    mutedChase = await render(false, true, true);
  ensure(replay.rms / first.rms > 0.3, 'Ambience restarts after leaving/re-entering a round');
  ensure(muted.rms < 0.000001, 'Ambience slider can silence the continuous background');
  ensure(mutedChase.rms > 0.0001, 'Chase warning remains audible with ambience muted');
  return { first, replay, muted, mutedChase };
}
export function verifyRoundAudio(game) {
  const audio = game.audio,
    calls = [],
    saved = {},
    wasStarted = game.started;
  const state = {
    power: game.power,
    mon: game.mon,
    camera: game.camera.position.clone(),
    fear: game.fear,
    alive: game.local.alive,
    escaped: game.local.escaped,
  };
  for (const name of ['play', 'heartbeat', 'motorbike', 'fireWhoosh', 'setTension', 'updateMusic']) {
    saved[name] = audio[name];
    audio[name] = (...args) => {
      calls.push({ name, args });
    };
  }
  game.started = false;
  try {
    game.mon = { ...game.mon, s: 'dormant' };
    for (const powered of [false, true]) {
      game.power = powered;
      const p = powered ? game.level.exit : game.level.fuses[0];
      game.camera.position.set(p.x, game.level.heightAt(p.x, p.z) + 1.62, p.z);
      for (let i = 0; i < 1200; i++) game.updateAudio(0.1);
    }
    ensure(
      calls.filter((c) => c.name === 'play' && c.args[0] === 'bell').length === 0,
      'No repeating altar or exit bell over 240 simulated seconds',
    );
    // A nearby active ghost still contributes tension; quieting the ambience
    // must not disable the warning layer used during a chase.
    game.power = false;
    game.mon = { ...game.mon, s: 'chase', x: game.camera.position.x + 3, z: game.camera.position.z, t: game.myId };
    game.updateAudio(0.1);
    ensure(
      calls.some((c) => c.name === 'setTension' && c.args[1] === true),
      'Chase audio still engages',
    );
    ensure(calls.findLast(c => c.name === 'updateMusic')?.args[0] === true,
      'Targeted chase must suppress exploration music');
    calls.length = 0;
    game.local.alive = false;
    game.updateAudio(0.1);
    ensure(calls.some(c => c.name === 'updateMusic' && c.args[0] === true), 'Caught spectators must not start gentle music');
    return { simulatedSeconds: 240, repeatingBells: 0, chaseLayerPreserved: true, musicYieldsToChaseAndDeath: true };
  } finally {
    Object.assign(audio, saved);
    game.started = wasStarted;
    game.power = state.power;
    game.mon = state.mon;
    game.camera.position.copy(state.camera);
    game.fear = state.fear;
    game.local.alive = state.alive;
    game.local.escaped = state.escaped;
    audio.setTension(game.fear, false);
  }
}
