// main.js — boot and wiring: the canvas, the game loop, menu navigation,
// unlock progression and the hand-off between menu, race and results.

import { TRACKS, CARS } from './config.js';
import { createRace, stepRace, standings } from './race.js';
import { drawRace, drawMenu, drawResults } from './render.js';
import { createInput } from './input.js';
import { parseShot, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();
// Tabbing away mid-race pauses instead of driving into a wall blind.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && ui.screen === 'race') view.paused = true;
});

const controls = createInput(canvas);

// Unlock progression persists between visits; guarded for file:// play.
const save = { tracks: [true, false, false, false, false, false], cars: [true, true, false] };
try {
  const raw = localStorage.getItem('sunspire-gp');
  if (raw) Object.assign(save, JSON.parse(raw));
} catch { /* private mode: play with defaults */ }
function persist() {
  try { localStorage.setItem('sunspire-gp', JSON.stringify(save)); } catch { /* ignore */ }
}

const ui = {
  screen: 'menu', // menu | race | results
  trackIndex: 0, carIndex: 0,
  unlockedTracks: save.tracks, unlockedCars: save.cars,
  unlockMessage: '', time: 0,
};

let state = null;
const view = { skyOffset: 0, steerVisual: 0, braking: false, paused: false, time: 0 };

function startRace() {
  state = createRace(ui.trackIndex, ui.carIndex, 7);
  view.skyOffset = 0; view.paused = false;
  ui.screen = 'race'; ui.unlockMessage = '';
  status.textContent = `${TRACKS[ui.trackIndex].name}: countdown started`;
}

function finishRace() {
  ui.screen = 'results';
  const rows = standings(state);
  const me = rows.find((r) => r.isPlayer);
  const notes = [];
  if (me.position <= 3 && ui.trackIndex + 1 < TRACKS.length && !save.tracks[ui.trackIndex + 1]) {
    save.tracks[ui.trackIndex + 1] = true;
    notes.push(`${TRACKS[ui.trackIndex + 1].name} unlocked!`);
  }
  if (me.position === 1 && !save.cars[2]) {
    save.cars[2] = true;
    notes.push('Wisp R unlocked!');
  }
  ui.unlockMessage = notes.join(' ');
  persist();
  status.textContent = `Finished P${me.position}. ${ui.unlockMessage}`;
}

function menuKeys() {
  if (controls.consume('ArrowDown') || controls.consume('KeyS')) {
    do { ui.trackIndex = (ui.trackIndex + 1) % TRACKS.length; } while (!save.tracks[ui.trackIndex]);
  }
  if (controls.consume('ArrowUp') || controls.consume('KeyW')) {
    do { ui.trackIndex = (ui.trackIndex + TRACKS.length - 1) % TRACKS.length; } while (!save.tracks[ui.trackIndex]);
  }
  if (controls.consume('ArrowRight') || controls.consume('KeyD')) {
    do { ui.carIndex = (ui.carIndex + 1) % CARS.length; } while (!save.cars[ui.carIndex]);
  }
  if (controls.consume('ArrowLeft') || controls.consume('KeyA')) {
    do { ui.carIndex = (ui.carIndex + CARS.length - 1) % CARS.length; } while (!save.cars[ui.carIndex]);
  }
  if (controls.consume('Enter') || controls.consume('Space')) startRace();
}

function raceKeys() {
  if (controls.consume('KeyP')) view.paused = !view.paused;
  if (controls.consume('KeyR')) startRace();
  if (controls.consume('Escape')) { ui.screen = 'menu'; state = null; }
}

function resultsKeys() {
  if (controls.consume('Enter') || controls.consume('Space')) startRace();
  if (controls.consume('Escape')) { ui.screen = 'menu'; state = null; }
}

// Screenshot mode: stage one fixed moment and hold it.
const shot = parseShot();
let staged = null;
if (shot) {
  staged = stageShot(shot.shot, shot.seed);
  state = staged.state;
  Object.assign(view, staged.view);
  ui.unlockMessage = staged.unlockMessage || '';
  ui.screen = staged.results ? 'results' : 'race';
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  ui.time += dt; view.time += dt;
  const w = canvas.width, h = canvas.height;

  if (staged) {
    if (ui.screen === 'results') drawResults(ctx, w, h, state, ui);
    else drawRace(ctx, w, h, state, view);
    return;
  }

  if (ui.screen === 'menu') {
    menuKeys();
    drawMenu(ctx, w, h, ui);
    return;
  }

  if (ui.screen === 'results') {
    resultsKeys();
    if (state) drawResults(ctx, w, h, state, ui);
    return;
  }

  // Race screen.
  raceKeys();
  if (!state) return;
  if (!view.paused) {
    const before = state.phase;
    stepRace(state, controls.input, dt);
    const seg = state.track.segmentAt(state.player.progress);
    view.skyOffset += seg.curve * (state.player.speed / state.car.topSpeed) * dt * 0.6;
    view.steerVisual = (controls.input.left ? -1 : 0) + (controls.input.right ? 1 : 0);
    view.braking = controls.input.down;
    if (before !== 'finished' && state.phase === 'finished') { finishRace(); return; }
  }
  drawRace(ctx, w, h, state, view);
}
requestAnimationFrame(frame);
