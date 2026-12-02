// Race simulation: player physics (steering, braking, drift, nitro, off-track),
// seven AI opponents with rubber-banding, laps, checkpoints and standings.
// Rendering reads this state; nothing here touches the canvas.

import { SEGMENT_LENGTH, MAX_SPEED, CENTRIFUGAL, PLAYER_Z, TUNING, CHECKPOINTS_PER_LAP } from './config.js';
import { findSegment, cornerLimit } from './track.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function createRace(track, built, car, opponents, seed = 1) {
  let s = seed >>> 0;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const racers = opponents.map((opp, i) => ({
    name: opp.name, color: opp.color, accent: opp.accent, shape: opp.shape,
    skill: opp.skill * track.traffic,
    z: (i + 1) * SEGMENT_LENGTH * 3 + Math.floor(rand() * SEGMENT_LENGTH),
    offset: (i % 2 === 0 ? -0.55 : 0.55) + (rand() - 0.5) * 0.3,
    speed: 0, lap: 1, finished: false, finishTime: 0, wobble: rand() * 10,
  }));
  return {
    track, built, car, seed,
    phase: 'countdown',
    countdown: 3.999,
    time: 0,
    player: {
      z: 0, x: 0, speed: 0, lap: 1, checkpoint: 0,
      nitro: 0.35, drifting: false, driftCharge: 0, boosting: 0,
      offroad: false, scrubbing: false, finished: false, finishTime: 0,
      lapStart: 0, bestLap: 0, lastLap: 0, bump: 0, scrape: 0,
    },
    racers,
    position: 8,
    message: '',
    messageTime: 0,
    particles: [],
  };
}

function totalDistance(race, lap, z) {
  return (lap - 1) * race.built.length + z;
}

export function computeStandings(race) {
  const rows = race.racers.map((r) => ({
    name: r.name, color: r.color, dist: totalDistance(race, r.lap, r.z),
    finished: r.finished, finishTime: r.finishTime, isPlayer: false,
  }));
  rows.push({
    name: 'You', color: race.car.color,
    dist: totalDistance(race, race.player.lap, race.player.z),
    finished: race.player.finished, finishTime: race.player.finishTime, isPlayer: true,
  });
  rows.sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
  rows.forEach((r, i) => { r.place = i + 1; });
  return rows;
}

function updatePlayer(race, dt, keys) {
  const p = race.player;
  const seg = findSegment(race.built.segments, p.z + PLAYER_Z);
  const speedPct = p.speed / MAX_SPEED;
  const grip = race.track.grip * race.car.grip;
  const maxSpeed = MAX_SPEED * race.car.top * (p.boosting > 0 ? TUNING.nitroBoost : 1);

  // Steering: faster car, wider moves; drift widens the arc.
  const steer = TUNING.steerRate * dt * (0.35 + speedPct * 0.85) * (p.drifting ? TUNING.driftSteerBonus : 1);
  if (keys.left) p.x -= steer;
  if (keys.right) p.x += steer;
  // Centrifugal push throws the car wide on corners; braking early keeps it tidy.
  p.x -= CENTRIFUGAL * seg.curve * speedPct * dt * 2.2;

  // Corner scrub: entering a corner above its grip limit bleeds speed and smokes.
  const limit = cornerLimit(seg.curve, grip);
  p.scrubbing = speedPct > limit + 0.04 && Math.abs(seg.curve) > 0.6 && p.speed > 0;
  p.drifting = keys.drift && p.speed > MAX_SPEED * 0.3 && (keys.left || keys.right);
  if (p.drifting) {
    p.driftCharge = clamp(p.driftCharge + TUNING.driftChargeRate * dt, 0, 1);
    p.speed -= MAX_SPEED * 0.05 * dt;
    spawnSmoke(race, 3);
  } else if (p.driftCharge > 0.25) {
    p.boosting = Math.max(p.boosting, p.driftCharge * 1.6);
    p.nitro = clamp(p.nitro + p.driftCharge * 0.4, 0, 1);
    p.driftCharge = 0;
    race.message = 'DRIFT BOOST!';
    race.messageTime = 1.1;
  } else {
    p.driftCharge = Math.max(0, p.driftCharge - dt * 0.8);
  }
  if (p.scrubbing && !p.drifting) {
    p.speed -= MAX_SPEED * TUNING.scrubRate * dt;
    spawnSmoke(race, 1);
  }

  // Throttle, brake, nitro.
  if (keys.up) p.speed += TUNING.accelRate * race.car.accel * dt * (1 - speedPct * 0.55);
  else p.speed -= TUNING.decelRate * dt;
  if (keys.down) p.speed -= TUNING.brakeRate * dt;
  if (keys.nitro && p.nitro > 0 && p.speed > 0) {
    p.boosting = Math.max(p.boosting, 0.25);
    p.nitro = Math.max(0, p.nitro - TUNING.nitroDrain * dt);
  }
  p.boosting = Math.max(0, p.boosting - dt);
  if (p.boosting > 0) p.speed += TUNING.accelRate * 0.9 * dt;

  // Off-track: rumble slowdown, dust and scrape sparks.
  p.offroad = Math.abs(p.x) > 1.02;
  if (p.offroad && p.speed > MAX_SPEED * TUNING.offroadLimit) {
    p.speed -= TUNING.offroadDecel * dt;
    p.scrape = 0.25;
    spawnDust(race, 2);
  }
  p.scrape = Math.max(0, p.scrape - dt);
  p.bump = Math.max(0, p.bump - dt);

  p.speed = clamp(p.speed, 0, maxSpeed);
  p.x = clamp(p.x, -2.6, 2.6);

  const oldZ = p.z;
  p.z += p.speed * dt;
  handleLapAndCheckpoints(race, oldZ);
  collideWithRacers(race, seg);
}

function handleLapAndCheckpoints(race, oldZ) {
  const p = race.player;
  const len = race.built.length;
  const per = len / CHECKPOINTS_PER_LAP;
  const nextCp = (p.checkpoint + 1) * per;
  if (oldZ < nextCp && p.z >= nextCp && p.checkpoint < CHECKPOINTS_PER_LAP - 1) {
    p.checkpoint++;
    race.message = `CHECKPOINT ${p.checkpoint}/${CHECKPOINTS_PER_LAP - 1}`;
    race.messageTime = 1.2;
    p.nitro = clamp(p.nitro + 0.08, 0, 1);
  }
  if (p.z >= len) {
    p.z -= len;
    p.checkpoint = 0;
    p.lastLap = race.time - p.lapStart;
    p.lapStart = race.time;
    if (p.bestLap === 0 || p.lastLap < p.bestLap) p.bestLap = p.lastLap;
    p.lap++;
    if (p.lap > race.track.laps) {
      p.finished = true;
      p.finishTime = race.time;
      race.phase = 'finished';
      race.message = 'FINISH!';
      race.messageTime = 3;
    } else if (p.lap === race.track.laps) {
      race.message = 'FINAL LAP!';
      race.messageTime = 2;
    } else {
      race.message = `LAP ${p.lap}`;
      race.messageTime = 1.6;
    }
  }
}

function collideWithRacers(race, seg) {
  const p = race.player;
  for (const r of race.racers) {
    const rSeg = findSegment(race.built.segments, r.z);
    if (rSeg.index === seg.index && Math.abs(r.offset - p.x) < 0.42 && p.speed > r.speed) {
      p.speed = r.speed * TUNING.collisionSlow + p.speed * 0.2;
      p.bump = 0.3;
      p.x += (p.x < r.offset ? -0.18 : 0.18);
      spawnSparks(race, 4);
      race.message = 'CONTACT! EASE OFF';
      race.messageTime = 0.8;
    }
  }
}

function updateRacers(race, dt) {
  const p = race.player;
  const playerDist = totalDistance(race, p.lap, p.z);
  for (const r of race.racers) {
    if (r.finished) { r.speed = Math.max(0, r.speed - 2000 * dt); r.z += r.speed * dt; continue; }
    const seg = findSegment(race.built.segments, r.z + SEGMENT_LENGTH * 6);
    const grip = race.track.grip;
    let target = MAX_SPEED * r.skill * 0.97 * Math.min(1, cornerLimit(seg.curve, grip) + 0.06);
    // Rubber-banding: the field stays close, but a clean player still escapes.
    const gap = totalDistance(race, r.lap, r.z) - playerDist;
    target *= clamp(1 - gap / race.built.length * TUNING.rubberBand * 22, 0.9, 1.06);
    const accel = r.speed < target ? 2200 : 4600;
    r.speed += clamp(target - r.speed, -accel * dt, accel * dt);
    r.wobble += dt;
    const laneTarget = Math.sin(r.wobble * 0.35) * 0.55 + clamp(-seg.curve * 0.12, -0.5, 0.5);
    r.offset += clamp(laneTarget - r.offset, -dt * 0.8, dt * 0.8);
    r.z += r.speed * dt;
    if (r.z >= race.built.length) {
      r.z -= race.built.length;
      r.lap++;
      if (r.lap > race.track.laps) {
        r.finished = true;
        r.finishTime = race.time;
      }
    }
  }
}

function spawnSmoke(race, n) {
  for (let i = 0; i < n; i++) {
    race.particles.push({ kind: 'smoke', x: race.player.x, life: 0.55 + Math.random() * 0.35, size: 20 + Math.random() * 18, drift: (Math.random() - 0.5) * 160 });
  }
}
function spawnDust(race, n) {
  for (let i = 0; i < n; i++) {
    race.particles.push({ kind: 'dust', x: race.player.x, life: 0.4 + Math.random() * 0.3, size: 10 + Math.random() * 12, drift: (Math.random() - 0.5) * 90 });
  }
}
function spawnSparks(race, n) {
  for (let i = 0; i < n; i++) {
    race.particles.push({ kind: 'spark', x: race.player.x, life: 0.25 + Math.random() * 0.2, size: 3 + Math.random() * 3, drift: (Math.random() - 0.5) * 240 });
  }
}

function updateParticles(race, dt) {
  for (const pt of race.particles) pt.life -= dt;
  race.particles = race.particles.filter((pt) => pt.life > 0).slice(-90);
}

export function stepRace(race, dt, keys) {
  dt = Math.min(dt, 0.05);
  race.messageTime = Math.max(0, race.messageTime - dt);
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.phase = 'racing';
      race.message = 'GO!';
      race.messageTime = 1.2;
      race.player.lapStart = 0;
    }
    updateParticles(race, dt);
    return;
  }
  if (race.phase === 'racing') {
    race.time += dt;
    updatePlayer(race, dt, keys);
    updateRacers(race, dt);
  } else if (race.phase === 'finished') {
    race.time += dt;
    updateRacers(race, dt);
    race.player.speed = Math.max(0, race.player.speed - 2600 * dt);
    race.player.z += race.player.speed * dt;
  }
  const standings = computeStandings(race);
  race.position = standings.find((r) => r.isPlayer).place;
  updateParticles(race, dt);
}

export function formatTime(t) {
  if (!t && t !== 0) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
