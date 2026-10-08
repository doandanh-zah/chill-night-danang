export const CELL = 4;

// Map layout (cells): west bank city | river promenade | Han river | east promenade | east bank city.
export const MAP = {
  W: 36,
  H: 24,
  riverX0: 13, // first water column
  riverX1: 22, // last water column
  bridgeZ0: 11, // bridge / main avenue rows
  bridgeZ1: 12,
  waterY: -2.2,
};

export const FUSE_COUNT = 6; // altars to light incense at
export const MAX_PLAYERS = 4;
export const GRACE_SECONDS = 45;
export const NET_HZ = 15;

export const PLAYER = {
  radius: 0.3,
  eye: 1.62,
  crouchEye: 1.0,
  walk: 3.0,
  sprint: 5.8,
  crouch: 1.5,
  staminaSeconds: 5,
  staminaRegenSeconds: 8,
  breathSeconds: 8,
  breathRegenSeconds: 5,
  interactRange: 1.9,
};

export const MONSTER = {
  radius: 0.38,
  height: 1.78,
  wander: 1.5,
  search: 1.9,
  investigate: 2.6,
  chase: 4.3,
  chasePerFuse: 0.13,
  chasePerPlayer: 0.12,
  huntChase: 5.3,
  huntInvestigate: 3.4,
  fov: (150 * Math.PI) / 180,
  vision: 16,
  visionFlashBonus: 10,
  trackSeconds: 2.0,
  searchSeconds: 12,
  killRange: 1.15,
  hearingPerFuse: 0.1,
};

export const NOISE = {
  sprintStep: 13,
  walkStep: 5,
  pickup: 7,
  hideDoor: 6,
  breath: 3.6,
  gasp: 11,
};

export const PLAYER_COLORS = ['#e8c547', '#5fb3d9', '#d9675f', '#8bd96b'];
export const PLAYER_SKINS = ['ClothedLightSkin.png', 'ClothedDarkSkin.png', 'ClothedLightSkin1.png', 'ClothedDarkSkin1.png'];
