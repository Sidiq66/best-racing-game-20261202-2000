// Kestrel Ridge Grand Prix — screenshot poses.
// One file, one job: the three frozen moments the screenshots show. Each pose
// is a real render of the game's own code: the menu over the grid, a race in
// progress driven by the game's own drivers, and the results table. The poses
// run synchronously at load from a fixed seed, so the same shot is the same
// frame every time.
'use strict';

/**
 * Build one frozen pose. `kind` is start, play or end; `seed` fixes the
 * shuffle of the grid and every roll the pose makes.
 */
function setupShot(kind, seed) {
  const rng = makeRng((seed || 1) * 7919 + 13);
  if (kind === 'start') {
    resetRace(seed);
    Game.state = 'menu';
    // Frame the start straight: the grid, the line, the grandstand.
    Game.camera.x = START_LINE.x + 60;
    Game.camera.y = START_LINE.y - 40;
    return;
  }
  if (kind === 'play') {
    resetRace(seed);
    Game.state = 'racing';
    // Nine seconds of racing, driven by the game's own drivers: the player
    // follows the AI line but brakes late and drifts the hard corners, so
    // the frozen frame has smoke, speed and the field in shot.
    let now = 0;
    const scripted = { throttle: 1, steer: 0, brake: false, handbrake: false };
    for (let i = 0; i < 9 * 120; i++) {
      now += STEP;
      Game.raceTime = now;
      for (const car of Game.cars) {
        let drive;
        if (car.isPlayer) {
          const ai = driveAi(car, Game.cars, Game.player, STEP, now);
          scripted.steer = ai.steer;
          scripted.brake = ai.brake;
          scripted.handbrake = Math.abs(ai.steer) > 0.72 && Math.abs(car.speed) > 320;
          drive = scripted;
        } else {
          drive = driveAi(car, Game.cars, Game.player, STEP, now);
        }
        stepCar(car, drive, STEP, now);
      }
      for (let a = 0; a < Game.cars.length; a++) {
        for (let b = a + 1; b < Game.cars.length; b++) collideCars(Game.cars[a], Game.cars[b]);
      }
      for (const car of Game.cars) {
        if (car.smoke > 0) {
          Particles.spawnSmoke(
            car.x - Math.cos(car.angle) * 20,
            car.y - Math.sin(car.angle) * 20,
            -Math.cos(car.angle) * car.speed,
            -Math.sin(car.angle) * car.speed,
          );
        }
        if (car.spark > 0) Particles.spawnSparks(car.x, car.y, car.angle + Math.PI);
      }
      Particles.step(STEP);
    }
    const p = Game.player;
    Game.camera.x = p.x + Math.cos(p.angle) * 60;
    Game.camera.y = p.y + Math.sin(p.angle) * 60;
    return;
  }
  if (kind === 'end') {
    resetRace(seed);
    Game.state = 'finished';
    // A finished race, decided: the player takes the win on the last lap.
    const results = [
      { car: Game.player, time: 48.912, best: 15.412 },
      { car: Game.cars[1], time: 50.104, best: 15.931 },
      { car: Game.cars[2], time: 51.877, best: 16.208 },
      { car: Game.cars[3], time: 53.503, best: 16.845 },
    ];
    for (const r of results) {
      r.car.finished = true;
      r.car.finishTime = r.time;
      r.car.bestLap = r.best;
      r.car.lap = CONFIG.laps + 1;
      r.car.progress = CONFIG.laps * TRACK.length + (r.time - 48.912) * -2;
    }
    Game.player.progress = CONFIG.laps * TRACK.length;
    Game.raceTime = 53.503;
    Game.camera.x = START_LINE.x;
    Game.camera.y = START_LINE.y;
    return;
  }
  // Unknown pose: fall back to the menu.
  resetRace(seed);
  Game.state = 'menu';
}
