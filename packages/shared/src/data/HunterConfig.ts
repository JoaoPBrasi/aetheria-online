import { z } from 'zod';

export const HUNTER_CONFIG = {
  maxFocus: 100,
  focusPerSecond: 8,
  attackCooldownMs: 400,
  baseCritChance: 0.18,
  critMultiplier: 1.6,
  snareDurationMs: 2500,
  slowDurationMs: 3500,
  slowAmount: 0.5,
  disengageDistance: 120,
} as const;

export const HUNTER_SKILL_IDS = [
  'quick_shot',
  'concussive_shot',
  'snare_trap',
  'disengage',
] as const;

export type HunterSkillId = (typeof HUNTER_SKILL_IDS)[number];

export const isHunterSkill = (id: string): id is HunterSkillId =>
  (HUNTER_SKILL_IDS as readonly string[]).includes(id);

export const HUNTER_SKILLS = {
  quick_shot: {
    id: 'quick_shot',
    name: 'Disparo Rápido',
    icon: '🏹',
    description:
      'Dispara velozmente uma flecha certeira à distância causando 120% do dano de ataque.',
    cooldownMs: 1800,
    energyCost: 20,
    range: 200,
    type: 'ranged',
    damageMultiplier: 1.2,
  },
  concussive_shot: {
    id: 'concussive_shot',
    name: 'Tiro Concussivo',
    icon: '🎯',
    description:
      'Flecha pesada que causa 30 de dano e reduz a velocidade de movimento do monstro em 50% por 3.5s.',
    cooldownMs: 6000,
    energyCost: 30,
    range: 200,
    type: 'ranged',
    baseDamage: 30,
  },
  snare_trap: {
    id: 'snare_trap',
    name: 'Armadilha de Espinhos',
    icon: '🪤',
    description:
      'Arma uma armadilha no solo. O primeiro monstro que pisar sobre ela sofre 25 de dano e fica imobilizado por 2.5s.',
    cooldownMs: 10000,
    energyCost: 25,
    range: 32,
    type: 'area',
    baseDamage: 25,
  },
  disengage: {
    id: 'disengage',
    name: 'Passo Evasivo',
    icon: '💨',
    description:
      'Salto acrobático para trás que livra de lentidões e concede +30% de velocidade de corrida por 2s.',
    cooldownMs: 8000,
    energyCost: 25,
    range: 120,
    type: 'mobility',
  },
} as const;

const timestamp = z.number().finite().nonnegative();

export const HunterStateSchema = z.object({
  focus: z.number().min(0).max(100).default(100),
  updatedAt: timestamp.default(0),
  cooldowns: z.record(z.string(), timestamp).default({}),
  traps: z
    .array(
      z.object({
        id: z.string(),
        x: z.number(),
        y: z.number(),
        expiresAt: timestamp,
      }),
    )
    .default([]),
});

export type HunterState = z.infer<typeof HunterStateSchema>;
