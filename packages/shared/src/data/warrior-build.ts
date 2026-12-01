import { z } from 'zod';
import { ARENA_WARRIOR_SKILLS, type ArenaSkillId } from './arena-combat.js';
import { combatLevel } from './talents.js';

export const WARRIOR_BRANCHES = {
  offensive: 'Ofensivo',
  balanced: 'Equilibrado',
  defensive: 'Defensivo',
} as const;
export const WARRIOR_BRANCH_IDS = [
  'offensive',
  'balanced',
  'defensive',
] as const;
type WarriorBranch = (typeof WARRIOR_BRANCH_IDS)[number];

type SkillProfile = {
  name: string;
  description: string;
  branch: WarriorBranch;
  level: number;
  family: ArenaSkillId;
  windup: number;
  active: number;
  recovery: number;
  damage: number;
  range: number;
  arc: number;
  cooldownMs: number;
  movement?: { speed: number; backward?: boolean };
  guard?: number;
  guardDamageMultiplier?: number;
};

export const WORLD_WARRIOR_SKILLS: Record<WorldWarriorSkillId, SkillProfile> = {
  step_cut: {
    ...ARENA_WARRIOR_SKILLS.step_cut,
    family: 'step_cut',
    branch: 'offensive',
    level: 1,
    description: 'Avance na direção da mira e golpeie.',
    movement: { speed: ARENA_WARRIOR_SKILLS.step_cut.stepSpeed },
  },
  shield_rebuff: {
    ...ARENA_WARRIOR_SKILLS.shield_rebuff,
    family: 'shield_rebuff',
    branch: 'defensive',
    level: 1,
    description: 'Após bloquear, golpeie com o escudo e empurre o inimigo.',
  },
  tendon_cut: {
    ...ARENA_WARRIOR_SKILLS.tendon_cut,
    family: 'tendon_cut',
    branch: 'balanced',
    level: 1,
    description:
      'Finalize o combo após dois acertos e reduza a velocidade do alvo.',
  },
  crushing_blow: {
    ...ARENA_WARRIOR_SKILLS.tendon_cut,
    name: 'Golpe Demolidor',
    family: 'tendon_cut',
    branch: 'offensive',
    level: 4,
    description:
      'Finalize o combo com mais dano, alcance menor e recuperação mais longa.',
    windup: 180,
    range: 75,
    arc: 1.45,
    damage: 36,
    recovery: 370,
    cooldownMs: 8000,
  },
  retreating_step: {
    ...ARENA_WARRIOR_SKILLS.shield_rebuff,
    name: 'Passo de Retorno',
    family: 'shield_rebuff',
    branch: 'balanced',
    level: 4,
    description:
      'Após bloquear, bata com o escudo e recue na direção oposta à mira.',
    windup: 90,
    range: 78,
    damage: 10,
    recovery: 210,
    cooldownMs: 5500,
    movement: { speed: 280, backward: true },
  },
  shield_wall: {
    ...ARENA_WARRIOR_SKILLS.shield_rebuff,
    name: 'Muralha',
    family: 'shield_rebuff',
    branch: 'defensive',
    level: 4,
    description:
      'Após bloquear, reforce a guarda à frente por 1,2 s enquanto reduz seu deslocamento.',
    windup: 50,
    active: 1200,
    recovery: 150,
    damage: 0,
    cooldownMs: 9500,
    guard: Math.PI / 2,
  },
};

export const WORLD_WARRIOR_SKILL_IDS = [
  'step_cut',
  'shield_rebuff',
  'tendon_cut',
  'crushing_blow',
  'retreating_step',
  'shield_wall',
] as const;
export type WorldWarriorSkillId = (typeof WORLD_WARRIOR_SKILL_IDS)[number];
export const WARRIOR_SIGNATURES = {
  offensive: {
    skill: 'crushing_blow',
    name: 'Gume Preciso',
    description:
      'Aumenta o dano do Golpe Demolidor em 17% e concentra o golpe em um arco mais estreito.',
  },
  balanced: {
    skill: 'retreating_step',
    name: 'Recuo Ágil',
    description: 'Amplia o recuo do Passo de Retorno de 28 para 38 px.',
  },
  defensive: {
    skill: 'shield_wall',
    name: 'Guarda Firme',
    description:
      'Durante Muralha, recebe 12% do dano dos golpes bloqueados em vez de 20%.',
  },
} as const;
const specializedProfiles: Partial<Record<WorldWarriorSkillId, SkillProfile>> =
  {
    crushing_blow: {
      ...WORLD_WARRIOR_SKILLS.crushing_blow,
      damage: 42,
      arc: 1.2,
    },
    retreating_step: {
      ...WORLD_WARRIOR_SKILLS.retreating_step,
      movement: { speed: 380, backward: true },
    },
    shield_wall: {
      ...WORLD_WARRIOR_SKILLS.shield_wall,
      guardDamageMultiplier: 0.12,
    },
  };
const skillId = z.enum(WORLD_WARRIOR_SKILL_IDS);
export const WarriorBuildSchema = z
  .object({
    branch: z.enum(WARRIOR_BRANCH_IDS),
    skills: z
      .tuple([skillId, skillId, skillId])
      .refine(
        (skills) => new Set(skills).size === 3,
        'Equipe três habilidades diferentes.',
      ),
    slowingSkill: skillId.nullable(),
    specialized: z.literal(true).optional(),
  })
  .strict();
export type WarriorBuild = z.infer<typeof WarriorBuildSchema>;
export const DEFAULT_WARRIOR_BUILD: WarriorBuild = {
  branch: 'balanced',
  skills: ['step_cut', 'shield_rebuff', 'tendon_cut'],
  slowingSkill: null,
};
export const WARRIOR_BUILD_ERROR =
  'A build contém habilidades ou efeitos indisponíveis.';
export const WARRIOR_BUILD_IN_COMBAT =
  'Aguarde sair de combate para trocar a build.';
export const WARRIOR_BUILD_LOCK_MS = 5000;
export const WARRIOR_MODIFIER_LEVEL = 2;

export function warriorSkillAvailable(
  id: WorldWarriorSkillId,
  branch: WarriorBranch,
  level: number,
) {
  const skill = WORLD_WARRIOR_SKILLS[id];
  return skill.level === 1 || (level >= skill.level && skill.branch === branch);
}
export function canAttachWarriorSlow(id: WorldWarriorSkillId) {
  return id !== 'tendon_cut' && id !== 'shield_wall';
}
export function warriorSpecializationAvailable(
  build: WarriorBuild,
  level: number,
) {
  const { skill } = WARRIOR_SIGNATURES[build.branch];
  return (
    level >= WORLD_WARRIOR_SKILLS[skill].level && build.skills.includes(skill)
  );
}
export function warriorSkillProfile(
  id: WorldWarriorSkillId,
  build: WarriorBuild,
) {
  return (
    (build.specialized && WARRIOR_SIGNATURES[build.branch].skill === id
      ? specializedProfiles[id]
      : undefined) ?? WORLD_WARRIOR_SKILLS[id]
  );
}
export function warriorBuildAllowed(build: WarriorBuild, xp: number) {
  const level = combatLevel(xp);
  return (
    build.skills.every((id) =>
      warriorSkillAvailable(id, build.branch, level),
    ) &&
    (build.specialized
      ? build.slowingSkill === null &&
        warriorSpecializationAvailable(build, level)
      : build.slowingSkill === null ||
        (level >= WARRIOR_MODIFIER_LEVEL &&
          build.skills.includes(build.slowingSkill) &&
          canAttachWarriorSlow(build.slowingSkill)))
  );
}
export function readWarriorBuild(value: unknown, xp: number) {
  const parsed = WarriorBuildSchema.safeParse(value);
  return parsed.success && warriorBuildAllowed(parsed.data, xp)
    ? parsed.data
    : DEFAULT_WARRIOR_BUILD;
}
