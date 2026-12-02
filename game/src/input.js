// Keyboard + mouse input. Arrows or WASD drive, Space is the handbrake,
// Enter confirms, P pauses, M mutes, R restarts, D runs the title demo.
// The mouse picks a track and a car on the title screen and clicks buttons.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;
export const ACTION_DEMO = 16;

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.actions = 0;
    this.mouse = { x: 0, y: 0, down: false };
    this.clickQueue = [];
    this._down = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Enter' || e.code === 'Space') this.actions |= ACTION_CONFIRM;
      if (e.code === 'KeyP' || e.code === 'Escape') this.actions |= ACTION_PAUSE;
      if (e.code === 'KeyM') this.actions |= ACTION_MUTE;
      if (e.code === 'KeyR') this.actions |= ACTION_RESTART;
      if (e.code === 'KeyT') this.actions |= ACTION_DEMO;
    };
    this._up = (e) => this.keys.delete(e.code);
    this._move = (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    };
    this._click = (e) => {
      this._move(e);
      // A queue, not a flag: two fast clicks must not collapse into one.
      this.clickQueue.push({ x: this.mouse.x, y: this.mouse.y });
      this.mouse.down = true;
    };
    this._release = () => { this.mouse.down = false; };
    window.addEventListener('keydown', this._down);
    window.addEventListener('keyup', this._up);
    canvas.addEventListener('mousemove', this._move);
    canvas.addEventListener('mousedown', this._click);
    window.addEventListener('mouseup', this._release);
    // NOTE: a canvas click is NOT a confirm here — on the title screen a
    // click picks a card, and confirming by click has its own start button.
    // Enter / Space confirm everywhere.
  }

  takeActions() {
    const a = this.actions;
    this.actions = 0;
    return a;
  }

  takeClick() {
    return this.clickQueue.shift() ?? null;
  }

  /** Driving state for this frame: throttle, steering -1..1, brake, drift. */
  drive() {
    const k = this.keys;
    const up = k.has('ArrowUp') || k.has('KeyW');
    const down = k.has('ArrowDown') || k.has('KeyS');
    const left = k.has('ArrowLeft') || k.has('KeyA');
    const right = k.has('ArrowRight') || k.has('KeyD');
    return {
      throttle: up,
      brake: down,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      drift: k.has('Space'),
    };
  }

  get down() {
    return this.keys;
  }
}
