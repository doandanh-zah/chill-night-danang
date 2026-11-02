// Cinematic time is independent of simulation time. No quest or AI events here.
export const OPENING_DURATION = 54;
export const ENDING_DURATION = 20;
export const OPENING_SHOTS = [
  { id: 'house', start: 0, end: 9, caption: 'opening_house', from: [3.4, 1.55, 3.1], to: [2.8, 1.5, 2.5], look: [-0.7, 1, -2.5] },
  { id: 'photo', start: 9, end: 17, caption: 'opening_photo', from: [-2.5, 1.65, -1.5], to: [-2.85, 1.65, -2.3], look: [-3.25, 1.65, -3.88] },
  { id: 'phone', start: 17, end: 24, caption: 'opening_sound', from: [1.3, 1.25, 1.5], to: [1.15, 0.98, 1.1], look: [0.8, 0.56, 0.35] },
  { id: 'window', start: 24, end: 33, caption: 'opening_call', from: [0.8, 1.65, -0.8], to: [0.8, 1.65, -2.6], look: [0.7, 1.55, -10] },
  { id: 'door', start: 33, end: 40, caption: 'opening_outside', from: [-2.5, 1.65, -1.5], to: [-2.5, 1.65, -6.2], look: [-2.5, 1.35, -10] },
  { id: 'bag', start: 40, end: 48, caption: 'opening_bag', from: [-1.2, 1.4, -7], to: [-1.6, 0.85, -8], look: [-2.5, 0.2, -9.5] },
  { id: 'blackout', start: 48, end: 54, caption: 'opening_blackout', from: [-2.5, 1.65, -8], to: [-2.5, 1.65, -8], look: [0, 2, -80] },
];

export function openingFrame(time, reducedMotion = false) {
  const elapsed = Math.max(0, Math.min(OPENING_DURATION, time));
  const shot = OPENING_SHOTS.find((s) => elapsed < s.end) || OPENING_SHOTS.at(-1);
  const p = Math.max(0, Math.min(1, (elapsed - shot.start) / (shot.end - shot.start)));
  const ease = reducedMotion ? 0.5 : p * p * (3 - 2 * p);
  const position = shot.from.map((v, i) => v + (shot.to[i] - v) * ease);
  // Dips to black hide camera cuts. No flashes or strobing.
  const fade = Math.max(0, 1 - (elapsed - shot.start) / 0.65, 1 - (shot.end - elapsed) / 0.65);
  return { shot, position, look: shot.look, fade, progress: elapsed / OPENING_DURATION, done: elapsed >= OPENING_DURATION };
}

export function endingFrame(time, win, reducedMotion = false) {
  const shots = win ? [
    { id: 'wake', start: 0, end: 7, caption: 'ending_dawn', from: [3.4, 1.5, 3.1], to: [2.9, 1.55, 2.7], look: [-0.3, 1, -2.4] },
    { id: 'morning', start: 7, end: 13, caption: 'ending_morning', from: [0.8, 1.65, -0.8], to: [0.8, 1.65, -2.2], look: [1, 2, -65] },
    { id: 'keepsake', start: 13, end: 20, caption: 'ending_keepsake', from: [-2.1, 0.9, 2.2], to: [-2.3, 0.6, 1.8], look: [-2.5, 0.3, 1.4] },
  ] : [
    { id: 'wake', start: 0, end: 7, caption: 'ending_night', from: [1.3, 1.25, 1.5], to: [1.15, 0.98, 1.1], look: [0.8, 0.56, 0.35] },
    { id: 'sleep', start: 7, end: 14, caption: 'ending_sleep', from: [3.4, 1.55, 3.1], to: [3.6, 1.55, 3.4], look: [-0.8, 0.3, 1.5] },
    { id: 'loop', start: 14, end: 20, caption: 'ending_loop', from: [1.15, 0.98, 1.1], to: [1.15, 0.98, 1.1], look: [0.8, 0.56, 0.35] },
  ];
  const elapsed = Math.max(0, Math.min(ENDING_DURATION, time));
  const shot = shots.find((s) => elapsed < s.end) || shots.at(-1);
  const p = (elapsed - shot.start) / (shot.end - shot.start), ease = reducedMotion ? 0.5 : p * p * (3 - 2 * p);
  return { shot, position: shot.from.map((v, i) => v + (shot.to[i] - v) * ease), look: shot.look,
    fade: Math.max(0, 1 - (elapsed - shot.start) / 0.7, 1 - (shot.end - elapsed) / 0.7),
    progress: elapsed / ENDING_DURATION, done: elapsed >= ENDING_DURATION };
}
