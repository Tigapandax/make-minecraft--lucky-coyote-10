import { createInitialState, PHASE } from '../game/src/step.js';
import { stageShot } from '../game/src/shots.js';
import { getBlock } from '../game/src/world.js';
const s = stageShot('build', createInitialState(7, PHASE.TITLE));
const p = s.player;
console.log('player', p.x, p.y, p.z, 'hotbar', s.hotbar);
const near = [];
for (let x = Math.floor(p.x)-5; x <= Math.floor(p.x)+5; x++)
 for (let y = Math.floor(p.y)-5; y <= Math.floor(p.y)+5; y++)
  for (let z = Math.floor(p.z)-5; z <= Math.floor(p.z)+5; z++) {
    const b = getBlock(s.world, x, y, z);
    if (b) near.push(`${x},${y},${z}:${b}`);
  }
console.log(near.join(' '));
