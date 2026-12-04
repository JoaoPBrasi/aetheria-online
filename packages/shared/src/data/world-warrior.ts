import { z } from 'zod';
import { type ArenaSkillId, arenaAngleDistance } from './arena-combat.js';
import {
  WORLD_WARRIOR_SKILL_IDS,
  WORLD_WARRIOR_SKILLS,
  type WorldWarriorSkillId,
} from './warrior-build.js';
import { canStand } from './world.js';

// Ataque de referência da espada inicial com os atributos do Guerreiro.
export const WORLD_WARRIOR_REFERENCE_ATTACK = 48;
export const WARRIOR_EQUIPPED_SKILLS_ONLY =
  'Use as habilidades equipadas em Q, E e F.';

export const WorldWarriorInputSchema = z
  .object({
    kind: z.enum(['attack', 'guard', 'dodge', 'skill']),
    aim: z.number().finite().min(-Math.PI).max(Math.PI),
    dx: z.number().int().min(-1).max(1).optional(),
    dy: z.number().int().min(-1).max(1).optional(),
    held: z.boolean().optional(),
    skill: z.enum(WORLD_WARRIOR_SKILL_IDS).optional(),
  })
  .strict()
  .refine(
    (input) =>
      (input.kind === 'skill') === (input.skill !== undefined) &&
      (input.kind === 'guard') === (input.held !== undefined),
  );
export type WorldWarriorInput = z.infer<typeof WorldWarriorInputSchema>;
export type WorldWarriorAction = Omit<WorldWarriorInput, 'aim' | 'dx' | 'dy'>;
export interface WorldWarriorStatus {
  chain: number;
  shieldUntil: number;
  tendonUntil: number;
  riposteUntil: number;
  dodgeReadyAt: number;
  shieldAbsorb?: number;
  cooldowns: Partial<Record<WorldWarriorSkillId, number>>;
}
export function warriorSkillHint(
  id: WorldWarriorSkillId,
  status: WorldWarriorStatus | undefined,
  now: number,
) {
  if (!status) return 'Aguarde a conexão';
  const family = WORLD_WARRIOR_SKILLS[id].family;
  const cooldown = (status.cooldowns[id] ?? 0) - now;
  if (cooldown > 0)
    return `${(cooldown / 1000).toFixed(1).replace('.', ',')} s`;
  if (family === 'shield_rebuff' && status.shieldUntil <= now)
    return 'Bloqueie um golpe';
  if (family === 'tendon_cut' && status.tendonUntil <= now)
    return 'Acerte o segundo golpe';
}
export interface WorldWarriorMotion {
  sessionId: string;
  startedAt: number;
  duration: number;
  aim: number;
  moveAim: number;
  combo: number;
  skill?: ArenaSkillId;
  dodge?: boolean;
  riposte?: boolean;
}

type Point = { x: number; y: number };
export function worldCombatArc(
  origin: Point,
  target: Point,
  aim: number,
  range: number,
  arc: number,
) {
  const dx = target.x - origin.x,
    dy = target.y - origin.y;
  const distance = Math.hypot(dx, dy);
  if (
    distance > range + 9 ||
    (distance > 0 &&
      arenaAngleDistance(Math.atan2(dy, dx), aim) >
        arc / 2 + Math.asin(Math.min(1, 9 / distance)))
  )
    return false;
  const steps = Math.ceil(distance / 4);
  for (let step = 1; step <= steps; step++) {
    if (
      !canStand(origin.x + (dx * step) / steps, origin.y + (dy * step) / steps)
    )
      return false;
  }
  return true;
}
