// Staged frames for the entry's screenshots. Each one builds a real state (positions, blocks, phase)
// and lets the normal renderer draw it: nothing here paints a picture by hand.

import { PHASE } from './step.js';
import { PLAYER } from './config.js';
import { CHALK, DRIFT, MOSS } from './blocks.js';
import { setBlock, getBlock } from './world.js';

/** The top of the lower island in a column (the first solid cell going down from the gap). */
export function lowerTop(world, x, z) {
  for (let y = 7; y > world.oy; y--) if (getBlock(world, x, y, z) !== 0) return y;
  return null;
}

/** The underside of the upper island in a column (the first solid cell going up from the gap). */
export function upperBottom(world, x, z) {
  for (let y = 7; y < world.oy + world.sy; y++) if (getBlock(world, x, y, z) !== 0) return y;
  return null;
}

function playing(state) {
  return { ...state, phase: PHASE.PLAYING, events: [], notice: null };
}

/**
 * `?shot=title|updrift|build|win` stages one scene on top of a fresh world. A shot may set
 * `state.pose` to pin the camera; the simulation still runs underneath.
 */
export function stageShot(name, state) {
  if (name === 'title') {
    return { ...state, phase: PHASE.TITLE, pose: { pos: [14, 4.2, 39], look: [-5, 8.2, 0] } };
  }

  if (name === 'updrift') {
    const s = playing(state);
    const world = { ...s.world, blocks: s.world.blocks.slice() };
    // A chalk ledge nailed to the ceiling of the mirrored isle, near its rim: the ground a flipped
    // player stands on. The camera hangs in the void under it, so the frame is mostly open sky.
    const ax = 8;
    const az = -9;
    const ceiling = upperBottom(world, ax, az) ?? 13;
    for (let i = 0; i < 4; i++) {
      setBlock(world, ax + i, ceiling - 1, az, CHALK);
      if (i < 2) setBlock(world, ax + i, ceiling - 1, az + 1, CHALK);
    }
    setBlock(world, ax + 2, ceiling - 1, az + 1, DRIFT);
    setBlock(world, ax + 3, ceiling - 1, az + 1, MOSS);
    world.version += 1;
    // the shard that hangs under the ledge, bait for the climb
    const shards = s.shards.map((shard) =>
      shard.id === 4 ? { ...shard, taken: true } : shard.id === 3 ? { ...shard, x: ax + 2.4, y: ceiling - 3.4, z: az + 0.6 } : shard,
    );
    return {
      ...s,
      world,
      shards,
      taken: 2,
      hotbar: 3,
      framesLeft: 60 * 96,
      tick: 240,
      player: {
        ...s.player,
        x: ax + 1.5,
        y: ceiling - 1 - PLAYER.height - 0.02,
        z: az + 0.5,
        gdir: -1,
        onGround: true,
        charges: 3,
        vy: 0,
        vx: 0,
        vz: 0,
        yaw: -0.95,
        pitch: -0.12,
        mode: 'idle',
        stride: 1.2,
      },
      notice: { text: 'Gravity up — the ceiling is a floor', until: 1000 },
      pose: { pos: [ax + 8, ceiling - 6, az - 7], look: [ax - 0.5, ceiling - 3.5, az + 1] },
      result: null,
    };
  }

  if (name === 'build') {
    const s = playing(state);
    const world = { ...s.world, blocks: s.world.blocks.slice() };
    const x = 4;
    const z = 3;
    const top = lowerTop(world, x, z) ?? -5;
    // a chalk staircase off the moss: six steps climbing toward the gap, then a lookout platform
    for (let i = 0; i < 6; i++) setBlock(world, x + i, top + 1 + i, z, CHALK);
    const px = x + 6;
    const py = top + 7;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) setBlock(world, px + dx, py, z + dz, CHALK);
    setBlock(world, px - 1, py, z + 1, MOSS);
    setBlock(world, px, py + 1, z - 1, DRIFT);
    world.version += 1;
    return {
      ...s,
      world,
      hotbar: 3,
      framesLeft: 60 * 71,
      tick: 900,
      player: {
        ...s.player,
        x: px + 0.5,
        y: py + 1,
        z: z + 0.5,
        gdir: 1,
        onGround: true,
        charges: 4,
        vy: 0,
        vx: 0,
        vz: 0,
        yaw: 0.7,
        pitch: -0.16,
        mode: 'idle',
        stride: 0.4,
      },
      notice: { text: 'Chalk placed', until: 1000 },
      pose: { pos: [px + 7, py + 2, z + 9], look: [px - 0.5, py - 1, z + 0.5] },
      result: null,
    };
  }

  if (name === 'win') {
    const s = playing(state);
    const shards = s.shards.map((shard) => ({ ...shard, taken: true }));
    return {
      ...s,
      shards,
      taken: 6,
      phase: PHASE.WON,
      framesLeft: 60 * 44,
      tick: 4200,
      result: { kind: 'won', reason: 'shards', tick: 4200 },
      notice: null,
      hotbar: 1,
      player: {
        ...s.player,
        x: 0.5,
        y: (lowerTop(s.world, 0, 0) ?? 0) + 1,
        z: 0.5,
        gdir: 1,
        onGround: true,
        charges: 5,
        vx: 0,
        vz: 0,
        vy: 0,
        yaw: 0.2,
        pitch: 0.02,
        mode: 'idle',
      },
      pose: { pos: [17, 15.5, 21], look: [0, 7, 0] },
    };
  }

  return state;
}
