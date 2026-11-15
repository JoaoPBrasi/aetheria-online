import { z } from 'zod';

export const MAGE_CONFIG = {
  maxMana: 100,
  manaPerSecond: 6,
  intellectSpellDamage: 1.5,
  castRange: 220,
  barrierAbsorption: 50,
  barrierDurationMs: 8000,
} as const;

export const MAGE_SKILL_IDS = [
  'magic_dart',
  'fireball',
  'arcane_barrier',
  'heal_pillar',
] as const;

export type MageSkillId = (typeof MAGE_SKILL_IDS)[number];

export const isMageSkill = (id: string): id is MageSkillId =>
  (MAGE_SKILL_IDS as readonly string[]).includes(id);

export const MAGE_SKILLS = {
  magic_dart: {
    id: 'magic_dart',
    name: 'Dardo Arcano',
    icon: '⚡',
    description:
      'Dispara um orbe veloz de energia mágica concentrada que persegue o alvo causando 30 de dano.',
    cooldownMs: 2500,
    energyCost: 15,
    range: 220,
    type: 'ranged',
    baseDamage: 30,
  },
  fireball: {
    id: 'fireball',
    name: 'Bola de Fogo',
    icon: '🔥',
    description:
      'Conjura e projeta uma esfera flamejante explosiva que detona no alvo causando 50 de dano ígneo.',
    cooldownMs: 6000,
    energyCost: 35,
    range: 180,
    type: 'ranged',
    baseDamage: 50,
  },
  arcane_barrier: {
    id: 'arcane_barrier',
    name: 'Barreira Arcana',
    icon: '🛡️',
    description:
      'Ergue uma cúpula protetora de células hexagonais que absorve até 50 de dano por 8 segundos.',
    cooldownMs: 14000,
    energyCost: 25,
    range: 0,
    type: 'buff',
  },
  heal_pillar: {
    id: 'heal_pillar',
    name: 'Pilar Celestial',
    icon: '✨',
    description:
      'Invoca uma coluna de luz mística com anel de restauração no solo, recuperando 45 de vida.',
    cooldownMs: 12000,
    energyCost: 30,
    range: 0,
    type: 'heal',
    healAmount: 45,
  },
} as const;

const timestamp = z.number().finite().nonnegative();
export const MageStateSchema = z.object({
  mana: z.number().min(0).max(100).default(100),
  barrierActive: z.boolean().default(false),
  barrierRemaining: z.number().default(0),
  barrierUntil: timestamp.default(0),
  cooldowns: z.record(z.string(), timestamp).default({}),
});

export type MageState = z.infer<typeof MageStateSchema>;
