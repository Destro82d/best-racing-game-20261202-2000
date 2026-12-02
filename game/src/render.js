// Renderer: pseudo-3D road projection, scenery and car sprites, HUD, minimap,
// menus and results. Reads race state from race.js; draws only, never simulates.

import { SEGMENT_LENGTH, ROAD_WIDTH, CAMERA_HEIGHT, CAMERA_DEPTH, DRAW_DISTANCE, FOG_DENSITY, MAX_SPEED, PLAYER_Z } from './config.js';
import { findSegment } from './track.js';
import { computeStandings, formatTime } from './race.js';
import { buttonRects } from './input.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function overlap(x1, w1, x2, w2) { return x1 < x2 + w2 && x1 + w1 > x2; }

function project(p, cameraX, cameraY, cameraZ, width, height) {
  p.camera = { x: p.x - cameraX, y: p.y - cameraY, z: p.z - cameraZ };
  p.screen = { scale: CAMERA_DEPTH / Math.max(1, p.camera.z) };
  p.screen.x = Math.round(width / 2 + p.screen.scale * p.camera.x * width / 2);
  p.screen.y = Math.round(height / 2 - p.screen.scale * p.camera.y * height / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_WIDTH * width / 2);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function drawSky(ctx, width, height, track, skyOffset) {
  const grad = ctx.createLinearGradient(0, 0, 0, height * 0.62);
  grad.addColorStop(0, track.sky[0]);
  grad.addColorStop(1, track.sky[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  // Sun or moon disc.
  const sunX = width * 0.78 - (skyOffset % (width * 0.2));
  const sunY = height * (track.night ? 0.14 : 0.2);
  ctx.fillStyle = track.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, track.night ? 22 : 34, 0, Math.PI * 2); ctx.fill();
  if (track.night) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 40; i++) {
      const sx = (i * 173 + 41) % width;
      const sy = (i * 97 + 13) % Math.floor(height * 0.3);
      ctx.fillRect(sx, sy, 2, 2);
    }
  }
  drawRidge(ctx, width, height, track.far, height * 0.42, 26, skyOffset * 0.4, 7);
  drawRidge(ctx, width, height, track.near, height * 0.5, 40, skyOffset * 0.9, 11);
}

function drawRidge(ctx, width, height, color, baseY, amp, offset, seed) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, height);
  const step = 64;
  for (let x = 0; x <= width + step; x += step) {
    const y = baseY - Math.abs(Math.sin((x + offset) * 0.008 + seed)) * amp - Math.sin((x + offset) * 0.02 + seed * 2) * amp * 0.3;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(width, height);
  ctx.closePath(); ctx.fill();
}

function drawSegment(ctx, width, x1, y1, w1, x2, y2, w2, track, colorKey, fog) {
  const r1 = w1 * 0.14, r2 = w2 * 0.14;
  const l1 = w1 * 0.035, l2 = w2 * 0.035;
  ctx.fillStyle = colorKey === 'light' ? track.groundA : track.groundB;
  ctx.fillRect(0, y2, width, y1 - y2);
  polygon(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, colorKey === 'light' ? track.rumbleA : track.rumbleB);
  polygon(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, colorKey === 'light' ? track.rumbleA : track.rumbleB);
  polygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, colorKey === 'light' ? track.roadA : track.roadB);
  if (colorKey === 'light') {
    polygon(ctx, x1 - l1, y1, x1 + l1, y1, x2 + l2, y2, x2 - l2, y2, track.lane);
    const lx1 = x1 - w1 * 0.5, lx2 = x2 - w2 * 0.5, rx1 = x1 + w1 * 0.5, rx2 = x2 + w2 * 0.5;
    polygon(ctx, lx1 - l1 * 0.6, y1, lx1 + l1 * 0.6, y1, lx2 + l2 * 0.6, y2, lx2 - l2 * 0.6, y2, track.lane);
    polygon(ctx, rx1 - l1 * 0.6, y1, rx1 + l1 * 0.6, y1, rx2 + l2 * 0.6, y2, rx2 - l2 * 0.6, y2, track.lane);
  }
  if (fog > 0) {
    ctx.fillStyle = hexWithAlpha(track.fog, fog);
    ctx.fillRect(0, y2, width, y1 - y2);
  }
}

function hexWithAlpha(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
}

function drawFinishLine(ctx, seg, width) {
  const { x: x1, y: y1, w: w1 } = seg.p1.screen;
  const { x: x2, y: y2, w: w2 } = seg.p2.screen;
  const cols = 8;
  for (let c = 0; c < cols; c++) {
    const t1 = c / cols, t2 = (c + 1) / cols;
    const ax = x1 - w1 + t1 * w1 * 2, bx = x1 - w1 + t2 * w1 * 2;
    const cx = x2 - w2 + t2 * w2 * 2, dx = x2 - w2 + t1 * w2 * 2;
    polygon(ctx, ax, y1, bx, y1, cx, y2, dx, y2, c % 2 === 0 ? '#111111' : '#f5f5f5');
  }
}

function drawGantry(ctx, seg, track) {
  const s = seg.p1.screen;
  if (!s || s.scale <= 0) return;
  const poleH = s.w * 0.9;
  if (poleH < 12) return;
  ctx.fillStyle = '#22262e';
  ctx.fillRect(s.x - s.w * 1.25 - 4, s.y - poleH, Math.max(3, s.w * 0.05), poleH);
  ctx.fillRect(s.x + s.w * 1.25, s.y - poleH, Math.max(3, s.w * 0.05), poleH);
  ctx.fillStyle = '#22262e';
  ctx.fillRect(s.x - s.w * 1.3, s.y - poleH - s.w * 0.16, s.w * 2.6, s.w * 0.16);
  ctx.fillStyle = '#ffd23f';
  ctx.font = `bold ${Math.max(9, Math.floor(s.w * 0.11))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(track.name.toUpperCase(), s.x, s.y - poleH - s.w * 0.045);
  // Checkered banner strip under the gantry beam.
  const bw = s.w * 0.16;
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#111111' : '#f5f5f5';
    ctx.fillRect(s.x - s.w * 0.96 + i * bw, s.y - poleH, bw, s.w * 0.07);
  }
}

function drawSprite(ctx, kind, x, y, heightPx, width, dir, sharp) {
  const s = heightPx;
  if (s < 3) return;
  if (kind === 'palm') {
    ctx.strokeStyle = '#8a6b46'; ctx.lineWidth = Math.max(2, s * 0.12);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + s * 0.2, y - s * 0.7, x + s * 0.45, y - s * 1.15); ctx.stroke();
    ctx.strokeStyle = '#2e9e5b'; ctx.lineWidth = Math.max(2, s * 0.1);
    for (let i = 0; i < 5; i++) {
      const a = -0.4 - i * 0.45;
      ctx.beginPath(); ctx.moveTo(x + s * 0.45, y - s * 1.15);
      ctx.quadraticCurveTo(x + s * 0.45 + Math.cos(a) * s * 0.5, y - s * 1.3 + Math.sin(a) * s * 0.2, x + s * 0.45 + Math.cos(a) * s * 0.85, y - s * 1.05 + Math.sin(a) * s * 0.45);
      ctx.stroke();
    }
  } else if (kind === 'pine' || kind === 'snowpine') {
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(x - s * 0.06, y - s * 0.3, s * 0.12, s * 0.3);
    ctx.fillStyle = kind === 'pine' ? '#2f7d46' : '#3d7a5c';
    for (let i = 0; i < 3; i++) {
      const w = s * (0.62 - i * 0.14), ty = y - s * (0.25 + i * 0.32);
      ctx.beginPath(); ctx.moveTo(x - w / 2, ty); ctx.lineTo(x + w / 2, ty); ctx.lineTo(x, ty - s * 0.42); ctx.closePath(); ctx.fill();
    }
    if (kind === 'snowpine') {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.moveTo(x - s * 0.12, y - s * 1.08); ctx.lineTo(x + s * 0.12, y - s * 1.08); ctx.lineTo(x, y - s * 1.28); ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'cactus') {
    ctx.fillStyle = '#3f9e57';
    const w = Math.max(3, s * 0.16);
    ctx.fillRect(x - w / 2, y - s * 1.0, w, s * 1.0);
    ctx.fillRect(x - s * 0.32, y - s * 0.72, w * 0.7, s * 0.3);
    ctx.fillRect(x - s * 0.32, y - s * 0.72, s * 0.3, w * 0.7);
    ctx.fillRect(x + s * 0.18, y - s * 0.85, w * 0.7, s * 0.34);
    ctx.fillRect(x + s * 0.02, y - s * 0.85, s * 0.26, w * 0.7);
  } else if (kind === 'lamp') {
    ctx.strokeStyle = '#39415a'; ctx.lineWidth = Math.max(2, s * 0.07);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - s * 1.2); ctx.stroke();
    ctx.fillStyle = '#ffe9a3';
    ctx.beginPath(); ctx.arc(x, y - s * 1.24, Math.max(2.5, s * 0.13), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,233,163,0.18)';
    ctx.beginPath(); ctx.arc(x, y - s * 1.24, s * 0.42, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'rock') {
    ctx.fillStyle = '#7a6a5f';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.4, y); ctx.lineTo(x - s * 0.15, y - s * 0.42); ctx.lineTo(x + s * 0.22, y - s * 0.3); ctx.lineTo(x + s * 0.42, y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#958374';
    ctx.beginPath(); ctx.moveTo(x - s * 0.15, y - s * 0.42); ctx.lineTo(x + s * 0.05, y - s * 0.12); ctx.lineTo(x - s * 0.3, y - s * 0.05); ctx.closePath(); ctx.fill();
  } else if (kind === 'sign') {
    ctx.fillStyle = '#4a4f58';
    ctx.fillRect(x - 1.5, y - s * 0.55, 3, s * 0.55);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(x - s * 0.3, y - s * 0.92, s * 0.6, s * 0.4);
    ctx.fillStyle = '#22262e';
    ctx.font = `bold ${Math.max(7, Math.floor(s * 0.3))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('!', x, y - s * 0.62);
  } else if (kind === 'chevron') {
    ctx.fillStyle = '#4a4f58';
    ctx.fillRect(x - 1.5, y - s * 0.5, 3, s * 0.5);
    ctx.fillStyle = sharp ? '#e8452c' : '#ffd23f';
    const w = s * 0.72, h = s * 0.42;
    ctx.fillRect(x - w / 2, y - s * 0.95, w, h);
    ctx.strokeStyle = '#22262e'; ctx.lineWidth = Math.max(2, s * 0.09);
    ctx.beginPath();
    const d = dir > 0 ? 1 : -1;
    ctx.moveTo(x - d * w * 0.22, y - s * 0.88);
    ctx.lineTo(x + d * w * 0.18, y - s * 0.74);
    ctx.lineTo(x - d * w * 0.22, y - s * 0.6);
    ctx.stroke();
  }
}

export function drawCarShape(ctx, x, y, w, color, accent, shape, steerLean = 0, brakeGlow = false) {
  const h = w * 0.42;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(steerLean);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 2, w * 0.52, h * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  // Wheels.
  ctx.fillStyle = '#15171c';
  const ww = w * 0.14, wh = h * 0.42;
  ctx.fillRect(-w * 0.5, -wh, ww, wh);
  ctx.fillRect(w * 0.5 - ww, -wh, ww, wh);
  // Body.
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-w * 0.48, -h * 0.18);
  ctx.lineTo(-w * 0.44, -h * 0.52);
  ctx.lineTo(-w * 0.26, -h * 0.62);
  ctx.lineTo(w * 0.26, -h * 0.62);
  ctx.lineTo(w * 0.44, -h * 0.52);
  ctx.lineTo(w * 0.48, -h * 0.18);
  ctx.closePath(); ctx.fill();
  // Cabin by silhouette.
  ctx.fillStyle = '#1d2733';
  if (shape === 'low') {
    ctx.beginPath();
    ctx.moveTo(-w * 0.3, -h * 0.6); ctx.lineTo(-w * 0.18, -h * 0.82); ctx.lineTo(w * 0.18, -h * 0.82); ctx.lineTo(w * 0.3, -h * 0.6);
    ctx.closePath(); ctx.fill();
  } else if (shape === 'tall') {
    ctx.fillRect(-w * 0.26, -h * 0.98, w * 0.52, h * 0.4);
  } else {
    ctx.beginPath();
    ctx.moveTo(-w * 0.28, -h * 0.6); ctx.lineTo(-w * 0.16, -h * 0.9); ctx.lineTo(w * 0.16, -h * 0.9); ctx.lineTo(w * 0.28, -h * 0.6);
    ctx.closePath(); ctx.fill();
    // Rear wing.
    ctx.fillStyle = accent;
    ctx.fillRect(-w * 0.46, -h * 1.02, w * 0.92, h * 0.09);
    ctx.fillRect(-w * 0.3, -h * 0.94, w * 0.07, h * 0.16);
    ctx.fillRect(w * 0.23, -h * 0.94, w * 0.07, h * 0.16);
  }
  // Stripe + lights.
  ctx.fillStyle = accent;
  ctx.fillRect(-w * 0.05, -h * 0.62, w * 0.1, h * 0.4);
  ctx.fillStyle = brakeGlow ? '#ff2222' : '#ff5a4d';
  ctx.fillRect(-w * 0.44, -h * 0.42, w * 0.16, h * 0.1);
  ctx.fillRect(w * 0.28, -h * 0.42, w * 0.16, h * 0.1);
  if (brakeGlow) {
    ctx.fillStyle = 'rgba(255,40,40,0.25)';
    ctx.beginPath(); ctx.ellipse(0, -h * 0.37, w * 0.5, h * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawRoad(ctx, width, height, race, skyOffset) {
  const segments = race.built.segments;
  const track = race.track;
  const position = race.player.z;
  const baseSegment = findSegment(segments, position);
  const basePct = (position % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerSegment = findSegment(segments, position + PLAYER_Z);
  const playerPct = ((position + PLAYER_Z) % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerY = playerSegment.p1.y + (playerSegment.p2.y - playerSegment.p1.y) * playerPct;
  const maxy = height;
  let x = 0, dx = -(baseSegment.curve * basePct);
  drawSky(ctx, width, height, track, skyOffset);

  const drawn = [];
  for (let n = 0; n < DRAW_DISTANCE; n++) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    seg.looped = seg.index < baseSegment.index;
    seg.fog = Math.pow(n / DRAW_DISTANCE, 2) * (FOG_DENSITY / 10);
    seg.clip = maxy;
    const camZ = position - (seg.looped ? race.built.length : 0);
    project(seg.p1, race.player.x * ROAD_WIDTH - x, playerY + CAMERA_HEIGHT, camZ, width, height);
    project(seg.p2, race.player.x * ROAD_WIDTH - x - dx, playerY + CAMERA_HEIGHT, camZ, width, height);
    x += dx;
    dx += seg.curve;
    seg.p1.camera.z = seg.p1.z - camZ;
    if (seg.p1.camera.z <= CAMERA_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) {
      drawn.push({ seg, visible: false });
      continue;
    }
    drawSegment(ctx, width, seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w,
      seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w, track, seg.color, seg.fog);
    if (seg.finish) drawFinishLine(ctx, seg, width);
    drawn.push({ seg, visible: true });
  }
  // Sprites and cars back to front.
  for (let n = drawn.length - 1; n >= 0; n--) {
    const { seg, visible } = drawn[n];
    if (!visible) continue;
    if (seg.index === 0) drawGantry(ctx, seg, track);
    for (const spr of seg.sprites) {
      if (seg.p1.screen.w > width * 1.15) continue;
      const scale = seg.p1.screen.scale;
      const sx = seg.p1.screen.x + scale * spr.offset * ROAD_WIDTH * width / 2;
      const kindFactor = (spr.kind === 'sign' || spr.kind === 'chevron') ? 0.34 : 0.6;
      const spriteH = seg.p1.screen.w * kindFactor * spr.scale;
      drawSprite(ctx, spr.kind, sx, seg.p1.screen.y, spriteH, width, spr.dir || 1, spr.sharp);
    }
    for (const r of race.racers) {
      const rSeg = findSegment(segments, r.z);
      if (rSeg.index !== seg.index) continue;
      const scale = seg.p1.screen.scale;
      const sx = seg.p1.screen.x + scale * r.offset * ROAD_WIDTH * width / 2;
      const carW = clamp(scale * ROAD_WIDTH * width * 0.17, 4, width * 0.34);
      if (carW > 5) drawCarShape(ctx, sx, seg.p1.screen.y, carW, r.color, r.accent, r.shape, 0, false);
    }
  }
}

function drawPlayerCar(ctx, width, height, race, keys, frame) {
  const p = race.player;
  const speedPct = p.speed / MAX_SPEED;
  const bounce = Math.sin(frame * 0.9) * speedPct * 2 + (p.offroad ? Math.sin(frame * 2.7) * 3 : 0) + (p.bump > 0 ? Math.sin(frame * 3.4) * 4 : 0);
  const steer = (keys.left ? -0.03 : 0) + (keys.right ? 0.03 : 0) + (p.drifting ? (keys.left ? -0.09 : 0.09) : 0);
  const carW = width * 0.21;
  const cx = width / 2 + p.x * width * 0.012;
  const cy = height - 26 + bounce;
  // Nitro flames.
  if (p.boosting > 0) {
    ctx.fillStyle = 'rgba(80,180,255,0.85)';
    const fl = 26 + Math.sin(frame * 2.2) * 8;
    ctx.beginPath(); ctx.moveTo(cx - carW * 0.3, cy - 6); ctx.lineTo(cx - carW * 0.22, cy + fl); ctx.lineTo(cx - carW * 0.14, cy - 6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + carW * 0.14, cy - 6); ctx.lineTo(cx + carW * 0.22, cy + fl); ctx.lineTo(cx + carW * 0.3, cy - 6); ctx.closePath(); ctx.fill();
    // Speed lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const y = height * (0.2 + i * 0.11);
      const len = 40 + (i * 37) % 60;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(len, y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(width, y); ctx.lineTo(width - len, y); ctx.stroke();
    }
  }
  // Particles behind the car.
  for (const pt of race.particles) {
    const side = pt.drift >= 0 ? 1 : -1;
    const px = cx + side * carW * 0.3 + pt.drift * (1.1 - pt.life) + (pt.x - p.x) * 40;
    const py = cy - 4 - (0.7 - pt.life) * 34;
    if (pt.kind === 'smoke') {
      ctx.fillStyle = `rgba(235,235,235,${clamp(pt.life * 1.5, 0, 0.72)})`;
      ctx.beginPath(); ctx.arc(px, py, pt.size * (1.7 - pt.life), 0, Math.PI * 2); ctx.fill();
    } else if (pt.kind === 'dust') {
      ctx.fillStyle = `rgba(190,150,90,${clamp(pt.life, 0, 0.5)})`;
      ctx.beginPath(); ctx.arc(px, py, pt.size, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255,200,60,${clamp(pt.life * 2.4, 0, 1)})`;
      ctx.fillRect(px, py, pt.size, pt.size * 0.5);
    }
  }
  drawCarShape(ctx, cx, cy, carW, race.car.color, race.car.accent, race.car.id === 1 ? 'low' : race.car.id === 2 ? 'tall' : 'wing', steer, keys.down);
  if (p.drifting) {
    ctx.fillStyle = '#ffd23f';
    ctx.font = `bold ${Math.floor(height * 0.03)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('DRIFT!', cx, cy - carW * 0.52);
  }
}

function panel(ctx, x, y, w, h, alpha = 0.55) {
  ctx.fillStyle = `rgba(10,14,22,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

function drawMinimap(ctx, width, height, race) {
  const pts = race.built.minimap;
  const box = Math.min(150, width * 0.16);
  const x0 = 14, y0 = height - box - 14;
  panel(ctx, x0 - 6, y0 - 6, box + 12, box + 12, 0.5);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  pts.forEach((pt, i) => {
    const px = x0 + box / 2 + pt.x * box * 0.92;
    const py = y0 + box / 2 + pt.y * box * 0.92;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  const dot = (z, color, r) => {
    const segIdx = Math.floor(z / SEGMENT_LENGTH);
    const pt = pts[Math.floor(segIdx / 2) % pts.length];
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x0 + box / 2 + pt.x * box * 0.92, y0 + box / 2 + pt.y * box * 0.92, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const r of race.racers) dot(r.z, r.color, 3);
  dot(race.player.z, '#ffffff', 4.5);
  ctx.fillStyle = '#ffd23f';
  ctx.font = `bold ${Math.floor(height * 0.018)}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(race.track.name.toUpperCase(), x0, y0 - 12);
}

function drawHud(ctx, width, height, race, keys, showTouch) {
  const p = race.player;
  const kmh = Math.round(p.speed / MAX_SPEED * 287);
  // Position + lap, top left.
  panel(ctx, 14, 12, 196, 86);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.floor(height * 0.052)}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(`${race.position}/8`, 28, 58);
  ctx.font = `bold ${Math.floor(height * 0.026)}px system-ui, sans-serif`;
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(`LAP ${Math.min(p.lap, race.track.laps)}/${race.track.laps}`, 28, 88);
  // Timer, top right.
  panel(ctx, width - 210, 12, 196, 86);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.floor(height * 0.034)}px system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText(formatTime(race.time), width - 28, 50);
  ctx.font = `${Math.floor(height * 0.02)}px system-ui, sans-serif`;
  ctx.fillStyle = '#bcd6ff';
  ctx.fillText(`BEST ${formatTime(p.bestLap || 0)}`, width - 28, 76);
  ctx.fillText(`LAST ${formatTime(p.lastLap || 0)}`, width - 28, 94);
  // Speedometer bottom right.
  const sx = width - 196, sy = height - 128;
  panel(ctx, sx, sy, 182, 114);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.floor(height * 0.058)}px system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), width - 66, sy + 62);
  ctx.font = `bold ${Math.floor(height * 0.02)}px system-ui, sans-serif`;
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('km/h', width - 28, sy + 62);
  // Speed bar.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(sx + 14, sy + 74, 154, 10);
  ctx.fillStyle = p.boosting > 0 ? '#54c8ff' : '#ffd23f';
  ctx.fillRect(sx + 14, sy + 74, 154 * clamp(p.speed / (MAX_SPEED * 1.25), 0, 1), 10);
  // Nitro bar.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(sx + 14, sy + 90, 154, 8);
  ctx.fillStyle = '#54c8ff';
  ctx.fillRect(sx + 14, sy + 90, 154 * p.nitro, 8);
  ctx.fillStyle = '#bcd6ff';
  ctx.font = `${Math.floor(height * 0.016)}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('NITRO [SPACE]', sx + 14, sy + 110);
  drawMinimap(ctx, width, height, race);
  // Upcoming corner indicator.
  const ahead = findSegment(race.built.segments, p.z + SEGMENT_LENGTH * 14);
  if (Math.abs(ahead.curve) > 1.7 && race.phase === 'racing') {
    ctx.fillStyle = 'rgba(232,69,44,0.9)';
    ctx.font = `bold ${Math.floor(height * 0.03)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(ahead.curve > 0 ? '▶▶ CORNER — BRAKE EARLY' : '◀◀ CORNER — BRAKE EARLY', width / 2, 44);
  }
  // Center message.
  if (race.messageTime > 0 && race.message) {
    ctx.fillStyle = '#ffd23f';
    ctx.font = `bold ${Math.floor(height * 0.05)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(race.message, width / 2, height * 0.24);
  }
  if (showTouch) drawTouchButtons(ctx, width, height, keys);
}

function drawTouchButtons(ctx, width, height, keys) {
  for (const r of buttonRects(width, height)) {
    ctx.fillStyle = keys[r.id] ? 'rgba(255,210,63,0.55)' : 'rgba(10,14,22,0.4)';
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.floor(r.h * 0.34)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h * 0.62);
  }
}

function drawCountdown(ctx, width, height, race) {
  const n = Math.ceil(race.countdown);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, 0, width, height);
  // Start lights.
  const lights = [3, 2, 1];
  lights.forEach((v, i) => {
    ctx.fillStyle = n <= v ? '#e8452c' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(width / 2 + (i - 1) * 64, height * 0.3, 24, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.floor(height * 0.16)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(n > 0 ? String(n) : 'GO!', width / 2, height * 0.52);
  ctx.font = `bold ${Math.floor(height * 0.032)}px system-ui, sans-serif`;
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(`${race.track.name} — ${race.track.laps} laps`, width / 2, height * 0.6);
}

export function renderRace(ctx, width, height, race, keys, frame, skyOffset, showTouch) {
  drawRoad(ctx, width, height, race, skyOffset);
  drawPlayerCar(ctx, width, height, race, keys, frame);
  drawHud(ctx, width, height, race, keys, showTouch);
  if (race.phase === 'countdown') drawCountdown(ctx, width, height, race);
  if (race.phase === 'finished') drawResults(ctx, width, height, race);
}

export function drawResults(ctx, width, height, race) {
  const standings = computeStandings(race);
  ctx.fillStyle = 'rgba(6,10,18,0.72)';
  ctx.fillRect(0, 0, width, height);
  const pw = Math.min(620, width * 0.72), ph = height * 0.72;
  const x = (width - pw) / 2, y = (height - ph) / 2;
  panel(ctx, x, y, pw, ph, 0.92);
  ctx.fillStyle = '#ffd23f';
  ctx.font = `bold ${Math.floor(height * 0.045)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('🏁 RESULTS', width / 2, y + 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = `${Math.floor(height * 0.024)}px system-ui, sans-serif`;
  ctx.fillText(`${race.track.name} · ${race.track.laps} laps · best lap ${formatTime(race.player.bestLap || 0)}`, width / 2, y + 84);
  standings.forEach((r, i) => {
    const ry = y + 124 + i * (height * 0.052);
    if (r.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.18)';
      ctx.fillRect(x + 18, ry - height * 0.032, pw - 36, height * 0.046);
    }
    ctx.fillStyle = r.color;
    ctx.fillRect(x + 30, ry - height * 0.026, 18, 12);
    ctx.fillStyle = '#ffffff';
    ctx.font = `${r.isPlayer ? 'bold ' : ''}${Math.floor(height * 0.026)}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(`${r.place}. ${r.name}`, x + 60, ry);
    ctx.textAlign = 'right';
    ctx.fillText(r.finished ? formatTime(r.finishTime) : 'racing…', x + pw - 30, ry);
  });
  const place = standings.find((r) => r.isPlayer).place;
  ctx.fillStyle = place <= 3 ? '#7dff8a' : '#ffb36b';
  ctx.font = `bold ${Math.floor(height * 0.028)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  const unlockMsg = place <= 3 ? 'PODIUM! Next track & car unlocked 🏆' : 'Top 3 unlocks the next track & car';
  ctx.fillText(unlockMsg, width / 2, y + ph - 58);
  ctx.fillStyle = '#bcd6ff';
  ctx.font = `${Math.floor(height * 0.02)}px system-ui, sans-serif`;
  ctx.fillText('Enter: race again · Esc: track select', width / 2, y + ph - 28);
}

export function renderMenu(ctx, width, height, ui, tracks, cars) {
  const track = tracks[ui.trackIndex];
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, track.sky[0]);
  grad.addColorStop(1, track.sky[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  drawRidge(ctx, width, height, track.far, height * 0.55, 30, 40, 7);
  drawRidge(ctx, width, height, track.near, height * 0.66, 46, 90, 11);
  ctx.fillStyle = track.groundB;
  ctx.fillRect(0, height * 0.72, width, height * 0.28);
  // Title.
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.floor(height * 0.075)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('APEX COAST GP', width / 2, height * 0.14);
  ctx.fillStyle = '#ffd23f';
  ctx.font = `bold ${Math.floor(height * 0.026)}px system-ui, sans-serif`;
  ctx.fillText('6 tracks · 3 cars · 7 rivals · drift to boost', width / 2, height * 0.185);
  // Track card.
  const cw = Math.min(560, width * 0.6), ch = height * 0.34;
  const cx = (width - cw) / 2, cy = height * 0.24;
  panel(ctx, cx, cy, cw, ch, 0.88);
  ctx.fillStyle = '#ffd23f';
  ctx.font = `bold ${Math.floor(height * 0.04)}px system-ui, sans-serif`;
  ctx.fillText(`TRACK ${track.id}/6 — ${track.name}`, width / 2, cy + 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = `${Math.floor(height * 0.024)}px system-ui, sans-serif`;
  ctx.fillText(track.tagline, width / 2, cy + 82);
  ctx.fillText(`${track.laps} laps · grip ${Math.round(track.grip * 100)}% · ${track.night ? 'night' : 'day'}`, width / 2, cy + 114);
  const locked = track.id > ui.unlockedTrack;
  ctx.fillStyle = locked ? '#ff8c7a' : '#7dff8a';
  ctx.font = `bold ${Math.floor(height * 0.024)}px system-ui, sans-serif`;
  ctx.fillText(locked ? `🔒 Finish top 3 on track ${track.id - 1} to unlock` : '◀ ▶ choose track · Enter to race', width / 2, cy + 148);
  // Car row.
  cars.forEach((car, i) => {
    const bx = width / 2 + (i - 1) * Math.min(220, width * 0.24);
    const by = height * 0.78;
    const carLocked = car.unlockTrack > ui.unlockedTrack;
    if (i === ui.carIndex) {
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(bx - 92, by - 74, 184, 108, 12); ctx.stroke();
    }
    drawCarShape(ctx, bx, by + 8, 120, car.color, car.accent, i === 1 ? 'low' : i === 2 ? 'tall' : 'wing', 0, false);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.floor(height * 0.02)}px system-ui, sans-serif`;
    ctx.fillText(carLocked ? `🔒 ${car.name}` : car.name, bx, by + 32);
    ctx.fillStyle = '#dceaff';
    ctx.font = `${Math.floor(height * 0.016)}px system-ui, sans-serif`;
    ctx.fillText(carLocked ? `unlock: track ${car.unlockTrack} podium` : car.blurb, bx, by + 52);
  });
  ctx.fillStyle = '#ffffff';
  ctx.font = `${Math.floor(height * 0.02)}px system-ui, sans-serif`;
  ctx.fillText('↑↓ car · ←→ steer · ↓ brake early for corners · Shift drift · Space nitro · P pause', width / 2, height * 0.95);
}
