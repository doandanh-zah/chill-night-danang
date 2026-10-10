// Render the real AudioContext graph against its clock: spacing, interruption,
// silence, routing and lifecycle. The WAV is a listening sample, not a taste test.
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.DANANG_CHROMIUM ? { executablePath: process.env.DANANG_CHROMIUM } : {}) });
await mkdir('raw/verification', { recursive: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/@vite/client', route => route.fulfill({ contentType: 'application/javascript', body: 'export function createHotContext() { return { on(){}, accept(){}, dispose(){}, prune(){}, invalidate(){}, data:{} }; } export function injectQuery(url) { return url; } export function updateStyle() {} export function removeStyle() {}' }));
  await page.goto(`${process.env.DANANG_URL || 'http://127.0.0.1:5204'}/tools/verify-horror-audio.html`);
  const result = await page.evaluate(async () => {
    const { AmbientMusic } = await import('/src/ambient-music.js');
    const { AudioEngine } = await import('/src/audio.js');
    const ensure = (ok, msg) => { if (!ok) throw new Error(msg); };
    const reports = [];
    async function render(name, seconds, setup, rate = 8000) {
      const ctx = new OfflineAudioContext(2, seconds * rate, rate);
      const output = ctx.createGain(); output.connect(ctx.destination);
      const music = new AmbientMusic(ctx, output, () => 0);
      const checks = [];
      const at = (time, action) => checks.push(ctx.suspend(time).then(() => { action(); return ctx.resume(); }));
      setup({ ctx, music, at, output });
      const buffer = await ctx.startRendering(); await Promise.all(checks);
      const data = buffer.getChannelData(0);
      const rms = (from, to) => {
        const d = data.subarray(Math.floor(from * rate), Math.floor(to * rate));
        return Math.sqrt(d.reduce((n, x) => n + x * x, 0) / d.length);
      };
      const peak = data.reduce((p, x) => Math.max(p, Math.abs(x)), 0);
      ensure(peak < 0.5, `${name}: music exceeds quiet output headroom`);
      reports.push({ name, seconds, peak });
      return { music, buffer, data, rms };
    }
    const starts = [];
    const schedule = await render('three-pieces-with-long-rests', 490, ({ music, at, ctx }) => {
      music.start();
      for (let t = 1; t < 490; t++) at(t, () => {
        const before = music.active;
        music.update(false);
        if (music.active && music.active !== before) starts.push({ at: ctx.currentTime, piece: music.lastPiece, endsAt: music.active.endsAt });
      });
    });
    ensure(starts.length === 3, 'Expected three separated pieces over eight minutes');
    ensure(starts[0].at >= 35 && starts[0].at < 36, 'First cue entrance is wrong');
    ensure(new Set(starts.map(s => s.piece)).size === 3, 'Three distinct original pieces should play');
    ensure(schedule.rms(0, 34) === 0, 'Music starts immediately instead of allowing opening silence');
    for (const [i, s] of starts.entries()) {
      ensure(schedule.rms(s.at + 10, s.at + 30) > 0.005, `Piece ${i} is inaudible`);
      if (i < starts.length - 1) {
        ensure(starts[i + 1].at - s.endsAt >= 110, 'Music repeats without a long rest');
        ensure(schedule.rms(s.endsAt + 1, starts[i + 1].at - 1) === 0, 'Scheduled rest contains sound');
      }
    }
    ensure(!schedule.music.active, 'Finished cue retains its audio nodes');
    const interrupted = await render('danger-and-recovery', 240, ({ music, at }) => {
      music.start();
      for (let t = 1; t < 240; t++) at(t, () => music.update(t >= 50 && t < 70));
    });
    ensure(interrupted.rms(42, 49) > 0.005, 'No music before detection');
    ensure(interrupted.rms(52, 140) === 0, 'Music competes with danger or resumes too soon');
    ensure(interrupted.rms(220, 230) > 0.005, 'Music never resumes after the scheduled rest');
    const replay = await render('stop-and-replay', 100, ({ music, at }) => {
      music.start();
      for (let t = 1; t < 100; t++) at(t, () => {
        if (t === 50) { music.stop(); ensure(!music.enabled && !music.active, 'Teardown did not release cue ownership'); }
        if (t === 55) music.start();
        music.update(false);
      });
    });
    ensure(replay.rms(52, 89) === 0, 'Previous round notes survive teardown/replay');
    ensure(replay.rms(93, 99) > 0.002, 'Replay did not restart fresh music');
    // Use the actual engine to prove both existing sliders control the music.
    const routed = async (ambient, master) => {
      const ctx = new OfflineAudioContext(2, 8 * 8000, 8000), Original = window.AudioContext;
      let engine;
      try { window.AudioContext = function () { return ctx; }; engine = new AudioEngine(); }
      finally { window.AudioContext = Original; }
      engine.amb.gain.value = 1;
      engine.setAmbientVolume(ambient); engine.setVolume(master);
      engine.music.playPiece(0);
      const b = await ctx.startRendering(), d = b.getChannelData(0).slice(-8000);
      return Math.sqrt(d.reduce((n, x) => n + x * x, 0) / d.length);
    };
    const routing = { audible: await routed(0.6, 0.8), ambienceMuted: await routed(0, 0.8), masterMuted: await routed(0.6, 0) };
    ensure(routing.audible > 0.002 && routing.ambienceMuted < 1e-7 && routing.masterMuted === 0, 'Existing volume controls do not govern music');
    const preview = await render('ambient-music-preview', 68, ({ music }) => music.playPiece(0), 48000);
    // Stereo PCM WAV for listening to a full original piece, without the wait.
    const channels = [preview.buffer.getChannelData(0), preview.buffer.getChannelData(1)];
    const bytes = new Uint8Array(44 + channels[0].length * 4), view = new DataView(bytes.buffer);
    const str = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
    str(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); str(8, 'WAVEfmt '); view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); view.setUint16(22, 2, true); view.setUint32(24, 48000, true); view.setUint32(28, 192000, true);
    view.setUint16(32, 4, true); view.setUint16(34, 16, true); str(36, 'data'); view.setUint32(40, bytes.length - 44, true);
    for (let i = 0; i < channels[0].length; i++) for (let ch = 0; ch < 2; ch++) view.setInt16(44 + i * 4 + ch * 2, Math.max(-32768, Math.min(32767, channels[ch][i] * 32767)), true);
    let binary = ''; for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return { reports, starts, routing, wav: btoa(binary) };
  });
  await writeFile('raw/verification/ambient-music-preview.wav', Buffer.from(result.wav, 'base64'));
  delete result.wav;
  // Exercise the real game's alert/death gate, not just the score scheduler.
  await page.addInitScript(() => localStorage.setItem('cnd.settings', JSON.stringify({ quality: 'low', vol: 0, ambVol: 0 })));
  await page.route('**/src/main.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('  renderer.compile(scene, camera);', '').replace('  step(true);\n}\nconst ticker', '  step(false);\n}\nconst ticker') });
  });
  await page.goto(process.env.DANANG_URL || 'http://127.0.0.1:5204');
  await page.waitForSelector('#title.show', { timeout: 60000 });
  await page.click('#btn-solo');
  await page.waitForFunction(() => window.__cnd?.game?.started, null, { timeout: 60000 });
  result.game = await page.evaluate(async () => {
    const { verifyRoundAudio } = await import('/tools/browser-audio-checks.js');
    return verifyRoundAudio(__cnd.game);
  });
  if (errors.length) throw new Error(`Game/audio errors: ${errors.join('; ')}`);
  await writeFile('raw/verification/ambient-music-report.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally { await browser.close(); }
