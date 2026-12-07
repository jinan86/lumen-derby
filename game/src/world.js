// The match itself: phases, clock, score, stamina, tackles, pickups and
// the keeper's parry. Pure simulation — no DOM, no canvas — so the same
// code runs in the browser and in a headless Node test.
import { PITCH, TEAM, FORMATION, TUNING, goalCenterY, goalMouth, dist } from './config.js';
import { createRng, rngRange, rngChance } from './random.js';
import { acceleratePlayer, resolvePlayerCollisions, updateBall, kickBall, clampPlayerToPitch } from './physics.js';
import { decideAi, goalTarget, bestPassTarget, anchorPosition } from './ai.js';

export function createWorld(seed, opts = {}) {
  const world = {
    seed,
    rng: createRng(seed),
    demo: !!opts.demo,
    phase: 'title',
    phaseT: 0,
    time: 0,
    clock: 0,
    half: 1,
    score: { lumen: 0, tide: 0 },
    attack: { lumen: 1, tide: -1 },
    players: [],
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, receiver: null, receiverUntil: 0, parryDone: false, protectUntil: 0, lastTouch: null, trail: [] },
    confetti: [],
    crowd: [],
    excitement: 0,
    paused: false,
    scorer: null,
    kickoffTeam: 'lumen',
    controlledId: null,
    manualUntil: 0,
    sfx: [],
    stats: { shots: { lumen: 0, tide: 0 }, passes: 0, tackles: 0, parries: 0, goalCause: {}, possession: { lumen: 0, tide: 0 } },
    status: 'Lumen Derby — press Enter or click to kick off.',
  };
  // Crowd dots in the four stands, from their own seeded rng so the
  // stands look identical on every replay of the same seed.
  const crng = createRng((seed ^ 0x9e3779b9) >>> 0);
  const palette = ['#f2b705', '#12a5a0', '#e8e8e8', '#ff6b6b', '#7fb3ff', '#ffd166'];
  const dot = (x, y) => ({
    x,
    y,
    c: palette[Math.floor(crng() * palette.length)],
    ph: rngRange(crng, 0, Math.PI * 2),
    s: rngRange(crng, 1.6, 3.1),
  });
  for (let i = 0; i < 240; i++) world.crowd.push(dot(rngRange(crng, 20, 1260), rngRange(crng, 84, 128)));
  for (let i = 0; i < 240; i++) world.crowd.push(dot(rngRange(crng, 20, 1260), rngRange(crng, 692, 776)));
  for (let i = 0; i < 70; i++) world.crowd.push(dot(rngRange(crng, 8, 58), rngRange(crng, 150, 670)));
  for (let i = 0; i < 70; i++) world.crowd.push(dot(rngRange(crng, 1222, 1272), rngRange(crng, 150, 670)));
  // Players, in FORMATION order so index i wears TEAM.numbers[i].
  for (const teamKey of ['lumen', 'tide']) {
    FORMATION.forEach((slot, i) => {
      world.players.push({
        id: `${teamKey}-${i}`,
        team: teamKey,
        num: TEAM[teamKey].numbers[i],
        role: slot.role,
        home: { u: slot.u, v: slot.v },
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        fx: world.attack[teamKey],
        fy: 0,
        stamina: TUNING.staminaMax,
        tackleCd: 0,
      });
    });
  }
  resetPositions(world);
  return world;
}

function anchorOf(world, player) {
  const dir = world.attack[player.team];
  const u = dir === 1 ? player.home.u : 1 - player.home.u;
  return { x: PITCH.x + u * PITCH.w, y: PITCH.y + player.home.v * PITCH.h };
}

export function resetPositions(world) {
  for (const p of world.players) {
    const a = anchorOf(world, p);
    p.x = a.x;
    p.y = a.y;
    p.vx = 0;
    p.vy = 0;
    p.fx = world.attack[p.team];
    p.fy = 0;
    p.tackleCd = 0;
  }
  // Keep the defending team off the kickoff: nobody from the other team
  // within 140 px of the kickoff taker, so a kickoff is a real restart
  // instead of an instant tackle.
  const taker = world.players.find((p) => p.team === world.kickoffTeam && p.role === 'fw');
  if (taker) {
    for (const p of world.players) {
      if (p.team === world.kickoffTeam) continue;
      const d = dist(p.x, p.y, taker.x, taker.y);
      if (d < 140) {
        const nx = (p.x - taker.x) / (d || 1);
        const ny = (p.y - taker.y) / (d || 1);
        p.x = taker.x + nx * 140;
        p.y = taker.y + ny * 140;
        clampPlayerToPitch(p);
      }
    }
  }
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  const ball = world.ball;
  ball.x = cx;
  ball.y = cy;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.receiver = null;
  ball.parryDone = false;
  ball.protectUntil = 0;
  ball.trail = [];
  ball.owner = world.players.find((p) => p.team === world.kickoffTeam && p.role === 'fw') ?? null;
  ball.ownedSince = world.time;
  ball.lastTouch = world.kickoffTeam;
  if (!world.demo) {
    world.controlledId = ball.owner ? ball.owner.id : null;
  }
}

export function kickoff(world) {
  resetPositions(world);
  world.phase = 'countdown';
  world.phaseT = TUNING.countdownSeconds;
  world.status = world.half === 1 ? 'Kick off — first half.' : 'Kick off — second half.';
}

export function startMatch(world) {
  world.score = { lumen: 0, tide: 0 };
  world.clock = 0;
  world.half = 1;
  world.attack = { lumen: 1, tide: -1 };
  world.kickoffTeam = 'lumen';
  world.scorer = null;
  world.confetti = [];
  world.excitement = 0;
  world.paused = false;
  for (const p of world.players) p.stamina = TUNING.staminaMax;
  kickoff(world);
}

export function restartMatch(world) {
  startMatch(world);
}

function startHalftime(world) {
  world.phase = 'halftime';
  world.phaseT = TUNING.halftimeSeconds;
  world.sfx.push('whistle');
  world.status = `Half time — ${TEAM.lumen.name} ${world.score.lumen} - ${world.score.tide} ${TEAM.tide.name}.`;
}

function startFulltime(world) {
  world.phase = 'fulltime';
  world.phaseT = 0;
  world.sfx.push('fulltime');
  world.status = `Full time — ${TEAM.lumen.name} ${world.score.lumen} - ${world.score.tide} ${TEAM.tide.name}. Press R to play again.`;
}

export function doPass(world, player, clickPoint) {
  const ball = world.ball;
  if (ball.owner !== player) return;
  let target = null;
  if (clickPoint) {
    // Pass toward the clicked spot: the teammate whose direction from the
    // passer best matches the click direction.
    const cdx = clickPoint.x - player.x;
    const cdy = clickPoint.y - player.y;
    const clen = Math.hypot(cdx, cdy) || 1;
    let bestScore = -Infinity;
    for (const p of world.players) {
      if (p.team !== player.team || p === player) continue;
      const dx = p.x - player.x;
      const dy = p.y - player.y;
      const len = Math.hypot(dx, dy) || 1;
      const dot = (dx / len) * (cdx / clen) + (dy / len) * (cdy / clen);
      const score = dot - len * 0.0004 - (p.role === 'gk' ? 0.5 : 0);
      if (score > bestScore) {
        bestScore = score;
        target = p;
      }
    }
  } else {
    target = bestPassTarget(world, player);
  }
  if (!target) return;
  const tx = target.x + target.vx * 0.18;
  const ty = target.y + target.vy * 0.18;
  kickBall(ball, tx - player.x, ty - player.y, TUNING.passSpeed, TUNING.passLift);
  ball.receiver = target;
  ball.receiverUntil = world.time + TUNING.receiverWindow;
  ball.lastTouch = player.team;
  ball.lastAction = 'pass';
  world.stats.passes++;
  world.sfx.push('kick');
}

export function doShoot(world, player, aimY) {
  const ball = world.ball;
  if (ball.owner !== player) return;
  const goal = goalTarget(world, player.team);
  const mouth = goalMouth();
  let gy = aimY ?? goal.y + rngRange(world.rng, -TUNING.aiShootError, TUNING.aiShootError);
  gy = Math.min(mouth.bottom - 8, Math.max(mouth.top + 8, gy));
  kickBall(ball, goal.x - player.x, gy - player.y, TUNING.shootSpeed, TUNING.shootLift);
  ball.lastTouch = player.team;
  ball.lastAction = 'shoot';
  world.stats.shots[player.team]++;
  world.excitement = Math.min(1, world.excitement + 0.15);
  world.sfx.push('kick');
}

export function onGoal(world, scoringTeam) {
  world.score[scoringTeam]++;
  const cause = world.ball.lastAction || 'unknown';
  world.stats.goalCause[cause] = (world.stats.goalCause[cause] || 0) + 1;
  world.scorer = scoringTeam;
  world.phase = 'goal';
  world.phaseT = TUNING.goalSeconds;
  world.kickoffTeam = scoringTeam === 'lumen' ? 'tide' : 'lumen';
  const goal = goalTarget(world, scoringTeam);
  spawnGoalConfetti(world, goal.x, goal.y);
  world.excitement = 1;
  world.sfx.push('goal');
  world.status = `GOAL! ${TEAM[scoringTeam].name} score — ${world.score.lumen} - ${world.score.tide}.`;
}

export function spawnGoalConfetti(world, x, y) {
  const colors = ['#f2b705', '#12a5a0', '#ffffff', '#ff6b6b', '#ffd166'];
  for (let i = 0; i < TUNING.confettiCount; i++) {
    world.confetti.push({
      x: x + rngRange(world.rng, -30, 30),
      y: y + rngRange(world.rng, -40, 40),
      vx: rngRange(world.rng, -260, 260),
      vy: rngRange(world.rng, -320, 60),
      rot: rngRange(world.rng, 0, Math.PI * 2),
      vr: rngRange(world.rng, -9, 9),
      life: rngRange(world.rng, 1.6, 2.6),
      maxLife: 2.6,
      size: rngRange(world.rng, 3, 6),
      c: colors[Math.floor(world.rng() * colors.length)],
    });
  }
}

function updateConfetti(world, dt) {
  for (const c of world.confetti) {
    c.vy += 320 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
    c.life -= dt;
  }
  world.confetti = world.confetti.filter((c) => c.life > 0 && c.y < PITCH.y + PITCH.h + 60);
}

// The human plays LUMEN. Control auto-switches to the carrier when LUMEN
// has the ball, else to the nearest LUMEN outfielder to a loose ball.
// Tab cycles outfielders and holds the choice briefly.
function updateControlled(world, cmd) {
  if (world.demo) return;
  const outfielders = world.players.filter((p) => p.team === 'lumen' && p.role !== 'gk');
  if (cmd.switch) {
    const cur = outfielders.findIndex((p) => p.id === world.controlledId);
    const next = outfielders[(cur + 1) % outfielders.length];
    world.controlledId = next.id;
    world.manualUntil = world.time + 1.5;
    return;
  }
  if (world.time < world.manualUntil) return;
  const carrier = world.ball.owner;
  if (carrier && carrier.team === 'lumen') {
    world.controlledId = carrier.id;
    return;
  }
  let best = outfielders[0];
  let bestD = Infinity;
  for (const p of outfielders) {
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  world.controlledId = best.id;
}

function updatePlay(world, dt, cmd) {
  const ball = world.ball;
  updateControlled(world, cmd);

  // 1. Decide: AI for everyone except the human-controlled player.
  const intents = new Map();
  for (const p of world.players) {
    if (!world.demo && p.id === world.controlledId) {
      const mv = { x: cmd.mx ?? 0, y: cmd.my ?? 0 };
      const m = Math.hypot(mv.x, mv.y);
      const intent = {
        moveX: m > 0 ? mv.x / m : 0,
        moveY: m > 0 ? mv.y / m : 0,
        sprint: !!cmd.sprint,
        action: null,
        shootAimY: null,
      };
      intents.set(p.id, intent);
      if (ball.owner === p) {
        if (cmd.pass) intent.action = 'pass';
        else if (cmd.shoot) intent.action = 'shoot';
        if (cmd.shoot) {
          const goal = goalTarget(world, p.team);
          intent.shootAimY = goal.y + (cmd.mouseY - goal.y) * 0.3;
        }
      }
    } else {
      intents.set(p.id, decideAi(world, p));
    }
  }

  // 2. Act: one pass or shot per carrier per frame.
  for (const p of world.players) {
    if (ball.owner !== p) continue;
    const intent = intents.get(p.id);
    if (intent.action === 'pass') doPass(world, p, cmd.click ?? null);
    else if (intent.action === 'shoot') doShoot(world, p, intent.shootAimY ?? undefined);
  }

  // 3. Move + stamina.
  for (const p of world.players) {
    const intent = intents.get(p.id);
    const isCarrier = ball.owner === p;
    const base = p.role === 'gk' ? TUNING.keeperSpeed : TUNING.baseSpeed;
    const wantSprint = intent.sprint && p.stamina > 0;
    let speed = base * (wantSprint ? TUNING.sprintMult : 1) * (isCarrier ? TUNING.carryMult : 1);
    if (wantSprint) p.stamina = Math.max(0, p.stamina - TUNING.staminaDrain * dt);
    else p.stamina = Math.min(TUNING.staminaMax, p.stamina + TUNING.staminaRegen * dt);
    acceleratePlayer(p, intent.moveX * speed, intent.moveY * speed, dt);
    clampPlayerToPitch(p);
    if (Math.hypot(p.vx, p.vy) > 20) {
      const len = Math.hypot(p.vx, p.vy);
      p.fx = p.vx / len;
      p.fy = p.vy / len;
    }
    if (p.tackleCd > 0) p.tackleCd -= dt;
  }
  resolvePlayerCollisions(world.players);
  for (const p of world.players) clampPlayerToPitch(p);

  // 4. Ball.
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + o.fx * 16;
    ball.y = o.y + o.fy * 16;
    ball.z = 0;
    ball.vz = 0;
    ball.vx = o.vx;
    ball.vy = o.vy;
    ball.trail = [];
  } else {
    const scoredEnd = updateBall(ball, dt);
    if (scoredEnd) {
      // The end the ball crossed belongs to the team attacking that way.
      const dir = scoredEnd === 'left' ? -1 : 1;
      const scoringTeam = world.attack.lumen === dir ? 'lumen' : 'tide';
      onGoal(world, scoringTeam);
      return;
    }
    // Motion trail on fast balls.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 500) {
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 8) ball.trail.shift();
    } else if (ball.trail.length > 0) {
      ball.trail.shift();
    }
    // Keeper parry on fast shots at goal.
    if (speed > TUNING.keeperParryMinSpeed && !ball.parryDone) {
      const defendingLeft = ball.vx < 0;
      const defTeam = defendingLeft
        ? (world.attack.lumen === 1 ? 'lumen' : 'tide')
        : (world.attack.lumen === 1 ? 'tide' : 'lumen');
      const keeper = world.players.find((p) => p.team === defTeam && p.role === 'gk');
      if (keeper && dist(keeper.x, keeper.y, ball.x, ball.y) < TUNING.keeperParryRange) {
        ball.parryDone = true;
        if (rngChance(world.rng, TUNING.keeperParry)) {
          ball.vx = -ball.vx * 0.35 + rngRange(world.rng, -80, 80);
          ball.vy = rngRange(world.rng, -300, 300);
          ball.vz = 140;
          ball.lastTouch = defTeam;
          world.excitement = Math.min(1, world.excitement + 0.3);
          world.stats.parries++;
          world.sfx.push('parry');
        }
      }
    }
    // Pickups. The nearest player who can take the ball gets it — picking
    // the first in array order would hand every 50/50 ball to one team.
    // The intended receiver traps their own pass a little more easily.
    if (world.time > ball.protectUntil) {
      let best = null;
      let bestScore = Infinity;
      const sp = Math.hypot(ball.vx, ball.vy);
      for (const p of world.players) {
        const d = dist(p.x, p.y, ball.x, ball.y);
        const isReceiver = ball.receiver === p && world.time < ball.receiverUntil;
        if (ball.z >= 40) continue;
        let score = null;
        if (isReceiver && d < TUNING.receiverRange && sp < TUNING.receiverMaxSpeed) score = d - 30;
        else if (d < TUNING.pickupRange && sp < TUNING.pickupMaxSpeed) score = d;
        if (score !== null && score < bestScore) {
          bestScore = score;
          best = p;
        }
      }
      if (best) {
        ball.owner = best;
        ball.ownedSince = world.time;
        ball.receiver = null;
        ball.protectUntil = world.time + 0.25;
        ball.trail = [];
      }
    }
  }

  // Tackle check (only when someone carries the ball). A tackle usually
  // wins the ball cleanly for the tackler; sometimes the ball pops loose
  // in a random direction and either team can recover it.
  if (ball.owner) {
    const carrier = ball.owner;
    for (const p of world.players) {
      if (p.team === carrier.team || p.tackleCd > 0) continue;
      if (dist(p.x, p.y, carrier.x, carrier.y) < TUNING.tackleRange && world.time > ball.protectUntil) {
        p.tackleCd = TUNING.tackleCooldown;
        world.excitement = Math.min(1, world.excitement + 0.1);
        world.stats.tackles++;
        world.sfx.push('tackle');
        if (rngChance(world.rng, 0.6)) {
          ball.owner = p;
          ball.ownedSince = world.time;
          ball.receiver = null;
          ball.parryDone = false;
          ball.lastAction = 'tackle';
          ball.protectUntil = world.time + 0.25;
          ball.trail = [];
        } else {
          const ang = rngRange(world.rng, 0, Math.PI * 2);
          ball.vx = Math.cos(ang) * TUNING.tacklePopSpeed + p.vx * 0.3;
          ball.vy = Math.sin(ang) * TUNING.tacklePopSpeed + p.vy * 0.3;
          ball.vz = 80;
          ball.owner = null;
          ball.receiver = null;
          ball.parryDone = false;
          ball.lastAction = 'tackle';
          ball.protectUntil = world.time + 0.25;
        }
        break;
      }
    }
  }

  // 5. Clock and half / full-time transitions.
  if (ball.owner) world.stats.possession[ball.owner.team] += dt;
  world.clock += dt;
  if (world.half === 1 && world.clock >= TUNING.halfSeconds) {
    world.clock = TUNING.halfSeconds;
    startHalftime(world);
    return;
  }
  if (world.clock >= TUNING.halfSeconds * 2) {
    world.clock = TUNING.halfSeconds * 2;
    startFulltime(world);
  }
}

export function stepWorld(world, dt, cmd = {}) {
  world.time += dt;
  updateConfetti(world, dt);
  world.excitement = Math.max(0, world.excitement - dt * 0.12);
  if (world.paused) return;
  switch (world.phase) {
    case 'title': {
      if (cmd.kickoff || cmd.click) startMatch(world);
      break;
    }
    case 'countdown': {
      world.phaseT -= dt;
      if (world.phaseT <= 0) {
        world.phase = 'play';
        world.status = `${TEAM.lumen.name} ${world.score.lumen} - ${world.score.tide} ${TEAM.tide.name} — ${halfLabel(world.half)}.`;
      }
      break;
    }
    case 'play': {
      updatePlay(world, dt, cmd);
      break;
    }
    case 'goal': {
      world.phaseT -= dt;
      if (world.phaseT <= 0) {
        if (world.half === 1 && world.clock >= TUNING.halfSeconds) startHalftime(world);
        else if (world.clock >= TUNING.halfSeconds * 2) startFulltime(world);
        else kickoff(world);
      }
      break;
    }
    case 'halftime': {
      world.phaseT -= dt;
      if (world.phaseT <= 0) {
        world.half = 2;
        world.attack = { lumen: -1, tide: 1 };
        world.kickoffTeam = 'tide';
        kickoff(world);
      }
      break;
    }
    case 'fulltime': {
      if (cmd.restart || cmd.click) startMatch(world);
      break;
    }
    default:
      break;
  }
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function halfLabel(half) {
  return half === 1 ? '1ST HALF' : '2ND HALF';
}

export function winnerName(world) {
  if (world.score.lumen > world.score.tide) return 'LUMEN WIN';
  if (world.score.tide > world.score.lumen) return 'TIDE WIN';
  return 'DRAW';
}
