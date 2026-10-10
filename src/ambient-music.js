// Original, sparse night pieces. Only the spacing is inspired by sandbox games:
// slow felt keys and a warm pad, followed by considerably longer silence.
export const MUSIC_TIMING = Object.freeze({ first: [35, 65], rest: [110, 200], recovery: 65 });

const PIECES = [
  {
    bar: 7.5,
    chords: [[48, 55, 59, 62], [45, 52, 55, 59], [41, 48, 52, 57], [43, 50, 55, 57],
      [38, 45, 53, 57], [41, 48, 52, 55], [48, 55, 59, 62], [43, 50, 55, 60]],
    melody: [[67, 71, 74], [72, 71], [69, 67, 64], [62, 67], [65, 69, 72], [71, 67], [64, 67, 74], [72, 67]],
  },
  {
    bar: 8,
    chords: [[43, 50, 57, 59], [40, 47, 54, 55], [48, 55, 59, 62], [38, 45, 52, 54],
      [45, 52, 55, 59], [48, 55, 57, 62], [43, 50, 57, 59], [43, 50, 55, 62]],
    melody: [[71, 69], [67, 66, 62], [64, 67], [69, 66], [64, 67, 71], [69, 67], [62, 66, 69], [67, 62]],
  },
  {
    bar: 8.5,
    chords: [[45, 52, 59, 60], [41, 48, 55, 57], [48, 55, 59, 64], [43, 50, 57, 59],
      [38, 45, 52, 53], [41, 48, 55, 57], [45, 52, 59, 60], [40, 47, 55, 59]],
    melody: [[72, 71, 67], [69, 64], [67, 71, 76], [74, 71], [69, 65], [64, 67, 69], [71, 72], [67, 64]],
  },
];

export class AmbientMusic {
  constructor(ctx, output, random = Math.random) {
    this.ctx = ctx;
    this.output = output;
    this.random = random;
    this.enabled = false;
    this.active = null;
    this.lastPiece = -1;
    const real = new Float32Array(6);
    const imag = new Float32Array([0, 1, 0.18, 0.06, 0.012, 0.005]);
    this.keys = ctx.createPeriodicWave(real, imag);
  }

  between([low, high]) { return low + this.random() * (high - low); }

  start() {
    this.stop();
    this.enabled = true;
    this.nextAt = this.ctx.currentTime + this.between(MUSIC_TIMING.first);
  }

  stop() {
    this.enabled = false;
    this.fade(0.15);
    this.nextAt = Infinity;
  }

  update(blocked) {
    if (!this.enabled) return;
    const now = this.ctx.currentTime;
    if (blocked) {
      // Hold a full quiet interval after the last unsafe frame, including when
      // the ghost interrupts a rest. No song bursts immediately after a chase.
      this.fade(0.7);
      this.nextAt = Math.max(this.nextAt, now + MUSIC_TIMING.recovery);
      return;
    }
    if (now < this.nextAt) return;
    const index = this.lastPiece < 0 ? Math.floor(this.random() * PIECES.length)
      : (this.lastPiece + 1 + Math.floor(this.random() * (PIECES.length - 1))) % PIECES.length;
    this.lastPiece = index;
    const duration = this.playPiece(index);
    this.nextAt = now + duration + this.between(MUSIC_TIMING.rest);
  }

  fade(seconds) {
    const cue = this.active;
    if (!cue) return;
    this.active = null;
    const now = this.ctx.currentTime;
    cue.gain.gain.cancelAndHoldAtTime(now);
    cue.gain.gain.linearRampToValueAtTime(0, now + seconds);
    for (const source of cue.sources) {
      try { source.stop(now + seconds); } catch { /* Already ended. */ }
    }
  }

  playPiece(index) {
    this.fade(0.15);
    const piece = PIECES[index], ctx = this.ctx, start = ctx.currentTime;
    const duration = piece.bar * piece.chords.length + 8;
    const gain = ctx.createGain(), tone = ctx.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = 2200; tone.Q.value = 0.45;
    tone.connect(gain); gain.connect(this.output);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.8, start + 7);
    gain.gain.setValueAtTime(0.8, start + duration - 10);
    gain.gain.linearRampToValueAtTime(0, start + duration);
    const cue = { gain, tone, sources: new Set(), endsAt: start + duration };
    this.active = cue;
    const note = (midi, at, length, volume, pad = false, pan = 0) => {
      const osc = ctx.createOscillator(), envelope = ctx.createGain(), stereo = ctx.createStereoPanner();
      if (pad) osc.type = 'sine'; else osc.setPeriodicWave(this.keys);
      osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
      stereo.pan.value = pan;
      envelope.gain.setValueAtTime(0, at);
      envelope.gain.linearRampToValueAtTime(volume, at + (pad ? 2.4 : 0.018));
      if (pad) {
        envelope.gain.setValueAtTime(volume, at + length - 2.5);
        envelope.gain.linearRampToValueAtTime(0, at + length);
      } else {
        envelope.gain.exponentialRampToValueAtTime(0.0001, at + length - 0.1);
        envelope.gain.linearRampToValueAtTime(0, at + length);
      }
      osc.connect(envelope); envelope.connect(stereo); stereo.connect(tone);
      cue.sources.add(osc);
      osc.onended = () => {
        osc.disconnect(); envelope.disconnect(); stereo.disconnect();
        cue.sources.delete(osc);
        if (!cue.sources.size) {
          tone.disconnect(); gain.disconnect();
          if (this.active === cue) this.active = null;
        }
      };
      osc.start(at); osc.stop(at + length);
    };
    piece.chords.forEach((chord, bar) => {
      const at = start + bar * piece.bar;
      // Spread the keys across the bar; a sparse, human-paced arpeggio rather
      // than a beat. Pads overlap gently under the next chord.
      chord.forEach((midi, n) => {
        note(midi, at + 0.15 + n * 0.38, 6.8, n ? 0.065 : 0.095, false, (n - 1.5) * 0.12);
        note(midi, at, piece.bar + 3, 0.012, true, (n - 1.5) * 0.25);
      });
      piece.melody[bar].forEach((midi, n) => note(midi, at + 2 + n * 1.7, 7, 0.09 - n * 0.008, false, n % 2 ? 0.18 : -0.18));
    });
    return duration;
  }
}
