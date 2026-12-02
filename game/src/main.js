// DUSTLINE RALLY — bootstrap and the 60fps loop. Fixed 1/60 s steps keep the
// physics identical on any machine; a slow frame catches up, a stalled tab
// drops time instead of replaying it. ?shot=title|race|drift|finish stages
// one frozen scene for a screenshot and sets window.__shotReady.
import { Game } from './game.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { applyShot } from './shots.js';
import { STEP } from './config.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const input = new Input(canvas);
const game = new Game(canvas, input);
const renderer = new Renderer(canvas);

// Test hooks: the headless playtest drives and inspects the game through these.
window.__game = game;
window.__input = input;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  game.setupRace();
  applyShot(game, shot);
  game.frozen = true;
  // Paint twice so the first frame is fully settled, then signal readiness.
  let painted = 0;
  const paint = () => {
    renderer.draw(game);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  let last = performance.now();
  let accumulator = 0;
  const MAX_FRAME = 0.25;
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    try {
      while (accumulator >= STEP) {
        game.update(STEP);
        accumulator -= STEP;
      }
    } catch (err) {
      // One bad step must never freeze the game: report it and keep going.
      console.error(err);
      accumulator = 0;
    }
    renderer.draw(game);
    // Screen readers hear the big moments, not every frame.
    if (game.phase === 'race' && game.message) status.textContent = game.message;
  }
  status.textContent = 'DUSTLINE RALLY. Pick a track and a car, then press Enter to race.';
  requestAnimationFrame(frame);
}
