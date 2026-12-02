// Kestrel Ridge Grand Prix — rendering.
// One file, one job: everything the eye sees. A pre-rendered static layer
// paints the circuit once; each frame draws the cars, the particles and the
// HUD on top, and the menu, pause and finish screens when the race is not
// running. The HUD stays big and off the road so a screenshot reads at a
// glance, even shrunk to a contact sheet.
'use strict';

/** Buttons the menus show this frame: { id, x, y, w, h }. */
const UIButtons = [];
/** Car-colour chips on the menu: { color, x, y, r }. */
const UIChips = [];

/** The static circuit, painted once to an offscreen canvas. */
let staticLayer = null;

function buildStaticLayer() {
  const layer = document.createElement('canvas');
  layer.width = CONFIG.worldWidth;
  layer.height = CONFIG.worldHeight;
  const g = layer.getContext('2d');
  const rng = makeRng(20261202);

  // Grass: alternating mow stripes and speckles.
  g.fillStyle = CONFIG.grassA;
  g.fillRect(0, 0, layer.width, layer.height);
  g.fillStyle = CONFIG.grassB;
  for (let x = 0; x < layer.width; x += 160) g.fillRect(x, 0, 80, layer.height);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = rng.next() > 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.045)';
    g.fillRect(rng.range(0, layer.width), rng.range(0, layer.height), 3, 3);
  }

  // Gravel runoff ring just outside the asphalt.
  strokePolyline(g, TRACK.points, CONFIG.trackWidth + 34, '#9a8a72');
  strokePolyline(g, TRACK.points, CONFIG.trackWidth + 26, '#8a7a64');

  // Asphalt.
  strokePolyline(g, TRACK.points, CONFIG.trackWidth, CONFIG.asphalt);
  // Edge lines.
  strokePolyline(g, TRACK.points, CONFIG.trackWidth - 6, CONFIG.asphaltEdge);
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 3;
  g.setLineDash([26, 30]);
  g.beginPath();
  TRACK.points.forEach((p, i) => (i === 0 ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1])));
  g.closePath();
  g.stroke();
  g.setLineDash([]);

  // Kerbs where the road turns hard: red/white blocks along both edges.
  const samples = TRACK.samples;
  for (let i = 0; i < samples.length; i += 2) {
    if (samples[i].curv < 0.0035) continue;
    const s = samples[i];
    const red = Math.floor(i / 2) % 2 === 0;
    g.fillStyle = red ? CONFIG.kerbRed : CONFIG.kerbWhite;
    for (const side of [-1, 1]) {
      const ex = s.x + s.nx * side * (CONFIG.trackHalfWidth + 8);
      const ey = s.y + s.ny * side * (CONFIG.trackHalfWidth + 8);
      g.save();
      g.translate(ex, ey);
      g.rotate(Math.atan2(s.ty, s.tx));
      g.fillRect(-7, -9, 14, 18);
      g.restore();
    }
  }

  // Start/finish line: a checkered band across the road at s = 0.
  drawStartLine(g);

  // Boost pads: glowing cyan chevrons on the straights.
  for (const pad of BOOST_PADS) drawBoostPad(g, pad);

  // Tyre stacks guarding the outside of the sharpest corners.
  for (let i = 0; i < samples.length; i += 6) {
    if (samples[i].curv < 0.006) continue;
    const s = samples[i];
    const side = s.turnSigned > 0 ? -1 : 1;
    drawTyreStack(g, s.x + s.nx * side * (CONFIG.trackHalfWidth + 34), s.y + s.ny * side * (CONFIG.trackHalfWidth + 34));
  }

  // Trees and a grandstand, kept well off the road.
  for (let i = 0; i < 46; i++) {
    const x = rng.range(60, CONFIG.worldWidth - 60);
    const y = rng.range(60, CONFIG.worldHeight - 60);
    if (trackNearest(x, y).dist < CONFIG.trackHalfWidth + 90) continue;
    drawTree(g, x, y, rng.range(16, 26));
  }
  drawGrandstand(g, 1200, 780);

  staticLayer = layer;
}

function strokePolyline(g, points, width, color) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.beginPath();
  points.forEach((p, i) => (i === 0 ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1])));
  g.closePath();
  g.stroke();
}

function drawStartLine(g) {
  const s = TRACK.samples[0];
  g.save();
  g.translate(s.x, s.y);
  g.rotate(Math.atan2(s.ty, s.tx));
  const w = CONFIG.trackWidth;
  const rows = 2;
  const cols = 10;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      g.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f0';
      g.fillRect(-9 + r * 9, -w / 2 + (c * w) / cols, 9, w / cols);
    }
  }
  g.restore();
}

function drawBoostPad(g, pad) {
  g.save();
  g.translate(pad.x, pad.y);
  g.rotate(pad.angle);
  g.fillStyle = 'rgba(55,224,216,0.9)';
  for (let i = -1; i <= 1; i++) {
    g.beginPath();
    g.moveTo(i * 26 - 12, -52);
    g.lineTo(i * 26 + 12, 0);
    g.lineTo(i * 26 - 12, 52);
    g.lineTo(i * 26 - 2, 0);
    g.closePath();
    g.fill();
  }
  g.restore();
}

function drawTyreStack(g, x, y) {
  g.fillStyle = '#1d1d20';
  g.beginPath();
  g.arc(x, y, 15, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#33333a';
  g.beginPath();
  g.arc(x, y, 10, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#4a4a52';
  g.beginPath();
  g.arc(x, y, 4, 0, Math.PI * 2);
  g.fill();
}

function drawTree(g, x, y, r) {
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.beginPath();
  g.arc(x + 4, y + 5, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#2f6b2a';
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3f8a37';
  g.beginPath();
  g.arc(x - r * 0.25, y - r * 0.25, r * 0.55, 0, Math.PI * 2);
  g.fill();
}

function drawGrandstand(g, x, y) {
  g.save();
  g.translate(x, y);
  g.fillStyle = '#5a6068';
  g.fillRect(-110, -46, 220, 92);
  g.fillStyle = '#c8ccd2';
  for (let r = 0; r < 4; r++) g.fillRect(-104, -40 + r * 22, 208, 12);
  g.fillStyle = '#e33f5f';
  g.fillRect(-110, -58, 220, 14);
  g.fillStyle = '#ffffff';
  g.font = 'bold 13px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('KESTREL RIDGE', 0, -47);
  g.restore();
}

/** One car, drawn from above: shadow, body, cockpit, spoiler, number. */
function drawCar(g, car, time) {
  g.save();
  g.translate(car.x, car.y);
  g.rotate(car.angle);
  // Shadow.
  g.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(g, -CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 + 4, CAR_LENGTH, CAR_WIDTH, 7);
  g.fill();
  // Body.
  g.fillStyle = car.color;
  roundRect(g, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 7);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.22)';
  roundRect(g, -CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 + 3, CAR_LENGTH - 6, 7, 4);
  g.fill();
  // Cockpit + windshield.
  g.fillStyle = '#20242c';
  roundRect(g, -6, -8, 16, 16, 4);
  g.fill();
  g.fillStyle = '#9fd8ff';
  roundRect(g, 8, -7, 6, 14, 2);
  g.fill();
  // Spoiler and nose stripe.
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillRect(-CAR_LENGTH / 2 - 1, -CAR_WIDTH / 2 - 2, 5, CAR_WIDTH + 4);
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.fillRect(CAR_LENGTH / 2 - 8, -2, 6, 4);
  // Headlights.
  g.fillStyle = '#fff6b0';
  g.fillRect(CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 + 2, 3, 4);
  g.fillRect(CAR_LENGTH / 2 - 2, CAR_WIDTH / 2 - 6, 3, 4);
  // Number on the roof.
  g.fillStyle = '#ffffff';
  g.font = 'bold 11px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(car.number || '', -14, 0);
  g.restore();

  if (car.boosting > 0) {
    g.save();
    g.globalAlpha = 0.7;
    g.strokeStyle = CONFIG.boostColor;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(car.x, car.y, 34 + Math.sin(time * 18) * 3, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Particles: tyre smoke and wall sparks. */
const Particles = {
  list: [],
  spawnSmoke(x, y, vx, vy) {
    if (this.list.length > 220) return;
    this.list.push({ kind: 'smoke', x, y, vx: vx * 0.2, vy: vy * 0.2, life: 0.7, max: 0.7, size: 9 });
  },
  spawnSparks(x, y, angle) {
    for (let i = 0; i < 8; i++) {
      const a = angle + (Math.random() - 0.5) * 2.2;
      const sp = 120 + Math.random() * 220;
      this.list.push({ kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.4, max: 0.4, size: 2.5 });
    }
  },
  step(dt) {
    for (const p of this.list) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.kind === 'smoke') p.size += 26 * dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
  },
  draw(g) {
    for (const p of this.list) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'smoke') {
        g.fillStyle = `rgba(220,220,220,${0.35 * a})`;
        g.beginPath();
        g.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        g.fill();
      } else {
        g.fillStyle = `rgba(255,180,60,${a})`;
        g.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
  },
};

/** Ordinal words for the position badge. */
function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : n + 'th';
}

function formatTime(t) {
  if (!t || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** The race HUD: lap, position, time, speed, minimap. Big and off the road. */
function drawHud(g, game) {
  const player = game.player;
  const rank = raceRank(game.cars, player);
  g.textBaseline = 'alphabetic';

  // Top-left: position badge + lap.
  g.save();
  g.fillStyle = 'rgba(12,14,18,0.72)';
  roundRect(g, 18, 16, 210, 86, 10);
  g.fill();
  g.fillStyle = '#ffffff';
  g.font = 'bold 44px system-ui, sans-serif';
  g.textAlign = 'left';
  g.fillText(ordinal(rank), 34, 62);
  g.font = 'bold 22px system-ui, sans-serif';
  g.fillStyle = '#ffd34d';
  const lapText = player.finished ? 'FINISH' : `LAP ${Math.min(player.lap, CONFIG.laps)}/${CONFIG.laps}`;
  g.fillText(lapText, 34, 90);
  g.restore();

  // Top-centre: race clock + best lap.
  g.save();
  g.fillStyle = 'rgba(12,14,18,0.72)';
  roundRect(g, CONFIG.viewWidth / 2 - 130, 16, 260, 62, 10);
  g.fill();
  g.fillStyle = '#ffffff';
  g.font = 'bold 26px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(formatTime(game.raceTime), CONFIG.viewWidth / 2, 44);
  g.font = '15px system-ui, sans-serif';
  g.fillStyle = '#9fd8ff';
  g.fillText(`BEST ${formatTime(player.bestLap)}`, CONFIG.viewWidth / 2, 66);
  g.restore();

  // Top-right: minimap.
  drawMinimap(g, game);

  // Bottom-left: speedometer.
  const kmh = Math.round(Math.abs(player.speed) * 0.62);
  g.save();
  g.fillStyle = 'rgba(12,14,18,0.72)';
  roundRect(g, 18, CONFIG.viewHeight - 96, 220, 78, 10);
  g.fill();
  const barW = 188;
  const ratio = Math.min(1, Math.abs(player.speed) / player.topSpeed);
  g.fillStyle = '#2a2e36';
  roundRect(g, 34, CONFIG.viewHeight - 52, barW, 12, 6);
  g.fill();
  g.fillStyle = player.boosting > 0 ? CONFIG.boostColor : '#ff9f1c';
  if (ratio > 0.01) {
    roundRect(g, 34, CONFIG.viewHeight - 52, barW * ratio, 12, 6);
    g.fill();
  }
  g.fillStyle = '#ffffff';
  g.font = 'bold 30px system-ui, sans-serif';
  g.textAlign = 'left';
  g.fillText(`${kmh}`, 34, CONFIG.viewHeight - 60);
  g.font = '15px system-ui, sans-serif';
  g.fillStyle = '#c8ccd2';
  g.fillText('km/h', 34 + g.measureText(`${kmh}`).width + 34, CONFIG.viewHeight - 60);
  g.restore();

  // Centre flashes.
  if (player.wrongWay && game.state === 'racing') {
    g.save();
    g.fillStyle = '#ff4d4d';
    g.font = 'bold 34px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('WRONG WAY', CONFIG.viewWidth / 2, 150);
    g.restore();
  }
  if (player.lap === CONFIG.laps && !player.finished && game.state === 'racing') {
    g.save();
    g.fillStyle = '#ffd34d';
    g.font = 'bold 26px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('FINAL LAP', CONFIG.viewWidth / 2, 150);
    g.restore();
  }
}

function drawMinimap(g, game) {
  const w = 216;
  const h = 132;
  const x0 = CONFIG.viewWidth - w - 18;
  const y0 = 16;
  g.save();
  g.fillStyle = 'rgba(12,14,18,0.72)';
  roundRect(g, x0, y0, w, h, 10);
  g.fill();
  const sx = (w - 24) / CONFIG.worldWidth;
  const sy = (h - 24) / CONFIG.worldHeight;
  const sc = Math.min(sx, sy);
  const ox = x0 + 12 + ((w - 24) - CONFIG.worldWidth * sc) / 2;
  const oy = y0 + 12 + ((h - 24) - CONFIG.worldHeight * sc) / 2;
  g.strokeStyle = '#7a7f88';
  g.lineWidth = 5;
  g.lineJoin = 'round';
  g.beginPath();
  TRACK.points.forEach((p, i) => {
    const px = ox + p[0] * sc;
    const py = oy + p[1] * sc;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  });
  g.closePath();
  g.stroke();
  for (const car of game.cars) {
    g.fillStyle = car.color;
    g.beginPath();
    g.arc(ox + car.x * sc, oy + car.y * sc, car.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    g.fill();
    if (car.isPlayer) {
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2;
      g.stroke();
    }
  }
  g.restore();
}

/** Centre-screen countdown digits and GO. */
function drawCountdown(g, step) {
  const labels = ['3', '2', '1', 'GO!'];
  const label = labels[Math.min(3, Math.floor(step))];
  g.save();
  g.font = 'bold 120px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = label === 'GO!' ? '#37e0a0' : '#ffffff';
  g.shadowColor = 'rgba(0,0,0,0.6)';
  g.shadowBlur = 24;
  g.fillText(label, CONFIG.viewWidth / 2, CONFIG.viewHeight / 2 - 40);
  g.restore();
}

/** Shared menu button: returns its rect and draws hover state. */
function drawButton(g, id, label, cx, cy, w, h, accent) {
  const x = cx - w / 2;
  const y = cy - h / 2;
  const hover = Input.mouseX >= x && Input.mouseX <= x + w && Input.mouseY >= y && Input.mouseY <= y + h;
  g.save();
  g.fillStyle = hover ? (accent || '#ff9f1c') : 'rgba(255,255,255,0.14)';
  roundRect(g, x, y, w, h, 10);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.5)';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = hover ? '#14161a' : '#ffffff';
  g.font = 'bold 24px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(label, cx, cy + 1);
  g.restore();
  UIButtons.push({ id, x, y, w, h });
  return { id, x, y, w, h };
}

/** Title screen: the track behind, the name, car choice, start button. */
function drawMenu(g, game) {
  g.save();
  g.fillStyle = 'rgba(10,12,16,0.62)';
  g.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#ffd34d';
  g.font = 'bold 26px system-ui, sans-serif';
  g.fillText('KESTREL RIDGE CIRCUIT  ·  3 LAPS  ·  4 CARS', CONFIG.viewWidth / 2, 118);
  g.fillStyle = '#ffffff';
  g.font = 'bold 84px system-ui, sans-serif';
  g.fillText('GRAND PRIX', CONFIG.viewWidth / 2, 200);
  g.font = '20px system-ui, sans-serif';
  g.fillStyle = '#c8ccd2';
  g.fillText('Out-brake them into the hairpin. Mind the boost pads. Three laps, no mercy.', CONFIG.viewWidth / 2, 240);

  // Car choice chips.
  g.font = 'bold 18px system-ui, sans-serif';
  g.fillStyle = '#ffffff';
  g.fillText('YOUR CAR', CONFIG.viewWidth / 2, 300);
  UIChips.length = 0;
  const colours = ['#ff9f1c', '#e33f5f', '#2fa8a0', '#8a6fd6'];
  colours.forEach((color, i) => {
    const cx = CONFIG.viewWidth / 2 - 135 + i * 90;
    const cy = 340;
    const selected = game.playerColor === color;
    g.fillStyle = color;
    g.beginPath();
    g.arc(cx, cy, selected ? 30 : 24, 0, Math.PI * 2);
    g.fill();
    if (selected) {
      g.strokeStyle = '#ffffff';
      g.lineWidth = 4;
      g.stroke();
    }
    UIChips.push({ color, x: cx, y: cy, r: 30 });
  });

  drawButton(g, 'start', 'START RACE', CONFIG.viewWidth / 2, 450, 280, 64, '#ff9f1c');
  g.font = '17px system-ui, sans-serif';
  g.fillStyle = '#9aa0a8';
  g.fillText('Arrow keys / WASD to drive  ·  SPACE to drift  ·  P to pause  ·  M to mute', CONFIG.viewWidth / 2, 540);
  g.fillText('Click a colour chip to pick your car. First across the line after 3 laps wins.', CONFIG.viewWidth / 2, 568);
  g.restore();
}

/** Pause overlay. */
function drawPause(g) {
  g.save();
  g.fillStyle = 'rgba(10,12,16,0.66)';
  g.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  g.fillStyle = '#ffffff';
  g.font = 'bold 64px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('PAUSED', CONFIG.viewWidth / 2, 300);
  g.font = '20px system-ui, sans-serif';
  g.fillStyle = '#c8ccd2';
  g.fillText('P or click Resume to keep racing', CONFIG.viewWidth / 2, 344);
  drawButton(g, 'resume', 'RESUME', CONFIG.viewWidth / 2, 430, 240, 58, '#ff9f1c');
  drawButton(g, 'quit', 'QUIT TO MENU', CONFIG.viewWidth / 2, 510, 240, 58, '#8a6fd6');
  g.restore();
}

/** Results table after the finish. */
function drawFinish(g, game) {
  g.save();
  g.fillStyle = 'rgba(10,12,16,0.72)';
  g.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  const player = game.player;
  const rank = raceRank(game.cars, player);
  g.textAlign = 'center';
  g.fillStyle = rank === 1 ? '#ffd34d' : '#ffffff';
  g.font = 'bold 56px system-ui, sans-serif';
  g.fillText(rank === 1 ? 'YOU WIN THE GRAND PRIX!' : `FINISHED ${ordinal(rank).toUpperCase()}`, CONFIG.viewWidth / 2, 130);
  g.font = '20px system-ui, sans-serif';
  g.fillStyle = '#c8ccd2';
  g.fillText(`Your time ${formatTime(player.finishTime)}   ·   Best lap ${formatTime(player.bestLap)}`, CONFIG.viewWidth / 2, 168);

  // Table: position, car, best lap, total.
  const rows = [...game.cars].sort((a, b) => raceRank(game.cars, a) - raceRank(game.cars, b));
  const tx = CONFIG.viewWidth / 2 - 260;
  const tw = 520;
  g.fillStyle = 'rgba(255,255,255,0.08)';
  roundRect(g, tx, 200, tw, 44 + rows.length * 40, 10);
  g.fill();
  g.font = 'bold 19px system-ui, sans-serif';
  rows.forEach((car, i) => {
    const y = 236 + i * 40;
    const r = raceRank(game.cars, car);
    g.fillStyle = car.color;
    g.beginPath();
    g.arc(tx + 30, y - 6, 10, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = car.isPlayer ? '#ffd34d' : '#ffffff';
    g.textAlign = 'left';
    g.fillText(`${ordinal(r)}   ${car.name}${car.isPlayer ? '  (YOU)' : ''}`, tx + 52, y);
    g.textAlign = 'right';
    g.fillStyle = '#c8ccd2';
    g.fillText(car.finished ? formatTime(car.finishTime) : 'DNF', tx + tw - 24, y);
  });
  drawButton(g, 'again', 'RACE AGAIN', CONFIG.viewWidth / 2 - 140, 540, 250, 58, '#ff9f1c');
  drawButton(g, 'menu', 'MAIN MENU', CONFIG.viewWidth / 2 + 140, 540, 250, 58, '#8a6fd6');
  g.restore();
}

/** Which button (if any) holds a point: used by the menu click handling. */
function buttonAt(x, y) {
  for (const b of UIButtons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
  }
  return null;
}

/** Which colour chip (if any) holds a point. */
function chipAt(x, y) {
  for (const c of UIChips) {
    const dx = x - c.x;
    const dy = y - c.y;
    if (dx * dx + dy * dy <= c.r * c.r) return c.color;
  }
  return null;
}
