import { createInitialState, PHASE, raycastVoxel, viewOf } from '../game/src/step.js';
import { stageShot } from '../game/src/shots.js';
import { getBlock } from '../game/src/world.js';
const s0 = createInitialState(7, PHASE.TITLE);
for (const name of ['build','updrift']) {
  const s = stageShot(name, s0);
  const v = viewOf(s.player);
  console.log(name, 'eye', v.eye.x.toFixed(2), v.eye.y.toFixed(2), v.eye.z.toFixed(2), 'dir', v.dir.x.toFixed(2), v.dir.y.toFixed(2), v.dir.z.toFixed(2));
  const hit = raycastVoxel(s.world, v.eye, v.dir, 40);
  console.log('  straight ahead hit', hit && [hit.x, hit.y, hit.z, hit.t.toFixed(2)]);
  // what is around the camera
  const cx = Math.floor(v.eye.x), cy = Math.floor(v.eye.y), cz = Math.floor(v.eye.z);
  const around = [];
  for (let dy=-1; dy<=2; dy++) for (let dz=-1; dz<=1; dz++) for (let dx=-1; dx<=1; dx++) {
    const b = getBlock(s.world, cx+dx, cy+dy, cz+dz); if (b) around.push(`${dx},${dy},${dz}=${b}`);
  }
  console.log('  solid around eye cell:', around.join(' '));
}
