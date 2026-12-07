// Neon Strikers — keyboard and touch, reduced to one frame of intent.
// Edges (shoot, pass, switch, pause) fire once per press; the game loop
// consumes them by calling read() once per step.

export function createInput(canvas) {
  const stub = {
    read: () => ({ mx: 0, my: 0, sprint: false, shoot: false, pass: false, switchPlayer: false, pause: false, anyKey: false }),
  };
  if (typeof window === 'undefined' || !canvas) return stub;

  const keys = new Set();
  const edges = { shoot: false, pass: false, switchPlayer: false, pause: false, anyKey: false };
  let drag = null;

  const KEY_ACTIONS = {
    ' ': 'shoot',
    x: 'pass',
    X: 'pass',
    c: 'switchPlayer',
    C: 'switchPlayer',
    p: 'pause',
    P: 'pause',
  };

  window.addEventListener('keydown', (e) => {
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
    edges.anyKey = true;
    if (!e.repeat) {
      const action = KEY_ACTIONS[e.key];
      if (action) edges[action] = true;
    }
    keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  });
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    edges.anyKey = true;
    if (e.touches.length === 2) {
      edges.pass = true;
      drag = null;
      return;
    }
    const t = e.touches[0];
    drag = { x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY, moved: false, at: Date.now() };
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (!drag) return;
    const t = e.touches[0];
    drag.x = t.clientX;
    drag.y = t.clientY;
    if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) > 14) drag.moved = true;
  }, { passive: false });
  canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    if (drag && !drag.moved && Date.now() - drag.at < 300) edges.shoot = true;
    if (e.touches.length === 0) drag = null;
  }, { passive: false });
  canvas.addEventListener('mousedown', () => {
    edges.anyKey = true;
  });

  return {
    read() {
      let mx = 0;
      let my = 0;
      if (keys.has('a') || keys.has('ArrowLeft')) mx -= 1;
      if (keys.has('d') || keys.has('ArrowRight')) mx += 1;
      if (keys.has('w') || keys.has('ArrowUp')) my -= 1;
      if (keys.has('s') || keys.has('ArrowDown')) my += 1;
      if (drag && drag.moved) {
        const dx = drag.x - drag.x0;
        const dy = drag.y - drag.y0;
        const len = Math.hypot(dx, dy);
        if (len > 8) {
          mx = dx / len;
          my = dy / len;
        }
      }
      const out = {
        mx, my,
        sprint: keys.has('Shift') || keys.has('ShiftLeft') || keys.has('ShiftRight'),
        shoot: edges.shoot,
        pass: edges.pass,
        switchPlayer: edges.switchPlayer,
        pause: edges.pause,
        anyKey: edges.anyKey,
      };
      edges.shoot = false;
      edges.pass = false;
      edges.switchPlayer = false;
      edges.pause = false;
      edges.anyKey = false;
      return out;
    },
  };
}
