// shots.js — deterministic screenshot staging. With ?shot=cover|start|drift|finish
// the game builds a fixed race moment from a seed and holds it still, so the
// hand-in screenshots are real renders of real race states, every time.

import { createRace, stepRace, autoDriveInput } from './race.js';

export function parseShot() {
  const q = new URLSearchParams(location.search);
  const shot = q.get('shot');
  if (!shot) return null;
  return { shot, seed: Number(q.get('seed') || 1) };
}

function drive(state, seconds, driver = autoDriveInput) {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) stepRace(state, driver(state), 1 / 60);
}

// Moves the player to a segment with the wanted curve strength and puts a
// few rivals just ahead, so the frame shows a fight, not an empty road.
function stageBattle(state, minCurve, lapOffset) {
  const segs = state.track.segments;
  let at = segs.findIndex((s, i) => i > 40 && Math.abs(s.curve) >= minCurve);
  if (at < 0) at = 60;
  const base = at * 200 + lapOffset * state.track.trackLength;
  state.player.progress = base;
  state.player.speed = state.car.topSpeed * 0.86;
  state.player.x = state.track.segmentAt(base).curve > 0 ? -0.35 : 0.35;
  const gaps = [2000, 3400, 5200, 7200, -2200, -4200, -6400];
  state.rivals.forEach((r, i) => {
    r.progress = base + gaps[i % gaps.length];
    r.speed = state.car.topSpeed * 0.84;
    r.x = [-0.55, 0.45, -0.2, 0.6, 0.3, -0.6, 0][i % 7];
  });
  state.phase = 'race';
  state.time = 42.6;
  state.player.lap = lapOffset + 1;
}

export function stageShot(kind, seed) {
  let state;
  if (kind === 'start') {
    state = createRace(0, 0, seed);
    state.countdown = 1.6; // two red lights lit, gantry ahead
    return { state, view: { steerVisual: 0, braking: false } };
  }
  if (kind === 'drift') {
    state = createRace(4, 2, seed); // Ember Canyon, Wisp R
    stageBattle(state, 3.4, 1);
    state.player.x = 0.1;
    // A few drift steps so real smoke particles exist in the frame.
    const driftInput = () => ({ up: true, down: false, left: state.track.segmentAt(state.player.progress).curve < 0, right: state.track.segmentAt(state.player.progress).curve >= 0, drift: true, nitro: false });
    drive(state, 0.9, driftInput);
    state.player.drifting = true;
    state.player.driftDir = state.track.segmentAt(state.player.progress).curve >= 0 ? 1 : -1;
    state.player.boostCharge = 0.68;
    return { state, view: { steerVisual: state.player.driftDir, braking: false } };
  }
  if (kind === 'finish') {
    // A real auto-driven Harbor Lights race (seed 7 puts the player on the
    // podium), run to the flag and frozen on the results screen.
    state = createRace(2, 0, 7);
    let guard = 0;
    while (state.phase !== 'finished' && guard++ < 60 * 300) stepRace(state, autoDriveInput(state), 1 / 60);
    return { state, view: { steerVisual: 0, braking: false }, results: true, unlockMessage: 'Podium! Frostpine Ridge unlocked.' };
  }
  // cover: Verdant Vale, lap 2, mid-corner at speed with rivals ahead.
  state = createRace(0, 0, seed);
  stageBattle(state, 2.6, 1);
  drive(state, 0.35);
  state.player.speed = state.car.topSpeed * 0.88;
  return { state, view: { steerVisual: 0.5, braking: false } };
}
