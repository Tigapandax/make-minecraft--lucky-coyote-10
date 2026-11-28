// Every sound in Upfall is synthesised here with WebAudio: no files, no network, no samples. The
// game's one-shots fire on state transitions (land, break, place, pickup, flip, win, lose), each with
// its pitch and length nudged so repeats never sound identical.

import { mulberry32 } from './random.js';

export function createAudio() {
  let ctx = null;
  let master = null;
  const rng = mulberry32(0x5eed);

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.3;
    master.connect(ctx.destination);
    return ctx;
  }

  /** One oscillator: an attack of a few milliseconds and an exponential tail. */
  function tone(freq, dur, { type = 'sine', gain = 0.25, to = null, delay = 0 } = {}) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(24, to), t + dur);
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.06);
  }

  /** A short burst of filtered noise, made from a buffer this file fills itself. */
  function noise(dur, { gain = 0.2, freq = 900, q = 1.2, delay = 0 } = {}) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const frames = Math.max(1, Math.floor(c.sampleRate * dur));
    const buffer = c.createBuffer(1, frames, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = rng() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const env = c.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(env).connect(master);
    src.start(t);
  }

  /** Called on the first gesture, since browsers keep an audio context asleep until then. */
  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume();
  }

  const sounds = {
    start() {
      tone(392, 0.16, { type: 'triangle', gain: 0.18 });
      tone(523, 0.2, { type: 'triangle', gain: 0.16, delay: 0.09 });
      tone(659, 0.3, { type: 'triangle', gain: 0.14, delay: 0.18 });
    },
    jump() {
      tone(300 + rng() * 40, 0.1, { type: 'triangle', gain: 0.1, to: 460 });
    },
    land(hard) {
      noise(hard ? 0.16 : 0.09, { gain: hard ? 0.24 : 0.12, freq: 420 });
      tone(96, 0.12, { type: 'sine', gain: 0.16, to: 60 });
    },
    breakBlock() {
      noise(0.14, { gain: 0.3, freq: 1200 + rng() * 500, q: 0.8 });
      tone(150 + rng() * 60, 0.09, { type: 'square', gain: 0.09, to: 80 });
    },
    place() {
      tone(260 + rng() * 30, 0.07, { type: 'square', gain: 0.1, to: 180 });
      noise(0.05, { gain: 0.08, freq: 2400 });
    },
    flip(dir) {
      tone(dir < 0 ? 220 : 660, 0.34, { type: 'sine', gain: 0.2, to: dir < 0 ? 820 : 180 });
      noise(0.28, { gain: 0.08, freq: 1500 });
    },
    deny() {
      tone(150, 0.1, { type: 'square', gain: 0.12, to: 110 });
    },
    pickup(n) {
      const base = 640 + n * 90;
      tone(base, 0.14, { type: 'triangle', gain: 0.18 });
      tone(base * 1.5, 0.22, { type: 'triangle', gain: 0.14, delay: 0.07 });
      tone(base * 2, 0.3, { type: 'sine', gain: 0.1, delay: 0.14 });
    },
    win() {
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.45 - i * 0.03, { type: 'triangle', gain: 0.16, delay: i * 0.11 }));
    },
    lose(reason) {
      const notes = reason === 'void' ? [392, 294, 220, 147] : [330, 262, 196];
      notes.forEach((f, i) => tone(f, 0.5, { type: 'sine', gain: 0.16, to: f * 0.98, delay: i * 0.16 }));
      noise(0.6, { gain: 0.1, freq: 300 });
    },
  };

  /** Play a named sound; unknown events are ignored rather than throwing mid-frame. */
  function play(name, arg) {
    const fn = sounds[name];
    if (fn) fn(arg);
  }

  return { unlock, play };
}
