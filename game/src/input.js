// Keyboard and pointer input. Held keys give a steering direction and the sprint flag; one-shot
// presses (shoot, pass, switch, pause, confirm) are queued as bit flags and taken once by the
// loop, so a press between two frames is never lost and never counted twice. On touch screens a
// drag steers the player, a quick tap shoots and a two-finger tap passes.
export const ACTION_SHOOT = 1;
export const ACTION_PASS = 2;
export const ACTION_SWITCH = 4;
export const ACTION_PAUSE = 8;
export const ACTION_CONFIRM = 16;

const KEY_ACTIONS = {
  Space: ACTION_SHOOT,
  KeyK: ACTION_SHOOT,
  KeyX: ACTION_PASS,
  KeyJ: ACTION_PASS,
  KeyC: ACTION_SWITCH,
  KeyL: ACTION_SWITCH,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  Enter: ACTION_CONFIRM,
};

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  let drag = null;

  window.addEventListener('keydown', (e) => {
    if (KEY_ACTIONS[e.code] !== undefined) {
      if (!e.repeat) queued |= KEY_ACTIONS[e.code];
      e.preventDefault();
    }
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (e) => {
    queued |= ACTION_CONFIRM;
    if (e.isPrimary === false) { queued |= ACTION_PASS; return; }
    drag = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 14) drag.moved = true;
    drag.dx = dx; drag.dy = dy;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (drag && !drag.moved && performance.now() - drag.t < 260) queued |= ACTION_SHOOT;
    if (e.isPrimary) drag = null;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });

  return {
    /** The current control object for world.step(): direction, sprint and one-shot flags. */
    control() {
      let x = 0;
      let y = 0;
      if (held.has('ArrowLeft') || held.has('KeyA')) x -= 1;
      if (held.has('ArrowRight') || held.has('KeyD')) x += 1;
      if (held.has('ArrowUp') || held.has('KeyW')) y -= 1;
      if (held.has('ArrowDown') || held.has('KeyS')) y += 1;
      if (drag && drag.moved) {
        const m = Math.hypot(drag.dx || 0, drag.dy || 0) || 1;
        x = (drag.dx || 0) / m;
        y = (drag.dy || 0) / m;
      } else if (x !== 0 && y !== 0) {
        x *= Math.SQRT1_2; y *= Math.SQRT1_2;
      }
      const actions = queued;
      queued = 0;
      return {
        active: true,
        move: { x, y },
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
        shoot: (actions & ACTION_SHOOT) !== 0,
        pass: (actions & ACTION_PASS) !== 0,
        switch: (actions & ACTION_SWITCH) !== 0,
        actions,
      };
    },
  };
}
