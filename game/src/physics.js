// Movement, collisions and ball flight. Pure functions over positions and
// velocities — no DOM, no rng, no game rules beyond the bounce. The world
// owns goals, tackles and pickups; this module only moves things.
import { PITCH, GOAL, TUNING, goalMouth } from './config.js';

const R = TUNING.playerRadius;

// Steer a player's velocity toward a target velocity, then integrate.
// The exponential approach keeps movement smooth without overshoot.
export function acceleratePlayer(p, tx, ty, dt) {
  const k = 1 - Math.exp(-12 * dt);
  p.vx += (tx - p.vx) * k;
  p.vy += (ty - p.vy) * k;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

export function clampPlayerToPitch(p) {
  p.x = Math.min(PITCH.x + PITCH.w - R, Math.max(PITCH.x + R, p.x));
  p.y = Math.min(PITCH.y + PITCH.h - R, Math.max(PITCH.y + R, p.y));
}

// Push overlapping players apart so nobody stands inside a teammate.
// Several passes converge the pile instead of leaving the last pair
// overlapping (a single pass is order-dependent: whichever pair is
// resolved last keeps its overlap, which used to decide tackles).
export function resolvePlayerCollisions(players) {
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (let i = 0; i < players.length; i++) {
      for (let j = i + 1; j < players.length; j++) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = R * 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
}

// Launch the ball. `lift` is the initial vertical speed; gravity in
// updateBall brings it back down, so a shot visibly rises then drops.
export function kickBall(ball, dx, dy, speed, lift) {
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = lift;
  ball.owner = null;
  ball.receiver = null;
  ball.parryDone = false;
}

// Step a loose ball one frame. Returns 'left' or 'right' when the ball
// crosses that goal line inside the mouth and under the bar — i.e. a goal
// at that end (the world maps the end to the team attacking it).
export function updateBall(ball, dt) {
  const mouth = goalMouth();
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Vertical flight: gravity pulls the ball down, the ground bounces it.
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= TUNING.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = ball.vz < -80 ? -ball.vz * 0.45 : 0;
    }
  }
  // Rolling / air drag.
  const friction = ball.z > 0 ? TUNING.ballFrictionAir : TUNING.ballFrictionGround;
  const damp = Math.exp(-friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }
  // Top / bottom touchlines: bounce back in.
  if (ball.y < PITCH.y + TUNING.ballRadius) {
    ball.y = PITCH.y + TUNING.ballRadius;
    ball.vy = -ball.vy * 0.55;
  }
  if (ball.y > PITCH.y + PITCH.h - TUNING.ballRadius) {
    ball.y = PITCH.y + PITCH.h - TUNING.ballRadius;
    ball.vy = -ball.vy * 0.55;
  }
  // Goal lines. Inside the mouth and under the bar: a goal. Over the bar:
  // the crossbar knocks it back. Outside the mouth: the wall behind the
  // goal (the stands) bounces it back in.
  if (ball.x < PITCH.x) {
    if (ball.y > mouth.top && ball.y < mouth.bottom) {
      if (ball.z < GOAL.barZ) return 'left';
      ball.x = PITCH.x;
      ball.vx = -ball.vx * 0.35;
      ball.vz = -Math.abs(ball.vz) * 0.4;
    } else {
      ball.x = PITCH.x;
      ball.vx = -ball.vx * 0.5;
    }
  }
  if (ball.x > PITCH.x + PITCH.w) {
    if (ball.y > mouth.top && ball.y < mouth.bottom) {
      if (ball.z < GOAL.barZ) return 'right';
      ball.x = PITCH.x + PITCH.w;
      ball.vx = -ball.vx * 0.35;
      ball.vz = -Math.abs(ball.vz) * 0.4;
    } else {
      ball.x = PITCH.x + PITCH.w;
      ball.vx = -ball.vx * 0.5;
    }
  }
  return null;
}
