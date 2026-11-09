export const ANALOG_PRESETS = Object.freeze({ off: 0, light: 0.35, retro: 0.7 });
const MAX_CLOCK_SECONDS = 1e9; // >31 years; reject absurd finite inputs, do not poison state
const unit = (value, fallback = 0) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
const gains = Object.freeze({ threat: 0.7, stress: 0.5, capture: 1 });

// Render-clock seconds, never frame counts or Math.random. Bursts require a new
// event or a stress rising edge, then leave >=6 seconds of breathing room.
export function createAnalogSignal({ quality = 'high', enabled = true, intensity = ANALOG_PRESETS.light, reducedMotion = false } = {}) {
  let clock = null, burstAt = -Infinity, cooldownUntil = -Infinity, gain = 0, stressArmed = true;
  const state = { grain: 0, scan: 0, chroma: 0, tracking: 0, burst: 0, grainTime: 0 };
  let amount = unit(intensity, ANALOG_PRESETS.light), active = enabled !== false, reduced = reducedMotion === true;
  const soft = quality === 'low';
  function trigger(kind = 'threat') {
    if (!Object.hasOwn(gains, kind) || !active || amount === 0 || (clock ?? 0) < cooldownUntil) return false;
    burstAt = clock; // null anchors a first-frame event on the first sample
    gain = gains[kind];
    cooldownUntil = (clock ?? 0) + 6;
    return true;
  }
  return {
    configure(options = {}) {
      if (Object.hasOwn(options, 'intensity')) amount = unit(options.intensity, amount);
      if (Object.hasOwn(options, 'enabled')) active = options.enabled !== false;
      if (Object.hasOwn(options, 'reducedMotion')) reduced = options.reducedMotion === true;
      if (!active || amount === 0) { burstAt = -Infinity; gain = 0; }
    },
    trigger,
    sample(time, stress = 0) {
      const validTime = Number.isFinite(time) && time >= 0 && time <= MAX_CLOCK_SECONDS;
      if (validTime) clock = Math.max(clock ?? 0, time);
      else clock ??= 0;
      if (burstAt === null && validTime) { burstAt = clock; cooldownUntil = clock + 6; }
      const level = unit(stress);
      if (validTime && level < 0.4) stressArmed = true;
      if (validTime && level >= 0.75 && stressArmed) { trigger('stress'); stressArmed = false; }
      const age = clock - burstAt;
      // One smooth envelope, no strobe or periodic retrigger while threat holds.
      const phase = Math.max(0, Math.min(1, age / 0.36));
      const burst = age >= 0 && age < 0.36 ? Math.sin(phase * Math.PI) ** 2 * gain : 0;
      const strength = active ? amount : 0;
      const motion = soft || reduced ? 0 : 1;
      state.grain = strength * 0.016 * (soft || reduced ? 0.5 : 1);
      state.scan = strength * 0.008;
      state.chroma = motion * strength * (0.18 + 0.8 * burst); // framebuffer pixels
      state.tracking = motion * strength * burst * 1.5; // max 1.5 framebuffer pixels
      state.burst = burst * strength * motion;
      // Shader hash needs only a short repeating phase, never a large absolute
      // uptime that loses float precision or can overflow a GPU uniform.
      state.grainTime = motion ? Math.floor((clock % 1024) * 12) : 0;
      return state;
    },
    // Resume into an already-high stress value without replaying an old edge.
    // Calm (<.4) re-arms automatic stress; explicit new events remain available.
    reset() { clock = null; burstAt = -Infinity; cooldownUntil = -Infinity; gain = 0; stressArmed = false; },
  };
}
