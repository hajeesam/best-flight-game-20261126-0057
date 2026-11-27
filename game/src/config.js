// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// The world is a tropical archipelago the plane flies over: distance ahead is in metres,
// lateral position in metres, altitude in feet.

export const FIELD = { width: 1280, height: 720, horizon: 300 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How far ahead the camera sees, in metres. Objects spawn at this distance and grow as near. */
export const VIEW_DIST = 900;

/** The flyable corridor, in metres left/right of the route centre line. */
export const CORRIDOR = 230;

export const PLANE = {
  /** Knots. Below MIN_SPEED while climbing the wing stalls; above MAX_SPEED the airframe shakes. */
  minSpeed: 42,
  cruiseSpeed: 88,
  maxSpeed: 148,
  boostSpeed: 168,
  /** Metres per second of lateral travel at full bank. */
  lateralSpeed: 150,
  /** Feet per second of climb/descent at full pitch. */
  climbRate: 210,
  /** How fast the bank angle chases the steering input (radians per second). */
  bankRate: 2.6,
  maxBank: 0.62,
  /** Knots per second gained or lost. */
  accel: 26,
  decel: 34,
  /** Fuel units burned per second at cruise throttle, and extra while boosting. */
  fuelBurn: 0.85,
  boostBurn: 1.1,
  /** Seconds of grace after a hit before the next hit can land. */
  invulnerable: 1.6,
};

export const LIVES = 3;

/** Fuel tank size; a full tank is 100. Landing on the home runway refills it. */
export const FUEL_MAX = 100;
/** Below this fuel the gauge flashes and the engine sputters. */
export const FUEL_LOW = 22;

/** Rings: how many make one Ring Run, their spacing, and the points each is worth. */
export const RINGS = { count: 5, spacing: 340, points: 100, comboBonus: 50, radius: 46 };
/** Cargo drop: points for a dead-centre drop, scaled down by landing distance from the pad. */
export const CARGO = { points: 250, padRadius: 70, perfectRadius: 16 };
/** Rescue: points for the pickup, and again for delivering the sailor to the runway. */
export const RESCUE = { pickupPoints: 200, deliverPoints: 200 };
/** Points per 100 metres flown, and per mission completed in a row without damage. */
export const DISTANCE_POINTS = 2;
export const FLAWLESS_BONUS = 150;

/** Storm clouds: how often they appear, how fast they drift, damage per hit. */
export const STORM = { interval: 7, intervalJitter: 4, drift: 12, damage: 1, radius: 55 };

export const LEVEL = { missionsPerLevel: 3, max: 9 };

/** How many world objects can exist at once; pools are allocated once, at boot. */
export const POOL_SIZE = 96;

export const PALETTE = {
  backdrop: '#0d1b2e',
  skyTop: '#2f6fb4',
  skyMid: '#7db8e8',
  skyLow: '#cfe8f7',
  sun: '#ffd76a',
  sunGlow: 'rgba(255, 214, 106, 0.35)',
  seaDeep: '#0e5f8a',
  sea: '#1b87b8',
  seaLight: '#4db2dd',
  sand: '#f2dd9e',
  grass: '#4da24a',
  grassDark: '#2f7d33',
  palm: '#1f6b2a',
  town: '#e8e0d0',
  roof: '#c65a3c',
  mountain: '#6b7a8d',
  mountainSnow: '#eef3f7',
  runway: '#3a3f4a',
  runwayLine: '#f5f5f0',
  ring: '#ffd94d',
  ringGlow: 'rgba(255, 217, 77, 0.45)',
  ringNext: '#7dffce',
  cloud: '#ffffff',
  storm: '#6b7488',
  stormCore: '#4b5468',
  planeBody: '#e8452c',
  planeWing: '#f6f1e6',
  planeTrim: '#ffd94d',
  prop: 'rgba(220, 230, 240, 0.55)',
  text: '#f4f7fa',
  muted: '#b8c7d6',
  panel: 'rgba(10, 26, 44, 0.82)',
  panelLine: '#3d6a94',
  warn: '#ff5a4d',
  ok: '#7dffce',
  gauge: '#37c8e8',
  fuelLow: '#ff5a4d',
  hud: '#eaf6ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'skycourier.best';
