// track.js — turns a track definition from config.js into road segments:
// eased curves and hills, roadside scenery, corner warning signs,
// checkpoints and the minimap outline. Pure data in, pure data out.

import { TUNING } from './config.js';

const SEG = TUNING.segmentLength;

function easeIn(a, b, t) { return a + (b - a) * t * t; }
function easeInOut(a, b, t) { return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5); }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// Deterministic per-track random source so scenery is identical every load.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SCENERY_KINDS = {
  meadow: ['tree', 'tree', 'tree', 'bush', 'house', 'signpost', 'banner'],
  desert: ['cactus', 'rock', 'cactus', 'dune', 'signpost', 'banner'],
  harbor: ['lamp', 'crate', 'lamp', 'warehouse', 'buoy', 'banner'],
  snow: ['pine', 'pine', 'pine', 'rock', 'cabin', 'signpost'],
  canyon: ['rock', 'mesa', 'rock', 'cactus', 'signpost', 'banner'],
  neon: ['lamp', 'tower', 'lamp', 'sign-neon', 'tower', 'banner'],
};

export function buildTrack(def, trackIndex) {
  const segments = [];
  let y = 0;

  function lastY() { return segments.length === 0 ? 0 : segments[segments.length - 1].y2; }

  function addSegment(curve, y2) {
    const n = segments.length;
    segments.push({
      index: n, curve, y1: lastY(), y2,
      color: Math.floor(n / TUNING.rumbleLength) % 2,
      sprites: [], checkpoint: false, start: n === 0,
    });
  }

  function addRoad(enter, hold, leave, curve, hill) {
    const startY = lastY();
    const endY = startY + hill * SEG;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++) addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    for (let n = 0; n < hold; n++) addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
    for (let n = 0; n < leave; n++) addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }

  for (const [enter, hold, leave, curve, hill] of def.pieces) addRoad(enter, hold, leave, curve, hill);

  // Close the loop smoothly: blend the final heights back to zero so the
  // start/finish seam has no step in it.
  const tail = Math.min(30, segments.length >> 3);
  const endY = segments[segments.length - 1].y2;
  for (let i = 0; i < tail; i++) {
    const seg = segments[segments.length - tail + i];
    const t = (i + 1) / tail;
    seg.y2 = seg.y2 * (1 - t) + 0 * t;
    if (i + 1 < tail) segments[segments.length - tail + i + 1].y1 = seg.y2;
  }
  segments[segments.length - 1].y2 = 0;
  segments[0].y1 = 0;

  const trackLength = segments.length * SEG;

  // Checkpoints at each quarter of the lap.
  for (let q = 1; q < 4; q++) segments[Math.floor((segments.length * q) / 4)].checkpoint = true;

  // Scenery: deterministic scatter, denser on straights, kept clear of the
  // start grid so the gantry and grid stay readable.
  const rand = mulberry32(1234 + trackIndex * 977);
  const kinds = SCENERY_KINDS[def.scenery] || SCENERY_KINDS.meadow;
  for (let i = 8; i < segments.length; i++) {
    const seg = segments[i];
    const r = rand();
    if (r < 0.58) {
      const side = rand() < 0.5 ? -1 : 1;
      seg.sprites.push({ type: kinds[Math.floor(rand() * kinds.length)], offset: side * (1.6 + rand() * 2.6), scale: 0.8 + rand() * 0.7 });
    }
    if (rand() < 0.26) {
      const side = rand() < 0.5 ? -1 : 1;
      seg.sprites.push({ type: kinds[Math.floor(rand() * kinds.length)], offset: side * (2.4 + rand() * 3.4), scale: 0.9 + rand() * 0.9 });
    }
    // Near verge markers keep the road edge busy at speed: small posts
    // close to the rumble strip on both sides, never on the tarmac.
    if (i % 9 === 0) {
      seg.sprites.push({ type: 'vergepost', offset: -1.32, scale: 0.55 });
      seg.sprites.push({ type: 'vergepost', offset: 1.32, scale: 0.55 });
    }
  }

  // Grandstands and sponsor banners at fixed lap fractions, so every
  // track has crowd places the screenshots can find. Sides alternate.
  const standFractions = [0.08, 0.38, 0.66];
  standFractions.forEach((f, k) => {
    const idx = Math.floor(segments.length * f);
    if (idx > 10 && idx < segments.length - 4) {
      segments[idx].sprites.push({ type: 'grandstand', offset: (k % 2 === 0 ? -1 : 1) * 3.1, scale: 1.7 });
    }
  });
  for (let i = 30; i < segments.length; i += 34) {
    segments[i].sprites.push({ type: 'banner', offset: (Math.floor(i / 34) % 2 === 0 ? 1 : -1) * 1.85, scale: 1.05 });
  }

  // Corner warning signs: a chevron board a few segments before every
  // strong curve, on the outside of the bend. The outside of a strong
  // curve also gets an extra scenery piece so bends read as places.
  for (let i = 6; i < segments.length; i++) {
    const c = segments[i].curve;
    if (Math.abs(c) >= 3.2 && i % 7 === 0) {
      segments[i].sprites.push({ type: kinds[Math.floor(rand() * kinds.length)], offset: (c > 0 ? -1 : 1) * (2.2 + rand() * 1.6), scale: 1 + rand() * 0.5 });
    }
  }
  let lastBoardOnset = -99;
  for (let i = 14; i < segments.length; i++) {
    const c = segments[i].curve;
    // Approach twelve segments back still near-straight: long eased
    // entries (Cinder Dunes) satisfy this where a five-back test
    // never fires, and the onset gap keeps one board set per corner.
    const prev = segments[i - 12].curve;
    if (Math.abs(c) >= 3.2 && Math.abs(prev) < 1.5 && i - lastBoardOnset >= 14) {
      lastBoardOnset = i;
      // Outside of the bend: curve > 0 bends right, so boards sit left.
      const outside = c > 0 ? -1 : 1;
      // Earliest warning: BRAKE EARLY on the sharpest approaches, a
      // chevron board on the merely strong ones. Sharpness is the
      // corner's peak curve ahead, not the eased onset value.
      let peak = 0;
      for (let k = i; k < Math.min(segments.length, i + 18); k++) peak = Math.max(peak, Math.abs(segments[k].curve));
      if (peak >= 4.8) {
        segments[i - 11].sprites.push({ type: 'brake-early', offset: outside * 1.42, scale: 1.2 });
      } else {
        segments[i - 11].sprites.push({ type: c > 0 ? 'warn-right' : 'warn-left', offset: outside * 1.32, scale: 1.05 });
      }
      // 3-2-1 countdown boards count the braking zone down to the apex.
      segments[i - 8].sprites.push({ type: 'brake3', offset: outside * 1.35, scale: 1 });
      segments[i - 5].sprites.push({ type: 'brake2', offset: outside * 1.35, scale: 1 });
      segments[i - 2].sprites.push({ type: 'brake1', offset: outside * 1.35, scale: 1 });
    }
  }

  // The start gantry spans the road a short run past the line, far enough
  // ahead to be readable from the grid.
  segments[22].sprites.push({ type: 'gantry', offset: 0, scale: 1 });

  return {
    def, segments, trackLength,
    segmentAt(z) {
      const wrapped = ((z % trackLength) + trackLength) % trackLength;
      return segments[Math.floor(wrapped / SEG) % segments.length];
    },
    curveAhead(z, segmentsAhead) {
      return this.segmentAt(z + segmentsAhead * SEG).curve;
    },
    // The next strong corner ahead of z: direction, severity 1-3, distance.
    // Severity reads the corner's peak curve, so a hairpin warns as a
    // hairpin while the road is still easing into it.
    upcomingCorner(z) {
      for (let ahead = 4; ahead < 70; ahead++) {
        const c = this.segmentAt(z + ahead * SEG).curve;
        if (Math.abs(c) >= 2.4) {
          let peak = Math.abs(c);
          for (let k = 1; k <= 26; k++) peak = Math.max(peak, Math.abs(this.segmentAt(z + (ahead + k) * SEG).curve));
          return { direction: c > 0 ? 1 : -1, severity: peak >= 4.5 ? 3 : peak >= 3.2 ? 2 : 1, peak, distance: ahead * SEG };
        }
      }
      return null;
    },
    minimap: def.minimap,
  };
}

export function percentRemaining(n, total) { return (n % total) / total; }
export function clamp01(v) { return clamp(v, 0, 1); }
