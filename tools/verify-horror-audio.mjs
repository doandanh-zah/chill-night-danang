// Group A: real Chromium Web Audio rendering; no assertion claims subjective fear.
// Evidence WAV files combine credited actor recordings and an original chase score.
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}) });
await mkdir('raw/verification', { recursive: true });
try {
  const page = await browser.newPage();
  // Isolate the measurement from live HMR while other group-A files are edited.
  await page.route('**/@vite/client', route => route.fulfill({ contentType: 'application/javascript', body: 'export function createHotContext() { return { on(){}, accept(){}, dispose(){}, data:{} }; } export function injectQuery(url) { return url; } export function updateStyle() {} export function removeStyle() {}' }));
  await page.goto(`${process.env.DANANG_URL || 'http://127.0.0.1:5179'}/tools/verify-horror-audio.html`, { waitUntil: 'domcontentloaded' });
  const result = await page.evaluate(async () => {
    const { AudioEngine } = await import('/src/audio.js');
    const loaded = new AudioEngine();
    await loaded.load();
    const ensure = (ok, msg) => { if (!ok) throw new Error(msg); };
    const buffers = loaded.buffers;
    ensure(['femalecry', 'femalelaugh', 'fscream2', 'fscream3', 'creak2'].every(n => buffers[n]), 'Required actor recordings decode');
    ensure(buffers.femalecry.duration > 25 && buffers.femalelaugh.duration > 6, 'Restored sobbing and approved laughter must decode in full');
    await loaded.ctx.close();
    const reports = [], wavs = [];
    // Drive real audio-time frame updates, rather than testing one isolated beat.
    function heartbeatFrames(a, seconds, fear = 1) {
      const dt = 1 / 60;
      a.heartbeat(dt, fear);
      for (let frame = 1; frame < seconds * 60; frame++) {
        a.ctx.suspend(frame * dt).then(() => {
          a.heartbeat(dt, fear);
          return a.ctx.resume();
        });
      }
    }
    async function render(name, seconds, action, capture = false) {
      const ctx = new OfflineAudioContext(2, seconds * 48000, 48000), Original = window.AudioContext;
      let a;
      try { window.AudioContext = function () { return ctx; }; a = new AudioEngine(); }
      finally { window.AudioContext = Original; }
      Object.assign(a.buffers, buffers);
      a.setVolume(0.8);
      action(a);
      const b = await ctx.startRendering(), d = b.getChannelData(0);
      let peak = 0, sum = 0;
      for (const x of d) { peak = Math.max(peak, Math.abs(x)); sum += x * x; }
      const rms = Math.sqrt(sum / d.length);
      const tail = d.slice(-48000);
      const tailRms = Math.sqrt(tail.reduce((n,x) => n+x*x, 0) / tail.length);
      reports.push({ name, seconds, peak, rms, tailRms, dBFS: 20 * Math.log10(Math.max(1e-10, rms)), sourcesAfterRender: a.oneShots.size });
      ensure(peak < 0.9, `${name} clips or exceeds output headroom`);
      if (capture) {
        const out = new Uint8Array(44 + d.length * 2), view = new DataView(out.buffer);
        const str = (at, text) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
        str(0, 'RIFF'); view.setUint32(4, out.length - 8, true); str(8, 'WAVEfmt '); view.setUint32(16, 16, true);
        view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, 48000, true); view.setUint32(28, 96000, true);
        view.setUint16(32, 2, true); view.setUint16(34, 16, true); str(36, 'data'); view.setUint32(40, d.length * 2, true);
        for (let i = 0; i < d.length; i++) view.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, d[i] * 32767)), true);
        let binary = ''; for (let i = 0; i < out.length; i += 8192) binary += String.fromCharCode(...out.subarray(i, i + 8192));
        wavs.push({ name, base64: btoa(binary) });
      }
      return { peak, rms, tailRms };
    }
    const ambient = await render('ambient', 3, a => a.startAmbience());
    const replay = await render('replay', 3, a => { a.startAmbience(); a.stopAmbience(); a.startAmbience(); });
    ensure(replay.rms / ambient.rms > 0.3, 'Round replay lost ambience');
    const mute = await render('master-mute', 5, a => { a.setVolume(0); a.startAmbience(); a.jumpscare(); a.ritual(); a.setTension(1, true); heartbeatFrames(a, 5); });
    ensure(mute.peak < 1e-7, 'Master mute must silence all horror events');
    const backgroundMuted = await render('background-mute', 3, a => { a.startAmbience(); a.setAmbientVolume(0); });
    const cry = await render('A-female-cry', 12, a => {
      const voice = a.lullaby(); ensure(voice, 'Female crying voice failed to start');
      ensure(voice.src.playbackRate.value === 1, 'Prepared female crying must play at its intended speed');
      voice.setPos(0, 0, -2); voice.setVol(1);
    }, true);
    ensure(cry.rms > 0.001, 'Female crying is inaudible');
    await render('A-female-laugh', 8, a => a.play('femalelaugh', { vol: 0.55, rate: 1 }), true);
    const laugh = await render('A-chase-laugh', 7, a => {
      a.startAmbience(); a.setAmbientVolume(0); a.setTension(1, true);
      ensure(a.chaseLaugh?.src.playbackRate.value === 1, 'Chase must play the prepared female laugh at its intended speed');
      const first = a.chaseLaugh;
      a.setTension(1, true); ensure(a.chaseLaugh === first, 'Frame updates must not restart laughter');
      ensure(a.chaseLaugh.src.buffer.getChannelData(0).slice(-6 * 48000).every(x => x === 0), 'Laughter must leave at least six quiet seconds between phrases');
    });
    ensure(laugh.rms > 0.001, 'Chase with recorded laughter is inaudible');
    const heart = await render('A-heartbeat', 6, a => heartbeatFrames(a, 6), true);
    ensure(heart.rms > 0.03, 'Heartbeat is inaudible across repeated panic beats');
    // A smoothed slider has a brief transition; check the existing full-tail test below.
    const chase = await render('A-chase', 13, a => { a.startAmbience(); a.setAmbientVolume(0); a.setTension(1, true); }, true);
    ensure(chase.rms > backgroundMuted.rms * 1.2, 'Chase warning lost with background muted');
    const stopped = await render('A-chase-stop', 6, a => {
      a.startAmbience(); a.setAmbientVolume(0); a.setTension(1, true);
      a.ctx.suspend(2).then(() => {
        a.setTension(0, false); ensure(!a.chaseLaugh, 'Laughter stays attached after losing target');
        return a.ctx.resume();
      });
    }, true);
    ensure(stopped.tailRms < 0.00001, 'Chase soundtrack keeps playing after losing its target');
    await render('A-jumpscare', 3, a => a.jumpscare(), true);
    await render('A-ritual', 5, a => a.ritual(), true);
    await render('A-chase-heartbeat', 6, a => { a.startAmbience(); a.setAmbientVolume(0); a.setTension(1, true); heartbeatFrames(a, 6); }, true);
    await render('A-coincident-events', 6, a => { a.startAmbience(); a.setTension(1, true); a.ritual(); a.jumpscare(); a.fireWhoosh(0, 0, 0); heartbeatFrames(a, 6); });
    const ctx = new OfflineAudioContext(2, 48000, 48000), Original = window.AudioContext;
    let a;
    try { window.AudioContext = function () { return ctx; }; a = new AudioEngine(); } finally { window.AudioContext = Original; }
    Object.assign(a.buffers, buffers); a.startAmbience();
    ensure(a.event('ritual', { id: 'q-1' }), 'First quest event rejected');
    ensure(!a.event('ritual', { id: 'q-1' }), 'Quest duplicate was played twice');
    ensure(!a.event('ritual', { id: 'q-2' }), 'Ritual cooldown bypassed');
    ensure(!a.event('unknown'), 'Unknown event was accepted');
    a.motorbike(0, 0, 1, 0); a.fireWhoosh(0, 0, 0); a.heartbeat(0.1, 1);
    a.setTension(1, true); ensure(a.chaseLaugh, 'Chase laugh did not start before teardown');
    a.stopAmbience(); ensure(a.oneShots.size === 0 && !a.chaseLaugh, 'Round teardown leaves queued vocal sources');
    a.startAmbience(); ensure(a.event('ritual', { id: 'q-1' }), 'Replay retains old quest dedupe');
    a.stopAmbience(); await ctx.startRendering();
    const { verifyAmbienceSpectrum } = await import('/tools/browser-audio-checks.js');
    const compatibility = await verifyAmbienceSpectrum();
    const { loadHuman, MonsterView, PlayerView } = await import('/src/characters.js');
    const human = await loadHuman(), m = new MonsterView(human);
    m.reveal(true); m.update(0.2);
    ensure(m.revealAmount === 1 && m.face.visible && m.jaw.visible && m.jaw.rotation.x < -0.5, 'Reveal performance did not open hair/jaw');
    m.reveal(false); m.update(0.02);
    ensure(m.revealAmount === 0 && !m.face.visible && !m.jaw.visible, 'Replay did not reset reveal');
    let released = 0; for (const g of m.ownedGeometries) g.addEventListener('dispose', () => released++);
    const expected = m.ownedGeometries.size;
    m.dispose(); m.dispose(); ensure(released === expected && m.ownedGeometries.size === 0, 'Monster procedural geometry leaked or duplicate dispose');
    const p = new PlayerView(human, 0, 'A test', '#fff', { value: null });
    let playerGeometryReleased = 0, sharedReleased = 0;
    p.beam.geometry.addEventListener('dispose', () => playerGeometryReleased++);
    const shared = new Set(); human.fbx.traverse(o => { if (o.isMesh) shared.add(o.geometry); });
    shared.forEach(g => g.addEventListener('dispose', () => sharedReleased++));
    p.dispose(); p.dispose();
    ensure(playerGeometryReleased === 1 && sharedReleased === 0, 'Player dispose leaked or released shared FBX');
    return { reports, compatibility, events: { dedupe: true, cooldown: true, teardown: true, replay: true }, character: { reveal: true, reset: true, disposedGeometry: released, playerDispose: true, sharedFBXPreserved: true }, wavs };
  });
  for (const sample of result.wavs) await writeFile(`raw/verification/${sample.name}.wav`, Buffer.from(sample.base64, 'base64'));
  delete result.wavs;
  await writeFile('raw/verification/A-audio-report.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally { await browser.close(); }
