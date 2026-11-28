import { createInitialState, PHASE } from '../game/src/step.js';
import { lowerTop, upperBottom } from '../game/src/shots.js';
const s = createInitialState(7, PHASE.TITLE);
const rows = [];
for (let x = -10; x <= 10; x++) {
  for (let z = -10; z <= 10; z++) {
    if (Math.hypot(x, z) > 9.5) continue;
    const ub = upperBottom(s.world, x, z);
    const lt = lowerTop(s.world, x, z);
    if (ub === null || lt === null) continue;
    let higher = 0, lowerN = 0;
    for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]) {
      const n = upperBottom(s.world, x+dx, z+dz);
      if (n === null || n >= ub) higher++; else lowerN++;
    }
    // clearance below the nose: air for 5 blocks under the underside
    let clear = 0;
    for (let y = ub - 1; y > ub - 7; y--) { if (s.world.blocks.length && (await0(s.world, x, y, z))) break; clear++; }
    rows.push({ x, z, ub, lt, higher, gapTop: ub - lt });
  }
}
function await0(world, x, y, z) {
  const i = ((y - world.oy) * world.sz + (z - world.oz)) * world.sx + (x - world.ox);
  return world.blocks[i] !== 0;
}
rows.sort((a, b) => (b.higher - a.higher) || (a.ub - b.ub));
console.log('best hanging noses (most surrounded by higher ceiling, lowest):');
console.log(rows.slice(0, 8).map(r => `${r.x},${r.z} ub=${r.ub} surface=${r.lt} higher=${r.higher} gap=${r.gapTop}`).join('\n'));
rows.sort((a, b) => (b.gapTop - a.gapTop) || (a.higher - b.higher));
console.log('widest gaps:');
console.log(rows.slice(0, 8).map(r => `${r.x},${r.z} ub=${r.ub} surface=${r.lt} higher=${r.higher} gap=${r.gapTop}`).join('\n'));
