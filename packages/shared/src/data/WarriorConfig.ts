import { z } from 'zod';

export const WARRIOR_CONFIG = {
  maxRage: 100,
  rageOnHit: 10,
  rageOnDamaged: 5,
  rageDecayPerSecond: 2,
  decayDelayMs: 5000,
  baseCritChance: 0.15,
  critMultiplier: 1.5,
  bulwarkDurationMs: 6000,
  bulwarkDamageMultiplier: 0.5,
  tauntDurationMs: 3000,
  shieldStunMs: 1000,
} as const;

export const WARRIOR_SKILL_IDS = [
  'rending_strike',
  'charge',
  'slam',
  'battle_cry',
  'shield_bash',
  'bulwark',
  'taunt',
] as const;

export type WarriorSkillId = (typeof WARRIOR_SKILL_IDS)[number];

export const isWarriorSkill = (id: string): id is WarriorSkillId =>
  (WARRIOR_SKILL_IDS as readonly string[]).includes(id);

export const WARRIOR_SKILLS = {
  shield_bash: {
    id: 'shield_bash', name: 'Golpe de Escudo', icon: '🛡️',
    description: 'Golpeia com o escudo, causando 100% do dano e atordoando o alvo por 1 segundo.',
    cooldownMs: 6000, range: 64, type: 'melee', damageMultiplier: 1,
  },
  bulwark: {
    id: 'bulwark', name: 'Muralha', icon: '🏰',
    description: 'Assume guarda defensiva e reduz o dano recebido em 50% por 6 segundos.',
    cooldownMs: 15000, range: 0, type: 'buff',
  },
  taunt: {
    id: 'taunt', name: 'Provocação', icon: '📣',
    description: 'Provoca os monstros em até 160 pixels, mantendo sua atenção por 3 segundos.',
    cooldownMs: 10000, range: 160, type: 'buff',
  },
  rending_strike: {
    id: 'rending_strike',
    name: 'Golpe Dilacerante',
    icon: '⚔️',
    description:
      'Desfere um golpe largo em arco causando 140% de dano e gerando +10 de Fúria.',
    cooldownMs: 2500,
    range: 64,
    type: 'melee',
    damageMultiplier: 1.4,
  },
  charge: {
    id: 'charge',
    name: 'Investida Pesada',
    icon: '💨',
    description:
      'Arranca violentamente até o monstro alvo, causando 35 de dano, gerando +15 de Fúria e atordoando o alvo por 1s.',
    cooldownMs: 6000,
    range: 160,
    type: 'dash',
    baseDamage: 35,
  },
  slam: {
    id: 'slam',
    name: 'Golpe Esmagador',
    icon: '💥',
    description:
      'Consome 40 de Fúria em um impacto brutal que causa 220% de dano físico com chance crítica elevada.',
    cooldownMs: 4000,
    energyCost: 40,
    range: 64,
    type: 'melee',
    damageMultiplier: 2.2,
  },
  battle_cry: {
    id: 'battle_cry',
    name: 'Brado de Batalha',
    icon: '🛡️',
    description:
      'Consome 20 de Fúria, elevando a defesa física e regenerando 40 de vida ao longo de 6 segundos.',
    cooldownMs: 15000,
    energyCost: 20,
    range: 0,
    type: 'buff',
    healAmount: 40,
  },
} as const;

const timestamp = z.number().finite().nonnegative();

export const WarriorStateSchema = z.object({
  rage: z.number().min(0).max(100).default(0),
  lastCombatTime: timestamp.default(0),
  buffActive: z.boolean().default(false),
  buffUntil: timestamp.default(0),
  cooldowns: z.record(z.string(), timestamp).default({}),
});

export type WarriorState = z.infer<typeof WarriorStateSchema>;
