import { z } from 'zod';

export const ARENA_ROOM = 'combat-arena';
export const ARENA = {
  width: 960,
  height: 640,
  speed: 240,
  radius: 14,
  obstacles: [
    { x: 270, y: 190, width: 70, height: 90 },
    { x: 620, y: 370, width: 70, height: 90 },
  ],
  combo: [
    { windup: 90, active: 100, recovery: 170, range: 82, arc: 1.9, damage: 18 },
    { windup: 80, active: 110, recovery: 170, range: 88, arc: 2.2, damage: 24 },
    {
      windup: 150,
      active: 140,
      recovery: 240,
      range: 98,
      arc: 2.5,
      damage: 36,
    },
  ],
  bufferMs: 180,
  dodgeDuration: 240,
  dodgeCooldown: 700,
  dodgeSpeed: 620,
  enemyRange: 82,
  enemyArc: 1.9,
  enemyWindup: 700,
  enemyActive: 140,
  enemyRecovery: 600,
} as const;

export const ArenaInputSchema = z
  .object({
    seq: z.number().int().min(0).max(1_000_000_000),
    moveX: z.number().finite().min(-1).max(1),
    moveY: z.number().finite().min(-1).max(1),
    aim: z.number().finite().min(-Math.PI).max(Math.PI),
    attack: z.boolean().optional(),
    guard: z.boolean().optional(),
    dodge: z.boolean().optional(),
  })
  .strict();
export type ArenaInput = z.infer<typeof ArenaInputSchema>;
export type ArenaPlayerPhase =
  'idle' | 'windup' | 'active' | 'recovery' | 'dodge' | 'guard' | 'dead';
export type ArenaEnemyPhase =
  'chase' | 'windup' | 'active' | 'recovery' | 'stunned' | 'dead';
export interface ArenaEvent {
  id: number;
  kind: 'hit' | 'block' | 'parry' | 'dodge' | 'enemy-hit' | 'kill';
  x: number;
  y: number;
  amount: number;
}
export interface ArenaSnapshot {
  time: number;
  ack: number;
  player: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    aim: number;
    phase: ArenaPlayerPhase;
    combo: number;
    actionStarted: number;
    actionUntil: number;
    actionAim: number;
    dodgeReadyAt: number;
    guardStarted: number;
  };
  enemy: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    phase: ArenaEnemyPhase;
    aim: number;
    actionStarted: number;
    actionUntil: number;
  };
  events: ArenaEvent[];
}

export const arenaAngleDistance = (a: number, b: number) =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export function canStandArena(
  x: number,
  y: number,
  radius: number = ARENA.radius,
) {
  return (
    x >= radius &&
    y >= radius &&
    x <= ARENA.width - radius &&
    y <= ARENA.height - radius &&
    !ARENA.obstacles.some(
      (o) =>
        Math.hypot(
          x - Math.max(o.x, Math.min(o.x + o.width, x)),
          y - Math.max(o.y, Math.min(o.y + o.height, y)),
        ) < radius,
    )
  );
}

/** Subpassos curtos preservam a colisão durante a esquiva e permitem deslizar nas bordas. */
export function moveArenaBody(x: number, y: number, dx: number, dy: number) {
  const steps = Math.max(
    1,
    Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 4),
  );
  for (let i = 0; i < steps; i++) {
    if (canStandArena(x + dx / steps, y)) x += dx / steps;
    if (canStandArena(x, y + dy / steps)) y += dy / steps;
  }
  return { x, y };
}

export function arenaArcHits(
  from: { x: number; y: number },
  target: { x: number; y: number },
  aim: number,
  range: number,
  arc: number,
) {
  const distance = Math.hypot(target.x - from.x, target.y - from.y);
  if (
    distance > range + ARENA.radius ||
    arenaAngleDistance(Math.atan2(target.y - from.y, target.x - from.x), aim) >
      arc / 2 + Math.asin(Math.min(1, ARENA.radius / Math.max(1, distance)))
  )
    return false;
  // A arma não atravessa os pilares da arena.
  for (let step = 0; step <= distance; step += 4) {
    const t = distance ? step / distance : 0;
    if (
      !canStandArena(
        from.x + (target.x - from.x) * t,
        from.y + (target.y - from.y) * t,
        1,
      )
    )
      return false;
  }
  return true;
}
