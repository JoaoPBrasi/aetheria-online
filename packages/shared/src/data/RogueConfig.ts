import { z } from 'zod';

/** Parâmetros compartilhados; somente o servidor aplica os resultados. */
export const ROGUE_CONFIG = {
  maxEnergy: 100,
  energyPerSecond: 8,
  attackCooldownMs: 350,
  baseCritChance: 0.12,
  critMultiplier: 1.75,
  agilityDamage: 0.6,
  comboWindowMs: 1500,
  comboMultipliers: [0.85, 1, 1.2],
  globalCooldownMs: 350,
  dashDistance: 96,
  strikeAdvance: 24,
  poisonDurationMs: 8000,
  poisonTickMs: 1000,
  poisonTicks: 4,
  poisonDamage: 4,
  smokeDurationMs: 4000,
  smokeRadius: 72,
  detectionRadius: 24,
  stealthDurationMs: 8000,
  stealthSpeed: 0.65,
  ambushMultiplier: 1.35,
  dodgeDurationMs: 280,
  respawnDelayMs: 1200,
} as const;

export const ROGUE_SKILL_IDS = [
  'shadow_strike',
  'shadow_step',
  'poisoned_blades',
  'smoke_bomb',
] as const;
export type RogueSkillId = (typeof ROGUE_SKILL_IDS)[number];
export const isRogueSkill = (id: string): id is RogueSkillId =>
  (ROGUE_SKILL_IDS as readonly string[]).includes(id);

export const ROGUE_SKILLS = {
  shadow_strike: {
    id: 'shadow_strike',
    name: 'Corte Sombrio',
    icon: '🗡️',
    description:
      'Avança até 24 px e golpeia com 150% do ataque e +10% de crítico. Em furtividade, causa emboscada.',
    cooldownMs: 4000,
    energyCost: 25,
    range: 80,
    type: 'melee',
    damageMultiplier: 1.5,
  },
  shadow_step: {
    id: 'shadow_step',
    name: 'Passo das Sombras',
    icon: '💨',
    description:
      'Avança até 96 px na direção atual, respeitando obstáculos. Esquiva durante 0,28 s.',
    cooldownMs: 8000,
    energyCost: 30,
    range: 96,
    type: 'mobility',
  },
  poisoned_blades: {
    id: 'poisoned_blades',
    name: 'Lâminas Envenenadas',
    icon: '🧪',
    description:
      'Por 8 s, ataques aplicam veneno: quatro pulsos de 4 de dano. Reaplicar renova, sem acumular.',
    cooldownMs: 15000,
    energyCost: 20,
    range: 0,
    type: 'buff',
  },
  smoke_bomb: {
    id: 'smoke_bomb',
    name: 'Bomba de Fumaça',
    icon: '💣',
    description:
      'Fumaça de 72 px por 4 s. Reduz a percepção dos monstros e concede 8 s de furtividade. Atacar ou sofrer dano revela você.',
    cooldownMs: 20000,
    energyCost: 35,
    range: 72,
    type: 'area',
  },
} as const;

const timestamp = z.number().finite().nonnegative();
export const RogueStateSchema = z.object({
  kitGranted: z.boolean().default(false),
  energy: z.number().min(0).max(100).default(100),
  updatedAt: timestamp.default(0),
  cooldowns: z.record(z.string(), timestamp).default({}),
  globalUntil: timestamp.default(0),
  poisonUntil: timestamp.default(0),
  stealthUntil: timestamp.default(0),
  dodgeUntil: timestamp.default(0),
  combo: z.number().int().min(0).max(2).default(0),
  comboUntil: timestamp.default(0),
  smoke: z
    .object({
      x: z.number().finite(),
      y: z.number().finite(),
      until: timestamp,
    })
    .optional(),
});
export type RogueState = z.infer<typeof RogueStateSchema>;
export function readRogueState(
  raw: unknown,
  energy = 100,
  now = Date.now(),
): RogueState {
  const parsed = RogueStateSchema.safeParse(raw);
  const result = parsed.success ? parsed.data : RogueStateSchema.parse({});
  if (!result.updatedAt) {
    result.energy = Math.max(0, Math.min(100, energy));
    result.updatedAt = now;
  }
  return result;
}
export function rogueEnergy(state: RogueState, now: number): number {
  return Math.min(
    ROGUE_CONFIG.maxEnergy,
    state.energy +
      (Math.max(0, now - state.updatedAt) * ROGUE_CONFIG.energyPerSecond) /
        1000,
  );
}
export type RogueAnimation =
  | import('./rogue-art.js').RogueBaseAction
  | 'idle'
  | 'walk'
  | 'run'
  | 'dodge'
  | 'attack_01'
  | 'attack_02'
  | 'attack_03'
  | 'attack_combo'
  | 'backstab'
  | 'hit'
  | 'death'
  | 'respawn'
  | 'stealth_enter'
  | 'stealth_idle'
  | 'stealth_walk'
  | 'stealth_exit'
  | 'shadow_strike'
  | 'shadow_step'
  | 'poisoned_blades'
  | 'smoke_bomb'
  | 'equip'
  | 'draw'
  | 'sheath'
  | 'heal'
  | 'potion'
  | 'interact'
  | 'gather'
  | 'open_chest'
  | 'victory'
  | 'stunned';
export interface RogueAbilityEvent {
  phase: 'start' | 'end' | 'cancel';
  actionId: string;
  actorId: string;
  serverTime: number;
  animation: RogueAnimation;
  skillId?: RogueSkillId;
  direction: string;
  durationMs: number;
  origin: { x: number; y: number };
  destination: { x: number; y: number };
  reason?: string;
}
