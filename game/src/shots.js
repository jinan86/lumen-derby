// Deterministic screenshot scenes. Each one stages the world (demo mode,
// both teams AI) to one exact frame, so the same seed always produces the
// same picture. Used by main.js in `?shot=` mode only.
import { startMatch, stepWorld, onGoal } from './world.js';
import { goalTarget } from './ai.js';
import { PITCH } from './config.js';

const DT = 1 / 60;

function run(world, seconds, untilPhase = null) {
  const steps = Math.ceil(seconds / DT);
  for (let i = 0; i < steps; i++) {
    stepWorld(world, DT, {});
    if (untilPhase && world.phase === untilPhase) break;
  }
}

export function stageShot(name, world) {
  if (name === 'start') {
    // Title screen over the lined-up teams, after 5 s idle.
    run(world, 5);
    return;
  }
  if (name === 'play') {
    // Mid-match: 47.4 s of demo, then run on until play resumes (a goal
    // banner in between must not be the shot).
    startMatch(world);
    run(world, 47.4);
    run(world, 30, 'play');
    return;
  }
  if (name === 'goal') {
    // Play until a goal (cap 150 s), then 1.2 s into the banner.
    startMatch(world);
    let t = 0;
    while (world.phase !== 'goal' && t < 150) {
      stepWorld(world, DT, {});
      t += DT;
    }
    if (world.phase !== 'goal') {
      // Fallback: a point-blank shot LUMEN cannot miss (parry disabled).
      const goal = goalTarget(world, 'lumen');
      const ball = world.ball;
      ball.owner = null;
      ball.receiver = null;
      ball.x = goal.x + (goal.x > PITCH.x + PITCH.w / 2 ? -140 : 140);
      ball.y = goal.y;
      ball.z = 0;
      ball.vx = goal.x > ball.x ? 780 : -780;
      ball.vy = 0;
      ball.vz = 0;
      ball.parryDone = true;
      let guard = 0;
      while (world.phase !== 'goal' && guard < 600) {
        stepWorld(world, DT, {});
        guard++;
      }
      if (world.phase !== 'goal') onGoal(world, 'lumen');
    }
    run(world, 1.2);
    return;
  }
  if (name === 'end') {
    // The whole match through the full-time whistle (cap 320 s).
    startMatch(world);
    let t = 0;
    while (world.phase !== 'fulltime' && t < 320) {
      stepWorld(world, DT, {});
      t += DT;
    }
    return;
  }
  throw new Error(`unknown shot: ${name}`);
}
