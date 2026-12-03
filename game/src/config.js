// config.js — all game data in one place: the six tracks, the three cars,
// the seven rivals and the shared tuning numbers. No logic lives here, so a
// balance change is a data change and nothing else.

export const TUNING = {
  segmentLength: 200,      // world units per road segment
  rumbleLength: 3,         // segments per rumble-strip colour swap
  roadWidth: 2100,         // half-width of the road in world units
  cameraHeight: 1050,
  cameraDepth: 0.84,
  drawDistance: 170,       // segments drawn ahead
  fogDensity: 4.2,
  centrifugal: 0.62,       // how hard corners push the car outward
  offroadMaxRatio: 0.34,   // top speed fraction off the tarmac
  offroadDecel: 9000,
  driftChargeRate: 0.6,    // boost charge per second of clean drift
  slipstreamRange: 1400,   // world units behind a rival where the tow helps
  slipstreamAccel: 1500,
  boostTopRatio: 1.24,     // top-speed multiplier while boosting
  boostAccel: 5200,
  countdownSeconds: 3.4,
};

// Each track: a name, lap count, a plain-English corner profile, a palette,
// a scenery family, a minimap outline (normalised points, drawn as a loop)
// and the road pieces. A piece is [enter, hold, leave, curve, hill]: the
// road eases into the curve over `enter` segments, holds it, then eases out.
export const TRACKS = [
  {
    id: 1, name: 'Verdant Vale Loop', laps: 3, difficulty: 'Gentle',
    cornerProfile: 'Wide sweepers, one honest hairpin',
    blurb: 'Meadow straights and forgiving bends. Learn the drift here.',
    scenery: 'meadow',
    palette: { skyTop: '#2f62a8', skyBot: '#ffd9a3', sun: '#ffe08a', far: '#6f9e6a', near: '#4d7f52',
      groundA: '#63ad4c', groundB: '#4f9640', road: '#55585f', roadAlt: '#4a4d54', rumbleA: '#f5f5f5', rumbleB: '#d13b3b', lane: '#ffffff', fog: '#f2d9ae' },
    minimap: [[0.2,0.75],[0.12,0.45],[0.3,0.2],[0.55,0.12],[0.8,0.25],[0.88,0.5],[0.72,0.72],[0.45,0.85]],
    pieces: [[25,25,25,0,0],[20,30,20,2,8],[25,25,25,0,-4],[15,20,15,-3,6],[30,30,30,1,0],[12,14,12,5,10],[25,25,25,0,-8],[18,24,18,-2,4],[20,20,20,0,0]],
  },
  {
    id: 2, name: 'Cinder Dunes Sweep', laps: 3, difficulty: 'Flowing',
    cornerProfile: 'Long fast arcs over rolling dunes',
    blurb: 'Carry speed through the sweepers. Sand punishes greed.',
    scenery: 'desert',
    palette: { skyTop: '#e8863a', skyBot: '#ffd9a0', sun: '#fff0c0', far: '#c98a4b', near: '#a96f38',
      groundA: '#e0aa63', groundB: '#d69e57', road: '#6b5a4e', roadAlt: '#655448', rumbleA: '#f2e3c8', rumbleB: '#b8522e', lane: '#ffe9bd', fog: '#ffd9a0' },
    minimap: [[0.15,0.7],[0.3,0.3],[0.55,0.15],[0.85,0.3],[0.8,0.6],[0.6,0.8],[0.3,0.85]],
    pieces: [[30,30,30,0,6],[25,40,25,3,-6],[20,20,20,0,10],[25,35,25,-4,-4],[30,30,30,1,0],[20,30,20,4,8],[25,25,25,0,-10],[18,22,18,-3,2],[20,20,20,0,0]],
  },
  {
    id: 3, name: 'Harbor Lights Circuit', laps: 4, difficulty: 'Technical',
    cornerProfile: 'Tight dockside turns, short straights',
    blurb: 'Brake early, drift the quay hairpins, mind the lamps.',
    scenery: 'harbor',
    palette: { skyTop: '#2b2a5e', skyBot: '#e88ca0', sun: '#ffd9a0', far: '#3d3a6e', near: '#2e2b52',
      groundA: '#3f4a63', groundB: '#39435a', road: '#43465a', roadAlt: '#3f4254', rumbleA: '#e8e8f0', rumbleB: '#3a6ea5', lane: '#ffe9a8', fog: '#8a7ba8' },
    minimap: [[0.2,0.8],[0.15,0.4],[0.35,0.35],[0.4,0.15],[0.7,0.2],[0.85,0.45],[0.7,0.7],[0.45,0.6],[0.35,0.85]],
    pieces: [[18,18,18,0,0],[10,16,10,4,2],[14,14,14,-2,0],[8,12,8,-6,4],[16,16,16,0,-2],[10,18,10,5,0],[12,12,12,-4,3],[8,10,8,6,-3],[18,18,18,0,0],[10,14,10,-3,0]],
  },
  {
    id: 4, name: 'Frostpine Ridge', laps: 3, difficulty: 'Hilly',
    cornerProfile: 'Cresting climbs, blind downhill bends',
    blurb: 'Snow banks and pine shade. Grip is a rumour up here.',
    scenery: 'snow',
    palette: { skyTop: '#5b8fc9', skyBot: '#dceef7', sun: '#ffffff', far: '#8fb4cc', near: '#6e97b3',
      groundA: '#e8f1f6', groundB: '#dbe9f2', road: '#5d6672', roadAlt: '#57606c', rumbleA: '#f4f8fb', rumbleB: '#2e7fa8', lane: '#ffffff', fog: '#dceef7' },
    minimap: [[0.25,0.8],[0.12,0.5],[0.3,0.18],[0.55,0.3],[0.75,0.12],[0.88,0.45],[0.65,0.75],[0.4,0.65]],
    pieces: [[22,22,22,0,18],[16,24,16,3,-14],[20,20,20,-1,10],[12,16,12,-5,-8],[24,24,24,0,16],[14,20,14,4,-16],[18,18,18,-2,6],[12,14,12,5,-6],[20,20,20,0,0]],
  },
  {
    id: 5, name: 'Ember Canyon Run', laps: 4, difficulty: 'Demanding',
    cornerProfile: 'Hairpins between canyon walls',
    blurb: 'Rock on both sides and nowhere to hide. Drift or crawl.',
    scenery: 'canyon',
    palette: { skyTop: '#7a3b5e', skyBot: '#f2a65a', sun: '#ffd98a', far: '#8a4a3a', near: '#6e382c',
      groundA: '#b06a44', groundB: '#a2603d', road: '#5e4a42', roadAlt: '#57443d', rumbleA: '#f2d8b8', rumbleB: '#8a3324', lane: '#ffd9a0', fog: '#e89a6a' },
    minimap: [[0.18,0.75],[0.3,0.4],[0.18,0.2],[0.45,0.3],[0.6,0.12],[0.85,0.35],[0.7,0.6],[0.85,0.8],[0.5,0.85],[0.3,0.65]],
    pieces: [[16,16,16,0,4],[8,12,8,6,0],[14,14,14,-3,6],[8,10,8,-6,-4],[18,18,18,0,8],[10,16,10,5,-6],[12,12,12,-5,2],[8,12,8,6,-2],[16,16,16,0,0],[10,12,10,-4,4]],
  },
  {
    id: 6, name: 'Neon Bay Finale', laps: 5, difficulty: 'Championship',
    cornerProfile: 'Everything: sweepers, hairpins, a bay straight',
    blurb: 'Night race under the bay lights. The full tour in one lap.',
    scenery: 'neon',
    palette: { skyTop: '#10142e', skyBot: '#3a2a5e', sun: '#e8f2ff', far: '#1d2347', near: '#141a38',
      groundA: '#232a4a', groundB: '#1c2138', road: '#424765', roadAlt: '#383d59', rumbleA: '#e8f2ff', rumbleB: '#e84a8a', lane: '#7ae8ff', fog: '#2a2a52' },
    minimap: [[0.15,0.7],[0.25,0.3],[0.5,0.15],[0.7,0.35],[0.88,0.25],[0.85,0.65],[0.6,0.85],[0.35,0.7],[0.2,0.85]],
    pieces: [[25,25,25,0,0],[20,30,20,3,6],[14,14,14,-4,-4],[25,35,25,1,0],[8,12,8,6,8],[20,20,20,-2,-8],[16,22,16,-5,4],[22,22,22,0,0],[12,16,12,4,-4],[18,18,18,0,2]],
  },
];

// Three cars with genuinely different trade-offs. Physics numbers are in
// world units per second; the 0-10 stats are what the menu shows.
export const CARS = [
  { id: 0, name: 'Kestrel GT', shape: 'coupe', color: '#e84a3a', accent: '#ffd9a0', number: 7,
    blurb: 'Balanced all-rounder. Forgives mistakes.',
    topSpeed: 11800, accel: 4300, brake: 9500, grip: 1.0, driftGrip: 0.62, topKmh: 238,
    stats: { speed: 7, accel: 7, grip: 8 } },
  { id: 1, name: 'Bison V8', shape: 'muscle', color: '#3a6ea5', accent: '#e8e8e8', number: 23,
    blurb: 'Huge top speed, lazy steering. Brake early or visit the scenery.',
    topSpeed: 13100, accel: 5100, brake: 8600, grip: 0.78, driftGrip: 0.5, topKmh: 264,
    stats: { speed: 10, accel: 9, grip: 5 } },
  { id: 2, name: 'Wisp R', shape: 'wedge', color: '#f2b83a', accent: '#2b2b3a', number: 11,
    blurb: 'Featherweight grip monster. Drifts like it was born sideways.',
    topSpeed: 11100, accel: 4700, brake: 10200, grip: 1.22, driftGrip: 0.78, topKmh: 224,
    stats: { speed: 6, accel: 8, grip: 10 } },
];

// Seven named rivals. skill scales their corner speed; aggression makes
// them hold the racing line harder. Colours and shapes keep them readable.
export const RIVALS = [
  { name: 'Mara Voss',   skill: 0.985, aggression: 0.8, color: '#8a4ae8', shape: 'wedge', number: 42 },
  { name: 'Theo Lind',   skill: 0.955, aggression: 0.6, color: '#3ac98a', shape: 'coupe', number: 9 },
  { name: 'Jun Park',    skill: 0.97,  aggression: 0.9, color: '#e8e8e8', shape: 'wedge', number: 18 },
  { name: 'Sofia Reyes', skill: 0.94,  aggression: 0.7, color: '#e84a8a', shape: 'coupe', number: 5 },
  { name: 'Eli Novak',   skill: 0.925, aggression: 0.5, color: '#4ab8e8', shape: 'muscle', number: 31 },
  { name: 'Priya Nair',  skill: 0.95,  aggression: 0.65, color: '#f28a3a', shape: 'coupe', number: 14 },
  { name: 'Omar Haddad', skill: 0.91,  aggression: 0.55, color: '#5a6ee8', shape: 'muscle', number: 27 },
];

export const FIELD_SIZE = RIVALS.length + 1; // 8 cars on the grid
