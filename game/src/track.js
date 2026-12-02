// Track construction: turns a track's section list into road segments with
// curves, hills, scenery sprites and corner warning signs, plus the minimap
// outline the HUD draws. Pure data building — no rendering happens here.

import { SEGMENT_LENGTH, RUMBLE_LENGTH, CHECKPOINTS_PER_LAP } from './config.js';

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.y;
}

function easeIn(a, b, t) { return a + (b - a) * t * t; }
function easeInOut(a, b, t) { return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5); }

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    p1: { x: 0, y: lastY(segments), z: n * SEGMENT_LENGTH },
    p2: { x: 0, y, z: (n + 1) * SEGMENT_LENGTH },
    sprites: [],
    cars: [],
    color: Math.floor(n / RUMBLE_LENGTH) % 2 === 0 ? 'light' : 'dark',
    checkpoint: false,
    finish: false,
  });
}

function addRoad(segments, enter, hold, leave, curve, hill) {
  const startY = lastY(segments);
  const endY = startY + hill * SEGMENT_LENGTH;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    addSegment(segments, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  }
  for (let n = 0; n < hold; n++) {
    addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  }
  for (let n = 0; n < leave; n++) {
    addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const SCENERY_KINDS = {
  palm: ['palm', 'palm', 'sign', 'rock'],
  pine: ['pine', 'pine', 'pine', 'sign'],
  cactus: ['cactus', 'rock', 'cactus', 'sign'],
  lamp: ['lamp', 'lamp', 'sign', 'lamp'],
  snowpine: ['snowpine', 'snowpine', 'sign', 'rock'],
  rock: ['rock', 'rock', 'sign', 'pine'],
};

function addScenery(segments, track, seed) {
  const rand = seededRandom(seed * 7919 + track.id * 104729);
  const kinds = SCENERY_KINDS[track.scenery] || ['pine', 'sign'];
  for (let n = 12; n < segments.length; n += 2) {
    const seg = segments[n];
    if (rand() < 0.78) {
      seg.sprites.push({ kind: kinds[Math.floor(rand() * kinds.length)], offset: -(2.4 + rand() * 3.4), scale: 0.8 + rand() * 0.7 });
    }
    if (rand() < 0.66) {
      seg.sprites.push({ kind: kinds[Math.floor(rand() * kinds.length)], offset: 2.4 + rand() * 3.4, scale: 0.8 + rand() * 0.7 });
    }
  }
  // Corner warning signs: one chevron board on the outside of every real corner,
  // placed a few segments before the curve bites so braking early reads on screen.
  for (let n = 8; n < segments.length - 8; n++) {
    const here = segments[n].curve;
    const before = segments[n - 4].curve;
    if (Math.abs(here) > 1.7 && Math.abs(before) <= 1.7) {
      const outside = here > 0 ? -1.65 : 1.65;
      segments[n - 5].sprites.push({ kind: 'chevron', offset: outside, scale: 1, dir: here > 0 ? 1 : -1, sharp: Math.abs(here) > 3.2 });
    }
  }
}

function markCheckpoints(segments) {
  const per = Math.floor(segments.length / CHECKPOINTS_PER_LAP);
  for (let c = 1; c < CHECKPOINTS_PER_LAP; c++) {
    segments[c * per].checkpoint = true;
  }
  segments[0].finish = true;
  segments[1].finish = true;
}

export function buildTrack(track, seed = 1) {
  const segments = [];
  for (const [count, curve, hill] of track.sections) {
    // Section counts are authored compactly; scale x4 so a lap runs ~25 seconds
    // and corners have room to breathe (brake, turn, accelerate out).
    const scaled = count * 4;
    const enter = Math.max(6, Math.floor(scaled * 0.3));
    const leave = Math.max(6, Math.floor(scaled * 0.3));
    addRoad(segments, enter, scaled - enter - leave, leave, curve, hill);
  }
  // Close the loop: ease the final height back to the start height.
  const drift = lastY(segments);
  if (Math.abs(drift) > 0.01) {
    const fixFrom = segments.length - 24;
    for (let n = fixFrom; n < segments.length; n++) {
      const t = (n - fixFrom + 1) / 24;
      segments[n].p2.y -= drift * t;
      if (n + 1 < segments.length) segments[n + 1].p1.y = segments[n].p2.y;
    }
    segments[segments.length - 1].p2.y = 0;
  }
  addScenery(segments, track, seed);
  markCheckpoints(segments);
  return {
    segments,
    length: segments.length * SEGMENT_LENGTH,
    minimap: buildMinimap(segments),
  };
}

function buildMinimap(segments) {
  // Integrate heading from segment curves to get a recognisable closed outline.
  const pts = [];
  let x = 0, y = 0, heading = -Math.PI / 2;
  const baseTurn = (Math.PI * 2) / Math.max(1, segments.length / 2);
  for (let n = 0; n < segments.length; n += 2) {
    heading += baseTurn + segments[n].curve * 0.0045;
    x += Math.cos(heading) * 2;
    y += Math.sin(heading) * 2;
    pts.push({ x, y, seg: n });
  }
  // Recentring drift correction: blend the end back to the start.
  const last = pts[pts.length - 1];
  for (let i = 0; i < pts.length; i++) {
    const t = i / pts.length;
    pts[i].x -= last.x * t;
    pts[i].y -= last.y * t;
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const scale = 1 / Math.max(maxX - minX, maxY - minY, 1);
  for (const p of pts) {
    p.x = (p.x - (minX + maxX) / 2) * scale;
    p.y = (p.y - (minY + maxY) / 2) * scale;
  }
  return pts;
}

export function findSegment(segments, z) {
  const n = segments.length;
  const idx = Math.floor(z / SEGMENT_LENGTH) % n;
  return segments[idx < 0 ? idx + n : idx];
}

export function cornerLimit(curve, grip) {
  // Speed (fraction of max) a corner of this strength allows on this surface.
  const c = Math.abs(curve);
  if (c < 0.6) return 1;
  return Math.max(0.34, (1.12 - c * 0.17) * grip);
}
