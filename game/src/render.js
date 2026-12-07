// All drawing: stadium, pitch, players, ball, particles, scoreboard and
// phase overlays. Reads the world, never mutates it.
import { VIEW, PITCH, GOAL, TEAM, TUNING, goalCenterY, goalMouth } from './config.js';
import { formatClock, halfLabel, winnerName } from './world.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCrowd(ctx, world) {
  for (const d of world.crowd) {
    const bounce = Math.sin(world.time * 9 + d.ph) * world.excitement * 5;
    ctx.fillStyle = d.c;
    ctx.globalAlpha = 0.55 + world.excitement * 0.45;
    ctx.beginPath();
    ctx.arc(d.x, d.y + bounce, d.s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1e7d3d' : '#1a6e35';
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line + centre circle + spot.
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  ctx.beginPath();
  ctx.moveTo(cx, PITCH.y);
  ctx.lineTo(cx, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, goal areas and spots, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 150), cy - 130, 150, 260);
    ctx.strokeRect(Math.min(x0, x0 + dir * 62), cy - 82, 62, 164);
    ctx.beginPath();
    ctx.arc(x0 + dir * 104, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const [cornerX, cornerY] of [
    [PITCH.x, PITCH.y],
    [PITCH.x + PITCH.w, PITCH.y],
    [PITCH.x, PITCH.y + PITCH.h],
    [PITCH.x + PITCH.w, PITCH.y + PITCH.h],
  ]) {
    ctx.beginPath();
    ctx.arc(cornerX, cornerY, 14, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  const mouth = goalMouth();
  for (const side of ['left', 'right']) {
    const xOuter = side === 'left' ? PITCH.x - GOAL.depth : PITCH.x + PITCH.w;
    const xLine = side === 'left' ? PITCH.x : PITCH.x + PITCH.w;
    // Net: faint grid inside the goal box.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(Math.min(xOuter, xLine), mouth.top, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= GOAL.depth; gx += 8) {
      ctx.beginPath();
      ctx.moveTo(xOuter + (side === 'left' ? gx : GOAL.depth - gx), mouth.top);
      ctx.lineTo(xOuter + (side === 'left' ? gx : GOAL.depth - gx), mouth.bottom);
      ctx.stroke();
    }
    for (let gy = mouth.top; gy <= mouth.bottom; gy += 10) {
      ctx.beginPath();
      ctx.moveTo(Math.min(xOuter, xLine), gy);
      ctx.lineTo(Math.max(xOuter, xLine), gy);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(xOuter, mouth.top);
    ctx.lineTo(xLine, mouth.top);
    ctx.lineTo(xLine, mouth.bottom);
    ctx.lineTo(xOuter, mouth.bottom);
    ctx.stroke();
  }
}

function drawPlayers(ctx, world) {
  const controlled = !world.demo ? world.players.find((p) => p.id === world.controlledId) : null;
  for (const p of world.players) {
    const team = TEAM[p.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 11, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled ring.
    if (controlled === p) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, TUNING.playerRadius + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Shirt.
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, TUNING.playerRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Number.
    ctx.fillStyle = p.team === 'lumen' ? '#241a00' : '#032b29';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.fx * 9, p.y + p.fy * 9);
    ctx.stroke();
    // Stamina bar under the controlled player.
    if (controlled === p) {
      const w = 36;
      const frac = p.stamina / TUNING.staminaMax;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(p.x - w / 2, p.y + 18, w, 5);
      ctx.fillStyle = frac > 0.4 ? '#37d67a' : frac > 0.15 ? '#f2b705' : '#e5484d';
      ctx.fillRect(p.x - w / 2, p.y + 18, w * frac, 5);
    }
  }
}

function drawBall(ctx, world) {
  const ball = world.ball;
  // Trail on fast balls.
  for (let i = 0; i < ball.trail.length; i++) {
    const t = ball.trail[i];
    ctx.fillStyle = `rgba(255,255,255,${0.12 + (i / ball.trail.length) * 0.25})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 4 + (i / ball.trail.length) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shadow shrinks as the ball rises.
  const shadowScale = Math.max(0.35, 1 - ball.z / 120);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 6, 8 * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - ball.z;
  const r = TUNING.ballRadius * (1 + ball.z / 260);
  ctx.fillStyle = '#f8f8f8';
  ctx.beginPath();
  ctx.arc(ball.x, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x - 1.5, by - 1.5, 2, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, world) {
  for (const c of world.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, c.life / c.maxLife));
    ctx.fillStyle = c.c;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawScoreboard(ctx, world) {
  const w = 460;
  const h = 52;
  const x = VIEW.width / 2 - w / 2;
  const y = 16;
  ctx.fillStyle = 'rgba(8,12,26,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  // LUMEN chip + score + TIDE chip.
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = TEAM.lumen.color;
  ctx.fillText('LUMEN', x + 118, y + h / 2);
  ctx.textAlign = 'left';
  ctx.fillStyle = TEAM.tide.color;
  ctx.fillText('TIDE', x + w - 118, y + h / 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`${world.score.lumen}  -  ${world.score.tide}`, x + w / 2, y + h / 2 + 1);
  // Clock + half, right of the board.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, monospace';
  ctx.fillText(formatClock(world.clock), x + w + 16, y + h / 2 - 9);
  ctx.fillStyle = '#9fb2d8';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(halfLabel(world.half), x + w + 16, y + h / 2 + 12);
}

function banner(ctx, title, sub, color) {
  const cx = VIEW.width / 2;
  const cy = PITCH.y + PITCH.h / 2 - 40;
  ctx.fillStyle = 'rgba(8,12,26,0.72)';
  ctx.fillRect(0, cy - 62, VIEW.width, 124);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(title, cx, cy - 14);
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(sub, cx, cy + 34);
  }
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(6,10,22,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = TEAM.lumen.color;
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('LUMEN DERBY', cx, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('5-a-side under the lights', cx, 310);
  ctx.fillStyle = TEAM.lumen.color;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('LUMEN', cx - 120, 356);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('vs', cx, 356);
  ctx.fillStyle = TEAM.tide.color;
  ctx.fillText('TIDE', cx + 120, 356);
  ctx.fillStyle = '#cdd8ea';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('WASD / arrows — move    Shift — sprint    X — pass    Space — shoot', cx, 420);
  ctx.fillText('Tab — switch player    P — pause    R — restart after full time', cx, 446);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  const blink = Math.sin(world.time * 4) > -0.4 ? 1 : 0.25;
  ctx.globalAlpha = blink;
  ctx.fillText('Press Enter or click to kick off', cx, 510);
  ctx.globalAlpha = 1;
}

export function drawGame(ctx, world) {
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawCrowd(ctx, world);
  drawPitch(ctx);
  drawGoals(ctx);
  drawPlayers(ctx, world);
  drawBall(ctx, world);
  drawParticles(ctx, world);
  drawScoreboard(ctx, world);
  if (world.phase === 'title') {
    drawTitle(ctx, world);
  } else if (world.phase === 'countdown') {
    const n = Math.max(1, Math.ceil(world.phaseT / (TUNING.countdownSeconds / 3)));
    banner(ctx, String(n), world.half === 1 ? 'First half' : 'Second half', '#ffffff');
  } else if (world.phase === 'goal') {
    banner(ctx, 'GOAL!', `${TEAM[world.scorer].name} score — ${world.score.lumen} - ${world.score.tide}`, TEAM[world.scorer].color);
  } else if (world.phase === 'halftime') {
    banner(ctx, 'HALF TIME', `${TEAM.lumen.name} ${world.score.lumen} - ${world.score.tide} ${TEAM.tide.name}`, '#ffffff');
  } else if (world.phase === 'fulltime') {
    banner(ctx, 'FULL TIME', `${winnerName(world)}  ·  ${world.score.lumen} - ${world.score.tide}  ·  press R to play again`, '#ffffff');
  } else if (world.paused) {
    banner(ctx, 'PAUSED', 'Press P to resume', '#ffffff');
  }
}
