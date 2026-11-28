import { createInitialState, PHASE } from '../game/src/step.js';
import { stageShot, lowerTop, upperBottom } from '../game/src/shots.js';
import { getBlock } from '../game/src/world.js';
const s0 = createInitialState(7, PHASE.TITLE);
for (const name of ['build','updrift','win']) {
  const s = stageShot(name, s0);
  const p = s.player;
  console.log(name, 'player', p.x.toFixed(2), p.y.toFixed(2), p.z.toFixed(2), 'gdir', p.gdir, 'top(2,1)=', lowerTop(s.world,2,1), 'upper(-4,-6)=', upperBottom(s.world,-4,-6));
  console.log('   cells around feet:', [0,1,2].map(dy=>getBlock(s.world, Math.floor(p.x), Math.floor(p.y)+dy, Math.floor(p.z))).join(','), 'below:', getBlock(s.world, Math.floor(p.x), Math.floor(p.y)-1, Math.floor(p.z)));
}
