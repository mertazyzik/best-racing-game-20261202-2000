// DUSTLINE RALLY — the race itself: title, car/track picking, countdown,
// three laps against three rivals, and the results screen. The renderer
// paints whatever state this holds; shots.js poses it for screenshots.
import { CARS, RIVALS, TOTAL_LAPS, TRACKS, STEP } from './config.js';
import { buildTrack, pointAt } from './track.js';
import { Car, driveAI } from './cars.js';
import { AudioEngine } from './audio.js';
import { ACTION_CONFIRM, ACTION_DEMO, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART } from './input.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_PAUSED = 'paused';
export const PHASE_FINISH = 'finish';

export class Game {
  constructor(canvas, input) {
    this.canvas = canvas;
    this.input = input;
    this.audio = new AudioEngine();
    this.phase = PHASE_TITLE;
    this.trackIndex = 0;
    this.carIndex = 0;
    this.track = buildTrack(TRACKS[0]);
    this.time = 0;
    this.raceT = 0;
    this.countdownT = 0;
    this.countdownStep = -1;
    this.cars = [];
    this.player = null;
    this.positions = [];
    this.message = '';
    this.messageT = 0;
    this.demo = false;
    this.demoT = 0;
    this.frozen = false;
    this.skids = []; // fading tyre marks: {x1,y1,x2,y2,life}
    this.particles = []; // dust, sparks, boost flames
    this.bestLapEver = this.readBest();
    this.results = null;
    this.wrongWayT = 0;
    this.setupRace();
  }

  readBest() {
    try {
      return Number.parseFloat(window.localStorage.getItem('dustline-rally-best-lap') ?? '0') || 0;
    } catch {
      return 0;
    }
  }

  saveBest(value) {
    try {
      window.localStorage.setItem('dustline-rally-best-lap', String(value));
    } catch {
      // Private windows: the best lap lasts this visit only.
    }
  }

  setupRace() {
    this.track = buildTrack(TRACKS[this.trackIndex]);
    const spec = CARS[this.carIndex];
    this.cars = [];
    // Grid: player last, rivals ahead — the chase is the fun.
    const grid = [
      { spec: CARS[RIVALS[0].car], name: RIVALS[0].name, num: 7, sOff: -40, lat: -34, skill: RIVALS[0].skill, aiOff: RIVALS[0].offset },
      { spec: CARS[RIVALS[1].car], name: RIVALS[1].name, num: 12, sOff: -85, lat: 30, skill: RIVALS[1].skill, aiOff: RIVALS[1].offset },
      { spec: CARS[RIVALS[2].car], name: RIVALS[2].name, num: 23, sOff: -130, lat: 0, skill: RIVALS[2].skill, aiOff: RIVALS[2].offset },
      { spec, name: 'YOU', num: 1, sOff: -175, lat: 0, skill: 1, aiOff: 0 },
    ];
    for (const g of grid) {
      const car = new Car(g.spec, g.name, g.num);
      car.placeAt(this.track, this.track.length + g.sOff, g.lat);
      car.aiOffset = g.aiOff;
      car.skill = g.skill;
      car.isPlayer = g.name === 'YOU';
      this.cars.push(car);
    }
    this.player = this.cars[3];
    this.raceT = 0;
    this.countdownT = 0;
    this.countdownStep = -1;
    this.skids = [];
    this.particles = [];
    this.results = null;
    this.message = '';
    this.messageT = 0;
    this.updatePositions();
  }

  setMessage(text, seconds = 3) {
    this.message = text;
    this.messageT = seconds;
  }

  startCountdown() {
    this.setupRace();
    this.phase = PHASE_COUNTDOWN;
    this.countdownT = 0;
    this.countdownStep = -1;
    this.demo = false;
    this.audio.ensure();
    this.audio.startMusic();
  }

  updatePositions() {
    this.positions = [...this.cars].sort((a, b) => b.totalProgress - a.totalProgress);
  }

  playerPosition() {
    return this.positions.indexOf(this.player) + 1;
  }

  formatTime(t) {
    if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return `${m}:${s.toFixed(3).padStart(6, '0')}`;
  }

  update(dt) {
    this.time += dt;
    if (this.messageT > 0) this.messageT -= dt;
    this.updateParticles(dt);
    if (this.phase === PHASE_TITLE) {
      this.handleTitleInput();
      return;
    }
    if (this.phase === PHASE_COUNTDOWN) {
      this.countdownT += dt;
      const step = Math.floor(this.countdownT / 0.8);
      if (step !== this.countdownStep) {
        this.countdownStep = step;
        if (step < 3) this.audio.countdownBeep(false);
        else if (step === 3) {
          this.audio.countdownBeep(true);
          this.phase = PHASE_RACE;
          for (const c of this.cars) c.lapStartT = 0;
          this.setMessage('GO!', 1);
        }
      }
      this.idleRev(dt);
      return;
    }
    if (this.phase === PHASE_PAUSED) {
      this.handlePausedInput();
      return;
    }
    if (this.phase === PHASE_FINISH) {
      this.handleFinishInput();
      return;
    }
    // PHASE_RACE
    this.raceT += dt;
    const drive = this.demo ? this.demoDrive() : this.input.drive();
    const prevLap = this.player.lap;
    this.player.step(dt, drive, this.track, this.raceT);
    if (this.player.lap > prevLap) {
      if (this.player.lap > TOTAL_LAPS) {
        this.finishRace();
        return;
      }
      const lt = this.player.lapTimes[this.player.lapTimes.length - 1];
      this.audio.lapChime();
      this.setMessage(this.player.lap === TOTAL_LAPS ? `FINAL LAP — ${this.formatTime(lt)}` : `LAP ${this.player.lap}/${TOTAL_LAPS} — ${this.formatTime(lt)}`, 2.5);
    }
    for (const car of this.cars) {
      if (car.isPlayer) continue;
      const ai = driveAI(car, this.track, this.cars, this.player.totalProgress, dt);
      car.step(dt, ai, this.track, this.raceT);
    }
    this.collideCars(dt);
    this.emitEffects(dt, drive);
    this.updatePositions();
    // Wrong way: heading against the road direction while moving.
    if (this.player.speed > 60) {
      const tp = pointAt(this.track, this.player.s);
      const fwd = Math.cos(this.player.angle) * tp.tx + Math.sin(this.player.angle) * tp.ty;
      this.wrongWayT = fwd < -0.3 ? this.wrongWayT + dt : 0;
    } else this.wrongWayT = 0;
    this.audio.update(
      Math.abs(this.player.speed) / this.player.spec.topSpeed,
      drive.throttle ? 1 : 0,
      this.player.drifting,
      this.player.offTrack,
    );
    const actions = this.input.takeActions();
    if (actions & ACTION_PAUSE) {
      this.phase = PHASE_PAUSED;
      this.audio.update(0, 0, false, false);
    }
    if (actions & ACTION_MUTE) this.audio.toggleMute();
    if (actions & ACTION_RESTART) this.startCountdown();
  }

  idleRev(dt) {
    // Cars sit on the grid, engines blipping, until the lights go out.
    const wobble = Math.sin(this.time * 9) * 0.06;
    this.audio.update(0.08 + wobble, 0, false, false);
  }

  /** The title-screen demo: the countdown runs, and the AI drives your car. */
  demoDrive() {
    return driveAI(this.player, this.track, this.cars, this.player.totalProgress, STEP);
  }

  handleTitleInput() {
    const click = this.input.takeClick();
    if (click) this.audio.ensure();
    // Track cards: three boxes across the middle; car cards below them.
    // A click that hits a card only selects; the START pill starts the race.
    if (click) {
      let hit = false;
      for (let i = 0; i < TRACKS.length; i++) {
        const box = this.titleBox('track', i);
        if (click.x >= box.x && click.x <= box.x + box.w && click.y >= box.y && click.y <= box.y + box.h) {
          this.trackIndex = i;
          this.setupRace();
          this.audio.beep(700, 0.08, 'sine', 0.1);
          hit = true;
        }
      }
      for (let i = 0; i < CARS.length; i++) {
        const box = this.titleBox('car', i);
        if (click.x >= box.x && click.x <= box.x + box.w && click.y >= box.y && click.y <= box.y + box.h) {
          this.carIndex = i;
          this.setupRace();
          this.audio.beep(700, 0.08, 'sine', 0.1);
          hit = true;
        }
      }
      if (!hit && click.y >= 612 && click.y <= 656 && click.x >= 440 && click.x <= 840) {
        this.startCountdown();
        return;
      }
    }
    const keys = this.input.down;
    // Arrow keys pick: left/right cycles the car, up/down cycles the track.
    const now = this.time;
    if (!this._titleKeyT || now - this._titleKeyT > 0.22) {
      if (keys.has('ArrowLeft')) { this.carIndex = (this.carIndex + CARS.length - 1) % CARS.length; this._titleKeyT = now; this.setupRace(); }
      else if (keys.has('ArrowRight')) { this.carIndex = (this.carIndex + 1) % CARS.length; this._titleKeyT = now; this.setupRace(); }
      else if (keys.has('ArrowUp')) { this.trackIndex = (this.trackIndex + TRACKS.length - 1) % TRACKS.length; this._titleKeyT = now; this.setupRace(); }
      else if (keys.has('ArrowDown')) { this.trackIndex = (this.trackIndex + 1) % TRACKS.length; this._titleKeyT = now; this.setupRace(); }
    }
    const actions = this.input.takeActions();
    if (actions & ACTION_MUTE) this.audio.toggleMute();
    if (actions & ACTION_DEMO) {
      this.demo = true;
      this.demoT = 0;
      this.startCountdown();
      this.demo = true; // startCountdown clears it; the demo keeps driving
      return;
    }
    if (actions & ACTION_CONFIRM) this.startCountdown();
  }

  /** Layout boxes the renderer draws (and clicks hit) on the title screen. */
  titleBox(kind, i) {
    const w = 300; const h = 86; const gap = 24;
    const total = 3 * w + 2 * gap;
    const x0 = (1280 - total) / 2;
    if (kind === 'track') return { x: x0 + i * (w + gap), y: 396, w, h };
    return { x: x0 + i * (w + gap), y: 512, w, h: 76 };
  }

  handlePausedInput() {
    const actions = this.input.takeActions();
    if (actions & ACTION_PAUSE || actions & ACTION_CONFIRM) this.phase = PHASE_RACE;
    if (actions & ACTION_RESTART) this.startCountdown();
    if (actions & ACTION_MUTE) this.audio.toggleMute();
  }

  handleFinishInput() {
    const actions = this.input.takeActions();
    if (actions & ACTION_CONFIRM || actions & ACTION_RESTART) {
      this.phase = PHASE_TITLE;
      this.demo = false;
      this.setupRace();
    }
  }

  collideCars(dt) {
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const a = this.cars[i];
        const b = this.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 44;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
          const avg = (a.speed + b.speed) / 2;
          a.speed = avg * 0.96;
          b.speed = avg * 0.96;
          if (a.isPlayer || b.isPlayer) this.audio.beep(140, 0.12, 'square', 0.1);
        }
      }
    }
  }

  emitEffects(dt, drive) {
    const p = this.player;
    // Skid marks while drifting or braking hard into a corner.
    if ((p.drifting || (drive.brake && Math.abs(p.speed) > 240)) && Math.abs(p.speed) > 120) {
      const bx = Math.cos(p.angle);
      const by = Math.sin(p.angle);
      const px = -by;
      const py = bx;
      for (const side of [-13, 13]) {
        const x = p.x - bx * 16 + px * side;
        const y = p.y - by * 16 + py * side;
        this.skids.push({ x, y, life: 1 });
        if (this.skids.length > 500) this.skids.shift();
      }
      this.addParticles(p.x - bx * 18, p.y - by * 18, 2, '#cfd6dd');
    }
    // Dust when off the asphalt, sparks when scraping the wall.
    if (p.offTrack && Math.abs(p.speed) > 80) {
      this.addParticles(p.x, p.y, 3, '#d9b078');
    }
    if (p.scrapeT > 0 && Math.abs(p.speed) > 100) {
      this.addParticles(p.x, p.y, 2, '#ffd23f');
    }
    if (p.onPad) this.addParticles(p.x, p.y, 2, '#39d5ff');
    for (const s of this.skids) s.life -= dt * 0.12;
    this.skids = this.skids.filter((s) => s.life > 0.05);
  }

  addParticles(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y + (Math.random() - 0.5) * 24,
        vx: (Math.random() - 0.5) * 60,
        vy: (Math.random() - 0.5) * 60,
        life: 0.6 + Math.random() * 0.5,
        color,
        size: 2 + Math.random() * 4,
      });
    }
    if (this.particles.length > 300) this.particles.splice(0, this.particles.length - 300);
  }

  updateParticles(dt) {
    for (const pt of this.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
  }

  finishRace() {
    this.player.finished = true;
    this.player.finishT = this.raceT;
    this.updatePositions();
    const pos = this.playerPosition();
    const total = this.raceT;
    const best = this.player.bestLap;
    if (best !== null && (this.bestLapEver === 0 || best < this.bestLapEver)) {
      this.bestLapEver = best;
      this.saveBest(best);
    }
    this.results = {
      position: pos,
      total,
      laps: [...this.player.lapTimes],
      best,
      standings: this.positions.map((c) => ({
        name: c.name,
        total: c.finished ? c.finishT : null,
        progress: c.totalProgress,
      })),
    };
    this.phase = PHASE_FINISH;
    this.audio.finishFanfare();
    this.audio.stopMusic();
    this.input.takeActions(); // swallow the Space held to drift across the line
  }
}
