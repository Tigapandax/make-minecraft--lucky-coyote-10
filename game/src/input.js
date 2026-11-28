// Keyboard and mouse to plain values. The aim lives here (yaw and pitch in radians) and goes into the
// step as data; the game never reads a DOM event itself.

/** Radians of turn per pixel of mouse travel: a full 1280 px sweep is about 130 degrees. */
const SENSITIVITY = 0.0018;
const PITCH_LIMIT = 1.45;

export function createInput(canvas, start) {
  const keys = new Set();
  const aim = { yaw: start?.yaw ?? 0, pitch: start?.pitch ?? -0.08 };
  const pressed = { flip: false, mine: false, build: false, start: false, restart: false };
  let slot = start?.slot ?? 0;
  let locked = false;
  let listeners = { start: null, lockchange: null };

  const onKeyDown = (e) => {
    if (e.repeat) return;
    const code = e.code;
    if (code === 'KeyF') pressed.flip = true;
    if (code === 'KeyR') pressed.restart = true;
    if (code === 'Enter' || code === 'NumpadEnter') pressed.start = true;
    if (/^Digit[1-5]$/.test(code)) slot = Number(code.slice(5)) - 1;
    if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
    keys.add(code);
  };
  const onKeyUp = (e) => keys.delete(e.code);
  const onMouseMove = (e) => {
    if (!locked) return;
    aim.yaw -= e.movementX * SENSITIVITY;
    aim.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, aim.pitch - e.movementY * SENSITIVITY));
  };
  const onMouseDown = (e) => {
    if (!locked) {
      if (e.button === 0) requestLock();
      return;
    }
    if (e.button === 0) pressed.mine = true;
    if (e.button === 2) pressed.build = true;
  };
  const onWheel = (e) => {
    if (!locked) return;
    slot = (slot + (e.deltaY > 0 ? 1 : -1) + 5) % 5;
  };
  const onLockChange = () => {
    locked = document.pointerLockElement === canvas;
    if (listeners.lockchange) listeners.lockchange(locked);
  };
  const onContext = (e) => e.preventDefault();

  function requestLock() {
    if (document.pointerLockElement === canvas) return;
    const result = canvas.requestPointerLock?.();
    if (result && typeof result.catch === 'function') result.catch(() => {});
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('wheel', onWheel, { passive: true });
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', onContext);
  document.addEventListener('pointerlockchange', onLockChange);

  return {
    requestLock,
    get locked() {
      return locked;
    },
    onStart(fn) {
      listeners.start = fn;
    },
    onLockChange(fn) {
      listeners.lockchange = fn;
    },
    /** Take the aim from a state (restart, staged shot) without waiting for the mouse. */
    setAim(yaw, pitch) {
      aim.yaw = yaw;
      aim.pitch = pitch;
    },
    setSlot(index) {
      slot = index;
    },
    /** One frame's input, with the pressed flags consumed as they are read. */
    read() {
      const input = {
        moveX: (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0),
        moveZ: (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0),
        yaw: aim.yaw,
        pitch: aim.pitch,
        jump: keys.has('Space'),
        flip: pressed.flip,
        mine: pressed.mine,
        build: pressed.build,
        slot,
        start: pressed.start,
        restart: pressed.restart,
      };
      pressed.flip = false;
      pressed.mine = false;
      pressed.build = false;
      pressed.start = false;
      pressed.restart = false;
      return input;
    },
  };
}
