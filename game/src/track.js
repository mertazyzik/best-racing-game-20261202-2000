// The track: a closed Catmull-Rom loop sampled into a dense centreline, with
// helpers to find where a car is on it, how sharp the road ahead is, and
// where the scenery goes. Everything the race logic needs lives here.
import { createRandom } from './random.js';

const SAMPLE_STEP = 14; // world units between centreline samples

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(4, Math.round(segLen / SAMPLE_STEP));
    for (let s = 0; s < steps; s++) raw.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  // Cumulative distance along the loop, plus a unit tangent per sample.
  const count = raw.length;
  const cum = new Array(count + 1).fill(0);
  for (let i = 1; i <= count; i++) {
    const a = raw[i - 1];
    const b = raw[i % count];
    cum[i] = cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cum[count];
  const points = raw.map((p, i) => {
    const next = raw[(i + 1) % count];
    const dx = next[0] - p[0];
    const dy = next[1] - p[1];
    const d = Math.hypot(dx, dy) || 1;
    return { x: p[0], y: p[1], tx: dx / d, ty: dy / d, s: cum[i] };
  });
  // Curvature ahead: how much the heading turns over the next stretch. The
  // AI (and the kerb painter) read this to know where the hard corners are.
  const curve = new Array(count).fill(0);
  for (let i = 0; i < count; i++) {
    const a = points[i];
    const b = points[(i + 26) % count];
    const turn = Math.abs(Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx));
    curve[i] = Math.min(turn, Math.PI * 2 - turn);
  }
  // Boost pads: fixed fractions of the lap, as centreline ranges.
  const pads = (def.pads ?? [{ at: 0.32, length: 90 }, { at: 0.68, length: 90 }]).map((p) => ({
    s0: p.at * length,
    s1: p.at * length + p.length,
  }));
  // Scenery: seeded cacti, rocks and tufts kept clear of the asphalt.
  const rng = createRandom(1337 + def.points.length * 977);
  const decor = [];
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const roadHalf = def.roadWidth / 2;
  for (let i = 0; i < 260; i++) {
    const x = rng.range(minX - 260, maxX + 260);
    const y = rng.range(minY - 260, maxY + 260);
    const near = nearestOnTrack({ points, count, length }, x, y, 0);
    if (near.dist < roadHalf + 46) continue;
    decor.push({
      x, y,
      kind: rng.pick(['cactus', 'cactus', 'rock', 'tuft', 'tuft', 'bones']),
      size: rng.range(0.7, 1.5),
      rot: rng.range(0, Math.PI * 2),
    });
  }
  return {
    def, points, count, length, curve, pads, decor,
    roadWidth: def.roadWidth,
    roadHalf,
    bounds: { minX: minX - 320, maxX: maxX + 320, minY: minY - 320, maxY: maxY + 320 },
  };
}

/** Nearest centreline sample to (x, y), searching a window around `hint`. */
export function nearestOnTrack(track, x, y, hint) {
  const { points, count } = track;
  let best = hint | 0;
  let bestD = Infinity;
  const window = 60;
  for (let k = -window; k <= window; k++) {
    const i = (((hint | 0) + k) % count + count) % count;
    const dx = points[i].x - x;
    const dy = points[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  // If the hint was stale (a teleport), fall back to a full scan.
  if (bestD > 220 * 220) {
    for (let i = 0; i < count; i++) {
      const dx = points[i].x - x;
      const dy = points[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  const p = points[best];
  const nx = x - p.x;
  const ny = y - p.y;
  // Signed lateral offset: positive is left of the driving direction.
  const lateral = nx * -p.ty + ny * p.tx;
  return { index: best, s: p.s, dist: Math.sqrt(bestD), lateral, tx: p.tx, ty: p.ty };
}

/** Point on the centreline at distance `s` (wraps), plus its tangent. */
export function pointAt(track, s) {
  const len = track.length;
  const wrapped = ((s % len) + len) % len;
  const { points, count } = track;
  // Binary search over cumulative distances.
  let lo = 0; let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (points[mid].s <= wrapped) lo = mid; else hi = mid - 1;
  }
  const a = points[lo];
  const b = points[(lo + 1) % count];
  const segLen = (b.s - a.s + len) % len || 1;
  const t = Math.min(1, Math.max(0, (wrapped - a.s) / segLen));
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx: a.tx, ty: a.ty,
    angle: Math.atan2(a.ty, a.tx),
  };
}

/** Sharpest turn (radians) in the stretch starting at `s` over `ahead` units. */
export function curvatureAhead(track, s, ahead) {
  const start = nearestIndexForS(track, s);
  const steps = Math.max(1, Math.round(ahead / SAMPLE_STEP));
  let worst = 0;
  for (let k = 0; k < steps; k += 4) worst = Math.max(worst, track.curve[(start + k) % track.count]);
  return worst;
}

function nearestIndexForS(track, s) {
  const len = track.length;
  const wrapped = ((s % len) + len) % len;
  const { points, count } = track;
  let lo = 0; let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (points[mid].s <= wrapped) lo = mid; else hi = mid - 1;
  }
  return lo;
}
