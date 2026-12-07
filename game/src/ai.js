// The brains: keeper positioning, pressing, formation anchors, and the
// ball carrier's dribble / pass / shoot decisions. Every decision is a pure
// read of the world plus the world's rng — no hidden state.
import { PITCH, TUNING, dist, goalCenterY } from './config.js';
import { rngRange, rngChance } from './random.js';

// The goal a team is attacking right now (swaps at half time).
export function goalTarget(world, teamKey) {
  const dir = world.attack[teamKey];
  return { x: dir === 1 ? PITCH.x + PITCH.w : PITCH.x, y: goalCenterY() };
}

// The goal line a team is defending.
export function ownGoalX(world, teamKey) {
  const dir = world.attack[teamKey];
  return dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
}

export function nearestOpponent(world, player, maxDist = Infinity) {
  let best = null;
  let bestD = maxDist;
  for (const p of world.players) {
    if (p.team === player.team) continue;
    const d = dist(player.x, player.y, p.x, p.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best === null ? null : { player: best, dist: bestD };
}

export function nearestTeammate(world, player, maxDist = Infinity) {
  let best = null;
  let bestD = maxDist;
  for (const p of world.players) {
    if (p.team !== player.team || p === player) continue;
    const d = dist(player.x, player.y, p.x, p.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best === null ? null : { player: best, dist: bestD };
}

// The most open teammate upfield: forward progress plus how much space
// they have, minus a small penalty for distance. The keeper is only ever
// a last resort.
export function bestPassTarget(world, player) {
  const dir = world.attack[player.team];
  let best = null;
  let bestScore = -Infinity;
  for (const p of world.players) {
    if (p.team !== player.team || p === player) continue;
    const forward = (p.x - player.x) * dir;
    const opp = nearestOpponent(world, p);
    const openness = opp ? opp.dist : 400;
    const d = dist(player.x, player.y, p.x, p.y);
    let score = forward * 0.9 + openness * 1.1 - d * 0.25;
    if (p.role === 'gk') score -= 500;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

// Where a player stands when they have no urgent job: their formation
// anchor, shifted a little toward the ball so the shape breathes, and
// pushed upfield when their team has the ball.
export function anchorPosition(world, player) {
  const dir = world.attack[player.team];
  const u = dir === 1 ? player.home.u : 1 - player.home.u;
  let x = PITCH.x + u * PITCH.w;
  let y = PITCH.y + player.home.v * PITCH.h;
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  x += (world.ball.x - cx) * 0.16;
  y += (world.ball.y - cy) * 0.16;
  const carrier = world.ball.owner;
  if (carrier && carrier.team === player.team && player !== carrier) {
    x += dir * 55;
  }
  return { x, y };
}

function toward(px, py, tx, ty) {
  const dx = tx - px;
  const dy = ty - py;
  const len = Math.hypot(dx, dy);
  if (len < 1) return { moveX: 0, moveY: 0 };
  return { moveX: dx / len, moveY: dy / len };
}

function decideKeeper(world, player) {
  const ball = world.ball;
  const dir = world.attack[player.team];
  const ownX = ownGoalX(world, player.team);
  const gx = ownX + dir * -16;
  const mouthTop = goalCenterY() - 75;
  const mouthBottom = goalCenterY() + 75;
  const ballY = Math.min(mouthBottom - 6, Math.max(mouthTop + 6, ball.y));
  // A fast loose ball heading for our goal: rush out to cut it off,
  // aiming at where it will cross our line, not where it is now.
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const headingHome = (ball.vx < 0 && ownX < PITCH.x + PITCH.w / 2) || (ball.vx > 0 && ownX > PITCH.x + PITCH.w / 2);
  if (!ball.owner && ballSpeed > 300 && headingHome && dist(player.x, player.y, ball.x, ball.y) < 340) {
    const t = Math.abs((ownX - ball.x) / (ball.vx || 1));
    const iy = Math.min(goalCenterY() + 75, Math.max(goalCenterY() - 75, ball.y + ball.vy * Math.min(t, 0.6)));
    const ix = ownX + (dir === 1 ? 24 : -24) + (ball.x - ownX) * 0.12;
    const m = toward(player.x, player.y, ix, iy);
    return { ...m, sprint: true, action: null, shootAimY: null };
  }
  // Otherwise hold the line, tracking the ball across the mouth.
  const tx = gx + (ball.x - ownX) * 0.06;
  const ty = goalCenterY() + (ballY - goalCenterY()) * 0.75;
  return { ...toward(player.x, player.y, tx, ty), sprint: false, action: null, shootAimY: null };
}

// One decision per player per frame. Returns movement (unit vector),
// whether to sprint, and at most one action: 'pass' or 'shoot'.
export function decideAi(world, player) {
  const rng = world.rng;
  const ball = world.ball;
  if (player.role === 'gk') return decideKeeper(world, player);

  const goal = goalTarget(world, player.team);
  const carrier = ball.owner;

  // I am the intended receiver of a pass: run onto the ball.
  if (!carrier && ball.receiver === player) {
    const m = toward(player.x, player.y, ball.x + ball.vx * 0.15, ball.y + ball.vy * 0.15);
    return { ...m, sprint: true, action: null, shootAimY: null };
  }

  // With the ball: dribble at goal, pass when pressed, shoot in range.
  // The carrier holds the ball briefly after receiving it (no instant
  // pass), so a pressing defender can sometimes win a tackle first.
  if (carrier === player) {
    const dGoal = dist(player.x, player.y, goal.x, goal.y);
    const opp = nearestOpponent(world, player);
    const pressure = opp ? opp.dist : 999;
    const held = world.time - (ball.ownedSince || 0);
    if (dGoal < TUNING.aiShootRange && held > 0.25) {
      const m = toward(player.x, player.y, goal.x, goal.y);
      return { ...m, sprint: false, action: 'shoot', shootAimY: goal.y + rngRange(rng, -TUNING.aiShootError, TUNING.aiShootError) };
    }
    if (pressure < TUNING.aiPassPressure && held > 0.3 && rngChance(rng, 0.85)) {
      const m = toward(player.x, player.y, goal.x, goal.y);
      return { ...m, sprint: false, action: 'pass', shootAimY: null };
    }
    // Dribble at the goal, but veer around the nearest defender instead of
    // running straight into them: blend the goal direction with a push
    // away from the closest opponent while they are near.
    const weave = Math.sin(world.time * 1.3 + player.num * 1.7) * 46;
    let mx = goal.x - player.x;
    let my = goal.y + weave - player.y;
    const mlen = Math.hypot(mx, my) || 1;
    mx /= mlen;
    my /= mlen;
    if (pressure < 120) {
      const away = nearestOpponent(world, player);
      if (away) {
        const ax = player.x - away.player.x;
        const ay = player.y - away.player.y;
        const alen = Math.hypot(ax, ay) || 1;
        mx += (ax / alen) * 0.9;
        my += (ay / alen) * 0.9;
        const nlen = Math.hypot(mx, my) || 1;
        mx /= nlen;
        my /= nlen;
      }
    }
    const m = { moveX: mx, moveY: my };
    return { ...m, sprint: pressure > 120 && player.stamina > 25, action: null, shootAimY: null };
  }

  const outfielders = world.players.filter((p) => p.team === player.team && p.role !== 'gk');
  const rank = outfielders
    .map((p) => ({ p, d: dist(p.x, p.y, ball.x, ball.y) }))
    .sort((a, b) => a.d - b.d)
    .findIndex((e) => e.p === player);

  // Loose ball: the two nearest chase it, the rest hold shape. Chasers
  // sprint from distance but jockey (base speed) once close, so the
  // carrier keeps a chance to beat them instead of being run down flat.
  if (!carrier) {
    if (rank < 2) {
      const d = dist(player.x, player.y, ball.x, ball.y);
      const m = toward(player.x, player.y, ball.x + ball.vx * 0.12, ball.y + ball.vy * 0.12);
      return { ...m, sprint: d > 90 && player.stamina > 30, action: null, shootAimY: null };
    }
    const a = anchorPosition(world, player);
    return { ...toward(player.x, player.y, a.x, a.y), sprint: false, action: null, shootAimY: null };
  }

  // Our ball: push upfield into space off the ball.
  if (carrier.team === player.team) {
    const a = anchorPosition(world, player);
    return { ...toward(player.x, player.y, a.x, a.y), sprint: false, action: null, shootAimY: null };
  }

  // Their ball: the two nearest press the carrier, the rest hold shape.
  if (rank < 2) {
    const d = dist(player.x, player.y, carrier.x, carrier.y);
    const m = toward(player.x, player.y, carrier.x + carrier.vx * 0.1, carrier.y + carrier.vy * 0.1);
    return { ...m, sprint: d > 90 && player.stamina > 30, action: null, shootAimY: null };
  }
  const a = anchorPosition(world, player);
  return { ...toward(player.x, player.y, a.x, a.y), sprint: false, action: null, shootAimY: null };
}
