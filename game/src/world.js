// World generation and grid access. One island of moss, loam and slate, and hanging above it its
// exact mirror (turned upside down about y = 6.5), with emberglass specks and a driftglass underside.
// Pure functions over a flat Uint8Array: no meshes, no DOM, no Math.random.

import { WORLD, ISLES, RULES, PLAYER } from './config.js';
import { EMPTY, LOAM, STONE, MOSS, AMBER, DRIFT, CHALK } from './blocks.js';
import { fbm2, hash3 } from './random.js';

/** The flat index of a cell, or -1 outside the grid. */
export function idx(world, x, y, z) {
  const lx = x - world.ox;
  const ly = y - world.oy;
  const lz = z - world.oz;
  if (lx < 0 || ly < 0 || lz < 0 || lx >= world.sx || ly >= world.sy || lz >= world.sz) return -1;
  return (ly * world.sz + lz) * world.sx + lx;
}

export function inBounds(world, x, y, z) {
  return idx(world, x, y, z) !== -1;
}

/** A block id, or EMPTY outside the grid (the void). */
export function getBlock(world, x, y, z) {
  const i = idx(world, x, y, z);
  return i === -1 ? EMPTY : world.blocks[i];
}

/** Write a block id into the grid; the caller bumps world.version when the shape changes. */
export function setBlock(world, x, y, z, id) {
  const i = idx(world, x, y, z);
  if (i !== -1) world.blocks[i] = id;
}

/** A copy of a world (used when a block edit has to be a new value, never a mutation of the old). */
export function cloneWorld(world) {
  return { ...world, blocks: world.blocks.slice() };
}

/** The highest solid cell in a column at or below `fromY`, or null. */
export function topSolid(world, x, z, fromY) {
  for (let y = fromY; y >= world.oy; y--) {
    if (getBlock(world, x, y, z) !== EMPTY) return y;
  }
  return null;
}

/**
 * One column's shape: where its lower surface sits and how many blocks hang beneath it. The upper
 * island is the same column reflected about ISLES.mirrorY, so the two read as one island mirrored.
 * Returns null outside the isles' radius.
 */
function columnShape(seed, x, z) {
  const d = Math.hypot(x, z) / ISLES.radius;
  if (d > 1) return null;
  const n = fbm2(x * 0.16 + 40.5, z * 0.16 - 17.5, seed);
  const rim = Math.pow(d, 3) * ISLES.rimDroop;
  const surface = Math.round(1.6 - n * 6.2 - rim);
  const depth = Math.max(1, Math.round((ISLES.maxDepth - 1) * (1 - d * d * d) + 1 - rim * 0.3));
  return { surface, depth, d };
}

/** Rock, with a sprinkle of emberglass: the veins that make the isles worth looking at. */
function rockAt(seed, x, y, z) {
  return hash3(x, y, z, seed + 977) < 0.05 ? AMBER : STONE;
}

function fillLowerColumn(world, seed, x, z, shape) {
  const { surface, depth } = shape;
  const bottom = surface - depth + 1;
  // A second field decides the skin: moss meadow, bare loam, or a slate outcrop, so the isle is
  // never one flat carpet of green.
  const skin = fbm2(x * 0.11 - 8.2, z * 0.11 + 21.7, seed + 5012) + (hash3(x, 3, z, seed) - 0.5) * 0.08;
  const top = skin > 0.66 ? STONE : skin > 0.5 ? LOAM : MOSS;
  for (let y = surface; y >= bottom; y--) {
    let id = rockAt(seed, x, y, z);
    if (y === bottom && depth >= 3) id = DRIFT;
    else if (y === surface) id = top;
    else if (y >= surface - 2) id = top === MOSS ? LOAM : top;
    setBlock(world, x, y, z, id);
  }
}

function fillUpperColumn(world, seed, x, z, shape) {
  const underside = Math.round(ISLES.mirrorY * 2 - shape.surface);
  const top = underside + shape.depth - 1;
  const skin = fbm2(x * 0.11 - 8.2, z * 0.11 + 21.7, seed + 5012) + (hash3(x, 3, z, seed) - 0.5) * 0.08;
  const face = skin > 0.66 ? STONE : skin > 0.5 ? LOAM : MOSS;
  for (let y = underside; y <= top; y++) {
    let id = rockAt(seed, x, y, z);
    if (y === top && shape.depth >= 3) id = DRIFT;
    else if (y === underside) id = face;
    else if (y <= underside + 2) id = face === MOSS ? LOAM : face;
    setBlock(world, x, y, z, id);
  }
}

/**
 * The bits that make the isles read as places rather than a heightmap: moss tufts on both faces,
 * four chalk spires with an emberglass tip, and a ring of single stones drifting in the gap.
 */
function decorate(world, seed, shapes) {
  for (let x = world.ox; x < world.ox + world.sx; x++) {
    for (let z = world.oz; z < world.oz + world.sz; z++) {
      const shape = shapes.get(`${x},${z}`);
      if (!shape) continue;
      const tuft = hash3(x, 71, z, seed + 31);
      if (tuft > 0.88) setBlock(world, x, shape.surface + 1, z, MOSS);
      if (tuft < 0.1) setBlock(world, x, Math.round(ISLES.mirrorY * 2 - shape.surface) - 1, z, MOSS);
    }
  }

  // Four landmarks, two per floor: a chalk spire with an emberglass tip.
  for (const [x, z] of [[-4, 8], [5, -7]]) {
    const shape = shapes.get(`${x},${z}`);
    if (!shape) continue;
    for (let i = 1; i <= 3; i++) setBlock(world, x, shape.surface + i, z, CHALK);
    setBlock(world, x, shape.surface + 4, z, AMBER);
    const underside = Math.round(ISLES.mirrorY * 2 - shape.surface);
    for (let i = 1; i <= 3; i++) setBlock(world, x + 3, underside - i, z - 3, CHALK);
    setBlock(world, x + 3, underside - 4, z - 3, AMBER);
  }

  // Stones drifting in the gap: stepping stones for a brave flip, and something to aim at.
  const drift = [
    [10, 3, 1], [-11, 2, -4], [3, -11, 3], [-2, 12, -2], [7, 6, 8],
  ];
  for (const [x, z, y] of drift) {
    setBlock(world, x, y, z, CHALK);
    setBlock(world, x, Math.round(ISLES.mirrorY * 2 - y), z, DRIFT);
  }
}

/** How far a shard floats off the block above or below it: close enough to walk into at a head's height. */
const SHARD_GAP = 0.9;

/** The highest solid cell in a column, searching down from the gap. */
function highestSolid(world, x, z) {
  for (let y = 7; y > world.oy; y--) if (getBlock(world, x, y, z) !== EMPTY) return y;
  return null;
}

/** The lowest solid cell in a column, searching up from the gap (the mirrored isle's underside). */
function lowestSolid(world, x, z) {
  for (let y = 7; y < world.oy + world.sy; y++) if (getBlock(world, x, y, z) !== EMPTY) return y;
  return null;
}

/**
 * The heading a run opens on: the direction with the most open view at eye height, level, down and
 * up, so the player starts looking out over the isle instead of into the side of a terrace that
 * happens to sit two blocks away.
 */
function openHeading(world, spawn) {
  const eye = { x: spawn.x, y: spawn.y + PLAYER.eye, z: spawn.z };
  const pitches = [0, -0.35, 0.35];
  let best = 0;
  let bestScore = -1;
  for (let i = 0; i < 16; i++) {
    const yaw = (i / 16) * Math.PI * 2;
    let score = 0;
    for (const pitch of pitches) {
      const cx = -Math.sin(yaw) * Math.cos(pitch);
      const cy = Math.sin(pitch);
      const cz = -Math.cos(yaw) * Math.cos(pitch);
      for (let d = 0.25; d <= 16; d += 0.25) {
        const x = Math.floor(eye.x + cx * d);
        const y = Math.floor(eye.y + cy * d);
        const z = Math.floor(eye.z + cz * d);
        if (getBlock(world, x, y, z) !== EMPTY) break;
        score += 0.25;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = yaw;
    }
  }
  return best;
}

/** The six shard columns, in the order they are worth collecting: three below, three above. */
const SHARD_COLUMNS = [
  { x: -6, z: 5, up: false },
  { x: 6, z: 6, up: false },
  { x: 0, z: -9, up: false },
  { x: -8, z: -6, up: true },
  { x: 9, z: -2, up: true },
  { x: 2, z: 9, up: true },
];

/**
 * A fresh world from a seed: the grid, the player's spawn point and the six sky shards. Everything
 * is derived from the seed alone, so the same seed is always the same pair of isles.
 */
export function createWorld(seed) {
  const world = {
    seed,
    sx: WORLD.sx,
    sy: WORLD.sy,
    sz: WORLD.sz,
    ox: WORLD.ox,
    oy: WORLD.oy,
    oz: WORLD.oz,
    blocks: new Uint8Array(WORLD.sx * WORLD.sy * WORLD.sz),
    version: 0,
  };

  const shapes = new Map();
  for (let x = world.ox; x < world.ox + world.sx; x++) {
    for (let z = world.oz; z < world.oz + world.sz; z++) {
      const shape = columnShape(seed, x, z);
      if (shape === null) continue;
      shapes.set(`${x},${z}`, shape);
      fillLowerColumn(world, seed, x, z, shape);
      fillUpperColumn(world, seed, x, z, shape);
    }
  }

  decorate(world, seed, shapes);

  const spawnShape = shapes.get('0,0') ?? { surface: 0 };
  const foot = { x: 0.5, y: spawnShape.surface + 1, z: 0.5 };
  const spawn = { ...foot, yaw: openHeading(world, foot) };

  // Each shard floats a body's height clear of the block it hangs over. It is measured from the block
  // that is really there (a moss tuft or a spire, not the smooth surface it grew from), so a gem is
  // always in the air, within a head's reach of someone standing under it, and never inside a block.
  const shards = SHARD_COLUMNS.map((col, i) => {
    const face = col.up ? lowestSolid(world, col.x, col.z) : highestSolid(world, col.x, col.z);
    const shape = shapes.get(`${col.x},${col.z}`) ?? { surface: 0 };
    const anchor = face ?? (col.up ? ISLES.mirrorY * 2 - shape.surface : shape.surface);
    const y = col.up ? anchor - SHARD_GAP : anchor + 1 + SHARD_GAP;
    return { id: i, x: col.x + 0.5, y, z: col.z + 0.5, up: col.up, taken: false };
  });

  return { world, spawn, shards };
}

/** The number of shards still out there. */
export function shardsLeft(shards) {
  return shards.reduce((n, s) => n + (s.taken ? 0 : 1), 0);
}

/** Below the isles or above them: the void that ends a run. */
export function inVoid(y) {
  return y < RULES.voidLow || y > RULES.voidHigh;
}
