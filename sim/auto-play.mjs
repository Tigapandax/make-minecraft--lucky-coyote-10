// A headless check of the rules: it drives game/src/step.js with plain input objects, no browser.
// `node sim/auto-play.mjs` runs the scripted bot (it should win) and then an idle player (it should
// lose to the pale tide). `node sim/auto-play.mjs 7 bot` runs one mode. Exit code 1 if the
// expectation is not met.
import { createInitialState, step, PHASE } from '../game/src/step.js';
import { PLAYER, RULES } from '../game/src/config.js';
import { getBlock } from '../game/src/world.js';
import { isSolid } from '../game/src/blocks.js';

const seed = Number(process.argv[2] ?? 7);
const only = process.argv[3] ?? 'both';

/** The top of the ground under a point, looking a little above and below the feet. */
function groundAt(world, x, z, feetY, gdir) {
  const bx = Math.floor(x);
  const bz = Math.floor(z);
  const fy = Math.floor(feetY);
  if (gdir === 1) {
    for (let y = fy + 1; y >= fy - 3; y--) if (isSolid(getBlock(world, bx, y, bz))) return y;
  } else {
    const top = Math.floor(feetY + PLAYER.height);
    for (let y = top - 1; y <= top + 3; y++) if (isSolid(getBlock(world, bx, y, bz))) return y;
  }
  return null;
}

/** The nearest safe heading to `wish`, or the way back to the middle when every heading is a hole. */
function safeHeading(state, p, wish) {
  for (const off of [0, 0.3, -0.3, 0.6, -0.6, 1.0, -1.0, 1.5, -1.5]) {
    const yaw = wish + off;
    const ax = p.x - Math.sin(yaw) * 1.5;
    const az = p.z - Math.cos(yaw) * 1.5;
    if (groundAt(state.world, ax, az, p.y, p.gdir) !== null) return { yaw, step: groundAt(state.world, ax, az, p.y, p.gdir) };
  }
  return { yaw: Math.atan2(p.x, p.z), step: null };
}

/** The bot: walk to the nearest shard, flip gravity when the shard is on the other floor, jump walls. */
function makeBot() {
  let heading = null;
  let lastX = 0;
  let lastZ = 0;
  let still = 0;
  /** Frames left of a sideways detour, and the way it turns: set when the bot wedges on a cliff. */
  let detour = 0;
  let turn = 1;

  return function botInput(state, prev) {
    const p = state.player;
    const live = state.shards.filter((s) => !s.taken);
    if (live.length === 0) return null;
    const target = live.reduce(
      (best, s) => {
        const d = Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z);
        return d < best.d ? { s, d } : best;
      },
      { s: live[0], d: Infinity },
    ).s;

    // Keep the chosen heading while it is still walkable; otherwise pick a fresh one.
    const radial = Math.hypot(p.x, p.z);
    if (!p.onGround && radial > 10.5) heading = Math.atan2(p.x, p.z);
    const wish = Math.atan2(-(target.x - p.x), -(target.z - p.z));
    if (detour > 0) detour -= 1;

    // Blocked for a while: the way to the shard is walled or too steep, so walk along the wall for a
    // moment instead of hopping into it forever. The heading is held by `detour` frames.
    const moved = Math.hypot(p.x - lastX, p.z - lastZ);
    still = moved < 0.01 ? still + 1 : 0;
    lastX = p.x;
    lastZ = p.z;
    if (still > 14 && detour === 0 && p.onGround) {
      detour = 45;
      turn = -turn;
      heading = wish + turn * 1.45;
    }

    if (p.onGround && detour === 0) {
      const keep =
        heading !== null &&
        groundAt(state.world, p.x - Math.sin(heading) * 1.5, p.z - Math.cos(heading) * 1.5, p.y, p.gdir) !== null &&
        Math.cos(heading - wish) > 0.2;
      if (!keep) heading = safeHeading(state, p, wish).yaw;
    }
    if (heading === null) heading = wish;

    // Blocked by a rise in front? Hop over it. Stuck for a while? Hop too.
    const feet = Math.floor(p.y);
    const aheadAt = (d) => (p.onGround ? groundAt(state.world, p.x - Math.sin(heading) * d, p.z - Math.cos(heading) * d, p.y, p.gdir) : null);
    const near = aheadAt(0.9);
    const far = aheadAt(1.7);
    const rise =
      p.gdir === 1 && ((near !== null && near > feet) || (far !== null && far > feet + 1 && still > 4));

    const dy = target.y - p.y;
    const wantUp = dy > 2.2;
    const wantDown = dy < -2.2;
    let flip = (wantUp && p.gdir === 1) || (wantDown && p.gdir === -1);
    const sinking = p.vy * p.gdir < 0;
    if (sinking && (p.y < -8 || p.y > 23)) flip = true;

    const nearTarget = Math.hypot(target.x - p.x, target.z - p.z) < 1.2;
    return {
      moveX: 0,
      moveZ: nearTarget && !wantUp && !wantDown ? 0.25 : 1,
      yaw: heading,
      pitch: -0.2,
      jump: rise || still > 10 || detour > 0,
      flip,
      mine: false,
      build: false,
      slot: 0,
    };
  };
}

function runBot() {
  const bot = makeBot();
  let state = createInitialState(seed, PHASE.PLAYING);
  for (let frame = 0; frame < RULES.timeFrames + 60; frame++) {
    if (state.phase !== PHASE.PLAYING) break;
    const input = bot(state, null);
    if (!input) break;
    state = step(state, input);
  }
  return state;
}

function runIdle() {
  let state = createInitialState(seed, PHASE.PLAYING);
  const idle = { moveX: 0, moveZ: 0, yaw: 0, pitch: 0, jump: false, flip: false, mine: false, build: false, slot: 0 };
  for (let frame = 0; frame < RULES.timeFrames + 60; frame++) {
    if (state.phase !== PHASE.PLAYING) break;
    state = step(state, idle);
  }
  return state;
}

function report(label, state, expect) {
  const p = state.player;
  const ok = state.phase === expect;
  console.log(
    `${label}: phase=${state.phase} shards=${state.taken}/${RULES.shards} tick=${state.tick} ` +
      `pos=(${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}) gdir=${p.gdir} charges=${p.charges} ` +
      `reason=${state.result ? state.result.reason : '-'} -> ${ok ? 'OK' : 'FAILED'}`,
  );
  return ok;
}

let ok = true;
if (only === 'both' || only === 'bot') ok = report('bot ', runBot(), PHASE.WON) && ok;
if (only === 'both' || only === 'idle') ok = report('idle', runIdle(), PHASE.LOST) && ok;
process.exit(ok ? 0 : 1);
