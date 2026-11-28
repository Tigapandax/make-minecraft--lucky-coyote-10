// Tunable numbers for Upfall, all in one place. Nothing here touches the DOM, so the headless
// auto-player in sim/ can step the same game the browser draws.

/** Fixed simulation rate: every delay in this game is counted in frames, never milliseconds. */
export const FPS = 60;
/** One simulation tick, in seconds. */
export const DT = 1 / FPS;

/** The world grid: 41 x 57 x 41 cells, centred on the two islands. */
export const WORLD = {
  sx: 41,
  sy: 57,
  sz: 41,
  ox: -20,
  oy: -16,
  oz: -20,
};

/** The mirrored isles. The lower one's surface is `SURFACE - noise`, the upper one hangs at `MIRROR - that`. */
export const ISLES = {
  radius: 13.2,
  mirrorY: 6.5,
  /** How far the outer rim droops, in blocks. */
  rimDroop: 5,
  /** How many blocks of rock hang under (or sit on top of) each column at its middle. */
  maxDepth: 9,
};

/** Player body and movement. */
export const PLAYER = {
  half: 0.3,
  height: 1.75,
  eye: 1.62,
  speed: 5.4,
  airAccel: 0.055,
  groundAccel: 0.42,
  gravity: 27,
  jump: 8.4,
  maxFall: 27,
  /** Frames between gravity flips. */
  flipCooldown: 36,
  flipKick: 2.6,
  /**
   * The beat after a flip where the fall barely starts: 14 frames of near-weightless drift, so the
   * player can pick a landing spot on the other floor instead of being thrown at it.
   */
  flipHang: 14,
  flipHangGravity: 0.2,
  flipHangSteer: 2.5,
  reach: 6,
  /** A shard is picked up inside this radius of the body's centre. */
  shardReach: 1.7,
};

/** The run itself: six shards, two minutes, and a void that ends the trip. */
export const RULES = {
  shards: 6,
  timeFrames: 60 * 120,
  /** Drift charges: each gravity flip spends one, and each shard restores two. */
  charges: 4,
  maxCharges: 6,
  voidLow: -14,
  voidHigh: 30,
};

/** Sky and lighting. The renderer reads these; the simulation only reads RULES. */
export const LOOK = {
  horizon: 0xffc9a3,
  zenith: 0x303a72,
  fog: 0xe0b294,
  sun: 0xfff3d6,
  blockSize: 1,
};
