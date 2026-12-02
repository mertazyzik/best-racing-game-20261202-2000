// Everything the eye sees: the desert, the asphalt, the cars, and the HUD.
// The camera follows the player's car; the HUD is drawn in screen space.
// Title, countdown, pause and results screens are painted here too.
import { CARS, KMH_PER_PX, TOTAL_LAPS, TRACKS, VIEW } from './config.js';
import { pointAt } from './track.js';

const ZOOM = 0.92;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.trackCache = null;
    this.trackRef = null;
  }

  trackPath(track) {
    if (this.trackRef === track && this.trackCache) return this.trackCache;
    const path = new Path2D();
    const pts = track.points;
    path.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) path.lineTo(pts[i].x, pts[i].y);
    path.closePath();
    this.trackCache = path;
    this.trackRef = track;
    return path;
  }

  draw(game) {
    const ctx = this.ctx;
    const { width, height } = VIEW;
    ctx.clearRect(0, 0, width, height);
    if (game.phase === 'title') {
      this.drawTitleBackdrop(game);
      this.drawTitle(game);
      return;
    }
    this.drawWorld(game);
    this.drawHUD(game);
    if (game.phase === 'countdown') this.drawCountdown(game);
    if (game.phase === 'paused') this.drawPaused(game);
    if (game.phase === 'finish') this.drawFinish(game);
  }

  // ---- world ----

  camera(game) {
    const p = game.player;
    return {
      x: p.x - VIEW.width / 2 / ZOOM,
      y: p.y - VIEW.height / 2 / ZOOM,
      zoom: ZOOM,
    };
  }

  drawWorld(game) {
    const ctx = this.ctx;
    const track = game.track;
    const cam = this.camera(game);
    ctx.save();
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    this.drawGround(ctx, track, cam);
    this.drawTrack(ctx, track);
    this.drawBoostPads(ctx, track);
    this.drawSkids(ctx, game);
    this.drawParticles(ctx, game);
    // Cars far-to-near by race order, so the leader never hides the player.
    const sorted = [...game.cars].sort((a, b) => a.totalProgress - b.totalProgress);
    for (const car of sorted) this.drawCar(ctx, car, car === game.player);
    ctx.restore();
    this.drawSpeedLines(ctx, game);
  }

  drawGround(ctx, track, cam) {
    const b = track.bounds;
    ctx.fillStyle = track.def.grass;
    ctx.fillRect(cam.x - 40, cam.y - 40, VIEW.width / ZOOM + 80, VIEW.height / ZOOM + 80);
    // Dune shading: big soft blobs of the darker sand tone.
    ctx.fillStyle = track.def.grassDark;
    for (let i = 0; i < track.decor.length; i++) {
      const d = track.decor[i];
      if (d.kind !== 'tuft' && ((i * 7) % 5 === 0)) {
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, 90 * d.size, 46 * d.size, d.rot, 0, Math.PI * 2);
        ctx.globalAlpha = 0.25;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    // Scenery inside the view.
    for (const d of track.decor) {
      if (d.x < cam.x - 60 || d.x > cam.x + VIEW.width / ZOOM + 60) continue;
      if (d.y < cam.y - 60 || d.y > cam.y + VIEW.height / ZOOM + 60) continue;
      this.drawDecor(ctx, d);
    }
  }

  drawDecor(ctx, d) {
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);
    ctx.scale(d.size, d.size);
    if (d.kind === 'cactus') {
      ctx.fillStyle = '#2e7d46';
      ctx.strokeStyle = '#2e7d46';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 26); ctx.lineTo(0, -22); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(-14, 2); ctx.lineTo(-14, -12); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(14, -6); ctx.lineTo(14, -20); ctx.stroke();
      ctx.fillStyle = '#ff5d8f';
      ctx.beginPath(); ctx.arc(0, -26, 4, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'rock') {
      ctx.fillStyle = '#8d7a63';
      ctx.beginPath();
      ctx.moveTo(-16, 10); ctx.lineTo(-10, -12); ctx.lineTo(8, -14); ctx.lineTo(16, 6); ctx.lineTo(4, 12);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.moveTo(-10, -12); ctx.lineTo(8, -14); ctx.lineTo(4, -2); ctx.lineTo(-8, -2); ctx.closePath(); ctx.fill();
    } else if (d.kind === 'tuft') {
      ctx.strokeStyle = '#e8c37a';
      ctx.lineWidth = 2;
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath(); ctx.moveTo(k * 4, 8); ctx.quadraticCurveTo(k * 6, -4, k * 8, -10); ctx.stroke();
      }
    } else {
      // Sun-bleached bones: a little ribcage that says "desert".
      ctx.strokeStyle = '#f2ead8';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 10, 0.2, Math.PI - 0.2); ctx.stroke();
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath(); ctx.moveTo(k * 7, -4); ctx.lineTo(k * 7, 8); ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawTrack(ctx, track) {
    const path = this.trackPath(track);
    const w = track.roadWidth;
    // Shoulder, then asphalt, then edge lines and a dashed centre.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#2b2f36';
    ctx.lineWidth = w + 18;
    ctx.stroke(path);
    ctx.strokeStyle = '#43484f';
    ctx.lineWidth = w;
    ctx.stroke(path);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 30]);
    ctx.stroke(path);
    ctx.setLineDash([]);
    ctx.strokeStyle = '#f5f2e8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    // Kerbs: red/white blocks on the outside of the sharp corners.
    const pts = track.points;
    for (let i = 0; i < track.count; i += 3) {
      if (track.curve[i] < 0.22) continue;
      const p = pts[i];
      const nx = -p.ty;
      const ny = p.tx;
      const side = ((i / 3) | 0) % 2 === 0 ? 1 : -1;
      ctx.strokeStyle = ((i / 3) | 0) % 4 < 2 ? '#e23b2e' : '#f5f2e8';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(p.x + nx * (w / 2 + 4) * side, p.y + ny * (w / 2 + 4) * side);
      ctx.lineTo(p.x + nx * (w / 2 + 4) * side + p.tx * 16, p.y + ny * (w / 2 + 4) * side + p.ty * 16);
      ctx.stroke();
    }
    // Start / finish: a checkered band across the road at s = 0.
    const start = pointAt(track, 0);
    ctx.save();
    ctx.translate(start.x, start.y);
    ctx.rotate(start.angle);
    const rows = 2; const cols = 8;
    const cell = w / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
        ctx.fillRect(-14 + r * 14, -w / 2 + c * cell, 14, cell);
      }
    }
    ctx.restore();
  }

  drawBoostPads(ctx, track) {
    for (const pad of track.pads) {
      const mid = pointAt(track, (pad.s0 + pad.s1) / 2);
      ctx.save();
      ctx.translate(mid.x, mid.y);
      ctx.rotate(mid.angle);
      ctx.fillStyle = 'rgba(57,213,255,0.85)';
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(-26 + k * 0, -34);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-26, 34);
        ctx.lineTo(-14, 34);
        ctx.lineTo(6, 0);
        ctx.lineTo(-14, -34);
        ctx.closePath();
        ctx.fill();
        ctx.translate(26, 0);
      }
      ctx.restore();
    }
  }

  drawSkids(ctx, game) {
    if (game.skids.length === 0) return;
    ctx.fillStyle = 'rgba(20,18,16,0.55)';
    for (const s of game.skids) {
      ctx.globalAlpha = Math.min(0.6, s.life * 0.6);
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawParticles(ctx, game) {
    for (const pt of game.particles) {
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawCar(ctx, car, isPlayer) {
    const spec = car.spec;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Soft shadow, offset down-right.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 24, 13, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    // Drift: the body yaws a touch more than the direction of travel.
    const L = 46; const W = 24;
    ctx.fillStyle = spec.dark;
    ctx.beginPath();
    if (spec.shape === 'wedge') {
      ctx.moveTo(L / 2, 0); ctx.lineTo(L / 2 - 12, -W / 2); ctx.lineTo(-L / 2 + 6, -W / 2 + 3);
      ctx.lineTo(-L / 2, 0); ctx.lineTo(-L / 2 + 6, W / 2 - 3); ctx.lineTo(L / 2 - 12, W / 2);
    } else if (spec.shape === 'boxy') {
      ctx.roundRect(-L / 2, -W / 2, L, W, 6);
    } else {
      ctx.moveTo(L / 2 + 4, 0); ctx.lineTo(L / 2 - 14, -W / 2 + 2); ctx.lineTo(-L / 2 + 2, -W / 2 + 5);
      ctx.lineTo(-L / 2 + 2, W / 2 - 5); ctx.lineTo(L / 2 - 14, W / 2 - 2);
    }
    ctx.closePath();
    ctx.fill();
    // Cabin + windshield.
    ctx.fillStyle = 'rgba(20,28,38,0.92)';
    ctx.beginPath();
    if (spec.shape === 'boxy') ctx.roundRect(-6, -9, 18, 18, 4);
    else ctx.ellipse(2, 0, 11, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Racing stripe and number.
    ctx.fillStyle = spec.accent;
    ctx.fillRect(-L / 2 + 2, -2.5, L - 4, 5);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-L / 2 + 12, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), -L / 2 + 12, 0.5);
    // Headlights.
    ctx.fillStyle = '#fff8c9';
    ctx.fillRect(L / 2 - 3, -W / 2 + 3, 3, 5);
    ctx.fillRect(L / 2 - 3, W / 2 - 8, 3, 5);
    ctx.restore();
    if (isPlayer) {
      // A small marker so the eye never loses its own car in the pack.
      ctx.save();
      ctx.translate(car.x, car.y - 34);
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 10); ctx.lineTo(-8, -4); ctx.lineTo(8, -4);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (car.scrapeT > 0) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SCRAPE!', 0, -40);
      ctx.restore();
    }
  }

  drawSpeedLines(ctx, game) {
    const p = game.player;
    const frac = Math.min(1, Math.abs(p.speed) / p.spec.topSpeed);
    if (game.phase !== 'race' || frac < 0.55 || p.offTrack) return;
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${(frac - 0.55) * 1.1})`;
    ctx.lineWidth = 2;
    const n = Math.floor(frac * 14);
    for (let i = 0; i < n; i++) {
      const y = ((i * 197 + Math.floor(game.time * 900)) % 720);
      const x = i % 2 === 0 ? 8 : VIEW.width - 40;
      const len = 30 + frac * 50;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- HUD ----

  panel(ctx, x, y, w, h, alpha = 0.82) {
    ctx.fillStyle = `rgba(12,14,18,${alpha})`;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  drawHUD(game) {
    const ctx = this.ctx;
    const p = game.player;
    const pos = game.playerPosition();
    const lap = Math.min(p.lap, TOTAL_LAPS);
    // Top-left: lap, position, time.
    this.panel(ctx, 16, 14, 300, 92);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`LAP ${lap}/${TOTAL_LAPS}`, 30, 46);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`${pos}${pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'} / 4`, 190, 46);
    ctx.fillStyle = '#c9d2dc';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(`TIME ${game.formatTime(game.raceT)}`, 30, 76);
    const best = p.bestLap ?? game.bestLapEver;
    ctx.fillText(`BEST ${best ? game.formatTime(best) : '--:--.---'}`, 30, 96 - 8 + 8);
    // Top-right: the speed readout — big, impossible to miss.
    const kmh = Math.round(Math.abs(p.speed) * KMH_PER_PX);
    this.panel(ctx, VIEW.width - 236, 14, 220, 92);
    ctx.textAlign = 'right';
    ctx.fillStyle = p.onPad ? '#39d5ff' : '#fff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(String(kmh), VIEW.width - 84, 62);
    ctx.fillStyle = '#c9d2dc';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('km/h', VIEW.width - 30, 62);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(VIEW.width - 222, 76, 192, 8);
    ctx.fillStyle = p.onPad ? '#39d5ff' : '#ffd23f';
    ctx.fillRect(VIEW.width - 222, 76, 192 * Math.min(1, Math.abs(p.speed) / p.spec.topSpeed), 8);
    if (p.offTrack) {
      ctx.fillStyle = '#ff9a3d';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — SLOW!', VIEW.width - 126, 100 - 4 + 4);
    }
    // Bottom-left: minimap with the track and every car as a dot.
    this.drawMinimap(ctx, game);
    // Bottom-centre: lap times so far.
    if (p.lapTimes.length > 0) {
      const txt = p.lapTimes.map((t, i) => `L${i + 1} ${game.formatTime(t)}`).join('   ');
      this.panel(ctx, VIEW.width / 2 - 150, VIEW.height - 44, 300, 30, 0.7);
      ctx.fillStyle = '#e8edf2';
      ctx.font = '15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(txt, VIEW.width / 2, VIEW.height - 23);
    }
    // Centre messages.
    if (game.messageT > 0 && game.message) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 40px system-ui, sans-serif';
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 6;
      ctx.strokeText(game.message, VIEW.width / 2, 170);
      ctx.fillText(game.message, VIEW.width / 2, 170);
    }
    if (game.wrongWayT > 1) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillStyle = Math.floor(game.time * 4) % 2 === 0 ? '#ff4d3d' : '#fff';
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 6;
      ctx.strokeText('WRONG WAY!', VIEW.width / 2, 220);
      ctx.fillText('WRONG WAY!', VIEW.width / 2, 220);
    }
    if (p.drifting) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillStyle = '#39d5ff';
      ctx.fillText('DRIFT!', VIEW.width / 2, VIEW.height - 64);
    }
  }

  drawMinimap(ctx, game) {
    const track = game.track;
    const b = track.bounds;
    const mw = 230; const mh = 132;
    const x0 = 16; const y0 = VIEW.height - mh - 16;
    this.panel(ctx, x0, y0, mw, mh, 0.78);
    const sx = (mw - 20) / (b.maxX - b.minX);
    const sy = (mh - 20) / (b.maxY - b.minY);
    const s = Math.min(sx, sy);
    const ox = x0 + 10 + ((mw - 20) - (b.maxX - b.minX) * s) / 2;
    const oy = y0 + 10 + ((mh - 20) - (b.maxY - b.minY) * s) / 2;
    const map = (x, y) => [ox + (x - b.minX) * s, oy + (y - b.minY) * s];
    ctx.beginPath();
    const pts = track.points;
    pts.forEach((pt, i) => {
      const [mx, my] = map(pt.x, pt.y);
      if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
    });
    ctx.closePath();
    ctx.strokeStyle = '#f5f2e8';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#43484f';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const car of game.cars) {
      const [mx, my] = map(car.x, car.y);
      ctx.fillStyle = car.isPlayer ? '#ffd23f' : car.spec.color;
      ctx.beginPath();
      ctx.arc(mx, my, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  drawCountdown(game) {
    const ctx = this.ctx;
    const step = game.countdownStep;
    const label = step < 3 ? String(3 - step) : 'GO!';
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(10,10,12,0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.restore();
    // Three lights, then green.
    const cy = 300;
    for (let i = 0; i < 3; i++) {
      const lx = VIEW.width / 2 - 90 + i * 90;
      ctx.beginPath();
      ctx.arc(lx, cy - 60, 30, 0, Math.PI * 2);
      ctx.fillStyle = i <= step ? '#ff3b30' : '#3a3f47';
      ctx.fill();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.font = 'bold 110px system-ui, sans-serif';
    ctx.fillStyle = step >= 3 ? '#39d957' : '#fff';
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineWidth = 10;
    ctx.strokeText(label, VIEW.width / 2, cy + 130);
    ctx.fillText(label, VIEW.width / 2, cy + 130);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = '#e8edf2';
    ctx.fillText('Hold UP / W to launch — brake early for the hairpin', VIEW.width / 2, cy + 175);
  }

  drawPaused(game) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(8,10,14,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, 330);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = '#c9d2dc';
    ctx.fillText('P / Enter — resume      R — restart      M — mute', VIEW.width / 2, 380);
  }

  drawFinish(game) {
    const ctx = this.ctx;
    const r = game.results;
    ctx.fillStyle = 'rgba(8,10,14,0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const cx = VIEW.width / 2;
    const ord = ['1st', '2nd', '3rd', '4th'][r.position - 1];
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(r.position === 1 ? 'YOU WIN!' : `FINISHED ${ord.toUpperCase()}`, cx, 170);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${TRACKS[game.trackIndex].name}  ·  ${CARS[game.carIndex].name}`, cx, 215);
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillStyle = '#e8edf2';
    ctx.fillText(`Total time ${game.formatTime(r.total)}      Best lap ${game.formatTime(r.best)}`, cx, 255);
    // Standings table.
    const y0 = 300;
    ctx.font = '20px system-ui, sans-serif';
    r.standings.forEach((s, i) => {
      const y = y0 + i * 40;
      ctx.textAlign = 'left';
      ctx.fillStyle = s.name === 'YOU' ? '#ffd23f' : '#fff';
      ctx.fillText(`${i + 1}.  ${s.name}`, cx - 220, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#c9d2dc';
      const gapM = Math.max(0, Math.round(r.standings[0].progress - s.progress));
      ctx.fillText(s.total !== null ? game.formatTime(s.total) : `+${gapM} m behind`, cx + 220, y);
    });
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = '#c9d2dc';
    ctx.textAlign = 'center';
    ctx.fillText('ENTER — back to title      R — race again', cx, y0 + 4 * 40 + 40);
  }

  // ---- title screen ----

  drawTitleBackdrop(game) {
    const ctx = this.ctx;
    // The track from above, cars sitting on the grid, dimmed under the menu.
    const track = game.track;
    const b = track.bounds;
    const s = Math.min(VIEW.width / (b.maxX - b.minX), VIEW.height / (b.maxY - b.minY)) * 0.98;
    const ox = (VIEW.width - (b.maxX - b.minX) * s) / 2 - b.minX * s;
    const oy = (VIEW.height - (b.maxY - b.minY) * s) / 2 - b.minY * s;
    ctx.fillStyle = track.def.grass;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(s, s);
    ctx.globalAlpha = 0.85;
    this.drawTrack(ctx, track);
    for (const car of game.cars) this.drawCar(ctx, car, false);
    ctx.restore();
    ctx.fillStyle = 'rgba(10,12,16,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  drawTitle(game) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('DUSTLINE RALLY', VIEW.width / 2, 150);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('CANYON RUSH  ·  3 laps  ·  4 cars  ·  1 dusty crown', VIEW.width / 2, 196);
    ctx.fillStyle = '#e8edf2';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Pick a track and a car — click, or use the arrow keys. ENTER starts the race.', VIEW.width / 2, 232);
    ctx.fillText('UP / W accelerate · DOWN / S brake · LEFT / RIGHT steer · SPACE drift · P pause · M mute', VIEW.width / 2, 262);
    // Track cards.
    TRACKS.forEach((t, i) => {
      const box = game.titleBox('track', i);
      const sel = i === game.trackIndex;
      this.panel(ctx, box.x, box.y, box.w, box.h, sel ? 0.95 : 0.7);
      if (sel) {
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(box.x, box.y, box.w, box.h, 10);
        ctx.stroke();
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = sel ? '#ffd23f' : '#fff';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(t.name, box.x + 16, box.y + 32);
      ctx.fillStyle = '#c9d2dc';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText(t.tagline, box.x + 16, box.y + 58);
    });
    // Car cards.
    CARS.forEach((c, i) => {
      const box = game.titleBox('car', i);
      const sel = i === game.carIndex;
      this.panel(ctx, box.x, box.y, box.w, box.h, sel ? 0.95 : 0.7);
      if (sel) {
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(box.x, box.y, box.w, box.h, 10);
        ctx.stroke();
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(box.x + 30, box.y + 38, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = sel ? '#fff' : '#e8edf2';
      ctx.font = 'bold 19px system-ui, sans-serif';
      ctx.fillText(c.name, box.x + 52, box.y + 33);
      ctx.fillStyle = '#c9d2dc';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText(`${c.maker} · top ${Math.round(c.topSpeed * KMH_PER_PX)} km/h`, box.x + 52, box.y + 58);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,210,63,0.16)';
    ctx.beginPath();
    ctx.roundRect(440, 612, 400, 44, 22);
    ctx.fill();
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER TO RACE', VIEW.width / 2, 643);
    ctx.fillStyle = '#9aa7b4';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('T — watch the AI demo drive      Best lap ' + (game.bestLapEver ? game.formatTime(game.bestLapEver) : '--:--.---'), VIEW.width / 2, 672);
  }
}
