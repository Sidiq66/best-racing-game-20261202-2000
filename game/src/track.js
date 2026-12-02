// Kestrel Ridge Grand Prix — the circuit.
// One file, one job: the track's shape, its geometry queries (nearest point,
// progress along the lap, off-track test) and its checkpoints and boost pads.
// The circuit is a fixed hand-drawn loop, so it is the same every race and
// recognisable from a single screenshot.
'use strict';

/** Hand-placed control points of the Kestrel Ridge Circuit (world units). */
const TRACK_CONTROL_POINTS = [
  [320, 1180], [720, 1290], [1180, 1240], [1560, 1320], [1960, 1240],
  [2160, 1020], [2090, 720], [1840, 560], [1880, 330], [1560, 190],
  [1150, 270], [880, 170], [540, 260], [360, 520], [250, 830],
];

const TRACK_SAMPLES_PER_SEGMENT = 42;

/** Catmull-Rom interpolation between four points at t in [0, 1]. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the dense centreline: sampled points with tangents and distances. */
function buildTrack() {
  const pts = TRACK_CONTROL_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < TRACK_SAMPLES_PER_SEGMENT; s++) {
      samples.push(catmullRom(p0, p1, p2, p3, s / TRACK_SAMPLES_PER_SEGMENT));
    }
  }
  // Tangents, normals and cumulative distance along the lap.
  const count = samples.length;
  const track = { points: samples, length: 0, samples: [] };
  let total = 0;
  for (let i = 0; i < count; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const segLen = Math.hypot(dx, dy);
    const inv = segLen > 0 ? 1 / segLen : 0;
    track.samples.push({
      x: a[0],
      y: a[1],
      tx: dx * inv,
      ty: dy * inv,
      nx: -dy * inv,
      ny: dx * inv,
      s: total,
    });
    total += segLen;
  }
  track.length = total;
  // Curvature at each sample: how sharply the road turns there, per metre
  // of road. The renderer paints kerbs where it is high; the AI brakes for it.
  for (let i = 0; i < count; i++) {
    const prev = track.samples[(i - 1 + count) % count];
    const cur = track.samples[i];
    const next = track.samples[(i + 1) % count];
    const a1 = Math.atan2(prev.ty, prev.tx);
    const a2 = Math.atan2(next.ty, next.tx);
    let turn = a2 - a1;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    cur.curve = Math.abs(turn);
    cur.turnSigned = turn;
    const span = Math.hypot(next.x - prev.x, next.y - prev.y);
    cur.curv = Math.abs(turn) / Math.max(1, span);
  }
  return track;
}

/** The circuit, built once at load. */
const TRACK = buildTrack();

/**
 * Nearest centreline sample to a world point. Returns { index, s, dist,
 * signed } where signed is the lateral offset (positive = left of travel).
 */
function trackNearest(x, y) {
  const samples = TRACK.samples;
  let best = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const smp = samples[best];
  const rx = x - smp.x;
  const ry = y - smp.y;
  return {
    index: best,
    s: smp.s,
    dist: Math.sqrt(bestD2),
    signed: rx * smp.nx + ry * smp.ny,
    sample: smp,
  };
}

/** True when a world point is on the asphalt. */
function trackIsOnRoad(x, y) {
  return trackNearest(x, y).dist <= CONFIG.trackHalfWidth;
}

/** A point on the centreline `ahead` metres past distance s, plus its sample. */
function trackPointAt(s, lateral) {
  const len = TRACK.length;
  let wrapped = ((s % len) + len) % len;
  const samples = TRACK.samples;
  // Binary search over cumulative distance.
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].s <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % samples.length];
  const segLen = (b.s - a.s + len) % len || 1;
  const t = Math.min(1, Math.max(0, (wrapped - a.s) / segLen));
  const x = a.x + (b.x - a.x) * t + a.nx * (lateral || 0);
  const y = a.y + (b.y - a.y) * t + a.ny * (lateral || 0);
  const angle = Math.atan2(a.ty, a.tx);
  return { x, y, angle, sample: a };
}

/** Gates the cars must pass in order: one per checkpoint slice of the lap. */
function buildCheckpoints() {
  const gates = [];
  const slice = TRACK.length / CONFIG.checkpoints;
  for (let i = 0; i < CONFIG.checkpoints; i++) {
    const p = trackPointAt((i + 1) * slice, 0);
    gates.push({ x: p.x, y: p.y, s: (i + 1) * slice, radius: CONFIG.trackHalfWidth + 26 });
  }
  return gates;
}

const CHECKPOINTS = buildCheckpoints();

/** Two boost pads on the straights: speed strips the driver can aim for. */
function buildBoostPads() {
  const pads = [];
  for (const s of [TRACK.length * 0.12, TRACK.length * 0.62]) {
    const p = trackPointAt(s, 0);
    pads.push({ x: p.x, y: p.y, angle: p.angle, s, half: 46, usedAt: -99 });
  }
  return pads;
}

const BOOST_PADS = buildBoostPads();

/** Start/finish line: the sample at s = 0 and its heading. */
const START_LINE = trackPointAt(0, 0);

/** Grid slots behind the line, two columns, staggered. */
function gridSlot(index) {
  const col = index % 2;
  const row = Math.floor(index / 2);
  const back = 26 + row * 52;
  const lateral = col === 0 ? -34 : 34;
  const p = trackPointAt(-back, lateral);
  return { x: p.x, y: p.y, angle: p.angle };
}
