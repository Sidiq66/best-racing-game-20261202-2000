// Kestrel Ridge Grand Prix — rival drivers.
// One file, one job: how the AI cars drive. Each rival chases a point up the
// road, brakes for the corner ahead, holds its own racing line, and gets a
// nudge when the field stretches out so the race stays close.
'use strict';

/**
 * The drive input for one rival this step: { throttle, steer, brake,
 * handbrake }. `rivals` is the whole field, for rubber banding.
 */
function driveAi(car, rivals, player, dt, now) {
  const near = trackNearest(car.x, car.y);
  const speed = Math.abs(car.speed);

  // Look ahead further the faster we go, and aim at our own line offset.
  const lookahead = 70 + speed * 0.42;
  const target = trackPointAt(near.s + lookahead, car.lateral);
  const wantAngle = Math.atan2(target.y - car.y, target.x - car.x);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Brake for the corner ahead: sample the curvature in front of us and
  // take the corner at the speed the bend allows (v = sqrt(a / curvature)).
  let cornerCurv = 0;
  for (let d = 60; d <= 260; d += 50) {
    const ahead = trackPointAt(near.s + d, 0);
    cornerCurv = Math.max(cornerCurv, ahead.sample.curv || 0);
  }
  const cornerSpeed = Math.sqrt(950 / Math.max(cornerCurv, 0.0012));
  let top = car.topSpeed * car.skill;

  // Rubber banding: the field stays close for a whole race.
  const gap = player && !player.finished ? player.progress - car.progress : 0;
  if (gap > CONFIG.rubberBandFar) top *= CONFIG.rubberBandBoost;
  else if (gap < -CONFIG.rubberBandNear) top *= CONFIG.rubberBandCut;

  const throttle = speed < Math.min(top, cornerSpeed) ? 1 : 0;
  const brake = speed > cornerSpeed + 40;
  return {
    throttle: brake ? 0 : throttle,
    steer,
    brake,
    handbrake: false,
  };
}
