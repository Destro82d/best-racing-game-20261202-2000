// Screenshot hooks: ?shot=cover|start|drift|finish&seed=N stages a real race
// moment (real simulation steps, scripted inputs) so screenshots are genuine
// renders of the game. Normal play never passes these parameters.

import { SEGMENT_LENGTH } from './config.js';
import { stepRace } from './race.js';

export function parseShot(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  if (!shot) return null;
  return { shot, seed: Number(params.get('seed') || 1) };
}

function drive(race, seconds, script) {
  const dt = 1 / 60;
  const steps = Math.floor(seconds / dt);
  for (let i = 0; i < steps; i++) {
    const keys = script(i * dt, race);
    stepRace(race, dt, keys);
  }
}

const cruise = (steer) => () => ({
  left: steer < 0, right: steer > 0, up: true, down: false,
  nitro: false, drift: false, pause: false, restart: false, confirm: false,
});

export function stageShot(race, shot) {
  if (shot === 'start') {
    // Grid moment: countdown showing 2, whole field ahead on the start straight.
    race.countdown = 1.4;
    // Grid staged just behind the start/finish gantry so the checkered line
    // and banner are in frame; shot mode never steps, so no lap is counted.
    race.player.z = race.built.length - SEGMENT_LENGTH * 30;
    race.racers.forEach((r, i) => {
      r.z = SEGMENT_LENGTH * (3 + i * 4);
      r.offset = i % 2 === 0 ? -0.5 : 0.5;
    });
    return;
  }
  if (shot === 'cover') {
    // Mid-corner at speed on lap 2: rivals ahead, chevrons and scenery in frame.
    race.phase = 'racing';
    race.countdown = 0;
    race.player.lap = 2;
    race.time = 51.2;
    race.player.lapStart = 26.4;
    race.player.bestLap = 24.8;
    race.player.lastLap = 24.8;
    race.player.checkpoint = 1;
    const cornerSeg = race.built.segments.findIndex((s, i) => i > 60 && Math.abs(s.curve) > 2.4);
    race.player.z = Math.max(0, (cornerSeg - 9) * SEGMENT_LENGTH);
    race.player.speed = 10800;
    race.player.nitro = 0.72;
    drive(race, 1.3, cruise(race.built.segments[cornerSeg].curve > 0 ? 1 : -1));
    // Place the field around the player's final position: two rivals ahead in
    // frame, the rest behind — position 3/8 with a race visibly on.
    const ahead = [9, 17];
    const behind = [-7, -13, -20, -28, -38];
    race.racers.forEach((r, i) => {
      r.lap = 2;
      const rel = i < ahead.length ? ahead[i] : behind[i - ahead.length];
      r.z = race.player.z + SEGMENT_LENGTH * rel;
      r.offset = [-0.45, 0.4, -0.1, 0.62, -0.62, 0.15, -0.3][i];
      r.speed = 10200;
    });
    race.position = 3;
    race.message = 'LAP 2';
    race.messageTime = 2;
    return;
  }
  if (shot === 'drift') {
    // Drift moment: smoke, lean, boost charging through a hairpin.
    race.phase = 'racing';
    race.countdown = 0;
    race.player.lap = 2;
    race.time = 74.0;
    race.player.lapStart = 49.4;
    race.player.bestLap = 24.6;
    race.player.checkpoint = 2;
    const hairpin = race.built.segments.findIndex((s, i) => i > 80 && Math.abs(s.curve) > 3.1);
    race.player.z = Math.max(0, (hairpin - 6) * SEGMENT_LENGTH);
    const dir = race.built.segments[hairpin].curve > 0 ? 1 : -1;
    race.player.speed = 10400;
    race.player.nitro = 0.5;
    drive(race, 0.9, () => ({
      left: dir < 0, right: dir > 0, up: true, down: false,
      nitro: false, drift: true, pause: false, restart: false, confirm: false,
    }));
    race.racers.forEach((r, i) => {
      r.lap = 2;
      const rel = [10, 18, -8, -15, -23, -32, -42][i];
      r.z = race.player.z + SEGMENT_LENGTH * rel;
      r.offset = [0.5, -0.4, 0.1, -0.6, 0.35, -0.15, 0.6][i];
      r.speed = 9800;
    });
    race.position = 3;
    race.player.x = 0.32;
    race.player.drifting = true;
    race.player.driftCharge = 0.8;
    return;
  }
  if (shot === 'finish') {
    // Results moment: player wins on the final lap, standings complete.
    race.phase = 'racing';
    race.countdown = 0;
    race.player.lap = race.track.laps;
    race.player.checkpoint = 3;
    race.player.z = race.built.length - SEGMENT_LENGTH * 26;
    race.player.speed = 10800;
    race.time = 79.5;
    race.player.lapStart = 53.6;
    race.player.bestLap = 25.9;
    race.racers.forEach((r, i) => {
      r.lap = race.track.laps;
      r.z = race.player.z - SEGMENT_LENGTH * (6 + i * 5);
      r.offset = [-0.4, 0.45, -0.15, 0.6, -0.55, 0.2, -0.3][i];
      r.speed = 9400;
    });
    drive(race, 1.4, cruise(0));
    race.player.finished = true;
    race.player.finishTime = race.time;
    race.phase = 'finished';
    race.racers.forEach((r, i) => {
      r.finished = true;
      r.finishTime = race.time + 1.8 + i * 2.6;
    });
    race.message = '';
    race.messageTime = 0;
  }
}
