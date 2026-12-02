// Cars: one physics model for the player and the AI rivals, plus the AI
// driver that steers them around the centreline. A car is a point with a
// heading and a speed; drifting adds a sideways slide that decays.
import { curvatureAhead, nearestOnTrack, pointAt } from './track.js';

const TAU = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

export class Car {
  constructor(spec, name, number) {
    this.spec = spec;
    this.name = name;
    this.number = number;
    this.x = 0; this.y = 0;
    this.angle = 0;
    this.speed = 0;
    this.slideX = 0; this.slideY = 0; // sideways drift velocity
    this.drifting = false;
    this.offTrack = false;
    this.onPad = false;
    this.boostT = 0;
    this.scrapeT = 0;
    this.trackIndex = 0;
    this.s = 0;
    this.progress = 0; // continuous distance raced, negative behind the line
    this.lap = 1;
    this.totalProgress = 0;
    this.checkpoints = 0; // 0..3, must visit in order for a lap to count
    this.lapStartT = 0;
    this.lapTimes = [];
    this.bestLap = null;
    this.finished = false;
    this.finishT = null;
    this.lastLapS = 0;
  }

  placeAt(track, s, lateral) {
    const p = pointAt(track, s);
    this.x = p.x + -p.ty * lateral;
    this.y = p.y + p.tx * lateral;
    this.angle = p.angle;
    this.speed = 0;
    this.slideX = 0; this.slideY = 0;
    this.s = ((s % track.length) + track.length) % track.length;
    this.progress = this.s - track.length; // grid sits behind the line
    this.totalProgress = this.progress;
    this.trackIndex = 0;
    this.lastLapS = this.s;
  }

  /** Advance one fixed step. `drive` is {throttle, steer, brake, drift}. */
  step(dt, drive, track, raceT) {
    const spec = this.spec;
    const top = spec.topSpeed * (this.boostT > 0 ? 1.28 : 1);
    if (this.boostT > 0) this.boostT -= dt;
    if (this.scrapeT > 0) this.scrapeT -= dt;

    // Longitudinal: throttle pulls toward top speed, brake bites hard.
    if (drive.throttle) {
      this.speed += spec.accel * dt * (1 - Math.max(0, this.speed) / (top * 1.15));
    }
    if (drive.brake) {
      this.speed -= (this.speed > 4 ? 900 : 420) * dt;
    }
    if (!drive.throttle && !drive.brake) this.speed -= this.speed * 0.35 * dt;
    if (this.speed < -140) this.speed = -140; // reversing is slow on purpose

    // Where am I relative to the road?
    const near = nearestOnTrack(track, this.x, this.y, this.trackIndex);
    this.trackIndex = near.index;
    const prevS = this.s;
    this.s = near.s;
    // Continuous progress: wrap-aware so crossing the line never rewinds it.
    let ds = this.s - prevS;
    if (ds < -track.length / 2) ds += track.length;
    else if (ds > track.length / 2) ds -= track.length;
    this.progress += ds;
    this.totalProgress = this.progress;
    this.offTrack = Math.abs(near.lateral) > track.roadHalf - 6;
    if (this.offTrack) {
      // Grass and sand drag: the price of cutting a corner.
      this.speed -= this.speed * 1.5 * dt;
      if (this.speed > 260) this.speed = 260;
    }
    // Boost pads: chevrons on the asphalt.
    this.onPad = false;
    for (const pad of track.pads) {
      if (this.s >= pad.s0 && this.s <= pad.s1 && Math.abs(near.lateral) < track.roadHalf) {
        this.onPad = true;
        this.boostT = 0.5;
      }
    }

    // Steering: sharper at speed, but grip decides how much of it sticks.
    // Handbrake (drift) loosens the tail: the car slides sideways and the
    // nose points further into the corner than the car travels.
    const speedFrac = Math.min(1, Math.abs(this.speed) / 420);
    const steerAuthority = spec.steer * (0.35 + 0.65 * speedFrac) * (this.speed < 0 ? -1 : 1);
    this.drifting = drive.drift && Math.abs(this.speed) > 180 && Math.abs(drive.steer) > 0.2;
    const grip = this.drifting ? spec.grip * 0.45 : spec.grip;
    this.angle += drive.steer * steerAuthority * grip * dt * (this.drifting ? 1.35 : 1);

    // Move: mostly along the nose, plus whatever slide is left over.
    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    let vx = fx * this.speed;
    let vy = fy * this.speed;
    if (this.drifting) {
      // Feed slide from the steering input while the handbrake is held.
      this.slideX += -fy * drive.steer * 420 * dt;
      this.slideY += fx * drive.steer * 420 * dt;
    }
    const slideDecay = this.drifting ? 0.55 : 2.6;
    this.slideX -= this.slideX * slideDecay * dt;
    this.slideY -= this.slideY * slideDecay * dt;
    vx += this.slideX;
    vy += this.slideY;
    this.x += vx * dt;
    this.y += vy * dt;

    // Soft wall: past the shoulder the car is pushed back and scrubbed.
    const after = nearestOnTrack(track, this.x, this.y, this.trackIndex);
    if (Math.abs(after.lateral) > track.roadHalf + 30) {
      const push = Math.abs(after.lateral) - (track.roadHalf + 30);
      const nx = -after.ty * Math.sign(after.lateral);
      const ny = after.tx * Math.sign(after.lateral);
      this.x -= nx * push;
      this.y -= ny * push;
      this.speed *= 0.62;
      this.slideX *= 0.4; this.slideY *= 0.4;
      if (this.scrapeT <= 0) this.scrapeT = 0.35;
    }

    // Lap bookkeeping: the start line only counts after all three
    // checkpoints (quarter, half, three-quarter) were passed in order,
    // so cutting across the infield cannot fake a lap.
    const L = track.length;
    const frac = this.s / L;
    const want = [0.25, 0.5, 0.75][this.checkpoints];
    if (want !== undefined && Math.abs(frac - want) < 0.03) this.checkpoints += 1;
    if (prevS > L * 0.85 && this.s < L * 0.15) {
      if (this.checkpoints >= 3) {
        const lapT = raceT - this.lapStartT;
        if (this.lap > 0 && lapT > 5) {
          this.lapTimes.push(lapT);
          if (this.bestLap === null || lapT < this.bestLap) this.bestLap = lapT;
        }
        this.lap += 1;
        this.lapStartT = raceT;
      }
      this.checkpoints = 0;
    }
    this.lastLapS = this.s;
  }
}

/** An AI driver: chase a point ahead on the centreline, brake for corners. */
export function driveAI(car, track, rivals, playerProgress, dt) {
  const spec = car.spec;
  const lookAhead = 150 + Math.abs(car.speed) * 0.55;
  const target = pointAt(track, car.s + lookAhead + car.aiOffset * 0.4);
  // Aim at the target, offset to this car's lane.
  const tx = target.x + -target.ty * car.aiOffset;
  const ty = target.y + target.tx * car.aiOffset;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(wantAngle - car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Corner speed: the sharper the road ahead, the earlier it lifts.
  const sharp = curvatureAhead(track, car.s, 420);
  let cornerSpeed = spec.topSpeed;
  if (sharp > 0.55) cornerSpeed = spec.topSpeed * 0.42;
  else if (sharp > 0.32) cornerSpeed = spec.topSpeed * 0.62;
  else if (sharp > 0.16) cornerSpeed = spec.topSpeed * 0.8;
  cornerSpeed *= car.skill;

  // Rubber band: the field stays close for a whole race. A rival far behind
  // the player gains a little pace; one far ahead eases off a touch.
  const gap = playerProgress - car.totalProgress;
  if (gap > 500) cornerSpeed *= 1.07;
  else if (gap < -500) cornerSpeed *= 0.95;

  // Don't ram the car ahead: lift when close behind another car.
  let throttle = car.speed < cornerSpeed;
  let brake = car.speed > cornerSpeed * 1.06;
  for (const other of rivals) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const d = Math.hypot(dx, dy);
    if (d < 70) {
      const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
      if (ahead > 0 && car.speed > other.speed) { throttle = false; brake = car.speed > other.speed + 40; }
    }
  }
  return { throttle, steer, brake, drift: Math.abs(diff) > 0.9 && car.speed > 320 };
}
