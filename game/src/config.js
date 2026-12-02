// Apex Coast GP — game configuration: tracks, cars, opponents and tuning constants.
// Every number the race simulation and renderer share lives here so balance changes
// touch one file. Track sections are [segmentCount, curve, hill] triples; curve is
// signed (negative = left), hill is the total rise over the section in world units.

export const SEGMENT_LENGTH = 200;
export const RUMBLE_LENGTH = 3;
export const ROAD_WIDTH = 2100;
export const CAMERA_HEIGHT = 1150;
export const CAMERA_DEPTH = 0.84;
export const DRAW_DISTANCE = 190;
export const FOG_DENSITY = 5;
export const MAX_SPEED = 12600;
export const CENTRIFUGAL = 0.31;
export const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;
export const CHECKPOINTS_PER_LAP = 4;

export const TRACKS = [
  {
    id: 1, name: 'Harbor Loop', laps: 3, grip: 1.0, traffic: 0.92,
    tagline: 'Seaside sweepers and a lighthouse hairpin',
    sky: ['#7ec8f7', '#dff4ff'], sun: '#fff3b0', far: '#5b8fb9', near: '#3e6f92',
    groundA: '#58b368', groundB: '#4da65c', roadA: '#5a5f6a', roadB: '#545963',
    rumbleA: '#e8e8e8', rumbleB: '#d64545', lane: '#f5f5f5', fog: '#cfe9f7',
    scenery: 'palm', night: false,
    sections: [
      [30, 0, 0], [28, 1.2, 6], [26, -1.6, 10], [30, 0, -6], [24, 2.4, 14],
      [26, -2.2, -8], [30, 0.8, 4], [22, -3.4, 18], [28, 0, -14], [26, 1.8, 8],
      [24, -1.2, -4], [30, 0, 0],
    ],
  },
  {
    id: 2, name: 'Pine Ridge', laps: 3, grip: 0.96, traffic: 0.96,
    tagline: 'Climbing switchbacks through the pines',
    sky: ['#8fd0ff', '#eaf7ff'], sun: '#fff7c4', far: '#6f9e7a', near: '#49785a',
    groundA: '#4f9e57', groundB: '#478f4f', roadA: '#565b63', roadB: '#50555e',
    rumbleA: '#f2f2f2', rumbleB: '#c94040', lane: '#f7f7f7', fog: '#d9efdc',
    scenery: 'pine', night: false,
    sections: [
      [26, 0, 10], [24, -2.0, 22], [22, 2.6, 18], [26, 0, -10], [20, -3.2, 26],
      [24, 1.6, -16], [28, -1.0, 8], [22, 3.4, 20], [26, 0, -22], [24, -2.4, -6],
      [26, 1.2, 12], [28, 0, -8],
    ],
  },
  {
    id: 3, name: 'Desert Switchback', laps: 4, grip: 0.9, traffic: 1.0,
    tagline: 'Brake early or eat the dunes',
    sky: ['#ffb36b', '#ffe8c9'], sun: '#ffdf8a', far: '#c97e4e', near: '#a86238',
    groundA: '#e0aa63', groundB: '#d69e55', roadA: '#6b6259', roadB: '#645b52',
    rumbleA: '#f4ead8', rumbleB: '#b8483a', lane: '#f8f2e2', fog: '#f3d9ae',
    scenery: 'cactus', night: false,
    sections: [
      [24, 0, 0], [20, 3.0, 8], [20, -3.4, -4], [24, 0, 6], [18, 4.2, 12],
      [22, -2.6, -10], [20, 3.6, 4], [24, 0, -6], [18, -4.4, 14], [22, 2.2, -8],
      [24, -1.4, 6], [26, 0, 0],
    ],
  },
  {
    id: 4, name: 'Neon Bay Night', laps: 3, grip: 0.98, traffic: 1.02,
    tagline: 'Floodlit corners over black water',
    sky: ['#101a3a', '#2b3a6e'], sun: '#e8ecff', far: '#1d2a52', near: '#141f3d',
    groundA: '#1f3a34', groundB: '#1b332e', roadA: '#3c414d', roadB: '#363b46',
    rumbleA: '#dfe6ff', rumbleB: '#ff4d6d', lane: '#eaf0ff', fog: '#24315e',
    scenery: 'lamp', night: true,
    sections: [
      [28, 0, 4], [24, -1.8, 10], [26, 2.2, -6], [24, 0, 12], [22, -3.0, -10],
      [26, 1.4, 6], [24, 3.2, 14], [28, 0, -12], [22, -2.0, 8], [26, 1.0, -4],
      [24, -1.6, 10], [28, 0, -6],
    ],
  },
  {
    id: 5, name: 'Frost Pass', laps: 4, grip: 0.78, traffic: 1.04,
    tagline: 'Ice on the apexes, grip is a rumor',
    sky: ['#bfe3ff', '#f4fbff'], sun: '#ffffff', far: '#9db8cc', near: '#7693ab',
    groundA: '#eef6fb', groundB: '#e2eef6', roadA: '#7d8794', roadB: '#75808e',
    rumbleA: '#ffffff', rumbleB: '#3a7bd5', lane: '#ffffff', fog: '#e6f2fa',
    scenery: 'snowpine', night: false,
    sections: [
      [26, 0, 12], [22, 2.4, 20], [20, -3.0, -8], [26, 0, -14], [20, 3.8, 16],
      [24, -2.2, -18], [22, 1.8, 10], [26, 0, -6], [20, -3.6, 22], [24, 2.6, -12],
      [26, -1.2, 6], [28, 0, -10],
    ],
  },
  {
    id: 6, name: 'Volcano Crown', laps: 5, grip: 0.94, traffic: 1.08,
    tagline: 'Five laps around a smoking crater',
    sky: ['#5a2b3a', '#c96a4a'], sun: '#ffb36b', far: '#6e3b33', near: '#4c2822',
    groundA: '#5c4a42', groundB: '#52423b', roadA: '#4c4644', roadB: '#463f3d',
    rumbleA: '#e8d8c8', rumbleB: '#e05252', lane: '#f0e2cc', fog: '#8a5548',
    scenery: 'rock', night: false,
    sections: [
      [24, 0, 16], [20, -3.2, 24], [20, 3.6, -12], [24, 0, -18], [18, -4.4, 28],
      [22, 2.8, -20], [20, -2.4, 14], [24, 0, -8], [18, 4.6, 24], [22, -3.0, -16],
      [24, 1.6, 10], [26, 0, -12],
    ],
  },
];

export const CARS = [
  {
    id: 0, name: 'Sparrow GT', top: 1.0, accel: 1.0, grip: 1.0, unlockTrack: 0,
    color: '#e8452c', accent: '#ffd23f', blurb: 'Balanced club racer',
  },
  {
    id: 1, name: 'Kestrel R', top: 1.07, accel: 0.94, grip: 0.9, unlockTrack: 2,
    color: '#2c7de8', accent: '#e8f4ff', blurb: 'Fast, loose, brave',
  },
  {
    id: 2, name: 'Bison GT', top: 0.95, accel: 1.12, grip: 1.06, unlockTrack: 4,
    color: '#7a4de8', accent: '#ffd23f', blurb: 'Punches out of corners',
  },
];

export const OPPONENTS = [
  { name: 'Mara Voss', color: '#f2b134', accent: '#333333', skill: 0.985, shape: 'wing' },
  { name: 'Kenji Sato', color: '#2ec4b6', accent: '#ffffff', skill: 0.972, shape: 'low' },
  { name: 'Ilya Petrov', color: '#e8e8e8', accent: '#c94040', skill: 0.964, shape: 'tall' },
  { name: 'Sofia Reyes', color: '#ff6b9d', accent: '#2b2b2b', skill: 0.956, shape: 'wing' },
  { name: 'Tom Okafor', color: '#4caf50', accent: '#ffd23f', skill: 0.948, shape: 'low' },
  { name: 'Lena Fischer', color: '#ff8c42', accent: '#1d3557', skill: 0.94, shape: 'tall' },
  { name: 'Ravi Menon', color: '#8e6bc8', accent: '#f1fa8c', skill: 0.932, shape: 'wing' },
];

export const TUNING = {
  accelRate: 2600,
  brakeRate: 5200,
  decelRate: 900,
  offroadDecel: 3400,
  offroadLimit: 0.32,
  steerRate: 2.1,
  driftSteerBonus: 1.45,
  driftChargeRate: 0.55,
  nitroDrain: 0.42,
  nitroBoost: 1.22,
  scrubRate: 0.16,
  // Rubber-banding is deliberately gentle: a clean, early-braking player
  // still escapes, while one mistake drops them back into the pack.
  rubberBand: 0.045,
  collisionSlow: 0.55,
};
