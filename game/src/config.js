// Kestrel Ridge Grand Prix — tuning constants.
// One file, one job: every number the game balances on lives here so a
// change to feel never means hunting through the physics or the renderer.
'use strict';

const CONFIG = {
  // Canvas the game draws into (screenshots are 1280x720).
  viewWidth: 1280,
  viewHeight: 720,

  // World the track lives in.
  worldWidth: 2400,
  worldHeight: 1500,
  trackWidth: 150,
  trackHalfWidth: 75,

  // Race shape.
  laps: 3,
  racerCount: 4,
  checkpoints: 8,

  // Player car.
  playerTopSpeed: 420,
  playerAccel: 380,
  playerBrake: 720,
  playerReverseTop: 170,
  playerSteer: 2.75,
  playerGrip: 3.4,

  // Rival cars: each one a different character, not just a repaint.
  rivals: [
    { name: 'VESPER', color: '#e33f5f', topSpeed: 405, accel: 350, steer: 2.55, skill: 0.94, offset: -34 },
    { name: 'DUSK', color: '#2fa8a0', topSpeed: 415, accel: 360, steer: 2.65, skill: 0.97, offset: 30 },
    { name: 'SLATE', color: '#8a6fd6', topSpeed: 395, accel: 345, steer: 2.45, skill: 0.90, offset: 0 },
  ],
  player: { name: 'COMET', color: '#ff9f1c' },

  // Feel: drift, off-track, boost.
  driftSlip: 0.86,
  driftGrip: 1.15,
  offTrackDrag: 2.1,
  offTrackTop: 170,
  boostPadSpeed: 210,
  boostPadCooldown: 1.2,
  wallBounce: 0.55,

  // Rubber banding keeps the field close for a whole race.
  rubberBandNear: 260,
  rubberBandFar: 700,
  rubberBandBoost: 1.06,
  rubberBandCut: 0.96,

  // Countdown.
  countStep: 0.8,
  falseStartPenalty: 2.0,

  // Camera.
  cameraZoom: 0.92,
  cameraLookahead: 90,

  // Colours.
  grassA: '#4d8a3f',
  grassB: '#45803a',
  asphalt: '#3a3d44',
  asphaltEdge: '#2c2f36',
  kerbRed: '#d84040',
  kerbWhite: '#f2f2e8',
  startLine: '#f5f5f0',
  boostColor: '#37e0d8',
};
