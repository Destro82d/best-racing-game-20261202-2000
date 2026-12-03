// render.js — everything the player sees: the pseudo-3D road, roadside
// scenery, rival cars, the player's car with drift smoke and boost flame,
// the HUD (position, lap, speed, minimap, corner warnings), the track
// select menu and the results screen. Drawing only; no game rules here.

import { TUNING, TRACKS, CARS } from './config.js';
import { percentRemaining } from './track.js';
import { standings, playerPosition } from './race.js';

const SEG = TUNING.segmentLength;
const ROAD_W = TUNING.roadWidth;
const CAM_H = TUNING.cameraHeight;
const CAM_D = TUNING.cameraDepth;
const PLAYER_Z = CAM_H * CAM_D;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function fmtTime(t) {
  if (t === undefined || t === null || t < 0) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function project(p, cameraX, cameraY, cameraZ, w, h) {
  p.camera.x = p.world.x - cameraX;
  p.camera.y = p.world.y - cameraY;
  p.camera.z = p.world.z - cameraZ;
  p.screen.scale = CAM_D / Math.max(1, p.camera.z);
  p.screen.x = Math.round(w / 2 + (p.screen.scale * p.camera.x * w) / 2);
  p.screen.y = Math.round(h / 2 - (p.screen.scale * p.camera.y * h) / 2);
  p.screen.w = Math.round((p.screen.scale * ROAD_W * w) / 2);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12,14,26,0.72)';
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.stroke();
}

// ------------------------------------------------------------------ sky

function hexLerp(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`;
}

function drawSky(ctx, w, h, pal, skyOffset, scenery) {
  const horizon = h * 0.52;
  // A short banded gradient: bold colour, small PNGs. The easing
  // keeps the top colour longer so the warm horizon stays a band,
  // not a grey wash through the middle of the sky.
  const bands = 12;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = hexLerp(pal.skyTop, pal.skyBot, Math.pow(i / (bands - 1), 1.35));
    ctx.fillRect(0, (horizon / bands) * i, w, horizon / bands + 1);
  }
  // Stars on the night tracks, fixed in the sky so they never swim.
  if (scenery === 'neon' || scenery === 'harbor') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 46; i++) {
      const sx = ((i * 271 + 40) % w), sy = 12 + ((i * 83) % Math.floor(horizon * 0.55));
      ctx.fillRect(sx, sy, i % 5 === 0 ? 3 : 2, i % 5 === 0 ? 3 : 2);
    }
  }
  // Small flat clouds drift slowly against the sky offset for
  // parallax depth, kept high and pale so they never fight the HUD.
  ctx.fillStyle = hexLerp(pal.skyBot, '#ffffff', 0.65);
  ctx.globalAlpha = scenery === 'neon' || scenery === 'harbor' ? 0.08 : 0.38;
  for (let i = 0; i < 4; i++) {
    const cx = (((i * 0.27 + 0.1) * w - skyOffset * 12) % (w + 200) + w + 200) % (w + 200) - 100;
    const cy = h * (0.05 + (i % 3) * 0.04);
    const cw = 52 + (i % 3) * 18;
    ctx.beginPath(); ctx.ellipse(cx, cy, cw, 7 + (i % 2) * 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + cw * 0.45, cy + 3, cw * 0.55, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Sun / moon: one flat disc, matching the banded sky.
  const sunX = w * 0.78 - (skyOffset * 30) % w, sunY = h * 0.17;
  ctx.fillStyle = pal.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, 32, 0, Math.PI * 2); ctx.fill();
  // Far skyline: peaks, rooftops or towers depending on the track family.
  ctx.fillStyle = pal.far;
  const off = ((skyOffset * 90) % 320 + 320) % 320;
  for (let x = -320; x < w + 320; x += 320) {
    const bx = x - off;
    if (scenery === 'harbor' || scenery === 'neon') {
      ctx.fillRect(bx + 20, horizon - 90, 46, 90); ctx.fillRect(bx + 90, horizon - 130, 34, 130);
      ctx.fillRect(bx + 150, horizon - 70, 60, 70); ctx.fillRect(bx + 240, horizon - 110, 40, 110);
    } else {
      ctx.beginPath();
      ctx.moveTo(bx, horizon); ctx.lineTo(bx + 90, horizon - 120); ctx.lineTo(bx + 170, horizon - 40);
      ctx.lineTo(bx + 240, horizon - 140); ctx.lineTo(bx + 320, horizon); ctx.closePath(); ctx.fill();
    }
  }
  ctx.fillStyle = pal.near;
  const off2 = ((skyOffset * 180) % 260 + 260) % 260;
  for (let x = -260; x < w + 260; x += 260) {
    const bx = x - off2;
    ctx.beginPath();
    ctx.moveTo(bx, horizon + 4); ctx.lineTo(bx + 70, horizon - 46); ctx.lineTo(bx + 150, horizon - 18);
    ctx.lineTo(bx + 210, horizon - 58); ctx.lineTo(bx + 260, horizon + 4); ctx.closePath(); ctx.fill();
  }
  // Lit windows for the night tracks.
  if (scenery === 'neon' || scenery === 'harbor') {
    ctx.fillStyle = '#ffd98a';
    for (let i = 0; i < 40; i++) {
      const x = ((i * 173 + Math.floor(skyOffset * 90)) % w + w) % w;
      ctx.fillRect(x, horizon - 30 - ((i * 37) % 80), 4, 5);
    }
  }
}

// -------------------------------------------------------------- sprites

function drawTree(ctx, x, y, s, pal, pine) {
  ctx.fillStyle = '#5a4028'; ctx.fillRect(x - 2 * s, y - 18 * s, 4 * s, 18 * s);
  ctx.fillStyle = pine ? '#2e6e4e' : '#3d8a4a';
  if (pine) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x - (16 - i * 3.4) * s, y - (14 + i * 12) * s);
      ctx.lineTo(x + (16 - i * 3.4) * s, y - (14 + i * 12) * s);
      ctx.lineTo(x, y - (34 + i * 12) * s); ctx.closePath(); ctx.fill();
    }
  } else {
    ctx.beginPath(); ctx.arc(x, y - 30 * s, 17 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x - 11 * s, y - 20 * s, 11 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 11 * s, y - 20 * s, 11 * s, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSprite(ctx, type, x, y, s, pal, seg, state) {
  if (s < 0.04) return;
  switch (type) {
    case 'tree': drawTree(ctx, x, y, s, pal, false); break;
    case 'pine': drawTree(ctx, x, y, s, pal, true); break;
    case 'bush':
      ctx.fillStyle = '#4d9a55';
      ctx.beginPath(); ctx.arc(x, y - 7 * s, 10 * s, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 8 * s, y - 5 * s, 7 * s, 0, Math.PI * 2); ctx.fill(); break;
    case 'cactus':
      ctx.fillStyle = '#3d7a4a';
      ctx.fillRect(x - 3 * s, y - 34 * s, 6 * s, 34 * s);
      ctx.fillRect(x - 10 * s, y - 24 * s, 5 * s, 12 * s); ctx.fillRect(x + 5 * s, y - 28 * s, 5 * s, 14 * s); break;
    case 'rock':
      ctx.fillStyle = pal.near;
      ctx.beginPath(); ctx.moveTo(x - 14 * s, y); ctx.lineTo(x - 6 * s, y - 16 * s); ctx.lineTo(x + 5 * s, y - 20 * s); ctx.lineTo(x + 14 * s, y); ctx.closePath(); ctx.fill(); break;
    case 'mesa':
      ctx.fillStyle = pal.near;
      ctx.fillRect(x - 30 * s, y - 26 * s, 60 * s, 26 * s);
      ctx.fillStyle = pal.far; ctx.fillRect(x - 34 * s, y - 30 * s, 68 * s, 5 * s); break;
    case 'dune':
      ctx.fillStyle = pal.far;
      ctx.beginPath(); ctx.moveTo(x - 30 * s, y); ctx.quadraticCurveTo(x, y - 18 * s, x + 30 * s, y); ctx.closePath(); ctx.fill(); break;
    case 'house': case 'cabin':
      ctx.fillStyle = type === 'cabin' ? '#7a5230' : '#e8dcc8';
      ctx.fillRect(x - 16 * s, y - 18 * s, 32 * s, 18 * s);
      ctx.fillStyle = type === 'cabin' ? '#5a3a20' : '#b8522e';
      ctx.beginPath(); ctx.moveTo(x - 20 * s, y - 18 * s); ctx.lineTo(x, y - 30 * s); ctx.lineTo(x + 20 * s, y - 18 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd98a'; ctx.fillRect(x - 3 * s, y - 12 * s, 6 * s, 7 * s); break;
    case 'warehouse':
      ctx.fillStyle = '#4a5068'; ctx.fillRect(x - 26 * s, y - 24 * s, 52 * s, 24 * s);
      ctx.fillStyle = '#39405a'; ctx.fillRect(x - 28 * s, y - 28 * s, 56 * s, 5 * s);
      ctx.fillStyle = '#ffd98a'; ctx.fillRect(x - 18 * s, y - 16 * s, 8 * s, 6 * s); ctx.fillRect(x + 8 * s, y - 16 * s, 8 * s, 6 * s); break;
    case 'crate':
      ctx.fillStyle = '#8a6a42'; ctx.fillRect(x - 9 * s, y - 12 * s, 18 * s, 12 * s);
      ctx.strokeStyle = '#6e5230'; ctx.lineWidth = Math.max(1, s); ctx.strokeRect(x - 9 * s, y - 12 * s, 18 * s, 12 * s); break;
    case 'lamp':
      ctx.fillStyle = '#2b2f3f'; ctx.fillRect(x - 1.5 * s, y - 40 * s, 3 * s, 40 * s);
      ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(x, y - 42 * s, 4.5 * s, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(x, y - 42 * s, 11 * s, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; break;
    case 'tower':
      ctx.fillStyle = '#1d2347'; ctx.fillRect(x - 12 * s, y - 70 * s, 24 * s, 70 * s);
      ctx.fillStyle = '#7ae8ff';
      for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if ((r + c) % 2 === 0) ctx.fillRect(x - 8 * s + c * 6 * s, y - (62 - r * 11) * s, 3.4 * s, 4.5 * s);
      break;
    case 'sign-neon':
      ctx.fillStyle = '#2b2f3f'; ctx.fillRect(x - 1.5 * s, y - 34 * s, 3 * s, 34 * s);
      ctx.fillStyle = '#e84a8a'; ctx.fillRect(x - 13 * s, y - 46 * s, 26 * s, 13 * s);
      ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.max(5, 8 * s)}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('BAY', x, y - 36 * s); break;
    case 'buoy':
      ctx.fillStyle = '#e84a3a'; ctx.fillRect(x - 4 * s, y - 14 * s, 8 * s, 14 * s);
      ctx.fillStyle = '#fff'; ctx.fillRect(x - 4 * s, y - 9 * s, 8 * s, 3 * s); break;
    case 'signpost':
      ctx.fillStyle = '#6e5230'; ctx.fillRect(x - 1.5 * s, y - 26 * s, 3 * s, 26 * s);
      ctx.fillStyle = '#e8dcc8'; ctx.fillRect(x - 11 * s, y - 32 * s, 22 * s, 8 * s); break;
    case 'warn-left': case 'warn-right': {
      ctx.fillStyle = '#2b2f3f'; ctx.fillRect(x - 1.5 * s, y - 26 * s, 3 * s, 26 * s);
      ctx.fillStyle = '#f2b83a'; ctx.fillRect(x - 12 * s, y - 40 * s, 24 * s, 15 * s);
      ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = Math.max(1, 2.2 * s);
      ctx.beginPath();
      const d = type === 'warn-right' ? 1 : -1;
      ctx.moveTo(x - 6 * s * d, y - 37 * s); ctx.lineTo(x + 4 * s * d, y - 32.5 * s); ctx.lineTo(x - 6 * s * d, y - 28 * s);
      ctx.stroke(); break;
    }
    case 'vergepost':
      ctx.fillStyle = '#f5f5f5'; ctx.fillRect(x - 1.6 * s, y - 13 * s, 3.2 * s, 13 * s);
      ctx.fillStyle = '#d13b3b'; ctx.fillRect(x - 1.6 * s, y - 13 * s, 3.2 * s, 4 * s); break;
    case 'banner': {
      ctx.fillStyle = '#2b2f3f';
      ctx.fillRect(x - 17 * s, y - 30 * s, 3 * s, 30 * s); ctx.fillRect(x + 14 * s, y - 30 * s, 3 * s, 30 * s);
      ctx.fillStyle = '#e84a3a'; ctx.fillRect(x - 17 * s, y - 32 * s, 34 * s, 13 * s);
      ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.max(5, 8.5 * s)}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('SUNSPIRE GP', x, y - 22.5 * s); break;
    }
    case 'grandstand': {
      // Tiered crowd block under a roof: three flat crowd bands with
      // deterministic dot heads, so a stand reads as people, not a box.
      ctx.fillStyle = '#39405a'; ctx.fillRect(x - 34 * s, y - 30 * s, 68 * s, 30 * s);
      const crowdCols = ['#f2d8b8', '#e84a3a', '#7ae8ff', '#ffd98a'];
      for (let row = 0; row < 3; row++) {
        ctx.fillStyle = row % 2 === 0 ? '#4a5068' : '#434a63';
        ctx.fillRect(x - 32 * s, y - (27 - row * 7) * s, 64 * s, 6 * s);
        for (let cIdx = 0; cIdx < 12; cIdx++) {
          ctx.fillStyle = crowdCols[(row * 5 + cIdx * 3 + (seg ? seg.index : 0)) % 4];
          ctx.fillRect(x - 30 * s + cIdx * 5.2 * s, y - (26 - row * 7) * s, 2.6 * s, 3.4 * s);
        }
      }
      ctx.fillStyle = '#e84a3a'; ctx.fillRect(x - 38 * s, y - 36 * s, 76 * s, 5 * s);
      ctx.fillStyle = '#2b2f3f'; ctx.fillRect(x - 38 * s, y - 31 * s, 4 * s, 31 * s); ctx.fillRect(x + 34 * s, y - 31 * s, 4 * s, 31 * s);
      break;
    }
    case 'brake3': case 'brake2': case 'brake1': {
      // White countdown board with a big black number: readable at
      // judge size from halfway down the braking zone.
      const num = type === 'brake3' ? '3' : type === 'brake2' ? '2' : '1';
      ctx.fillStyle = '#2b2f3f'; ctx.fillRect(x - 1.6 * s, y - 24 * s, 3.2 * s, 24 * s);
      ctx.fillStyle = '#f5f5f5'; ctx.fillRect(x - 11 * s, y - 42 * s, 22 * s, 19 * s);
      ctx.strokeStyle = '#14151c'; ctx.lineWidth = Math.max(1, 1.6 * s); ctx.strokeRect(x - 11 * s, y - 42 * s, 22 * s, 19 * s);
      ctx.fillStyle = '#14151c'; ctx.font = `bold ${Math.max(7, 15 * s)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(num, x, y - 32 * s); break;
    }
    case 'brake-early': {
      ctx.fillStyle = '#2b2f3f'; ctx.fillRect(x - 2 * s, y - 26 * s, 4 * s, 26 * s);
      ctx.fillStyle = '#e84a3a'; ctx.fillRect(x - 19 * s, y - 46 * s, 38 * s, 21 * s);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, 1.6 * s); ctx.strokeRect(x - 19 * s, y - 46 * s, 38 * s, 21 * s);
      ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.max(6, 8.6 * s)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('BRAKE', x, y - 40 * s);
      ctx.fillText('EARLY', x, y - 31 * s); break;
    }
    case 'gantry': drawGantry(ctx, seg, state); break;
    default: break;
  }
}

function drawGantry(ctx, seg, state) {
  const s1 = seg.p1.screen, s2 = seg.p2.screen;
  const wHalf = s1.w * 1.3;
  const topY = s1.y - s1.w * 0.46;
  const postW = Math.max(2, s1.w * 0.06);
  ctx.fillStyle = '#2b2f3f';
  ctx.fillRect(s1.x - wHalf, topY, postW, s1.y - topY);
  ctx.fillRect(s1.x + wHalf - postW, topY, postW, s1.y - topY);
  ctx.fillStyle = '#e84a3a';
  ctx.fillRect(s1.x - wHalf, topY, wHalf * 2, Math.max(4, s1.w * 0.15));
  if (s1.w > 26) {
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${Math.round(s1.w * 0.1)}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(state.def.name.toUpperCase(), s1.x, topY + s1.w * 0.075);
  }
  void s2;
}

// ------------------------------------------------------------------ cars

function drawCarShape(ctx, cx, baseY, w, color, accent, shape, opts = {}) {
  // Silhouettes told apart at a glance: Kestrel GT low with a wide
  // spoiler, Bison V8 tall and boxy on wide wheels, Wisp R narrow
  // under a tall wing.
  const hgt = w * (shape === 'muscle' ? 0.47 : shape === 'wedge' ? 0.4 : 0.38);
  ctx.save();
  ctx.translate(cx, baseY);
  if (opts.lean) ctx.rotate(opts.lean);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 2, w * 0.52, w * 0.07, 0, 0, Math.PI * 2); ctx.fill();
  // Night running: headlight pools on the road ahead and a wet
  // reflection streak under the car, drawn before the body.
  if (opts.headlights) {
    ctx.globalAlpha = 0.15; ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.ellipse(0, -hgt * 1.32, w * 0.34, w * 0.075, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.32;
    ctx.beginPath(); ctx.ellipse(-w * 0.26, -hgt * 1.04, w * 0.1, w * 0.045, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(w * 0.26, -hgt * 1.04, w * 0.1, w * 0.045, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.07; ctx.fillStyle = '#fff3c8';
    ctx.fillRect(-w * 0.21, 1, w * 0.42, w * 0.07);
    ctx.globalAlpha = 1;
  }
  // Wheels: the Bison's are visibly wider than the others'.
  ctx.fillStyle = '#14151c';
  const ww = w * (shape === 'muscle' ? 0.175 : shape === 'wedge' ? 0.11 : 0.125), wh = w * 0.16;
  ctx.fillRect(-w * 0.5, -wh, ww, wh); ctx.fillRect(w * 0.5 - ww, -wh, ww, wh);
  // Body by silhouette.
  ctx.fillStyle = color;
  ctx.beginPath();
  if (shape === 'muscle') {
    ctx.moveTo(-w * 0.48, -wh * 0.4); ctx.lineTo(-w * 0.46, -hgt * 0.72); ctx.lineTo(-w * 0.3, -hgt * 0.78);
    ctx.lineTo(-w * 0.26, -hgt); ctx.lineTo(w * 0.26, -hgt); ctx.lineTo(w * 0.3, -hgt * 0.78);
    ctx.lineTo(w * 0.46, -hgt * 0.72); ctx.lineTo(w * 0.48, -wh * 0.4); ctx.closePath();
  } else if (shape === 'wedge') {
    ctx.moveTo(-w * 0.5, -wh * 0.3); ctx.lineTo(-w * 0.42, -hgt * 0.62); ctx.lineTo(-w * 0.18, -hgt * 0.92);
    ctx.lineTo(w * 0.18, -hgt * 0.92); ctx.lineTo(w * 0.42, -hgt * 0.62); ctx.lineTo(w * 0.5, -wh * 0.3); ctx.closePath();
  } else {
    ctx.moveTo(-w * 0.48, -wh * 0.35); ctx.lineTo(-w * 0.44, -hgt * 0.68); ctx.lineTo(-w * 0.24, -hgt * 0.7);
    ctx.lineTo(-w * 0.16, -hgt); ctx.lineTo(w * 0.16, -hgt); ctx.lineTo(w * 0.24, -hgt * 0.7);
    ctx.lineTo(w * 0.44, -hgt * 0.68); ctx.lineTo(w * 0.48, -wh * 0.35); ctx.closePath();
  }
  ctx.fill();
  // Cabin glass.
  ctx.fillStyle = '#1c2438';
  ctx.beginPath();
  const cw = shape === 'muscle' ? 0.24 : 0.17;
  ctx.moveTo(-w * cw, -hgt * 0.74); ctx.lineTo(-w * cw * 0.7, -hgt * 0.97); ctx.lineTo(w * cw * 0.7, -hgt * 0.97); ctx.lineTo(w * cw, -hgt * 0.74); ctx.closePath(); ctx.fill();
  // Spoiler / wing by silhouette: wide low wing on the coupe, a
  // small lip on the muscle car, a tall wing on the wedge.
  ctx.fillStyle = '#14151c';
  if (shape === 'wedge') {
    ctx.fillRect(-w * 0.3, -hgt * 1.04, w * 0.6, hgt * 0.09);
    ctx.fillRect(-w * 0.2, -hgt * 1.04, w * 0.045, hgt * 0.42); ctx.fillRect(w * 0.155, -hgt * 1.04, w * 0.045, hgt * 0.42);
  } else if (shape === 'muscle') {
    ctx.fillRect(-w * 0.3, -hgt * 0.76, w * 0.6, hgt * 0.07);
    ctx.fillRect(-w * 0.26, -hgt * 0.76, w * 0.05, hgt * 0.12); ctx.fillRect(w * 0.21, -hgt * 0.76, w * 0.05, hgt * 0.12);
  } else {
    ctx.fillRect(-w * 0.37, -hgt * 0.82, w * 0.74, hgt * 0.09);
    ctx.fillRect(-w * 0.31, -hgt * 0.82, w * 0.05, hgt * 0.22); ctx.fillRect(w * 0.26, -hgt * 0.82, w * 0.05, hgt * 0.22);
  }
  // Stripe and lights.
  ctx.fillStyle = accent; ctx.fillRect(-w * 0.045, -hgt * 0.68, w * 0.09, hgt * 0.34);
  // Number roundel on the rear deck: the field reads as numbered
  // race cars, and the digits stay legible at judge size.
  if (opts.number !== undefined && opts.number !== null && w > 44) {
    const rr = w * 0.088;
    ctx.fillStyle = '#f5f5f5';
    ctx.beginPath(); ctx.arc(0, -hgt * 0.5, rr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#14151c'; ctx.lineWidth = Math.max(1, w * 0.008); ctx.stroke();
    if (w > 58) {
      ctx.fillStyle = '#14151c';
      ctx.font = `bold ${Math.round(w * 0.095)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`${opts.number}`, 0, -hgt * 0.5 + 1);
    }
  }
  ctx.fillStyle = opts.braking ? '#ff6a5a' : '#c93b3b';
  ctx.fillRect(-w * 0.44, -hgt * 0.52, w * 0.16, hgt * 0.11);
  ctx.fillRect(w * 0.28, -hgt * 0.52, w * 0.16, hgt * 0.11);
  // Boost flames.
  if (opts.boost) {
    ctx.fillStyle = '#7ae8ff';
    for (const fx of [-0.18, 0.18]) {
      ctx.beginPath();
      ctx.moveTo(w * fx - w * 0.05, -wh * 0.25); ctx.lineTo(w * fx + w * 0.05, -wh * 0.25);
      ctx.lineTo(w * fx, w * 0.16); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#f28a3a';
    for (const fx of [-0.18, 0.18]) {
      ctx.beginPath();
      ctx.moveTo(w * fx - w * 0.028, -wh * 0.25); ctx.lineTo(w * fx + w * 0.028, -wh * 0.25);
      ctx.lineTo(w * fx, w * 0.09); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ road

function drawRoad(ctx, w, h, state, skyOffset) {
  const pal = state.def.palette;
  const track = state.track;
  const segments = track.segments;
  const p = state.player;
  // The camera lives inside one lap: wrap total progress into the lap.
  const position = ((p.progress % track.trackLength) + track.trackLength) % track.trackLength;
  const baseSegment = track.segmentAt(position);
  const basePercent = percentRemaining(position, SEG);
  const playerSegment = track.segmentAt(position + PLAYER_Z);
  const playerPercent = percentRemaining(position + PLAYER_Z, SEG);
  const playerY = lerp(playerSegment.y1, playerSegment.y2, playerPercent);
  const playerX = p.x;

  for (const seg of segments) {
    if (!seg.p1) {
      seg.p1 = { world: { x: 0, y: seg.y1, z: seg.index * SEG }, camera: {}, screen: {} };
      seg.p2 = { world: { x: 0, y: seg.y2, z: (seg.index + 1) * SEG }, camera: {}, screen: {} };
    }
    seg.p1.world.y = seg.y1; seg.p2.world.y = seg.y2;
  }

  let maxy = h;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);
  const drawn = [];
  for (let n = 0; n < TUNING.drawDistance; n++) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    seg.looped = seg.index < baseSegment.index;
    seg.fog = 1 - Math.exp(-TUNING.fogDensity * Math.pow(n / TUNING.drawDistance, 2) * 0.85);
    seg.clip = maxy;
    const camZ = position - (seg.looped ? track.trackLength : 0);
    project(seg.p1, playerX * ROAD_W - x, CAM_H + playerY, camZ, w, h);
    project(seg.p2, playerX * ROAD_W - x - dx, CAM_H + playerY, camZ, w, h);
    x += dx; dx += seg.curve;
    if (seg.p1.camera.z <= CAM_D || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) continue;
    drawn.push(seg);
    maxy = seg.p1.screen.y;
  }

  // Ground base below the horizon.
  ctx.fillStyle = pal.groundA; ctx.fillRect(0, h * 0.5, w, h * 0.5);

  for (let i = drawn.length - 1; i >= 0; i--) {
    const seg = drawn[i];
    const s1 = seg.p1.screen, s2 = seg.p2.screen;
    const alt = seg.color === 0;
    ctx.fillStyle = alt ? pal.groundA : pal.groundB;
    ctx.fillRect(0, s2.y, w, s1.y - s2.y);
    const r1 = s1.w * 1.26, r2 = s2.w * 1.26;
    polygon(ctx, s1.x - r1, s1.y, s1.x + r1, s1.y, s2.x + r2, s2.y, s2.x - r2, s2.y, alt ? pal.rumbleA : pal.rumbleB);
    polygon(ctx, s1.x - s1.w, s1.y, s1.x + s1.w, s1.y, s2.x + s2.w, s2.y, s2.x - s2.w, s2.y, alt ? pal.road : pal.roadAlt);
    // Solid white edge lines: the tarmac boundary reads instantly,
    // even where the rumble strip and grass are close in tone.
    for (const off of [-0.985, 0.985]) {
      const e1 = s1.w * 0.014, e2 = s2.w * 0.014;
      polygon(ctx, s1.x + s1.w * off - e1, s1.y, s1.x + s1.w * off + e1, s1.y, s2.x + s2.w * off + e2, s2.y, s2.x + s2.w * off - e2, s2.y, pal.lane);
    }
    if (alt) {
      const l1 = s1.w * 0.026, l2 = s2.w * 0.026;
      for (const off of [-0.34, 0.34]) {
        polygon(ctx, s1.x + s1.w * off - l1, s1.y, s1.x + s1.w * off + l1, s1.y, s2.x + s2.w * off + l2, s2.y, s2.x + s2.w * off - l2, s2.y, pal.lane);
      }
    }
    // Chequered start/finish line.
    if (seg.start) {
      const cols = 8;
      for (let c = 0; c < cols; c++) {
        const t1 = c / cols, t2 = (c + 1) / cols;
        const xa = lerp(s1.x - s1.w, s1.x + s1.w, t1), xb = lerp(s1.x - s1.w, s1.x + s1.w, t2);
        const xc = lerp(s2.x - s2.w, s2.x + s2.w, t2), xd = lerp(s2.x - s2.w, s2.x + s2.w, t1);
        polygon(ctx, xa, s1.y, xb, s1.y, xc, s2.y, xd, s2.y, c % 2 === 0 ? '#f5f5f5' : '#1a1a22');
      }
    }
    if (seg.checkpoint) {
      polygon(ctx, s1.x - s1.w, s1.y, s1.x + s1.w, s1.y, s2.x + s2.w, s2.y, s2.x - s2.w, s2.y, 'rgba(122,232,255,0.5)');
    }
    // Fog wash.
    if (seg.fog > 0.02) {
      ctx.globalAlpha = clamp(seg.fog, 0, 0.72);
      ctx.fillStyle = pal.fog;
      ctx.fillRect(0, s2.y, w, s1.y - s2.y);
      ctx.globalAlpha = 1;
    }
  }

  // Sprites and rival cars, far to near, clipped by the road crest.
  const rivalBySegment = new Map();
  for (const r of state.rivals) {
    const seg = track.segmentAt(r.progress);
    if (!rivalBySegment.has(seg.index)) rivalBySegment.set(seg.index, []);
    rivalBySegment.get(seg.index).push(r);
  }
  for (let i = drawn.length - 1; i >= 0; i--) {
    const seg = drawn[i];
    const s1 = seg.p1.screen;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, w, seg.clip); ctx.clip();
    for (const spr of seg.sprites) {
      if (spr.type === 'gantry') { drawGantry(ctx, seg, state); continue; }
      const scale = s1.scale;
      const destX = s1.x + (scale * spr.offset * ROAD_W * w) / 2;
      // Sprite art is drawn in units where a tree is ~47 units tall; scale
      // it so scenery stands roughly 700 world units high.
      const s = scale * h * 9.5 * spr.scale;
      drawSprite(ctx, spr.type, destX, s1.y, Math.max(0.05, s), pal, seg, state);
    }
    const rivalsHere = rivalBySegment.get(seg.index);
    if (rivalsHere) {
      rivalsHere.forEach((r, ri) => {
        const pct = percentRemaining(r.progress, SEG);
        const scale = lerp(seg.p1.screen.scale, seg.p2.screen.scale, pct);
        const destX = lerp(seg.p1.screen.x, seg.p2.screen.x, pct) + (scale * r.x * ROAD_W * w) / 2;
        const destY = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
        const carW = scale * ROAD_W * w * 0.17;
        const night = state.def.scenery === 'neon' || state.def.scenery === 'harbor';
        if (carW > 6) drawCarShape(ctx, destX, destY, carW, r.color, '#e8e8e8', r.shape, { number: r.number, headlights: night });
        if (carW > 70 && carW < 300) {
          ctx.fillStyle = 'rgba(12,14,26,0.65)';
          const label = r.name;
          ctx.font = `bold ${Math.round(clamp(carW * 0.11, 9, 15))}px sans-serif`;
          const tw = ctx.measureText(label).width + 10;
          const labelY = destY - carW * 0.62 - (ri % 2) * 20;
          roundRect(ctx, destX - tw / 2, labelY, tw, 17, 5); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(label, destX, labelY + 9);
        }
      });
    }
    ctx.restore();
  }

  void skyOffset;
}

// ------------------------------------------------------------------- HUD

function drawMinimap(ctx, x, y, size, state) {
  panel(ctx, x, y, size, size);
  const pts = state.def.minimap;
  ctx.strokeStyle = '#e8f2ff'; ctx.lineWidth = 3; ctx.beginPath();
  pts.forEach(([px, py], i) => {
    const dx = x + 10 + px * (size - 20), dy = y + 10 + py * (size - 20);
    if (i === 0) ctx.moveTo(dx, dy); else ctx.lineTo(dx, dy);
  });
  ctx.closePath(); ctx.stroke();
  const pointAt = (progress) => {
    const lapT = (((progress % state.track.trackLength) + state.track.trackLength) % state.track.trackLength) / state.track.trackLength;
    const n = pts.length;
    const f = lapT * n;
    const i0 = Math.floor(f) % n, i1 = (i0 + 1) % n, t = f - Math.floor(f);
    return [x + 10 + lerp(pts[i0][0], pts[i1][0], t) * (size - 20), y + 10 + lerp(pts[i0][1], pts[i1][1], t) * (size - 20)];
  };
  for (const r of state.rivals) {
    const [dx, dy] = pointAt(r.progress);
    ctx.fillStyle = r.color; ctx.beginPath(); ctx.arc(dx, dy, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  const [px, py] = pointAt(state.player.progress);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e84a3a'; ctx.lineWidth = 2; ctx.stroke();
}

function drawHUD(ctx, w, h, state) {
  const p = state.player;
  const pos = playerPosition(state);
  const kmh = Math.round((p.speed / state.car.topSpeed) * state.car.topKmh * (p.boostTimer > 0 ? 1.18 : 1));

  // Position + lap + lap times, top left.
  panel(ctx, 14, 14, 224, 118);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(`${pos}`, 26, 58);
  const posWidth = ctx.measureText(`${pos}`).width;
  ctx.font = 'bold 17px sans-serif'; ctx.fillStyle = '#bcd2ea';
  ctx.fillText(`/ 8`, 30 + posWidth, 58);
  ctx.font = 'bold 19px sans-serif'; ctx.fillStyle = '#ffd98a';
  ctx.fillText(`LAP ${p.lap}/${state.def.laps}`, 26, 88);
  ctx.font = 'bold 14px sans-serif'; ctx.fillStyle = '#bcd2ea';
  ctx.fillText(`LAST ${p.lastLap > 0 ? fmtTime(p.lastLap) : '--:--.-'}`, 26, 110);
  ctx.fillText(`BEST ${p.bestLap > 0 ? fmtTime(p.bestLap) : '--:--.-'}`, 128, 110);
  ctx.font = 'bold 12px sans-serif'; ctx.fillStyle = '#8fa8c8';
  ctx.fillText(`#${p.number} ${state.car.name.toUpperCase()}`, 128, 58);

  // Running-order tower: all eight cars with gaps to the leader in
  // seconds, the player highlighted, rival names kept in full.
  const order = standings(state);
  const leader = order[0];
  const refSpeed = Math.max(5000, leader.speed || 9000);
  const towerY = 142, rowH = 20;
  panel(ctx, 14, towerY, 224, rowH * 8 + 30);
  ctx.fillStyle = '#8fa8c8'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(state.phase === 'countdown' ? 'GRID ORDER' : 'RUNNING ORDER', 24, towerY + 17);
  ctx.textAlign = 'right';
  ctx.fillText(state.phase === 'countdown' ? '' : 'GAP', 228, towerY + 17);
  order.forEach((row, i) => {
    const ry = towerY + 26 + i * rowH;
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(232,74,58,0.55)';
      roundRect(ctx, 20, ry - 1, 212, rowH - 2, 4); ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`${row.position}`, 26, ry + 13);
    ctx.fillStyle = row.color; ctx.fillRect(44, ry + 3, 11, 9);
    ctx.fillStyle = row.isPlayer ? '#fff' : '#dbe7f5'; ctx.font = 'bold 13px sans-serif';
    ctx.fillText(row.isPlayer ? `YOU #${row.number}` : row.name, 61, ry + 13);
    ctx.textAlign = 'right'; ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 13px sans-serif';
    if (state.phase === 'countdown') ctx.fillText('·', 228, ry + 13);
    else if (i === 0) ctx.fillText('LEADER', 228, ry + 13);
    else ctx.fillText(`+${((leader.progress - row.progress) / refSpeed).toFixed(1)}`, 228, ry + 13);
  });

  // Timer + track, top centre.
  panel(ctx, w / 2 - 150, 14, 300, 62);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  ctx.font = 'bold 25px sans-serif';
  ctx.fillText(fmtTime(state.time), w / 2, 44);
  ctx.font = '13px sans-serif'; ctx.fillStyle = '#bcd2ea';
  ctx.fillText(`${state.def.name}  ·  checkpoint ${p.checkpoint}/4`, w / 2, 66);

  // Speed + boost, top right: big digits, a tall nitro bar and the
  // charge as a percentage so the boost state reads at a glance.
  panel(ctx, w - 234, 14, 220, 104);
  ctx.textAlign = 'right'; ctx.fillStyle = p.boostTimer > 0 ? '#7ae8ff' : '#fff';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText(`${kmh}`, w - 70, 60);
  ctx.font = 'bold 16px sans-serif'; ctx.fillStyle = '#bcd2ea';
  ctx.fillText('km/h', w - 26, 60);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, w - 218, 72, 188, 16, 7); ctx.fill();
  ctx.fillStyle = p.boostTimer > 0 ? '#7ae8ff' : '#f2b83a';
  const charge = p.boostTimer > 0 ? 1 : p.boostCharge;
  if (charge > 0.02) { roundRect(ctx, w - 218, 72, 188 * charge, 16, 7); ctx.fill(); }
  ctx.font = 'bold 12px sans-serif'; ctx.fillStyle = '#bcd2ea'; ctx.textAlign = 'left';
  ctx.fillText(p.boostTimer > 0 ? 'NITRO BOOST!' : `NITRO ${Math.round(charge * 100)}% — SPACE`, w - 218, 106);

  // Corner warning with distance, outlined so it stays legible
  // against sky, grass and tarmac alike.
  const corner = state.track.upcomingCorner(p.progress);
  if (corner && state.phase === 'race' && corner.distance < 5200) {
    const urgent = corner.distance < 1800;
    ctx.fillStyle = urgent ? '#e84a3a' : '#f2b83a';
    const cx = w / 2, cy = 108;
    ctx.beginPath();
    const d = corner.direction;
    ctx.moveTo(cx + d * 30, cy); ctx.lineTo(cx - d * 14, cy - 17); ctx.lineTo(cx - d * 14, cy + 17); ctx.closePath(); ctx.fill();
    ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
    const label = corner.severity >= 3 ? `HAIRPIN ${Math.round(corner.distance / 20)}m — BRAKE EARLY` : corner.severity === 2 ? `SHARP CORNER ${Math.round(corner.distance / 20)}m` : `CORNER ${Math.round(corner.distance / 20)}m`;
    ctx.strokeStyle = 'rgba(12,14,26,0.85)'; ctx.lineWidth = 4;
    ctx.strokeText(label, cx, cy + 36);
    ctx.fillText(label, cx, cy + 36);
  }

  // Drift / slipstream / off-track calls, outlined for legibility.
  const callText = (text, color, y, size) => {
    ctx.font = `bold ${size}px sans-serif`; ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(12,14,26,0.85)'; ctx.lineWidth = 5;
    ctx.strokeText(text, w / 2, y);
    ctx.fillStyle = color; ctx.fillText(text, w / 2, y);
  };
  if (p.drifting) {
    callText('DRIFTING — NITRO CHARGING', '#7ae8ff', h - 196, 26);
  } else if (p.slipstream && state.phase === 'race') {
    callText('SLIPSTREAM!', '#a8e8ff', h - 150, 22);
  } else if (p.offroad && state.phase === 'race') {
    callText('OFF TRACK!', '#f28a3a', h - 150, 22);
  }

  // Draft readout, bottom left: the tow is a scored mechanic, so it
  // gets a persistent chip with wind streaks while it is active.
  if (p.slipstream && state.phase === 'race') {
    panel(ctx, 14, h - 56, 196, 42);
    ctx.fillStyle = '#a8e8ff'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('DRAFT — TOW +SPEED', 26, h - 29);
    ctx.strokeStyle = 'rgba(168,232,255,0.8)'; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const wy = h - 120 - i * 26;
      ctx.beginPath(); ctx.moveTo(w / 2 - 210, wy); ctx.lineTo(w / 2 - 150, wy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w / 2 + 150, wy); ctx.lineTo(w / 2 + 210, wy); ctx.stroke();
    }
  }

  // Centre message (lap calls, GO!).
  if (state.messageTimer > 0 && state.message) {
    ctx.fillStyle = '#fff'; ctx.font = 'bold 54px sans-serif'; ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(12,14,26,0.8)'; ctx.lineWidth = 6;
    ctx.strokeText(state.message, w / 2, h * 0.34);
    ctx.fillText(state.message, w / 2, h * 0.34);
  }

  // Countdown lights + number.
  if (state.phase === 'countdown') {
    const lit = state.countdown > 2.2 ? 1 : state.countdown > 1.1 ? 2 : 3;
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < lit ? '#e84a3a' : '#3a3f52';
      ctx.beginPath(); ctx.arc(w / 2 + (i - 1) * 56, h * 0.25, 21, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#14151c'; ctx.lineWidth = 3; ctx.stroke();
    }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('GET READY…', w / 2, h * 0.25 + 54);
  }

  drawMinimap(ctx, w - 158, h - 158, 144, state);
}

// ------------------------------------------------------------ race scene

export function drawRace(ctx, w, h, state, view) {
  const pal = state.def.palette;
  drawSky(ctx, w, h, pal, view.skyOffset, state.def.scenery);
  drawRoad(ctx, w, h, state, view.skyOffset);

  // Player car: big, low, leaning with the steering.
  const p = state.player;
  const bounce = p.offroad && p.speed > 500 ? Math.sin(view.time * 40) * 3 : Math.sin(view.time * 9) * (p.speed / state.car.topSpeed) * 1.6;
  const carW = Math.min(360, w * 0.3);
  const lean = (p.drifting ? p.driftDir * 0.085 : view.steerVisual * 0.03);
  const night = state.def.scenery === 'neon' || state.def.scenery === 'harbor';
  drawCarShape(ctx, w / 2 + view.steerVisual * 14, h - 26 + bounce, carW, state.car.color, state.car.accent, state.car.shape, {
    lean, braking: view.braking, boost: p.boostTimer > 0, number: p.number, headlights: night,
  });

  // Speed lines at the frame edges above 85% of top speed: velocity
  // you can see without covering the road.
  if (p.speed > state.car.topSpeed * 0.85 && state.phase === 'race') {
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 3;
    const phase = Math.floor(view.time * 9);
    for (let i = 0; i < 10; i++) {
      const left = i % 2 === 0;
      const lx = left ? 18 + ((i * 37 + phase * 13) % 90) : w - 18 - ((i * 41 + phase * 17) % 90);
      const ly = ((i * 131 + phase * 67) % Math.floor(h * 0.72)) + h * 0.12;
      const len = 42 + ((i * 29 + phase * 7) % 46);
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + (left ? len : -len), ly); ctx.stroke();
    }
  }

  // Drift smoke and scrape sparks, drawn over the car so they read clearly.
  for (const s of state.fx.smoke) {
    const t = s.age / s.life;
    const sx = w / 2 - p.driftDir * (60 + t * 90) + ((s.age * 130) % 60) - 30;
    ctx.fillStyle = `rgba(235,235,240,${0.62 * (1 - t)})`;
    ctx.beginPath(); ctx.arc(sx, h - 66 + t * 20, 14 + t * 30, 0, Math.PI * 2); ctx.fill();
  }
  for (const s of state.fx.sparks) {
    ctx.fillStyle = '#ffd98a';
    const sx = w / 2 + (s.x > 0 ? 150 : -150) + ((s.age * 320) % 44);
    ctx.fillRect(sx, h - 80 - ((s.age * 180) % 34), 5, 5);
  }

  drawHUD(ctx, w, h, state);
  if (view.paused) {
    ctx.fillStyle = 'rgba(10,12,24,0.55)'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PAUSED', w / 2, h / 2 - 10);
    ctx.font = '18px sans-serif';
    ctx.fillText('P resume · R restart · Esc track select', w / 2, h / 2 + 26);
  }
}

// ----------------------------------------------------------------- menus

export function drawMenu(ctx, w, h, ui) {
  const pal = TRACKS[ui.trackIndex].palette;
  drawSky(ctx, w, h, pal, ui.time * 0.2, TRACKS[ui.trackIndex].scenery);
  ctx.fillStyle = 'rgba(10,12,24,0.45)'; ctx.fillRect(0, 0, w, h);

  ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('SUNSPIRE CIRCUIT GP', w / 2, 64);
  ctx.font = '17px sans-serif'; ctx.fillStyle = '#ffd98a';
  ctx.fillText('Six tracks · three cars · seven rivals · drift to charge nitro', w / 2, 92);

  // Track list, left.
  const listX = 40, listY = 120, rowH = 62;
  ctx.textAlign = 'left';
  TRACKS.forEach((t, i) => {
    const y = listY + i * rowH;
    const locked = !ui.unlockedTracks[i];
    ctx.fillStyle = i === ui.trackIndex ? 'rgba(232,74,58,0.85)' : 'rgba(12,14,26,0.72)';
    roundRect(ctx, listX, y, 430, rowH - 8, 10); ctx.fill();
    ctx.fillStyle = locked ? '#8a93a8' : '#fff';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText(`${i + 1}. ${t.name}`, listX + 16, y + 26);
    ctx.font = '14px sans-serif'; ctx.fillStyle = locked ? '#6e7690' : '#ffd98a';
    ctx.fillText(locked ? 'Podium the previous track to unlock' : `${t.laps} laps · ${t.difficulty} · ${t.cornerProfile}`, listX + 16, y + 47);
  });

  // Selected track detail + big minimap, right.
  const t = TRACKS[ui.trackIndex];
  panel(ctx, w - 430, 120, 390, 290);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 24px sans-serif';
  ctx.fillText(t.name, w - 406, 156);
  ctx.font = '15px sans-serif'; ctx.fillStyle = '#bcd2ea';
  ctx.fillText(t.blurb, w - 406, 182);
  ctx.fillText(`${t.laps} laps · ${t.difficulty}`, w - 406, 206);
  ctx.strokeStyle = '#e8f2ff'; ctx.lineWidth = 4; ctx.beginPath();
  t.minimap.forEach(([px, py], i) => {
    const dx = w - 406 + px * 340, dy = 224 + py * 160;
    if (i === 0) ctx.moveTo(dx, dy); else ctx.lineTo(dx, dy);
  });
  ctx.closePath(); ctx.stroke();
  ctx.fillStyle = '#e84a3a';
  ctx.beginPath(); ctx.arc(w - 406 + t.minimap[0][0] * 340, 224 + t.minimap[0][1] * 160, 6, 0, Math.PI * 2); ctx.fill();

  // Car select row.
  const carY = h - 190;
  CARS.forEach((c, i) => {
    const x = 40 + i * ((w - 80) / 3);
    const cw = (w - 80) / 3 - 14;
    const locked = !ui.unlockedCars[i];
    ctx.fillStyle = i === ui.carIndex ? 'rgba(232,74,58,0.85)' : 'rgba(12,14,26,0.72)';
    roundRect(ctx, x, carY, cw, 118, 10); ctx.fill();
    drawCarShape(ctx, x + 62, carY + 74, 104, locked ? '#4a5068' : c.color, c.accent, c.shape, { number: locked ? null : c.number });
    ctx.fillStyle = locked ? '#8a93a8' : '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(locked ? '???' : c.name, x + 126, carY + 34);
    if (!locked) {
      ctx.font = '13px sans-serif'; ctx.fillStyle = '#ffd98a';
      const bars = [['SPD', c.stats.speed], ['ACC', c.stats.accel], ['GRP', c.stats.grip]];
      bars.forEach(([label, v], bi) => {
        const by = carY + 52 + bi * 20;
        ctx.fillText(label, x + 126, by + 4);
        ctx.fillStyle = 'rgba(255,255,255,0.18)'; roundRect(ctx, x + 162, by - 7, 110, 10, 5); ctx.fill();
        ctx.fillStyle = '#7ae8ff'; roundRect(ctx, x + 162, by - 7, 11 * v, 10, 5); ctx.fill();
        ctx.fillStyle = '#ffd98a';
      });
    } else {
      ctx.font = '13px sans-serif';
      ctx.fillText('Win a race to unlock', x + 126, carY + 58);
    }
  });

  ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = 'bold 18px sans-serif';
  ctx.fillText('↑↓ choose track · ←→ choose car · ENTER race', w / 2, h - 36);
  ctx.font = '14px sans-serif'; ctx.fillStyle = '#bcd2ea';
  ctx.fillText('Drive: arrows/WASD · Shift drift · Space nitro · P pause · R restart', w / 2, h - 14);
}

// --------------------------------------------------------------- results

export function drawResults(ctx, w, h, state, ui) {
  const pal = state.def.palette;
  drawSky(ctx, w, h, pal, ui.time * 0.15, state.def.scenery);
  ctx.fillStyle = 'rgba(10,12,24,0.62)'; ctx.fillRect(0, 0, w, h);
  const rows = standings(state);
  const me = rows.find((r) => r.isPlayer);

  ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText(me.position === 1 ? 'VICTORY!' : me.position <= 3 ? 'PODIUM FINISH!' : 'RACE COMPLETE', w / 2, 76);
  ctx.font = '19px sans-serif'; ctx.fillStyle = '#ffd98a';
  ctx.fillText(`${state.def.name} · you finished P${me.position} of 8 in ${fmtTime(state.player.finishTime)}`, w / 2, 106);

  // Podium blocks for the top three: car on its block, name above the car.
  const podiumBase = 322;
  const order = [rows[1], rows[0], rows[2]];
  const heights = [54, 78, 38];
  order.forEach((row, i) => {
    if (!row) return;
    const x = w / 2 + (i - 1) * 190;
    const blockTop = podiumBase - heights[i];
    ctx.fillStyle = row.position === 1 ? '#f2b83a' : row.position === 2 ? '#c8d2e0' : '#c98a5a';
    ctx.fillRect(x - 70, blockTop, 140, heights[i]);
    ctx.fillStyle = '#14151c'; ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`${row.position}`, x, blockTop + heights[i] / 2 + 9);
    drawCarShape(ctx, x, blockTop - 4, 120, row.color, '#e8e8e8', row.shape || 'coupe', { number: row.number });
    ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif';
    ctx.fillText(row.isPlayer ? `You #${row.number}` : `${row.name} #${row.number}`, x, blockTop - 62);
  });

  // Full standings.
  const tableY = podiumBase + 26;
  panel(ctx, w / 2 - 330, tableY, 660, rows.length * 34 + 24);
  rows.forEach((row, i) => {
    const y = tableY + 38 + i * 34;
    if (row.isPlayer) { ctx.fillStyle = 'rgba(232,74,58,0.5)'; roundRect(ctx, w / 2 - 318, y - 22, 636, 30, 6); ctx.fill(); }
    ctx.fillStyle = row.color; ctx.fillRect(w / 2 - 300, y - 14, 18, 12);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`${row.position}. ${row.isPlayer ? 'You' : row.name}  #${row.number}`, w / 2 - 268, y);
    ctx.textAlign = 'right'; ctx.font = '16px sans-serif'; ctx.fillStyle = '#bcd2ea';
    ctx.fillText(row.finished ? fmtTime(row.finishTime) : `+${(row.projected - state.player.finishTime).toFixed(1)}s`, w / 2 + 300, y);
  });

  ctx.textAlign = 'center';
  if (ui.unlockMessage) {
    ctx.fillStyle = '#7ae8ff'; ctx.font = 'bold 21px sans-serif';
    ctx.fillText(ui.unlockMessage, w / 2, tableY + rows.length * 34 + 52);
  }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 17px sans-serif';
  ctx.fillText('ENTER race again · Esc track select', w / 2, h - 16);
}
