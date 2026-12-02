// Kestrel Ridge Grand Prix — input.
// One file, one job: keyboard and mouse, turned into a drive input and a
// stream of clicks the menus can answer. The game never reads keys itself.
'use strict';

const Input = {
  keys: {},
  mouseX: 0,
  mouseY: 0,
  clicks: [],
  _pressed: {},

  init(canvas) {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!this.keys[e.key]) this._pressed[e.key] = true;
      this.keys[e.key] = true;
      AudioSys.ensure();
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.key] = false;
    });
    window.addEventListener('blur', () => {
      this.keys = {};
    });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * CONFIG.viewWidth;
      this.mouseY = ((e.clientY - r.top) / r.height) * CONFIG.viewHeight;
    });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * CONFIG.viewWidth;
      this.mouseY = ((e.clientY - r.top) / r.height) * CONFIG.viewHeight;
      this.clicks.push({ x: this.mouseX, y: this.mouseY });
      AudioSys.ensure();
    });
  },

  /** True only on the frame the key went down. */
  pressed(key) {
    return !!this._pressed[key];
  },

  endFrame() {
    this._pressed = {};
    this.clicks.length = 0;
  },

  /** Steering + pedals from the keys: { throttle, steer, brake, handbrake }. */
  drive() {
    const k = this.keys;
    const up = k.ArrowUp || k.w || k.W;
    const down = k.ArrowDown || k.s || k.S;
    const left = k.ArrowLeft || k.a || k.A;
    const right = k.ArrowRight || k.d || k.D;
    return {
      throttle: up ? 1 : down ? -1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      brake: !!down,
      handbrake: !!k[' '] || !!k.Shift,
    };
  },
};
