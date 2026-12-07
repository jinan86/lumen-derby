// Lumen Derby — pitch geometry, teams and tuning constants.
// All numbers here are the single source of truth for the rest of the game:
// physics, AI and rendering all read from these tables, never from literals.
export const VIEW = { width: 1280, height: 800 };

// The pitch sits inside the stands. Crowd strips live in the margins:
// top y 84..128, bottom y 692..776, left x 8..60, right x 1220..1272.
export const PITCH = { x: 100, y: 140, w: 1080, h: 540 };
export const GOAL = { depth: 34, mouth: 150, barZ: 64 };

export const TEAM = {
  lumen: {
    key: 'lumen',
    name: 'LUMEN',
    color: '#f2b705',
    dark: '#7a5c00',
    kit: '#f2b705',
    numbers: [1, 4, 5, 8, 10],
  },
  tide: {
    key: 'tide',
    name: 'TIDE',
    color: '#12a5a0',
    dark: '#075e5b',
    kit: '#12a5a0',
    numbers: [1, 2, 3, 6, 9],
  },
};

// Formation anchors in normalised pitch space: u runs 0 (own goal line) to 1
// (opponent goal line) along the team's attacking direction, v runs 0 (top
// touchline) to 1 (bottom touchline). The list order matches TEAM.numbers.
export const FORMATION = [
  { role: 'gk', u: 0.045, v: 0.5 },
  { role: 'df', u: 0.3, v: 0.26 },
  { role: 'df', u: 0.3, v: 0.74 },
  { role: 'mf', u: 0.55, v: 0.4 },
  { role: 'fw', u: 0.62, v: 0.62 },
];

export const TUNING = {
  halfSeconds: 90,
  countdownSeconds: 1.6,
  goalSeconds: 3,
  halftimeSeconds: 4,
  playerRadius: 13,
  ballRadius: 7,
  baseSpeed: 185,
  keeperSpeed: 200,
  sprintMult: 1.45,
  carryMult: 0.82,
  staminaMax: 100,
  staminaDrain: 26,
  staminaRegen: 16,
  passSpeed: 520,
  shootSpeed: 780,
  passLift: 40,
  shootLift: 250,
  tackleRange: 30,
  tackleCooldown: 0.6,
  tacklePopSpeed: 200,
  pickupRange: 26,
  pickupMaxSpeed: 130,
  receiverRange: 44,
  receiverMaxSpeed: 600,
  receiverWindow: 1.8,
  keeperParry: 0.7,
  keeperParryRange: 56,
  keeperParryMinSpeed: 420,
  aiPassPressure: 70,
  aiShootRange: 280,
  aiShootError: 45,
  gravity: 900,
  ballFrictionGround: 0.55,
  ballFrictionAir: 0.15,
  confettiCount: 90,
};

export function pitchCenter() {
  return { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 };
}

export function goalCenterY() {
  return PITCH.y + PITCH.h / 2;
}

export function goalMouth() {
  const cy = goalCenterY();
  return { top: cy - GOAL.mouth / 2, bottom: cy + GOAL.mouth / 2 };
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}
