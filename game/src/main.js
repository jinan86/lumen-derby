// Entry point: canvas setup, the interactive loop, and `?shot=` mode.
// In shot mode one frame is staged and drawn, `window.__shotReady` is set,
// and there is no loop — headless Chrome screenshots that single frame.
import { createWorld, stepWorld } from './world.js';
import { drawGame } from './render.js';
import { stageShot } from './shots.js';
import { InputTracker } from './input.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 7) || 7;
const shot = params.get('shot');

if (shot) {
  const world = createWorld(seed, { demo: true });
  stageShot(shot, world);
  drawGame(ctx, world);
  if (statusEl) statusEl.textContent = world.status;
  window.__shotReady = true;
} else {
  const world = createWorld((Date.now() % 100000) | 0, { demo: false });
  const input = new InputTracker();
  input.attach(canvas);
  const sounds = new SoundBank();
  let last = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const mv = input.moveVector();
    const cmd = {
      mx: mv.x,
      my: mv.y,
      sprint: input.down('ShiftLeft') || input.down('ShiftRight'),
      pass: input.pressed('KeyX') || input.pressed('KeyK'),
      shoot: input.pressed('Space') || input.pressed('KeyJ'),
      click: input.consumeClick(),
      mouseY: input.mouseY,
      switch: input.pressed('Tab'),
      kickoff: input.pressed('Enter'),
      pause: input.pressed('KeyP'),
      restart: input.pressed('KeyR'),
    };
    if (cmd.pause && (world.phase === 'play' || world.phase === 'countdown')) {
      world.paused = !world.paused;
    }
    stepWorld(world, dt, cmd);
    for (const s of world.sfx.splice(0)) sounds.play(s);
    if (statusEl) statusEl.textContent = world.status;
    drawGame(ctx, world);
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
