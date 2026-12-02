// Input: keyboard state plus on-screen touch/mouse buttons. The race code only
// reads the plain `keys` object, so shot hooks can drive the same fields.

export const keys = {
  left: false, right: false, up: false, down: false,
  nitro: false, drift: false, pause: false, restart: false, confirm: false,
};

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Space: 'nitro',
  ShiftLeft: 'drift', ShiftRight: 'drift',
  KeyP: 'pause', Escape: 'pause',
  KeyR: 'restart',
  Enter: 'confirm',
};

export function initInput(canvas, onPress) {
  window.addEventListener('keydown', (e) => {
    const action = KEYMAP[e.code];
    if (action) {
      if (!keys[action] && onPress) onPress(action);
      keys[action] = true;
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => {
    const action = KEYMAP[e.code];
    if (action) keys[action] = false;
  });
  window.addEventListener('blur', () => {
    for (const k of Object.keys(keys)) keys[k] = false;
  });
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointer.active = true;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    if (onPress) onPress('pointer');
  });
  canvas.addEventListener('pointermove', (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  });
  const release = () => { pointer.active = false; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
}

export const pointer = { active: false, x: 0, y: 0 };

// Touch buttons are drawn by the renderer; this maps a canvas point to a button id.
export const BUTTONS = [
  { id: 'left', label: '◀', side: 'left', row: 0 },
  { id: 'right', label: '▶', side: 'left', row: 1 },
  { id: 'drift', label: 'DRIFT', side: 'right', row: 0 },
  { id: 'nitro', label: 'NITRO', side: 'right', row: 1 },
  { id: 'down', label: 'BRAKE', side: 'right', row: 2 },
  { id: 'up', label: 'GAS', side: 'right', row: 3 },
];

export function buttonRects(width, height) {
  const size = Math.min(88, width * 0.095);
  const gap = 10;
  const rects = [];
  for (const b of BUTTONS) {
    const x = b.side === 'left'
      ? 16 + b.row * (size + gap)
      : width - 16 - size - (b.row % 2) * (size + gap);
    const y = height - 16 - size - Math.floor(b.row / 2) * (size * 0.72 + gap) - (b.side === 'left' ? 0 : 0);
    rects.push({ ...b, x, y: b.side === 'left' ? height - 16 - size : y, w: size, h: size * (b.side === 'left' ? 1 : 0.72) });
  }
  return rects;
}

export function applyTouchButtons(width, height) {
  if (!pointer.active) return;
  for (const r of buttonRects(width, height)) {
    if (pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h) {
      keys[r.id] = true;
    }
  }
}

export function clearTouchButtons() {
  // Keyboard state persists; touch only ever sets, so clear touch-set flags each frame
  // unless the matching physical key is held. Simplest correct approach: recompute
  // from pointer each frame after keyboard handlers have run.
  for (const b of BUTTONS) {
    if (!physicalDown.has(b.id)) keys[b.id] = false;
  }
}

const physicalDown = new Set();
window.addEventListener('keydown', (e) => {
  const action = KEYMAP[e.code];
  if (action) physicalDown.add(action);
});
window.addEventListener('keyup', (e) => {
  const action = KEYMAP[e.code];
  if (action) physicalDown.delete(action);
});
