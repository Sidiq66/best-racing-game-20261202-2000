// Kestrel Ridge Grand Prix — the race itself.
// One file, one job: the state machine (menu, countdown, racing, paused,
// finished), the fixed-step loop, the camera, and the frame. It wires the
// track, the cars, the drivers, the sound and the renderer together.
'use strict';

const STEP = 1 / 120;

const Game = {
  state: 'menu',
  cars: [],
  player: null,
  playerColor: '#ff9f1c',
  raceTime: 0,
  countTimer: 0,
  countStep: -1,
  finishTimer: 0,
  camera: { x: CONFIG.worldWidth / 2, y: CONFIG.worldHeight / 2 },
  menuAngle: 0,
  shotMode: null,
  canvas: null,
  ctx: null,
  lastFrame: 0,
  accumulator: 0,
};

/** Fresh field: the player first on the grid, three rivals behind. */
function resetRace(seed) {
  const rng = makeRng(seed || 20261202);
  const cars = [];
  const playerSpec = { name: 'COMET', color: Game.playerColor, isPlayer: true };
  const player = makeCar(playerSpec, {
    topSpeed: CONFIG.playerTopSpeed,
    accel: CONFIG.playerAccel,
    steer: CONFIG.playerSteer,
    skill: 1,
    offset: 0,
  });
  player.number = '7';
  cars.push(player);
  CONFIG.rivals.forEach((rival, i) => {
    const car = makeCar({ name: rival.name, color: rival.color }, rival);
    car.number = ['3', '11', '27'][i];
    cars.push(car);
  });
  // Grid order: player on pole, rivals shuffled behind.
  const order = [player, ...cars.slice(1).sort(() => rng.next() - 0.5)];
  order.forEach((car, i) => placeOnGrid(car, i));
  Game.cars = order;
  Game.player = player;
  Game.raceTime = 0;
  Game.countTimer = 0;
  Game.countStep = -1;
  Game.finishTimer = 0;
  Particles.list.length = 0;
  for (const pad of BOOST_PADS) pad.usedAt = -99;
  Game.camera.x = player.x;
  Game.camera.y = player.y;
}

/** Start the lights: 3, 2, 1, GO. */
function startCountdown() {
  Game.state = 'countdown';
  Game.countTimer = 0;
  Game.countStep = -1;
  resetRace(20261202);
  AudioSys.ensure();
}

/** One countdown tick: lights, beeps, then the race. */
function updateCountdown(dt) {
  Game.countTimer += dt;
  const step = Math.floor(Game.countTimer / CONFIG.countStep);
  if (step !== Game.countStep && step <= 3) {
    Game.countStep = step;
    AudioSys.countBeep(step === 3);
  }
  if (Game.countTimer >= CONFIG.countStep * 4) {
    Game.state = 'racing';
    for (const car of Game.cars) car.lapStart = 0;
  }
}

/** One racing step: drive every car, bump them, blow smoke. */
function updateRacing(dt) {
  Game.raceTime += dt;
  const player = Game.player;
  for (const car of Game.cars) {
    let drive;
    if (car.finished) {
      const ai = driveAi(car, Game.cars, player, dt, Game.raceTime);
      drive = { throttle: 0.25, steer: ai.steer, brake: false, handbrake: false };
    } else if (car.isPlayer) {
      drive = Input.drive();
    } else {
      drive = driveAi(car, Game.cars, player, dt, Game.raceTime);
    }
    const beforeCheckpoint = car.nextCheckpoint;
    stepCar(car, drive, dt, Game.raceTime);
    if (car.nextCheckpoint !== beforeCheckpoint && car.isPlayer) AudioSys.checkpoint();
    if (car.finished && car.isPlayer && Game.finishTimer === 0) {
      Game.finishTimer = Game.raceTime;
      AudioSys.fanfare();
    }
  }
  for (let i = 0; i < Game.cars.length; i++) {
    for (let j = i + 1; j < Game.cars.length; j++) collideCars(Game.cars[i], Game.cars[j]);
  }
  for (const car of Game.cars) {
    if (car.smoke > 0) {
      const bx = car.x - Math.cos(car.angle) * 20;
      const by = car.y - Math.sin(car.angle) * 20;
      Particles.spawnSmoke(bx, by, -Math.cos(car.angle) * car.speed, -Math.sin(car.angle) * car.speed);
    }
    if (car.spark > 0) Particles.spawnSparks(car.x, car.y, car.angle + Math.PI);
  }
  Particles.step(dt);
  AudioSys.update(player.speed, player.topSpeed, player.drifting, player.offTrack, true);

  // The race ends when everyone is home, or ten seconds after the player.
  const allDone = Game.cars.every((c) => c.finished);
  if (allDone || (player.finished && Game.raceTime - Game.finishTimer > 10)) {
    Game.state = 'finished';
    AudioSys.update(0, player.topSpeed, false, false, false);
  }
  if (Input.pressed('p') || Input.pressed('P') || Input.pressed('Escape')) {
    Game.state = 'paused';
  }
  if (Input.pressed('m') || Input.pressed('M')) AudioSys.toggleMute();
}

/** Menu clicks: colour chips and the start button. */
function updateMenu(dt) {
  Game.menuAngle += dt * 0.08;
  for (const click of Input.clicks) {
    const chip = chipAt(click.x, click.y);
    if (chip) {
      Game.playerColor = chip;
      continue;
    }
    if (buttonAt(click.x, click.y) === 'start') startCountdown();
  }
  if (Input.pressed('Enter') || Input.pressed(' ')) startCountdown();
}

/** Pause clicks: resume or quit. */
function updatePaused() {
  for (const click of Input.clicks) {
    const hit = buttonAt(click.x, click.y);
    if (hit === 'resume') Game.state = 'racing';
    if (hit === 'quit') {
      Game.state = 'menu';
      resetRace(20261202);
    }
  }
  if (Input.pressed('p') || Input.pressed('P') || Input.pressed('Escape')) Game.state = 'racing';
}

/** Finish clicks: race again or back to the menu. */
function updateFinished() {
  for (const click of Input.clicks) {
    const hit = buttonAt(click.x, click.y);
    if (hit === 'again') startCountdown();
    if (hit === 'menu') {
      Game.state = 'menu';
      resetRace(20261202);
    }
  }
  if (Input.pressed('Enter')) startCountdown();
}

/** Camera: chase the player in a race, slow orbit over the menu. */
function updateCamera(dt) {
  let tx;
  let ty;
  if (Game.state === 'menu') {
    const cx = CONFIG.worldWidth / 2;
    const cy = CONFIG.worldHeight / 2;
    tx = cx + Math.cos(Game.menuAngle) * 620;
    ty = cy + Math.sin(Game.menuAngle) * 380;
  } else {
    const p = Game.player;
    tx = p.x + Math.cos(p.angle) * CONFIG.cameraLookahead * Math.min(1, Math.abs(p.speed) / 300);
    ty = p.y + Math.sin(p.angle) * CONFIG.cameraLookahead * Math.min(1, Math.abs(p.speed) / 300);
  }
  const k = Math.min(1, 4.5 * dt);
  Game.camera.x += (tx - Game.camera.x) * k;
  Game.camera.y += (ty - Game.camera.y) * k;
  const vw = CONFIG.viewWidth / CONFIG.cameraZoom / 2;
  const vh = CONFIG.viewHeight / CONFIG.cameraZoom / 2;
  Game.camera.x = Math.max(vw - 120, Math.min(CONFIG.worldWidth - vw + 120, Game.camera.x));
  Game.camera.y = Math.max(vh - 120, Math.min(CONFIG.worldHeight - vh + 120, Game.camera.y));
}

/** One frame: step the state, then paint it. */
function frame(now) {
  const dt = Math.min(0.1, (now - Game.lastFrame) / 1000 || 0.016);
  Game.lastFrame = now;
  Game.accumulator += dt;
  let steps = 0;
  while (Game.accumulator >= STEP && steps < 8) {
    if (Game.state === 'countdown') updateCountdown(STEP);
    else if (Game.state === 'racing') updateRacing(STEP);
    else if (Game.state === 'menu') updateMenu(STEP);
    else if (Game.state === 'paused') updatePaused();
    else if (Game.state === 'finished') updateFinished();
    Game.accumulator -= STEP;
    steps++;
  }
  if (steps === 8) Game.accumulator = 0;
  updateCamera(dt);
  renderFrame(now / 1000);
  Input.endFrame();
  if (!Game.shotMode) requestAnimationFrame(frame);
}

/** Paint the current state: world, cars, particles, HUD, screens. */
function renderFrame(time) {
  const g = Game.ctx;
  UIButtons.length = 0;
  g.save();
  g.clearRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  g.fillStyle = '#2e4a26';
  g.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  const zoom = CONFIG.cameraZoom;
  g.translate(CONFIG.viewWidth / 2, CONFIG.viewHeight / 2);
  g.scale(zoom, zoom);
  g.translate(-Game.camera.x, -Game.camera.y);
  if (staticLayer) g.drawImage(staticLayer, 0, 0);
  Particles.draw(g);
  // Back markers first so the leader paints on top.
  const order = [...Game.cars].sort((a, b) => a.progress - b.progress);
  for (const car of order) drawCar(g, car, time);
  g.restore();

  if (Game.state === 'countdown') drawCountdown(g, Game.countTimer / CONFIG.countStep);
  if (Game.state === 'racing' || Game.state === 'paused') drawHud(g, Game);
  if (Game.state === 'menu') drawMenu(g, Game);
  if (Game.state === 'paused') drawPause(g);
  if (Game.state === 'finished') drawFinish(g, Game);
}

/** Boot: canvas, static layer, input, then the loop — or one frozen shot. */
function bootGame() {
  const canvas = document.getElementById('game');
  Game.canvas = canvas;
  Game.ctx = canvas.getContext('2d');
  canvas.width = CONFIG.viewWidth;
  canvas.height = CONFIG.viewHeight;
  buildStaticLayer();
  resetRace(20261202);
  Input.init(canvas);
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (shot) {
    Game.shotMode = shot;
    setupShot(shot, Number(params.get('seed') || 1));
    renderFrame(0);
    document.title = `shot:${shot}`;
    return;
  }
  Game.lastFrame = performance.now();
  requestAnimationFrame(frame);
}

window.addEventListener('DOMContentLoaded', bootGame);
