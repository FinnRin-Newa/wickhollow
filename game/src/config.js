// Emberfall Vale — tuning, palette and world constants.
// A top-down 2D survival game: gather wood, stone, berries and herbs in a
// pine vale, craft a campfire, walls and a torch, eat to stay fed, and live
// through three days while ember wolves hunt at night and spore slimes
// drift in by day. The playfield is a fixed 1280x720 logical view over a
// larger scrolling world, so no rule below depends on the window size.
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2400, height: 1600 };
export const STEP = 1 / 60;
export const GOAL_DAYS = 3;

export const PLAYER = {
  radius: 16,
  speed: 235,
  gatherRange: 82,
  gatherTime: 0.55,
  attackRange: 62,
  attackDamage: 34,
  attackCooldown: 0.38,
  maxHealth: 100,
  maxHunger: 100,
  hungerDrain: 0.55,
  starveDamage: 3.2,
  healNearFire: 2.4,
};

export const DAY = {
  // One full day lasts 150 seconds: 95 s of daylight, 55 s of night.
  length: 150,
  daylight: 95,
  dawn: 12,
  dusk: 12,
};

export const COSTS = {
  campfire: { wood: 5, stone: 3 },
  wall: { wood: 4 },
  torch: { wood: 2, herb: 1 },
  snare: { wood: 3, herb: 2 },
};

export const FOOD = {
  berryHunger: 26,
  berryHealth: 4,
  mushroomHunger: 14,
  mushroomHealth: -6,
};

export const ENEMY = {
  wolf: { radius: 15, speed: 178, health: 70, damage: 13, score: 40 },
  slime: { radius: 18, speed: 62, health: 55, damage: 8, score: 25 },
};

export const PALETTE = {
  grassDay: '#5d8a4a',
  grassNight: '#2c4636',
  pine: '#2f6b3a',
  pineDark: '#1e4a2c',
  trunk: '#6b4a2f',
  stone: '#8d9299',
  stoneDark: '#5f646b',
  berry: '#d84a6e',
  herb: '#7ec850',
  mushroom: '#e8b34b',
  playerCloak: '#e07840',
  playerHood: '#f2a65a',
  wolf: '#4a4a58',
  wolfEye: '#ff5a3c',
  slime: '#7ed957',
  slimeCore: '#3f9e4d',
  fire: '#ffb347',
  fireCore: '#ffe08a',
  water: '#3f7fa8',
  panel: 'rgba(18, 24, 18, 0.82)',
  panelEdge: '#c9a86a',
  text: '#f5ecd7',
  muted: '#b8c4a8',
  danger: '#ff6b57',
  gold: '#ffd166',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const BEST_KEY = 'emberfall-vale.best';
