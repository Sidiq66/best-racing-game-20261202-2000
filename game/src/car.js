// Kestrel Ridge Grand Prix — car physics.
// One file, one job: how a car moves. Steering, grip, drift, off-track drag,
// boost pads, walls and car-to-car bumps all live here, shared by the player
// and the rivals so the field plays by the same rules.
'use strict';

const CAR_LENGTH = 46;
const CAR_WIDTH = 22;
const CAR_RADIUS = 24;

/** A fresh car on the grid. `tune` holds topSpeed/accel/steer/skill. */
function makeCar(spec, tune) {
  return {
    name: spec.name,
    color: spec.color,
    isPlayer: !!spec.isPlayer,
    x: 0,
    y: 0,
    angle: 0,
    speed: 0,
    slip: 0,
    lap: 1,
    nextCheckpoint: 0,
    progress: 0,
    finished: false,
    finishTime: 0,
    bestLap: 0,
    lapStart: 0,
    lastLapTime: 0,
    lapTimes: [],
    topSpeed: tune.topSpeed,
    accel: tune.accel,
    steerRate: tune.steer,
    skill: tune.skill || 1,
    lateral: tune.offset || 0,
    offTrack: false,
    boosting: 0,
    drifting: false,
    wrongWay: false,
    lastS: 0,
    smoke: 0,
    spark: 0,
    steerVisual: 0,
  };
}

/** Put a car on its grid slot, facing down the straight. */
function placeOnGrid(car, index) {
  const slot = gridSlot(index);
  car.x = slot.x;
  car.y = slot.y;
  car.angle = slot.angle;
  car.speed = 0;
  car.slip = 0;
  car.lap = 1;
  car.nextCheckpoint = 0;
  car.progress = -index * 30;
  car.finished = false;
  car.finishTime = 0;
  car.bestLap = 0;
  car.lapStart = 0;
  car.lastLapTime = 0;
  car.lapTimes = [];
  car.lastS = 0;
  car.wrongWay = false;
}

/**
 * One physics step. `drive` is { throttle: -1..1, steer: -1..1, brake,
 * handbrake } and `now` is the race clock in seconds.
 */
function stepCar(car, drive, dt, now) {
  const near = trackNearest(car.x, car.y);
  car.offTrack = near.dist > CONFIG.trackHalfWidth;
  const onRoad = !car.offTrack;

  // --- longitudinal: throttle, brake, drag, boost ---
  const top = car.offTrack ? Math.min(car.topSpeed, CONFIG.offTrackTop) : car.topSpeed;
  if (drive.throttle > 0) {
    const pull = car.accel * drive.throttle * (1 - Math.max(0, car.speed) / (top * 1.15));
    car.speed += Math.max(0, pull) * dt;
  } else if (drive.throttle < 0) {
    if (car.speed > 8) car.speed -= car.accel * 0.9 * dt;
    else car.speed = Math.max(-CONFIG.playerReverseTop, car.speed + car.accel * 0.55 * dt);
  }
  if (drive.brake) {
    car.speed -= CONFIG.playerBrake * dt * (car.speed >= 0 ? 1 : 0.4);
    if (Math.abs(car.speed) < 6 && !drive.throttle) car.speed = 0;
  }
  const drag = car.offTrack ? CONFIG.offTrackDrag : 0.32;
  car.speed -= car.speed * drag * dt * 0.55;
  if (car.speed > top) car.speed = Math.max(top, car.speed - 320 * dt);
  if (car.speed < -CONFIG.playerReverseTop) car.speed = -CONFIG.playerReverseTop;

  // Boost pads: a strip of speed for aiming at the glowing chevrons.
  car.boosting = Math.max(0, car.boosting - dt);
  for (const pad of BOOST_PADS) {
    const dx = car.x - pad.x;
    const dy = car.y - pad.y;
    const along = dx * Math.cos(pad.angle) + dy * Math.sin(pad.angle);
    const across = -dx * Math.sin(pad.angle) + dy * Math.cos(pad.angle);
    if (Math.abs(along) < pad.half && Math.abs(across) < CONFIG.trackHalfWidth - 8 && now - pad.usedAt > CONFIG.boostPadCooldown) {
      car.speed = Math.min(car.topSpeed + 130, car.speed + CONFIG.boostPadSpeed * dt * 3);
      car.boosting = 0.45;
      pad.usedAt = now;
    }
  }

  // --- steering: grip falls away at speed, drift trades grip for angle ---
  const speedRatio = Math.min(1, Math.abs(car.speed) / 240);
  const wantDrift = drive.handbrake || (Math.abs(drive.steer) > 0.86 && Math.abs(car.speed) > 300);
  car.drifting = wantDrift && Math.abs(car.speed) > 60;
  const grip = car.drifting ? CONFIG.driftGrip : CONFIG.playerGrip;
  const steerAuthority = car.steerRate * (0.35 + 0.65 * speedRatio) * (1 - speedRatio * 0.32);
  const targetSlip = car.drifting ? drive.steer * CONFIG.driftSlip : 0;
  car.slip += (targetSlip - car.slip) * Math.min(1, grip * dt * 2.2);
  car.angle += (drive.steer * steerAuthority + car.slip * 1.35) * Math.sign(car.speed || 1) * dt;
  car.steerVisual += (drive.steer - car.steerVisual) * Math.min(1, 10 * dt);

  // --- integrate, then the walls ---
  const vx = Math.cos(car.angle) * car.speed;
  const vy = Math.sin(car.angle) * car.speed;
  car.x += vx * dt;
  car.y += vy * dt;
  const after = trackNearest(car.x, car.y);
  const limit = CONFIG.trackHalfWidth + 42;
  if (Math.abs(after.signed) > limit) {
    // Clamp the car back to the wall along the centreline normal, keeping
    // its along-track position: only the lateral offset may be out of bounds.
    const clamped = Math.max(-limit, Math.min(limit, after.signed));
    const along = (car.x - after.sample.x) * after.sample.tx + (car.y - after.sample.y) * after.sample.ty;
    car.x = after.sample.x + after.sample.tx * along + after.sample.nx * clamped;
    car.y = after.sample.y + after.sample.ty * along + after.sample.ny * clamped;
    car.speed *= CONFIG.wallBounce;
    car.spark = 0.3;
    car.slip *= 0.4;
  }

  // --- progress, checkpoints, laps ---
  const sNow = after.s;
  let dS = sNow - car.lastS;
  if (dS > TRACK.length / 2) dS -= TRACK.length;
  if (dS < -TRACK.length / 2) dS += TRACK.length;
  car.progress += dS;
  car.lastS = sNow;
  car.wrongWay = dS < -0.4 && car.speed > 30;

  const gate = CHECKPOINTS[car.nextCheckpoint];
  if (gate) {
    const gdx = car.x - gate.x;
    const gdy = car.y - gate.y;
    if (gdx * gdx + gdy * gdy < gate.radius * gate.radius) {
      car.nextCheckpoint++;
      if (car.nextCheckpoint >= CHECKPOINTS.length) {
        const lapTime = now - car.lapStart;
        car.lapTimes.push(lapTime);
        car.lastLapTime = lapTime;
        if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
        car.nextCheckpoint = 0;
        car.lap++;
        car.lapStart = now;
        if (car.lap > CONFIG.laps) {
          car.finished = true;
          car.finishTime = now;
        }
      }
    }
  }

  car.smoke = Math.max(0, car.smoke - dt);
  car.spark = Math.max(0, car.spark - dt);
  if (car.drifting) car.smoke = 0.12;
  if (car.offTrack && Math.abs(car.speed) > 120) car.smoke = 0.1;
}

/** Push two overlapping cars apart and trade a little speed. */
function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR_RADIUS * 2 - 6;
  if (d >= min || d === 0) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const avg = (a.speed + b.speed) / 2;
  a.speed += (avg - a.speed) * 0.25;
  b.speed += (avg - b.speed) * 0.25;
}

/** Race position from progress: finished cars first, by finish time. */
function raceRank(cars, car) {
  let rank = 1;
  for (const other of cars) {
    if (other === car) continue;
    if (other.finished && !car.finished) rank++;
    else if (other.finished && car.finished) {
      if (other.finishTime < car.finishTime) rank++;
    } else if (!other.finished && !car.finished) {
      if (other.progress > car.progress) rank++;
    }
  }
  return rank;
}
