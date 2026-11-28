// The whole game as arithmetic: one pure step(state, input) -> state. No meshes, no DOM, no
// Math.random, no timers in milliseconds: a fixed 60 Hz clock, delays counted in frames, and one
// state machine each for the run (title / playing / won / lost) and for the body (idle / run /
// jump / fall). The renderer only ever draws what this file returns.

import { DT, PLAYER, RULES } from './config.js';
import { EMPTY, isSolid, hotbarId } from './blocks.js';
import { createWorld, getBlock, setBlock, cloneWorld, inVoid, shardsLeft } from './world.js';

export const PHASE = { TITLE: 'title', PLAYING: 'playing', WON: 'won', LOST: 'lost' };

/** A run that has not started yet: the camera drifts over the isles behind the title card. */
export function createInitialState(seed, phase = PHASE.TITLE) {
  const { world, spawn, shards } = createWorld(seed);
  return {
    seed,
    phase,
    world,
    shards,
    hotbar: 0,
    tick: 0,
    framesLeft: RULES.timeFrames,
    taken: 0,
    hover: null,
    notice: null,
    events: [],
    result: null,
    player: {
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: spawn.yaw ?? 0,
      pitch: -0.08,
      gdir: 1,
      onGround: true,
      mode: 'idle',
      charges: RULES.charges,
      flipCooldown: 0,
      hang: 0,
      stride: 0,
    },
  };
}

// ---------------------------------------------------------------- collision

/** Whether the player's box overlaps any solid cell at their current position. */
function boxHits(world, p) {
  const eps = 1e-4;
  const x0 = Math.floor(p.x - PLAYER.half + eps);
  const x1 = Math.floor(p.x + PLAYER.half - eps);
  const y0 = Math.floor(p.y + eps);
  const y1 = Math.floor(p.y + PLAYER.height - eps);
  const z0 = Math.floor(p.z - PLAYER.half + eps);
  const z1 = Math.floor(p.z + PLAYER.half - eps);
  for (let y = y0; y <= y1; y++) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (isSolid(getBlock(world, x, y, z))) return true;
      }
    }
  }
  return false;
}

/**
 * Move the body one axis at a time and snap it out of whatever it ran into: the collisions are the
 * grid's arithmetic, never a mesh's look. Returns the axis's contact ('ground', 'ceiling') or null.
 */
function moveAxis(world, p, axis, delta) {
  if (delta === 0) return null;
  const steps = Math.max(1, Math.ceil(Math.abs(delta) / 0.18));
  const step = delta / steps;
  for (let i = 0; i < steps; i++) {
    p[axis] += step;
    if (!boxHits(world, p)) continue;
    if (axis === 'y') {
      if (step > 0) {
        p.y = Math.floor(p.y + PLAYER.height) - PLAYER.height - 1e-3;
      } else {
        p.y = Math.floor(p.y) + 1 + 1e-3;
      }
      return step > 0 ? 'ceiling' : 'ground';
    }
    if (axis === 'x') {
      p.x = step > 0 ? Math.floor(p.x + PLAYER.half) - PLAYER.half - 1e-3 : Math.floor(p.x - PLAYER.half) + 1 + PLAYER.half + 1e-3;
    } else {
      p.z = step > 0 ? Math.floor(p.z + PLAYER.half) - PLAYER.half - 1e-3 : Math.floor(p.z - PLAYER.half) + 1 + PLAYER.half + 1e-3;
    }
    return 'wall';
  }
  return null;
}

/** Whether something solid holds the body up, in whichever direction gravity points. */
function supported(world, p) {
  const probeY = p.gdir === 1 ? p.y - 0.09 : p.y + PLAYER.height + 0.09;
  const by = Math.floor(probeY);
  for (const ox of [-PLAYER.half + 0.04, PLAYER.half - 0.04]) {
    for (const oz of [-PLAYER.half + 0.04, PLAYER.half - 0.04]) {
      if (isSolid(getBlock(world, Math.floor(p.x + ox), by, Math.floor(p.z + oz)))) return true;
    }
  }
  return false;
}

/** Whether a unit cell would swallow the player's body (so a block cannot be placed inside them). */
function cellHitsPlayer(p, bx, by, bz) {
  return (
    bx + 1 > p.x - PLAYER.half &&
    bx < p.x + PLAYER.half &&
    by + 1 > p.y &&
    by < p.y + PLAYER.height &&
    bz + 1 > p.z - PLAYER.half &&
    bz < p.z + PLAYER.half
  );
}

// ---------------------------------------------------------------- looking at blocks

/**
 * A voxel walk from the eye along the view ray (Amanatides & Woo). Returns the first solid cell, the
 * face it was entered through and the point of entry, or null.
 */
export function raycastVoxel(world, origin, dir, maxDist) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);
  const stepX = dir.x > 0 ? 1 : -1;
  const stepY = dir.y > 0 ? 1 : -1;
  const stepZ = dir.z > 0 ? 1 : -1;
  const invX = dir.x === 0 ? Infinity : Math.abs(1 / dir.x);
  const invY = dir.y === 0 ? Infinity : Math.abs(1 / dir.y);
  const invZ = dir.z === 0 ? Infinity : Math.abs(1 / dir.z);
  let tMaxX = dir.x === 0 ? Infinity : ((dir.x > 0 ? x + 1 - origin.x : origin.x - x) || 1e-6) * invX;
  let tMaxY = dir.y === 0 ? Infinity : ((dir.y > 0 ? y + 1 - origin.y : origin.y - y) || 1e-6) * invY;
  let tMaxZ = dir.z === 0 ? Infinity : ((dir.z > 0 ? z + 1 - origin.z : origin.z - z) || 1e-6) * invZ;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  let t = 0;

  if (isSolid(getBlock(world, x, y, z))) return { x, y, z, nx: 0, ny: 1, nz: 0, t: 0 };
  while (t <= maxDist) {
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      t = tMaxX;
      tMaxX += invX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      t = tMaxY;
      tMaxY += invY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      z += stepZ;
      t = tMaxZ;
      tMaxZ += invZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
    if (t > maxDist) break;
    if (isSolid(getBlock(world, x, y, z))) return { x, y, z, nx, ny, nz, t };
  }
  return null;
}

/** The eye's position and the unit vector the camera looks along, from the body and its aim. */
export function viewOf(player) {
  const cp = Math.cos(player.pitch);
  return {
    eye: { x: player.x, y: player.y + PLAYER.eye, z: player.z },
    dir: { x: -Math.sin(player.yaw) * cp, y: Math.sin(player.pitch), z: -Math.cos(player.yaw) * cp },
  };
}

// ---------------------------------------------------------------- the step

/** The body's animation state, one transition per frame at most. */
function modeOf(player, landed, airborne) {
  if (!player.onGround) return player.vy * player.gdir < 0 ? 'fall' : 'jump';
  if (landed) return player.mode === 'fall' ? 'land' : 'run';
  const speed = Math.hypot(player.vx, player.vz);
  if (speed > 0.6) return 'run';
  return airborne ? 'jump' : 'idle';
}

/**
 * One frame. `input` is plain values: moveX/moveZ in [-1, 1], yaw/pitch radians, and the held or
 * pressed flags jump, flip, mine, build, slot, start, restart. Returns a new state; the old one is
 * never mutated, so the renderer can keep drawing the last frame while the next is computed.
 */
export function step(state, input) {
  const ev = [];
  if (state.phase === PHASE.TITLE) {
    if (!input.start) return { ...state, events: ev };
    const fresh = createInitialState(state.seed, PHASE.PLAYING);
    fresh.player.yaw = state.player.yaw;
    fresh.player.pitch = state.player.pitch;
    fresh.events = [{ type: 'start' }];
    return fresh;
  }
  if (state.phase === PHASE.WON || state.phase === PHASE.LOST) {
    if (!input.restart) return { ...state, events: ev };
    const fresh = createInitialState(state.seed, PHASE.PLAYING);
    fresh.events = [{ type: 'start' }];
    return fresh;
  }

  const p = { ...state.player };
  let world = state.world;
  let shards = state.shards;
  let taken = state.taken;
  let framesLeft = state.framesLeft - 1;
  let notice = state.notice;
  let phase = state.phase;
  let result = state.result;

  // aim and the block in hand
  p.yaw = input.yaw;
  p.pitch = Math.max(-1.45, Math.min(1.45, input.pitch));
  const slot = typeof input.slot === 'number' ? input.slot : state.hotbar;

  // gravity flip: one charge, a short cooldown, and a kick in the new direction
  if (p.flipCooldown > 0) p.flipCooldown -= 1;
  if (input.flip) {
    if (p.charges > 0 && p.flipCooldown <= 0) {
      p.gdir *= -1;
      p.charges -= 1;
      p.flipCooldown = PLAYER.flipCooldown;
      p.vy += -p.gdir * 0.5 * PLAYER.flipKick;
      p.hang = PLAYER.flipHang;
      p.onGround = false;
      ev.push({ type: 'flip', gdir: p.gdir });
      notice = { text: p.gdir < 0 ? 'Gravity up — fall to the sky' : 'Gravity down — fall home', until: state.tick + 90 };
    } else if (p.charges <= 0) {
      ev.push({ type: 'deny' });
      notice = { text: 'No drift left — find a shard', until: state.tick + 90 };
    }
  }

  // horizontal steering, camera-relative
  const cosY = Math.cos(p.yaw);
  const sinY = Math.sin(p.yaw);
  let mx = (input.moveX ?? 0) * cosY - (input.moveZ ?? 0) * sinY;
  let mz = -(input.moveX ?? 0) * sinY - (input.moveZ ?? 0) * cosY;
  const mag = Math.hypot(mx, mz);
  if (mag > 1) {
    mx /= mag;
    mz /= mag;
  }
  const accel = p.onGround ? PLAYER.groundAccel : p.hang > 0 ? PLAYER.airAccel * PLAYER.flipHangSteer : PLAYER.airAccel;
  p.vx += (mx * PLAYER.speed - p.vx) * accel;
  p.vz += (mz * PLAYER.speed - p.vz) * accel;

  // jump: always away from the ground, so with gravity up it pushes down
  if (input.jump && p.onGround) {
    p.vy = p.gdir * PLAYER.jump;
    p.onGround = false;
    ev.push({ type: 'jump' });
  }

  // gravity, with a beat of hang right after a flip: weak pull, so the fall starts slow and there is
  // time to steer at the other floor. Speed already built up is left alone, only the pull is eased.
  if (p.hang > 0) p.hang -= 1;
  p.vy -= p.gdir * PLAYER.gravity * (p.hang > 0 ? PLAYER.flipHangGravity : 1) * DT;
  if (p.vy > PLAYER.maxFall) p.vy = PLAYER.maxFall;
  if (p.vy < -PLAYER.maxFall) p.vy = -PLAYER.maxFall;

  const wasFalling = !p.onGround && p.vy * p.gdir < -2.5;

  // move: x, z, then y, each resolved against the grid
  moveAxis(world, p, 'x', p.vx * DT);
  moveAxis(world, p, 'z', p.vz * DT);
  const contact = moveAxis(world, p, 'y', p.vy * DT);
  let landed = false;
  if (contact === 'ground' && p.gdir === 1) {
    landed = true;
    p.vy = 0;
    p.onGround = true;
  } else if (contact === 'ceiling' && p.gdir === -1) {
    landed = true;
    p.vy = 0;
    p.onGround = true;
  } else if (contact !== null) {
    p.vy = 0;
  } else {
    p.onGround = supported(world, p);
  }
  if (landed && wasFalling) ev.push({ type: 'land', hard: true });
  p.stride += Math.hypot(p.vx, p.vz) * DT;
  p.mode = modeOf(p, landed, !p.onGround);

  // what the crosshair is over
  const view = viewOf(p);
  const hover = phase === PHASE.PLAYING ? raycastVoxel(world, view.eye, view.dir, PLAYER.reach) : null;

  // mine and build
  if (hover && input.mine) {
    const id = getBlock(world, hover.x, hover.y, hover.z);
    if (id !== EMPTY) {
      world = cloneWorld(world);
      setBlock(world, hover.x, hover.y, hover.z, EMPTY);
      world.version += 1;
      ev.push({ type: 'break', x: hover.x, y: hover.y, z: hover.z });
    }
  }
  if (hover && input.build) {
    const bx = hover.x + hover.nx;
    const by = hover.y + hover.ny;
    const bz = hover.z + hover.nz;
    if (getBlock(world, bx, by, bz) === EMPTY && !cellHitsPlayer(p, bx, by, bz)) {
      world = cloneWorld(world);
      setBlock(world, bx, by, bz, hotbarId(slot));
      world.version += 1;
      ev.push({ type: 'place', x: bx, y: by, z: bz });
    } else {
      ev.push({ type: 'deny' });
    }
  }

  // shards: touch one and it is yours
  const cx = p.x;
  const cy = p.y + 0.9;
  const cz = p.z;
  for (const shard of shards) {
    if (shard.taken) continue;
    if (Math.hypot(shard.x - cx, shard.y - cy, shard.z - cz) < PLAYER.shardReach) {
      shards = shards.map((s) => (s.id === shard.id ? { ...s, taken: true } : s));
      taken += 1;
      p.charges = Math.min(RULES.maxCharges, p.charges + 2);
      ev.push({ type: 'pickup', id: shard.id, taken });
      notice = { text: taken >= RULES.shards ? 'Every shard is lit' : `Sky shard ${taken} of ${RULES.shards}`, until: state.tick + 120 };
      break;
    }
  }

  // the run ends: the sky is lit, the pale tide closes, or the void takes you
  if (taken >= RULES.shards) {
    phase = PHASE.WON;
    result = { kind: 'won', reason: 'shards', tick: state.tick };
    ev.push({ type: 'win' });
  } else if (inVoid(p.y)) {
    phase = PHASE.LOST;
    result = { kind: 'lost', reason: 'void', tick: state.tick };
    ev.push({ type: 'lose', reason: 'void' });
  } else if (framesLeft <= 0) {
    framesLeft = 0;
    phase = PHASE.LOST;
    result = { kind: 'lost', reason: 'tide', tick: state.tick };
    ev.push({ type: 'lose', reason: 'tide' });
  }

  return {
    ...state,
    phase,
    world,
    shards,
    taken,
    hotbar: slot,
    framesLeft,
    notice,
    hover,
    result,
    tick: state.tick + 1,
    player: p,
    events: ev,
  };
}

/** What the HUD shows as the clock: the pale tide's countdown, in m:ss. */
export function tideClock(framesLeft) {
  const total = Math.max(0, Math.ceil(framesLeft / 60));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export { shardsLeft };
