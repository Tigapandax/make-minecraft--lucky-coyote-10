// The entry point: one fixed-rate clock, the input layer in front of the simulation, and the
// renderer behind it. Also the stage door for the screenshots (?shot=name) and the first gesture
// that wakes the audio context.

import { DT, FPS } from './config.js';
import { createInitialState, step, PHASE } from './step.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed') ?? 7);
const seed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : 7;
const shot = params.get('shot');

const canvas = document.getElementById('stage');
const hud = createHud();
const audio = createAudio();
const view = createRenderer(canvas);

let state = createInitialState(seed, PHASE.TITLE);
const input = createInput(canvas, { yaw: state.player.yaw, pitch: state.player.pitch });
if (shot) {
  state = stageShot(shot, state);
  document.body.classList.add('shot-mode');
  hud.sync(state, { hideLockHint: true });
}

let armed = false;

const baseInput = () => ({ moveX: 0, moveZ: 0, yaw: state.player.yaw, pitch: state.player.pitch, jump: false, flip: false, mine: false, build: false, slot: state.hotbar, start: false, restart: false });

/** Start a run: wake the audio on this gesture, hand the aim to the input layer, catch the mouse. */
function begin() {
  if (state.phase !== PHASE.TITLE) return;
  armed = true;
  audio.unlock();
  audio.play('start');
  state = step(state, { ...baseInput(), start: true });
  input.setAim(state.player.yaw, state.player.pitch);
  input.requestLock();
}

function again() {
  if (state.phase !== PHASE.WON && state.phase !== PHASE.LOST) return;
  armed = true;
  audio.unlock();
  audio.play('start');
  state = step(state, { ...baseInput(), restart: true });
  input.setAim(state.player.yaw, state.player.pitch);
  input.requestLock();
}

document.getElementById('start-button').addEventListener('click', begin);
document.getElementById('again-button').addEventListener('click', again);
input.onStart(begin);
input.onLockChange((locked) => {
  if (!shot) hud.setLockHint(locked);
});

/** Events the simulation raised this frame become one-shot sounds on the state transition. */
function playEvents(events) {
  if (!armed) return;
  for (const event of events) {
    if (event.type === 'jump') audio.play('jump');
    else if (event.type === 'land') audio.play('land', event.hard);
    else if (event.type === 'break') audio.play('breakBlock');
    else if (event.type === 'place') audio.play('place');
    else if (event.type === 'flip') audio.play('flip', event.gdir);
    else if (event.type === 'pickup') audio.play('pickup', event.taken);
    else if (event.type === 'deny') audio.play('deny');
    else if (event.type === 'win') audio.play('win');
    else if (event.type === 'lose') audio.play('lose', event.reason);
  }
}

function advance() {
  const before = state.phase;
  const next = step(state, input.read());
  state = next;
  playEvents(next.events);
  if (before !== next.phase) {
    if (next.phase === PHASE.WON || next.phase === PHASE.LOST) {
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    }
    if (next.phase === PHASE.PLAYING) input.setAim(next.player.yaw, next.player.pitch);
  }
  if (next.phase === PHASE.PLAYING) input.setAim(next.player.yaw, next.player.pitch);
}

function resize() {
  view.resize();
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
let accumulator = 0;
let frame = 0;
let readyFrames = 0;

function tick(now) {
  requestAnimationFrame(tick);
  const elapsed = Math.min(0.12, (now - last) / 1000);
  last = now;
  accumulator += elapsed;
  let stepped = 0;
  while (accumulator >= DT && stepped < 4) {
    advance();
    accumulator -= DT;
    stepped += 1;
  }
  view.draw(state, frame);
  hud.sync(state, shot ? { hideLockHint: true } : {});
  frame += 1;

  if (shot && readyFrames < 3) {
    readyFrames += 1;
    if (readyFrames === 3) window.__shotReady = true;
  }
}

requestAnimationFrame(tick);

// A tiny handle for the auto-player and for poking at the run from the console.
window.upfall = {
  get state() {
    return state;
  },
  seed,
  fps: FPS,
};
