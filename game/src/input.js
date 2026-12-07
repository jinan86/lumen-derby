// Keyboard + mouse state for the interactive game. The tracker only records
// raw state; the world decides what a press means. `pressed` is edge
// triggered: it is true for exactly one frame after the key goes down, so
// holding Space fires one shot, not one per frame.
export class InputTracker {
  constructor() {
    this.keys = new Set();
    this.prevKeys = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.click = null;
    this.attached = false;
  }

  attach(canvas) {
    if (this.attached) return;
    this.attached = true;
    const scale = () => {
      const r = canvas.getBoundingClientRect();
      return { x: r.width / canvas.width, y: r.height / canvas.height, left: r.left, top: r.top };
    };
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
    canvas.addEventListener('mousemove', (e) => {
      const s = scale();
      this.mouseX = (e.clientX - s.left) / s.x;
      this.mouseY = (e.clientY - s.top) / s.y;
    });
    canvas.addEventListener('mousedown', (e) => {
      const s = scale();
      this.mouseX = (e.clientX - s.left) / s.x;
      this.mouseY = (e.clientY - s.top) / s.y;
      this.click = { x: this.mouseX, y: this.mouseY };
    });
  }

  down(code) {
    return this.keys.has(code);
  }

  pressed(code) {
    return this.keys.has(code) && !this.prevKeys.has(code);
  }

  // WASD or arrow keys, normalised to length 1.
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  consumeClick() {
    const c = this.click;
    this.click = null;
    return c;
  }

  endFrame() {
    this.prevKeys = new Set(this.keys);
  }
}
