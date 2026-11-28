// The paper HUD: shard pips, the tide clock, the drift charges, the hotbar and the title and end
// cards. It only ever reads a state and writes text or classes; it holds no game state.

import { KINDS } from './blocks.js';
import { RULES } from './config.js';
import { tideClock, PHASE } from './step.js';

const $ = (id) => document.getElementById(id);

export function createHud() {
  const titleCard = $('title-card');
  const endCard = $('end-card');
  const panels = $('play-panels');
  const shardPips = $('shard-pips');
  const shardCount = $('shard-count');
  const driftPips = $('drift-pips');
  const tideClockEl = $('tide-clock');
  const tideBar = $('tide-bar');
  const hotbar = $('hotbar');
  const notice = $('notice');
  const lockHint = $('lock-hint');
  let pointerHeld = false;
  const endKicker = $('end-kicker');
  const endTitle = $('end-title');
  const endReason = $('end-reason');
  const endStats = $('end-stats');

  for (let i = 0; i < RULES.shards; i++) shardPips.appendChild(Object.assign(document.createElement('i'), { className: 'pip' }));
  for (let i = 0; i < RULES.maxCharges; i++) driftPips.appendChild(Object.assign(document.createElement('i'), { className: 'pip' }));

  KINDS.forEach((kind, index) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    const swatch = document.createElement('div');
    swatch.className = 'swatch';
    swatch.style.background = `#${kind.hex.toString(16).padStart(6, '0')}`;
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = String(index + 1);
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = kind.name;
    slot.append(swatch, num, name);
    hotbar.appendChild(slot);
  });

  let lastPhase = null;
  let lastNotice = '';

  function sync(state, opts = {}) {
    const phase = state.phase;
    const playing = phase === PHASE.PLAYING;
    titleCard.classList.toggle('hidden', phase !== PHASE.TITLE || Boolean(opts.hideTitle));
    panels.classList.toggle('hidden', !playing || Boolean(opts.hidePanels));
    endCard.classList.toggle('hidden', phase === PHASE.TITLE || phase === PHASE.PLAYING || Boolean(opts.hideEnd));

    if (phase !== lastPhase) {
      lastPhase = phase;
      if (phase === PHASE.WON) {
        endKicker.textContent = 'both floors gathered';
        endTitle.textContent = 'THE SKY IS LIT';
        endReason.textContent = 'Every shard is yours — the isles hang brighter for it.';
      } else if (phase === PHASE.LOST && state.result?.reason === 'void') {
        endKicker.textContent = 'run over';
        endTitle.textContent = 'THE VOID KEPT YOU';
        endReason.textContent = 'You drifted past the isles and nothing pulled you back.';
      } else if (phase === PHASE.LOST) {
        endKicker.textContent = 'run over';
        endTitle.textContent = 'THE TIDE CLOSED';
        endReason.textContent = 'Two minutes gone; the pale tide swallowed both floors.';
      }
      if (phase === PHASE.WON || phase === PHASE.LOST) {
        const used = RULES.timeFrames - state.framesLeft;
        endStats.innerHTML = '';
        const cells = [
          ['Shards', `${state.taken} / ${RULES.shards}`],
          ['Time', tideClock(used).replace(':', 'm ') + 's'],
          ['Drift left', String(state.player.charges)],
        ];
        for (const [label, value] of cells) {
          const box = document.createElement('div');
          const dt = document.createElement('dt');
          dt.textContent = label;
          const dd = document.createElement('dd');
          dd.textContent = value;
          box.append(dt, dd);
          endStats.appendChild(box);
        }
      }
    }

    if (!playing) {
      if (phase === PHASE.TITLE && lastNotice !== '') {
        lastNotice = '';
        notice.classList.remove('show');
      }
      return;
    }

    const pips = shardPips.children;
    for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('on', i < state.taken);
    shardCount.textContent = `${state.taken} / ${RULES.shards}`;

    const drift = driftPips.children;
    for (let i = 0; i < drift.length; i++) {
      drift[i].classList.toggle('on', i < state.player.charges);
      drift[i].classList.toggle('spent', false);
    }

    tideClockEl.textContent = tideClock(state.framesLeft);
    const share = Math.max(0, state.framesLeft / RULES.timeFrames);
    tideBar.style.transform = `scaleX(${share.toFixed(4)})`;
    tideBar.classList.toggle('low', share < 0.22);

    const slots = hotbar.children;
    for (let i = 0; i < slots.length; i++) slots[i].classList.toggle('active', i === state.hotbar);

    const text = state.notice && state.notice.until > state.tick ? state.notice.text : '';
    if (text !== lastNotice) {
      lastNotice = text;
      if (text) notice.textContent = text;
      notice.classList.toggle('show', Boolean(text));
    }

    lockHint.classList.toggle('hidden', Boolean(opts.hideLockHint) || pointerHeld);
  }

  function setLockHint(locked) {
    pointerHeld = Boolean(locked);
    lockHint.classList.toggle('hidden', pointerHeld);
  }

  return { sync, setLockHint, titleCard, endCard };
}
