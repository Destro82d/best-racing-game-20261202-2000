// input.js — keyboard and touch controls. Exposes one plain input object
// the race simulation reads, plus edge-triggered menu keys for main.js.

export function createInput(canvas) {
  const input = { up: false, down: false, left: false, right: false, drift: false, nitro: false };
  const pressed = new Set(); // keys pressed since last poll (menu edges)

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ShiftLeft: 'drift', ShiftRight: 'drift',
    Space: 'nitro',
  };

  function onKeyDown(e) {
    const action = KEYMAP[e.code];
    if (action) { input[action] = true; e.preventDefault(); }
    if (!e.repeat) pressed.add(e.code);
  }
  function onKeyUp(e) {
    const action = KEYMAP[e.code];
    if (action) { input[action] = false; e.preventDefault(); }
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  // Losing focus must not leave a key stuck down mid-corner.
  window.addEventListener('blur', () => {
    for (const k of Object.keys(input)) input[k] = false;
    pressed.clear();
  });

  // Touch buttons: shown only on touch devices so desktop screenshots stay
  // clean. Each button drives the same input object as the keyboard.
  const touchBar = document.getElementById('touch');
  const touchMap = { 't-left': 'left', 't-right': 'right', 't-gas': 'up', 't-brake': 'down', 't-drift': 'drift', 't-nitro': 'nitro' };
  if (touchBar && ('ontouchstart' in window || navigator.maxTouchPoints > 0)) {
    touchBar.style.display = 'flex';
    for (const [id, action] of Object.entries(touchMap)) {
      const el = document.getElementById(id);
      if (!el) continue;
      const set = (v) => (e) => { input[action] = v; e.preventDefault(); };
      el.addEventListener('pointerdown', set(true));
      el.addEventListener('pointerup', set(false));
      el.addEventListener('pointerleave', set(false));
      el.addEventListener('pointercancel', set(false));
    }
    const startBtn = document.getElementById('t-start');
    if (startBtn) startBtn.addEventListener('pointerdown', (e) => { pressed.add('Enter'); e.preventDefault(); });
  }

  return {
    input,
    // Returns true once per physical press of a menu key.
    consume(code) {
      if (pressed.has(code)) { pressed.delete(code); return true; }
      return false;
    },
    clearPressed() { pressed.clear(); },
    canvas,
  };
}
