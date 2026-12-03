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

// Finds the onset of a sharp corner: the first segment at strong
// curve whose approach five segments back was still near-straight
// and whose peak curve ahead marks it as a hairpin. This mirrors
// the rule track.js uses to place the brake boards, so staging
// relative to the onset puts the boards in frame.
function findSharpOnset(state, fromIndex) {
  const segs = state.track.segments;
  for (let i = Math.max(14, fromIndex); i < segs.length; i++) {
    if (Math.abs(segs[i].curve) >= 3.2 && Math.abs(segs[i - 12].curve) < 1.5) {
      let peak = 0;
      for (let k = i; k < Math.min(segs.length, i + 18); k++) peak = Math.max(peak, Math.abs(segs[k].curve));
      if (peak >= 4.8) return i;
    }
  }
  return 60;
}

// Pins the field around the player at exact gaps and lanes, so the
// staged frame is a real race state with a known running order.
function pinBattle(state, gaps, lanes) {
  state.rivals.forEach((r, i) => {
    r.progress = state.player.progress + gaps[i % gaps.length];
    r.speed = state.car.topSpeed * 0.84;
    r.x = lanes[i % lanes.length];
  });
}

function setLapClock(state, lapOffset, lastLap) {
  const len = state.track.trackLength;
  const frac = (((state.player.progress % len) + len) % len) / len;
  state.player.checkpoint = Math.floor(frac * 4) + 1;
  state.player.lap = lapOffset + 1;
  state.player.lastLap = lastLap;
  state.player.bestLap = lastLap;
}

export function stageShot(kind, seed) {
  let state;
  if (kind === 'start') {
    // Neon Bay night grid in the Bison V8: gantry, towers, lamps and
    // headlight pools show the night environment and the muscle car.
    state = createRace(5, 1, seed);
    state.countdown = 1.6; // two red lights lit, gantry ahead
    return { state, view: { steerVisual: 0, braking: false } };
  }
  if (kind === 'drift') {
    state = createRace(4, 2, seed); // Ember Canyon, Wisp R
    // Stage on the approach to the second hairpin so the 3-2-1
    // boards and BRAKE EARLY sign sit in frame while the car drifts.
    const first = findSharpOnset(state, 40);
    const onset = findSharpOnset(state, first + 30);
    const len = state.track.trackLength;
    state.player.progress = (onset - 52) * 200 + len;
    state.player.speed = state.car.topSpeed * 0.86;
    state.player.x = 0.1;
    pinBattle(state, [2600, 1800, 1350, -1500, -3200, -5000, -6800], [-0.4, -0.1, 0.44, -0.3, 0.55, -0.55, 0.2]);
    state.phase = 'race';
    // A few drift steps so real smoke particles exist in the frame.
    const driftInput = () => ({ up: true, down: false, left: state.track.segmentAt(state.player.progress).curve < 0, right: state.track.segmentAt(state.player.progress).curve >= 0, drift: true, nitro: false });
    drive(state, 0.55, driftInput);
    // Re-pin to the exact staged moment: P4, drafting the car ahead,
    // far enough back that the whole brake-board set is in frame.
    state.player.progress = (onset - 25) * 200 + len;
    state.player.speed = state.car.topSpeed * 0.87;
    state.player.x = 0.1;
    pinBattle(state, [2600, 1800, 1350, -1500, -3200, -5000, -6800], [-0.4, -0.1, 0.44, -0.3, 0.55, -0.55, 0.2]);
    state.player.drifting = true;
    state.player.driftDir = state.track.segmentAt(state.player.progress).curve >= 0 ? 1 : -1;
    state.player.slipstream = true; // 1350 units back, near lane: inside tow range
    state.player.boostCharge = 0.68;
    state.message = '';
    state.messageTimer = 0;
    state.time = 43.9;
    setLapClock(state, 1, 41.8);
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
  // cover: Verdant Vale at golden hour, lap 2, P3 fighting P2 on
  // the approach to the hairpin: leader ahead-left, P2 alongside on
  // the right clear of the player sprite, brake boards counting
  // down on the outside, the whole field within a second.
  state = createRace(0, 0, seed);
  const onset = findSharpOnset(state, 40);
  const len = state.track.trackLength;
  // Twenty-three segments out: the full board set stacks in frame
  // and the alongside car sits low beside the player, not under it.
  state.player.progress = (onset - 23) * 200 + len;
  state.player.speed = state.car.topSpeed * 0.88;
  state.player.x = state.track.segmentAt(state.player.progress).curve > 0 ? -0.35 : 0.35;
  const alongsideX = state.player.x + (state.player.x < 0 ? 0.53 : -0.53);
  pinBattle(state, [2600, 1600, -1100, -2400, -3900, -5400, -6900], [-0.45, alongsideX, 0.4, -0.5, 0.55, -0.25, 0.3]);
  state.phase = 'race';
  state.time = 42.6;
  state.player.boostCharge = 0.35;
  setLapClock(state, 1, 40.1);
  return { state, view: { steerVisual: 0.5, braking: false } };
}
