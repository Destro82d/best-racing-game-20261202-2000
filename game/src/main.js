// Apex Coast GP — entry point: canvas setup, game state machine (menu, race,
// pause, results), unlock persistence and the fixed-step main loop.

import { TRACKS, CARS, OPPONENTS, SEGMENT_LENGTH } from './config.js';
import { buildTrack } from './track.js';
import { createRace, stepRace, computeStandings } from './race.js';
import { renderRace, renderMenu } from './render.js';
import { keys, initInput, applyTouchButtons, clearTouchButtons, pointer } from './input.js';
import { parseShot, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

let width = 1280, height = 720;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const shotSpec = parseShot(window.location.search);

const ui = {
  screen: 'menu',
  trackIndex: 0,
  carIndex: 0,
  unlockedTrack: loadUnlocks(),
  paused: false,
};

function loadUnlocks() {
  try {
    return Math.max(1, Math.min(6, Number(localStorage.getItem('apex-unlocked') || 1)));
  } catch { return 1; }
}
function saveUnlocks() {
  try { localStorage.setItem('apex-unlocked', String(ui.unlockedTrack)); } catch { /* offline play still works */ }
}

let race = null;
let frame = 0;
let skyOffset = 0;
let lastTime = performance.now();
let accumulator = 0;
let unlockApplied = false;

function startRace() {
  const track = TRACKS[ui.trackIndex];
  const built = buildTrack(track, shotSpec ? shotSpec.seed : 7);
  race = createRace(track, built, CARS[ui.carIndex], OPPONENTS, shotSpec ? shotSpec.seed : 7);
  ui.screen = 'race';
  ui.paused = false;
  unlockApplied = false;
  if (shotSpec) stageShot(race, shotSpec.shot);
  statusEl.textContent = `Racing ${track.name} — ${track.tagline}, ${track.laps} laps`;
}

function onPress(action) {
  if (ui.screen === 'menu') {
    if (action === 'left') ui.trackIndex = (ui.trackIndex + TRACKS.length - 1) % TRACKS.length;
    if (action === 'right') ui.trackIndex = (ui.trackIndex + 1) % TRACKS.length;
    if (action === 'up') ui.carIndex = (ui.carIndex + CARS.length - 1) % CARS.length;
    if (action === 'down') ui.carIndex = (ui.carIndex + 1) % CARS.length;
    if (action === 'confirm' || action === 'pointer') {
      const track = TRACKS[ui.trackIndex];
      const car = CARS[ui.carIndex];
      if (track.id <= ui.unlockedTrack && car.unlockTrack <= ui.unlockedTrack) startRace();
    }
    return;
  }
  if (ui.screen === 'race') {
    if (action === 'pause') {
      if (race.phase === 'finished') { ui.screen = 'menu'; return; }
      ui.paused = !ui.paused;
    }
    if (action === 'restart') startRace();
    if (action === 'confirm' && race.phase === 'finished') startRace();
  }
}

initInput(canvas, onPress);

function applyUnlocks() {
  if (!race || race.phase !== 'finished' || unlockApplied) return;
  unlockApplied = true;
  const place = computeStandings(race).find((r) => r.isPlayer).place;
  if (place <= 3 && race.track.id >= ui.unlockedTrack) {
    ui.unlockedTrack = Math.min(6, race.track.id + 1);
    saveUnlocks();
  }
}

function loop(now) {
  requestAnimationFrame(loop);
  frame++;
  const dtMs = Math.min(100, now - lastTime);
  lastTime = now;
  clearTouchButtons();
  applyTouchButtons(width, height);
  const showTouch = pointer.active || 'ontouchstart' in window;

  if (ui.screen === 'menu') {
    renderMenu(ctx, width, height, ui, TRACKS, CARS);
    return;
  }

  if (!ui.paused && !shotSpec) {
    accumulator += dtMs / 1000;
    const step = 1 / 120;
    let guard = 0;
    while (accumulator >= step && guard < 12) {
      stepRace(race, step, keys);
      accumulator -= step;
      guard++;
    }
    skyOffset += race.player.speed * 0.00012 + race.built.segments[Math.floor(race.player.z / SEGMENT_LENGTH) % race.built.segments.length].curve * 0.4;
  }
  applyUnlocks();
  renderRace(ctx, width, height, race, keys, frame, skyOffset, showTouch && !shotSpec);
  if (ui.paused) {
    ctx.fillStyle = 'rgba(6,10,18,0.6)';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.floor(height * 0.05)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — P to resume · R to restart', width / 2, height / 2);
  }
}

if (shotSpec) {
  ui.trackIndex = shotSpec.shot === 'finish' ? 3 : shotSpec.shot === 'drift' ? 2 : 0;
  ui.unlockedTrack = 6;
  startRace();
}
requestAnimationFrame(loop);
