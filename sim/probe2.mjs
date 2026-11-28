import { createInitialState, PHASE } from '../game/src/step.js';
import { lowerTop, upperBottom } from '../game/src/shots.js';
import { getBlock } from '../game/src/world.js';
const s = createInitialState(7, PHASE.TITLE);
for (const [x,z] of [[2,1],[0,0],[-4,-6],[3,3]]) {
  const col = [];
  for (let y = 12; y >= -12; y--) if (getBlock(s.world, x, y, z)) col.push(y);
  console.log(x,z,'lowerTop', lowerTop(s.world,x,z), 'upperBottom', upperBottom(s.world,x,z), 'column', col.join(','));
}
