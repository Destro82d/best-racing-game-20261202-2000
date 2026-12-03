// race.js — the whole race simulation as pure logic: player physics, AI
// rivals with rubber-banding, laps, checkpoints, drift-boost, collisions
// and standings. No DOM, no canvas: Node can run it headless, which is how
// the balance tests drive it.

import { TUNING, TRACKS, CARS, RIVALS } from './config.js';
import { buildTrack } from './track.js';

const SEG = TUNING.segmentLength;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRace(trackIndex, carIndex, seed = 1) {
  const def = TRACKS[trackIndex];
  const car = CARS[carIndex];
  const track = buildTrack(def, trackIndex);
  const rand = mulberry32(seed * 7919 + trackIndex * 131 + carIndex * 17);
  const totalDistance = track.trackLength * def.laps;

  // Grid: player starts 5th, rivals staggered ahead and behind.
  const gridSlots = [-2600, -1900, -1200, -600, 0, 700, 1400, 2100];
  const rivals = RIVALS.map((r, i) => ({
    name: r.name, skill: r.skill, aggression: r.aggression, color: r.color, shape: r.shape, number: r.number,
    progress: gridSlots[i < 4 ? i : i + 1], x: (i % 2 === 0 ? -0.45 : 0.45),
    speed: 0, lap: 1, finished: false, finishTime: 0,
    wobble: rand() * Math.PI * 2, laneBias: (rand() - 0.5) * 0.5,
  }));

  return {
    trackIndex, carIndex, def, car, track, totalDistance,
    phase: 'countdown', // countdown -> race -> finished
    time: 0, countdown: TUNING.countdownSeconds,
    player: {
      name: 'You', number: car.number, progress: gridSlots[4], x: 0, speed: 0, lap: 1, checkpoint: 1,
      drifting: false, driftDir: 0, boostCharge: 0, boostTimer: 0,
      offroad: false, scraping: false, finished: false, finishTime: 0,
      bestLap: 0, lapStart: 0, lastLap: 0,
    },
    rivals,
    fx: { smoke: [], sparks: [] },
    rand,
    message: '', messageTimer: 0,
  };
}

function cornerSpeedFactor(curve) {
  return 1 - Math.min(0.58, Math.abs(curve) * 0.097);
}

function stepPlayer(state, input, dt) {
  const p = state.player;
  const car = state.car;
  if (p.finished) { p.speed = Math.max(0, p.speed - 6000 * dt); p.progress += p.speed * dt; return; }

  const seg = state.track.segmentAt(p.progress);
  const speedRatio = p.speed / car.topSpeed;
  const boosting = p.boostTimer > 0;
  const topSpeed = car.topSpeed * (boosting ? TUNING.boostTopRatio : 1);

  // Throttle and brake.
  if (input.up) p.speed += car.accel * dt * (1 - 0.55 * clamp(p.speed / topSpeed, 0, 1));
  else p.speed -= 2600 * dt;
  if (input.down) p.speed -= car.brake * dt;
  if (boosting) { p.speed += TUNING.boostAccel * dt; p.boostTimer -= dt; }

  // Drift: hold Shift while steering at speed. Steering sharpens, the car
  // scrubs a little speed, and clean drift charges the nitro.
  const steering = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  const wantDrift = input.drift && steering !== 0 && speedRatio > 0.38;
  if (wantDrift) {
    if (!p.drifting) p.driftDir = steering;
    p.drifting = true;
    p.speed -= 700 * dt;
    p.boostCharge = clamp(p.boostCharge + TUNING.driftChargeRate * dt, 0, 1);
    if (state.rand() < 0.75) {
      state.fx.smoke.push({ x: p.x, z: p.progress, age: 0, life: 0.7 + state.rand() * 0.5, drift: 1 });
    }
  } else {
    p.drifting = false;
  }

  // Nitro: Space spends the charge on a timed boost.
  if (input.nitro && p.boostCharge >= 0.18 && p.boostTimer <= 0) {
    p.boostTimer = 0.9 + p.boostCharge * 1.7;
    p.boostCharge = 0;
  }

  // Steering: grip scales with speed; corners push the car outward, harder
  // the faster you arrive — that is what makes braking early pay.
  const grip = p.drifting ? car.driftGrip * 1.9 : car.grip;
  const steerRate = 2.1 * grip * clamp(speedRatio * 1.6, 0, 1);
  p.x += steering * steerRate * dt;
  p.x -= seg.curve * speedRatio * speedRatio * TUNING.centrifugal * dt * (p.drifting ? 0.45 : 1);
  p.x = clamp(p.x, -2.4, 2.4);

  // Off the tarmac: heavy slowdown and scrape sparks.
  p.offroad = Math.abs(p.x) > 1;
  if (p.offroad) {
    const cap = car.topSpeed * TUNING.offroadMaxRatio;
    if (p.speed > cap) p.speed -= TUNING.offroadDecel * dt;
    if (state.rand() < 0.5) state.fx.sparks.push({ x: p.x, z: p.progress, age: 0, life: 0.35 });
  }

  // Rival contact: a nudge, a scrape and lost speed, never a full stop.
  // Slipstream: tucked in behind a rival, the tow adds free acceleration —
  // the reward for staying close instead of lunging early.
  p.scraping = false;
  p.slipstream = false;
  for (const r of state.rivals) {
    const dz = r.progress - p.progress;
    if (dz > SEG && dz < TUNING.slipstreamRange && Math.abs(r.x - p.x) < 0.4 && p.speed > 3000) {
      p.slipstream = true;
      p.speed += TUNING.slipstreamAccel * dt;
    }
    if (Math.abs(dz) < SEG * 0.9 && Math.abs(r.x - p.x) < 0.34 && p.speed > 800) {
      p.scraping = true;
      p.speed -= 2600 * dt;
      p.x += (p.x < r.x ? -1 : 1) * 0.9 * dt;
      if (state.rand() < 0.6) state.fx.sparks.push({ x: p.x, z: p.progress, age: 0, life: 0.3 });
    }
  }

  p.speed = clamp(p.speed, 0, topSpeed);
  p.progress += p.speed * dt;

  // Laps and checkpoints.
  const lapNow = Math.floor(p.progress / state.track.trackLength) + 1;
  if (lapNow > p.lap && lapNow <= state.def.laps) {
    p.lastLap = state.time - p.lapStart;
    if (p.bestLap === 0 || p.lastLap < p.bestLap) p.bestLap = p.lastLap;
    p.lapStart = state.time;
    state.message = lapNow === state.def.laps ? 'FINAL LAP' : `LAP ${lapNow}`;
    state.messageTimer = 2.2;
  }
  p.lap = clamp(lapNow, 1, state.def.laps);
  p.checkpoint = Math.floor(((p.progress % state.track.trackLength) + state.track.trackLength) % state.track.trackLength / (state.track.trackLength / 4)) + 1;

  if (p.progress >= state.totalDistance) {
    p.finished = true;
    p.finishTime = state.time;
    state.phase = 'finished';
  }
}

function stepRival(state, r, dt) {
  if (r.finished) { r.speed = Math.max(0, r.speed - 5000 * dt); r.progress += r.speed * dt; return; }
  const baseTop = 12000; // fixed: rivals do not speed up just because you picked a faster car
  const curveNow = state.track.curveAhead(r.progress, 6);
  const curveSoon = state.track.curveAhead(r.progress, 14);
  let target = baseTop * r.skill * cornerSpeedFactor(Math.max(Math.abs(curveNow), Math.abs(curveSoon) * 0.85));

  // Rubber-banding keeps the field honest and close: leaders ease off a
  // touch, stragglers find a little extra. Capped so skill still decides.
  const gap = r.progress - state.player.progress;
  if (gap > 7000) target *= 0.93;
  else if (gap < -7000) target *= 1.07;
  else if (gap > 3000) target *= 0.965;
  else if (gap < -3000) target *= 1.035;

  const accel = r.speed < target ? 3800 : 7000;
  r.speed += clamp(target - r.speed, -accel * dt, accel * dt);
  r.progress += r.speed * dt;

  // Racing line: lean into the bend, with a personal wobble so the field
  // does not move as one.
  const line = clamp(-curveSoon * 0.11, -0.72, 0.72) * (0.6 + r.aggression * 0.4);
  const targetX = clamp(line + r.laneBias + Math.sin(state.time * 0.7 + r.wobble) * 0.12, -0.85, 0.85);
  r.x += clamp(targetX - r.x, -1.4 * dt, 1.4 * dt);
  r.lap = clamp(Math.floor(r.progress / state.track.trackLength) + 1, 1, state.def.laps);
  if (r.progress >= state.totalDistance) { r.finished = true; r.finishTime = state.time; }
}

export function stepRace(state, input, dt) {
  dt = Math.min(dt, 1 / 20);
  if (state.messageTimer > 0) state.messageTimer -= dt;

  // Particles age out in the simulation so screenshots can stage them.
  for (const list of [state.fx.smoke, state.fx.sparks]) {
    for (let i = list.length - 1; i >= 0; i--) { list[i].age += dt; if (list[i].age > list[i].life) list.splice(i, 1); }
  }

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    if (state.countdown <= 0) { state.phase = 'race'; state.message = 'GO!'; state.messageTimer = 1.2; state.player.lapStart = 0; }
    return state;
  }

  state.time += dt;
  stepPlayer(state, input, dt);
  for (const r of state.rivals) stepRival(state, r, dt);
  return state;
}

// Standings: finished cars by finish time, then the rest by distance.
// Unfinished rivals get a projected finish time for the results screen.
export function standings(state) {
  const rows = [
    { name: state.player.name, isPlayer: true, progress: state.player.progress, finished: state.player.finished, finishTime: state.player.finishTime, color: state.car.color, speed: state.player.speed, number: state.player.number, shape: state.car.shape },
    ...state.rivals.map((r) => ({ name: r.name, isPlayer: false, progress: r.progress, finished: r.finished, finishTime: r.finishTime, color: r.color, speed: r.speed, number: r.number, shape: r.shape })),
  ];
  rows.sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  rows.forEach((row, i) => {
    row.position = i + 1;
    if (!row.finished && state.phase === 'finished') {
      const remaining = Math.max(0, state.totalDistance - row.progress);
      row.projected = state.time + remaining / Math.max(2500, row.speed || 6000);
    }
  });
  // Projected finish times respect the running order: a car behind
  // cannot project to finish ahead of the car in front of it.
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].projected !== undefined && rows[i - 1].projected !== undefined) {
      rows[i].projected = Math.max(rows[i].projected, rows[i - 1].projected + 0.1);
    } else if (rows[i].projected !== undefined && rows[i - 1].finished) {
      rows[i].projected = Math.max(rows[i].projected, rows[i - 1].finishTime + 0.1);
    }
  }
  return rows;
}

export function playerPosition(state) {
  return standings(state).find((r) => r.isPlayer).position;
}

// A competent auto-driver used by the balance tests: brakes for corners,
// drifts the sharp ones to charge nitro, spends it on the straights.
export function autoDriveInput(state) {
  const p = state.player;
  const input = { up: true, down: false, left: false, right: false, drift: false, nitro: false };
  const corner = state.track.upcomingCorner(p.progress);
  const curveNow = state.track.segmentAt(p.progress).curve;
  const targetX = clamp(-curveNow * 0.1, -0.6, 0.6);
  if (p.x < targetX - 0.08) input.right = true;
  else if (p.x > targetX + 0.08) input.left = true;
  // Recover to the tarmac first; a drift that ends in the wall is no drift.
  if (Math.abs(p.x) > 0.85) {
    input.drift = false;
    if (p.x > 0) { input.left = true; input.right = false; } else { input.right = true; input.left = false; }
  }
  if (corner && corner.distance < 5200) {
    // Brake late, lift early: the safe speed comes from the corner's
    // peak curve, but full braking waits until the boards are close.
    const safe = state.car.topSpeed * cornerSpeedFactor(corner.peak * 0.85);
    if (corner.distance < 3000 && p.speed > safe * 1.05) { input.down = true; input.up = false; }
    else if (p.speed > safe * 1.4) { input.up = false; }
  }
  // Inside a bend, steer with the curve under the car and drift the strong
  // ones; the upcoming-corner scan is only for braking.
  if (Math.abs(curveNow) >= 1.6 && Math.abs(p.x) <= 0.9) {
    if (curveNow > 0) { input.right = true; input.left = false; } else { input.left = true; input.right = false; }
    if (Math.abs(curveNow) >= 2.8 && p.speed > state.car.topSpeed * 0.42) input.drift = true;
  }
  if (!corner && p.boostCharge >= 0.85) input.nitro = true;
  return input;
}
