export const CELL = 4;

// Map layout (cells): west bank city | river promenade | Han river | east promenade | east bank city.
export const MAP = {
  W: 400, H: 300, // 1,600 × 1,200 m playable area; scenery continues beyond it.
  waterY: -2.2,
};

export const MAX_PLAYERS = 4;
// Story/quest/inventory/vehicle network schema. Peers must match exactly, in
// addition to MAP_VERSION (net.js gates hello/lobby/start on it).
export const GAMEPLAY_VERSION = 'gameplay-3-interiors';
export const GRACE_SECONDS = 30;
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
  wander: 1.8,
  search: 2.1,
  investigate: 3.0,
  chase: 4.5,
  chaseBike: 6.3, // when the target rides a bike; bike cruise is 6.4, hard pedalling 8.2
  chasePerFuse: 0.15,
  chasePerPlayer: 0.12,
  huntChase: 5.5,
  huntInvestigate: 3.4,
  fov: (150 * Math.PI) / 180,
  vision: 18,
  visionFlashBonus: 10,
  trackSeconds: 2.6,
  searchSeconds: 12,
  killRange: 1.15,
  hearingPerFuse: 0.12,
};

// Encounter director: seconds without contact (chase, or a survivor within
// contactRange) before she re-forms out of sight near someone, by threat 0..6,
// then while hunting. Distances are metres from the chosen survivor.
export const DIRECTOR = {
  contactRange: 32,
  gap: [48, 40, 34, 28, 24, 20, 16],
  huntGap: 12,
  near: 28,
  far: 50,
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
// Everyday night-out clothes for the four survivors, painted into the stock
// human's 32px palette texture (rows: skin, eyes/brows, hair, shirt, trousers,
// shoes). Muted tones: the warm street light already lifts them a lot.
export const PLAYER_OUTFITS = [
  { skin: '#d6a47c', hair: '#17120f', shirt: '#2d3b57', trousers: '#2a2e38', shoes: '#1d1d1f' },
  { skin: '#bf8d66', hair: '#120f0d', shirt: '#59604a', trousers: '#6f624a', shoes: '#3b2b21' },
  { skin: '#deb38e', hair: '#231a14', shirt: '#73322e', trousers: '#1e1f23', shoes: '#cfcac0' },
  { skin: '#b48460', hair: '#0e0c0b', shirt: '#696b70', trousers: '#36435c', shoes: '#28282a' },
];

// Dragon Bridge model ("SMS CAU RONG" by lenhnvl, CC BY 4.0), authored in centimetres
// along +x with the dragon's head at +x. k scales length/height, kz scales width.
export const BRIDGE_MODEL = {
  url: 'assets/models/cau-rong.glb',
  k: 1,
  kz: 1,
  modelCenterX: 28.85, // metres, middle of the model's x extent
  modelX0: -267.6,
  modelX1: 325.3,
  // Deck top (lane markings) every 5 m from x0, in model centimetres.
  profile: {
    x0: -265,
    step: 5,
    y: [1757,1774,1792,1809,1827,1844,1862,1879,1897,1914,1932,1949,1966,1984,2001,2019,2036,2054,2071,2089,2106,2124,2141,2158,2176,2193,2211,2228,2246,2263,2281,2298,2316,2333,2351,2368,2386,2403,2420,2438,2455,2473,2490,2508,2526,2544,2561,2577,2591,2605,2619,2632,2646,2660,2674,2688,2701,2715,2724,2732,2740,2748,2756,2764,2772,2781,2789,2797,2810,2806,2809,2811,2814,2817,2819,2822,2825,2828,2830,2839,2830,2827,2824,2822,2819,2816,2814,2811,2808,2805,2810,2795,2787,2779,2771,2763,2755,2746,2738,2730,2724,2713,2699,2685,2671,2657,2644,2630,2616,2602,2588,2581,2559,2541,2523,2506,2488,2471,2453],
  },
};
