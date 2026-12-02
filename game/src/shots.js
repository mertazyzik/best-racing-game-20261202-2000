// Deterministic staging for screenshots: ?shot=title|race|drift|finish poses
// the game with a fixed state so each screenshot is reproducible and shows a
// different face of the game. Real renders of the game's own code — the race
// is frozen mid-frame, not composited.
import { TOTAL_LAPS } from './config.js';
import { pointAt } from './track.js';

function placeOnTrack(game, car, s, lateral, speed) {
  const p = pointAt(game.track, s);
  car.x = p.x + -p.ty * lateral;
  car.y = p.y + p.tx * lateral;
  car.angle = p.angle;
  car.speed = speed;
  car.slideX = 0; car.slideY = 0;
  car.s = ((s % game.track.length) + game.track.length) % game.track.length;
  car.progress = car.s;
  car.totalProgress = car.s;
  car.trackIndex = 0;
}

export function applyShot(game, shot) {
  const L = game.track.length;
  if (shot === 'title') {
    game.phase = 'title';
    game.trackIndex = 0;
    game.carIndex = 0;
    game.setupRace();
    return;
  }
  game.phase = 'race';
  game.raceT = 84.6;
  const [r1, r2, r3, p] = game.cars;
  if (shot === 'race') {
    // Lap 2, mid-pack fight through the sweeper: rivals nose-to-tail with
    // the player, speed high, boost pad ahead.
    const s = L * 0.58;
    placeOnTrack(game, r1, s + 95, -28, 540);
    placeOnTrack(game, r2, s + 40, 26, 520);
    placeOnTrack(game, r3, s - 55, -10, 505);
    placeOnTrack(game, p, s - 10, 8, 560);
    p.lap = 2; p.lapTimes = [58.214]; p.bestLap = 58.214;
    p.onPad = false;
    r1.lap = 2; r2.lap = 2; r3.lap = 2;
    r1.totalProgress = r1.progress = L + r1.s;
    r2.totalProgress = r2.progress = L + r2.s;
    r3.totalProgress = r3.progress = L + r3.s;
    p.totalProgress = p.progress = L + p.s;
    game.updatePositions();
    game.setMessage('', 0);
    return;
  }
  if (shot === 'drift') {
    // Hairpin, handbrake held: the player slides wide with fresh skid marks
    // behind it and a rival closing on the inside line.
    const s = L * 0.14;
    placeOnTrack(game, r1, s + 60, -30, 380);
    placeOnTrack(game, r2, s - 120, 30, 360);
    placeOnTrack(game, r3, s - 260, 0, 340);
    placeOnTrack(game, p, s, 20, 400);
    p.angle += 0.42; // nose turned in further than the car travels
    p.drifting = true;
    p.slideX = 150; p.slideY = -90;
    p.lap = 1; p.lapTimes = [];
    r1.lap = 1; r2.lap = 1; r3.lap = 1;
    r1.totalProgress = r1.progress = r1.s;
    r2.totalProgress = r2.progress = r2.s;
    r3.totalProgress = r3.progress = r3.s;
    p.totalProgress = p.progress = p.s;
    // Fresh skid marks curving through the corner behind the player.
    const back = pointAt(game.track, s - 130);
    for (let i = 0; i < 26; i++) {
      const q = pointAt(game.track, s - 130 + i * 5);
      game.skids.push({ x: q.x - q.ty * 14, y: q.y + q.tx * 14, life: 0.9 });
      game.skids.push({ x: q.x - q.ty * -12, y: q.y + q.tx * -12, life: 0.9 });
    }
    void back;
    game.updatePositions();
    game.setMessage('DRIFT!', 0.1);
    game.messageT = 10; // keep the drift callout visible in the frozen frame
    return;
  }
  if (shot === 'finish') {
    // The chequered flag: the player crosses the line first on the final lap.
    const s = L - 30;
    placeOnTrack(game, r1, s - 90, -28, 500);
    placeOnTrack(game, r2, s - 190, 26, 480);
    placeOnTrack(game, r3, s - 320, 0, 460);
    placeOnTrack(game, p, s + 5, 8, 610);
    p.lap = TOTAL_LAPS;
    p.lapTimes = [58.214, 57.481, 57.902];
    p.bestLap = 57.481;
    r1.lap = TOTAL_LAPS; r2.lap = TOTAL_LAPS; r3.lap = TOTAL_LAPS;
    r1.totalProgress = r1.progress = 2 * L + r1.s;
    r2.totalProgress = r2.progress = 2 * L + r2.s;
    r3.totalProgress = r3.progress = 2 * L + r3.s;
    p.totalProgress = p.progress = 2 * L + p.s;
    game.updatePositions();
    game.raceT = 173.597;
    game.results = {
      position: 1,
      total: 173.597,
      laps: [58.214, 57.481, 57.902],
      best: 57.481,
      standings: [
        { name: 'YOU', total: 173.597, progress: p.totalProgress },
        { name: 'ORLA', total: null, progress: r1.totalProgress },
        { name: 'BRAM', total: null, progress: r2.totalProgress },
        { name: 'SABLE', total: null, progress: r3.totalProgress },
      ],
    };
    game.phase = 'finish';
    return;
  }
  // Default: plain mid-race.
  game.phase = 'race';
}
