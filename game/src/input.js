// Keyboard and pointer input for Emberfall Vale. Held keys give a
// two-axis steering direction; one-shot presses (start, pause, gather,
// attack, eat, craft, mute) are queued as bit flags and taken once by the
// loop, so a press between two frames is never lost and never counted
// twice. The pointer's world position is kept for click-to-gather and for
// aiming the hand axe.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GATHER = 4;
export const ACTION_ATTACK = 8;
export const ACTION_EAT = 16;
export const ACTION_CRAFT_FIRE = 32;
export const ACTION_CRAFT_WALL = 64;
export const ACTION_CRAFT_TORCH = 128;
export const ACTION_CRAFT_SNARE = 256;
export const ACTION_MUTE = 512;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);

export function createInput(target, toWorld) {
  const held = { up: false, down: false, left: false, right: false };
  let actions = 0;
  let pointer = { x: 0, y: 0, worldX: 0, worldY: 0, down: false };

  function keyDown(event) {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (event.code === 'Space' || event.code === 'Enter') {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyE') {
      if (!event.repeat) actions |= ACTION_GATHER;
    } else if (event.code === 'KeyQ') {
      if (!event.repeat) actions |= ACTION_EAT;
    } else if (event.code === 'Digit1') {
      if (!event.repeat) actions |= ACTION_CRAFT_FIRE;
    } else if (event.code === 'Digit2') {
      if (!event.repeat) actions |= ACTION_CRAFT_WALL;
    } else if (event.code === 'Digit3') {
      if (!event.repeat) actions |= ACTION_CRAFT_TORCH;
    } else if (event.code === 'Digit4') {
      if (!event.repeat) actions |= ACTION_CRAFT_SNARE;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  }

  function keyUp(event) {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
  }

  function trackPointer(event) {
    const rect = target.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    const world = toWorld ? toWorld(pointer.x, pointer.y) : { x: pointer.x, y: pointer.y };
    pointer.worldX = world.x;
    pointer.worldY = world.y;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', () => {
    held.up = false;
    held.down = false;
    held.left = false;
    held.right = false;
    pointer.down = false;
  });
  target.addEventListener('pointermove', trackPointer);
  target.addEventListener('pointerdown', (event) => {
    trackPointer(event);
    pointer.down = true;
    // Left click attacks if an enemy is near, otherwise gathers.
    actions |= ACTION_ATTACK | ACTION_GATHER;
  });
  target.addEventListener('pointerup', () => {
    pointer.down = false;
  });
  target.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** Normalised steering vector {x, y} from the held keys. */
    direction() {
      const x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    pointer() {
      return pointer;
    },
  };
}
