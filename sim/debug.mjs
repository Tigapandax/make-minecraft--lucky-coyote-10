// Scratch diagnostics for movement, jumping and the bot's route (not part of the entry's runtime).
import { createInitialState, step, PHASE } from '../game/src/step.js';
import { getBlock } from '../game/src/world.js';
import { RULES } from '../game/src/config.js';

let s = createInitialState(7, PHASE.PLAYING);
const base = { moveX: 0, moveZ: 0, yaw: 0, pitch: 0, jump: false, flip: false, mine: false, build: false, slot: 0 };

console.log('spawn', s.player.x, s.player.y, s.player.z, 'onGround', s.player.onGround);
s = step(s, { ...base, moveZ: 1 });
for (let i = 0; i < 8; i++) {
  s = step(s, { ...base, moveZ: 1 });
  const p = s.player;
  console.log(i, p.x.toFixed(2), p.y.toFixed(2), p.z.toFixed(2), 'vy', p.vy.toFixed(2), 'grnd', p.onGround, 'mode', p.mode);
}
console.log('--- jump test');
let j = createInitialState(7, PHASE.PLAYING);
j = step(j, { ...base, jump: true });
for (let i = 0; i < 40; i++) {
  j = step(j, { ...base, jump: i < 3 });
  if (i % 4 === 0) console.log(i, 'y', j.player.y.toFixed(2), 'vy', j.player.vy.toFixed(2), 'grnd', j.player.onGround);
}
console.log('--- terrain profile along z at x=0');
for (let z = 12; z >= -12; z--) {
  let tops = [];
  for (let y = 6; y >= -12; y--) if (getBlock(j.world, 0, y, z)) tops.push(y);
  console.log('z', z, 'solid ys', tops.slice(0, 3).join(','), tops.length ? '(top ' + tops[0] + ')' : '(none)');
}
console.log('--- flip test');
let f = createInitialState(7, PHASE.PLAYING);
f = step(f, { ...base, flip: true });
console.log('after flip gdir', f.player.gdir, 'charges', f.player.charges);
for (let i = 0; i < 120; i++) {
  f = step(f, base);
  if (i % 20 === 0) console.log(i, 'y', f.player.y.toFixed(2), 'vy', f.player.vy.toFixed(2), 'grnd', f.player.onGround, 'mode', f.player.mode);
}
console.log('final y', f.player.y.toFixed(2), 'phase', f.phase, 'tide', f.framesLeft);
