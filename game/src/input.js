// Keyboard and pointer input. Held keys give steering, pitch and throttle; one-shot presses
// (start, pause, drop cargo) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice. The mouse steers too: the plane
// banks toward the pointer's x and climbs or dives toward its y while the pointer is held.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_DROP = 4;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const BOOST = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Space', 'Enter']);
const DROP = new Set(['KeyC']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let boost = false;
  let mouseDown = false;
  let mouseX = 0.5;
  let mouseY = 0.5;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (BOOST.has(event.code)) boost = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (DROP.has(event.code)) {
      if (!event.repeat) actions |= ACTION_DROP;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (BOOST.has(event.code)) boost = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    up = false;
    down = false;
    boost = false;
    mouseDown = false;
  });
  target.addEventListener('pointerdown', (event) => {
    mouseDown = true;
    mouseX = event.clientX / window.innerWidth;
    mouseY = event.clientY / window.innerHeight;
    actions |= ACTION_CONFIRM;
  });
  target.addEventListener('pointermove', (event) => {
    mouseX = event.clientX / window.innerWidth;
    mouseY = event.clientY / window.innerHeight;
  });
  target.addEventListener('pointerup', () => {
    mouseDown = false;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both; mouse steers toward the pointer. */
    steer() {
      const keys = (right ? 1 : 0) - (left ? 1 : 0);
      if (keys !== 0) return keys;
      if (mouseDown) {
        const dx = mouseX - 0.5;
        if (dx > 0.06) return 1;
        if (dx < -0.06) return -1;
      }
      return 0;
    },
    /** -1 for dive, 1 for climb, 0 for level; mouse pitches toward the pointer. */
    pitch() {
      const keys = (up ? 1 : 0) - (down ? 1 : 0);
      if (keys !== 0) return keys;
      if (mouseDown) {
        const dy = mouseY - 0.42;
        if (dy < -0.08) return 1;
        if (dy > 0.08) return -1;
      }
      return 0;
    },
    /** True while the boost key is held. */
    boosting() {
      return boost;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
