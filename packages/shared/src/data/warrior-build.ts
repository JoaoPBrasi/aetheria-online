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
export type WarriorBranch = (typeof WARRIOR_BRANCH_IDS)[number];

export const WARRIOR_BRANCH_META: Record<
  WarriorBranch,
  { name: string; subtitle: string; icon: string; description: string }
> = {
  offensive: {
    name: 'Ofensivo',
    subtitle: 'DPS & Pressão',
    icon: '⚔',
    description:
      'Maximize dano explosivo, ataques em área, vulnerabilidade e pressão contínua.',
  },
  balanced: {
    name: 'Equilibrado',
    subtitle: 'DPS & Defesa',
    icon: '⇄',
    description:
      'Combine contra-ataques precisos, aparo, mobilidade tática e ritmo constante.',
  },
  defensive: {
    name: 'Defensivo',
    subtitle: 'Tank & Controle',
    icon: '⛨',
    description:
      'Proteja a linha de frente com guarda reforçada, provocar em área, atordoamento e escudo.',
  },
};

export const WORLD_WARRIOR_SKILL_IDS = [
  'step_cut',
  'tendon_cut',
  'shield_rebuff',
  'crushing_blow',
  'wide_slash',
  'rupture_strike',
  'decisive_charge',
  'retreating_step',
  'steel_cadence',
  'arc_counter',
  'duelist_flurry',
  'shield_wall',
  'taunt_challenge',
  'shield_bash',
  'iron_bastion',
] as const;
export type WorldWarriorSkillId = (typeof WORLD_WARRIOR_SKILL_IDS)[number];

export interface SkillProfile {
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
  maxTargets?: number;
  push?: number;
  stunMs?: number;
  interrupts?: boolean;
  vulnerableMs?: number;
  vulnerableMultiplier?: number;
  opensFinisher?: boolean;
  guard?: number;
  guardAfterActiveMs?: number;
  guardDamageMultiplier?: number;
  tauntRadius?: number;
  tauntDurationMs?: number;
  shieldHealthRatio?: number;
  shieldDurationMs?: number;
}

export const WORLD_WARRIOR_SKILLS: Record<WorldWarriorSkillId, SkillProfile> = {
  step_cut: {
    ...ARENA_WARRIOR_SKILLS.step_cut,
    family: 'step_cut',
    branch: 'offensive',
    level: 1,
    description: 'Avance na direção da mira e golpeie o alvo.',
    movement: { speed: ARENA_WARRIOR_SKILLS.step_cut.stepSpeed },
  },
  tendon_cut: {
    ...ARENA_WARRIOR_SKILLS.tendon_cut,
    family: 'tendon_cut',
    branch: 'balanced',
    level: 1,
    description:
      'Finalize o combo após dois acertos e reduza a velocidade do alvo.',
  },
  shield_rebuff: {
    ...ARENA_WARRIOR_SKILLS.shield_rebuff,
    family: 'shield_rebuff',
    branch: 'defensive',
    level: 1,
    description: 'Após bloquear, golpeie com o escudo e empurre o inimigo.',
  },
  crushing_blow: {
    ...ARENA_WARRIOR_SKILLS.tendon_cut,
    name: 'Golpe Demolidor',
    family: 'tendon_cut',
    branch: 'offensive',
    level: 4,
    description:
      'Finalize o combo com dano concentrado, alcance menor e recuperação mais longa.',
    windup: 180,
    range: 75,
    arc: 1.45,
    damage: 36,
    recovery: 370,
    cooldownMs: 8000,
  },
  wide_slash: {
    name: 'Talho Largo',
    family: 'step_cut',
    branch: 'offensive',
    level: 6,
    description:
      'Desfere um corte amplo que atinge até 3 inimigos à frente.',
    windup: 160,
    active: 120,
    recovery: 260,
    range: 88,
    arc: 2.4,
    damage: 26,
    maxTargets: 3,
    cooldownMs: 6500,
  },
  rupture_strike: {
    name: 'Ruptura',
    family: 'step_cut',
    branch: 'offensive',
    level: 8,
    description:
      'Golpe perfurante que atordoa brevemente e deixa o alvo vulnerável (+20% dano por 3 s).',
    windup: 170,
    active: 110,
    recovery: 280,
    range: 82,
    arc: 1.35,
    damage: 34,
    cooldownMs: 7500,
    stunMs: 400,
    vulnerableMs: 3000,
    vulnerableMultiplier: 1.2,
  },
  decisive_charge: {
    name: 'Investida Decisiva',
    family: 'step_cut',
    branch: 'offensive',
    level: 10,
    description:
      'Avanço veloz com impacto devastador e atordoamento breve no alvo.',
    windup: 150,
    active: 120,
    recovery: 360,
    range: 82,
    arc: 1.4,
    damage: 46,
    cooldownMs: 10000,
    movement: { speed: 520 },
    stunMs: 500,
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
    push: 12,
    recovery: 210,
    cooldownMs: 5500,
    movement: { speed: 280, backward: true },
  },
  steel_cadence: {
    name: 'Cadência de Aço',
    family: 'step_cut',
    branch: 'balanced',
    level: 6,
    description:
      'Corte ágil que abre imediatamente a janela para finalizações em F.',
    windup: 85,
    active: 100,
    recovery: 190,
    range: 80,
    arc: 1.7,
    damage: 22,
    cooldownMs: 5500,
    opensFinisher: true,
  },
  arc_counter: {
    name: 'Contra-ataque em Arco',
    family: 'shield_rebuff',
    branch: 'balanced',
    level: 8,
    description:
      'Após bloquear, responde com uma varredura ampla em até 3 inimigos.',
    windup: 90,
    active: 110,
    recovery: 210,
    range: 86,
    arc: 2.5,
    damage: 26,
    maxTargets: 3,
    push: 22,
    cooldownMs: 6500,
  },
  duelist_flurry: {
    name: 'Duelo em Movimento',
    family: 'step_cut',
    branch: 'balanced',
    level: 10,
    description:
      'Avança golpeando e mantém guarda frontal protetora logo após o corte.',
    windup: 110,
    active: 120,
    recovery: 240,
    range: 84,
    arc: 1.7,
    damage: 36,
    cooldownMs: 8500,
    movement: { speed: 360 },
    guard: Math.PI / 3,
    guardAfterActiveMs: 400,
  },
  shield_wall: {
    ...ARENA_WARRIOR_SKILLS.shield_rebuff,
    name: 'Muralha',
    family: 'shield_rebuff',
    branch: 'defensive',
    level: 4,
    description:
      'Após bloquear, reforça a guarda em um arco maior por 1,2 s.',
    windup: 50,
    active: 1200,
    recovery: 150,
    range: 0,
    arc: 0,
    damage: 0,
    push: undefined,
    cooldownMs: 9500,
    guard: Math.PI / 2,
  },
  taunt_challenge: {
    name: 'Desafio',
    family: 'step_cut',
    branch: 'defensive',
    level: 6,
    description:
      'Brado tático que provoca inimigos em até 160 px para focarem em você por 4 s.',
    windup: 60,
    active: 140,
    recovery: 180,
    range: 0,
    arc: 0,
    damage: 0,
    cooldownMs: 8000,
    tauntRadius: 160,
    tauntDurationMs: 4000,
  },
  shield_bash: {
    name: 'Batida de Escudo',
    family: 'step_cut',
    branch: 'defensive',
    level: 8,
    description:
      'Golpe pesado de escudo que interrompe ataques e atordoa o inimigo por 1,1 s.',
    windup: 95,
    active: 100,
    recovery: 210,
    range: 76,
    arc: 1.45,
    damage: 18,
    push: 18,
    cooldownMs: 7000,
    stunMs: 1100,
    interrupts: true,
  },
  iron_bastion: {
    name: 'Bastião de Ferro',
    family: 'step_cut',
    branch: 'defensive',
    level: 10,
    description:
      'Ergue barreira equivalente a 35% da vida máxima, sustenta guarda ampla e provoca ao redor.',
    windup: 60,
    active: 1600,
    recovery: 180,
    range: 0,
    arc: 0,
    damage: 0,
    cooldownMs: 14000,
    guard: Math.PI * 0.6,
    shieldHealthRatio: 0.35,
    shieldDurationMs: 4000,
    tauntRadius: 120,
    tauntDurationMs: 3000,
  },
};

export const WARRIOR_TALENT_NODE_IDS = [
  // Ofensivo (11 nós)
  'off_step_cut',
  'off_ferocity',
  'off_slow',
  'off_crushing_blow',
  'off_precise_edge',
  'off_wide_slash',
  'off_momentum',
  'off_rupture_strike',
  'off_executioner',
  'off_decisive_charge',
  'off_relentless',
  // Equilibrado (11 nós)
  'bal_tendon_cut',
  'bal_footwork',
  'bal_slow',
  'bal_retreating_step',
  'bal_agile_retreat',
  'bal_steel_cadence',
  'bal_riposte_mastery',
  'bal_arc_counter',
  'bal_battle_rhythm',
  'bal_duelist_flurry',
  'bal_duelist_mark',
  // Defensivo (11 nós)
  'def_shield_rebuff',
  'def_iron_skin',
  'def_slow',
  'def_shield_wall',
  'def_firm_guard',
  'def_taunt_challenge',
  'def_stalwart',
  'def_shield_bash',
  'def_guardian_aura',
  'def_iron_bastion',
  'def_last_stand',
] as const;
export type WarriorTalentNodeId = (typeof WARRIOR_TALENT_NODE_IDS)[number];

export type WarriorTalentNodeKind = 'starter' | 'skill' | 'passive' | 'modifier';

export interface WarriorTalentNodeDef {
  id: WarriorTalentNodeId;
  branch: WarriorBranch;
  kind: WarriorTalentNodeKind;
  name: string;
  description: string;
  icon: string;
  minLevel: number;
  maxRank: number;
  column: 0 | 1 | 2;
  row: number;
  parentId: WarriorTalentNodeId | null;
  skillId?: WorldWarriorSkillId;
}

export const WARRIOR_TALENT_NODES: Record<
  WarriorTalentNodeId,
  WarriorTalentNodeDef
> = {
  // === OFENSIVO (DPS & Pressão) ===
  off_step_cut: {
    id: 'off_step_cut',
    branch: 'offensive',
    kind: 'starter',
    name: WORLD_WARRIOR_SKILLS.step_cut.name,
    description: WORLD_WARRIOR_SKILLS.step_cut.description,
    icon: '➶',
    minLevel: 1,
    maxRank: 0,
    column: 1,
    row: 0,
    parentId: null,
    skillId: 'step_cut',
  },
  off_ferocity: {
    id: 'off_ferocity',
    branch: 'offensive',
    kind: 'passive',
    name: 'Ferocidade',
    description: '+4% de dano em golpes e habilidades por ponto.',
    icon: '🔥',
    minLevel: 1,
    maxRank: 3,
    column: 0,
    row: 1,
    parentId: 'off_step_cut',
  },
  off_slow: {
    id: 'off_slow',
    branch: 'offensive',
    kind: 'modifier',
    name: 'Retardante Ofensivo',
    description:
      'Suas habilidades ofensivas reduzem a velocidade do alvo em 20% por 1,2 s.',
    icon: '⌛',
    minLevel: 2,
    maxRank: 1,
    column: 2,
    row: 1,
    parentId: 'off_step_cut',
  },
  off_crushing_blow: {
    id: 'off_crushing_blow',
    branch: 'offensive',
    kind: 'skill',
    name: WORLD_WARRIOR_SKILLS.crushing_blow.name,
    description: WORLD_WARRIOR_SKILLS.crushing_blow.description,
    icon: '⚔',
    minLevel: 4,
    maxRank: 1,
    column: 1,
    row: 2,
    parentId: 'off_step_cut',
    skillId: 'crushing_blow',
  },
  off_precise_edge: {
    id: 'off_precise_edge',
    branch: 'offensive',
    kind: 'modifier',
    name: 'Gume Preciso',
    description:
      '+3 de dano base por ponto e arco concentrado no Golpe Demolidor.',
    icon: '◆',
    minLevel: 4,
    maxRank: 2,
    column: 2,
    row: 2,
    parentId: 'off_crushing_blow',
  },
  off_wide_slash: {
    id: 'off_wide_slash',
    branch: 'offensive',
    kind: 'skill',
    name: WORLD_WARRIOR_SKILLS.wide_slash.name,
    description: WORLD_WARRIOR_SKILLS.wide_slash.description,
    icon: '☽',
    minLevel: 6,
    maxRank: 1,
    column: 1,
    row: 3,
    parentId: 'off_crushing_blow',
    skillId: 'wide_slash',
  },
  off_momentum: {
    id: 'off_momentum',
    branch: 'offensive',
    kind: 'passive',
    name: 'Ímpeto',
    description:
      '-6% de recarga em habilidades livres por ponto e +10% de dano com sequência ≥ 3.',
    icon: '⚡',
    minLevel: 6,
    maxRank: 3,
    column: 0,
    row: 3,
    parentId: 'off_wide_slash',
  },
  off_rupture_strike: {
    id: 'off_rupture_strike',
    branch: 'offensive',
    kind: 'skill',
    name: WORLD_WARRIOR_SKILLS.rupture_strike.name,
    description: WORLD_WARRIOR_SKILLS.rupture_strike.description,
    icon: '✸',
    minLevel: 8,
    maxRank: 1,
    column: 1,
    row: 4,
    parentId: 'off_wide_slash',
    skillId: 'rupture_strike',
  },
  off_executioner: {
    id: 'off_executioner',
    branch: 'offensive',
    kind: 'passive',
    name: 'Carrasco',
    description:
      '+6% de dano por ponto contra inimigos abaixo de 50% de vida.',
    icon: '☠',
    minLevel: 8,
    maxRank: 3,
    column: 2,
    row: 4,
    parentId: 'off_rupture_strike',
  },
  off_decisive_charge: {
    id: 'off_decisive_charge',
    branch: 'offensive',
    kind: 'skill',
    name: WORLD_WARRIOR_SKILLS.decisive_charge.name,
    description: WORLD_WARRIOR_SKILLS.decisive_charge.description,
    icon: '➤',
    minLevel: 10,
    maxRank: 1,
    column: 1,
    row: 5,
    parentId: 'off_rupture_strike',
    skillId: 'decisive_charge',
  },
  off_relentless: {
    id: 'off_relentless',
    branch: 'offensive',
    kind: 'passive',
    name: 'Pressão Contínua',
    description:
      'Acertar uma habilidade reduz em 0,5 s por ponto a recarga das demais habilidades.',
    icon: '∞',
    minLevel: 10,
    maxRank: 2,
    column: 1,
    row: 6,
    parentId: 'off_decisive_charge',
  },

  // === EQUILIBRADO (DPS & Defesa) ===
  bal_tendon_cut: {
    id: 'bal_tendon_cut',
    branch: 'balanced',
    kind: 'starter',
    name: WORLD_WARRIOR_SKILLS.tendon_cut.name,
    description: WORLD_WARRIOR_SKILLS.tendon_cut.description,
    icon: '✧',
    minLevel: 1,
    maxRank: 0,
    column: 1,
    row: 0,
    parentId: null,
    skillId: 'tendon_cut',
  },
  bal_footwork: {
    id: 'bal_footwork',
    branch: 'balanced',
    kind: 'passive',
    name: 'Passo Lateral',
    description:
      '-50 ms na recarga da esquiva e +4% de velocidade em ações e guarda por ponto.',
    icon: '»',
    minLevel: 1,
    maxRank: 3,
    column: 0,
    row: 1,
    parentId: 'bal_tendon_cut',
  },
  bal_slow: {
    id: 'bal_slow',
    branch: 'balanced',
    kind: 'modifier',
    name: 'Retardante Tático',
    description:
      'Habilidades de avanço e contra-ataque reduzem a velocidade do alvo em 20% por 1,2 s.',
    icon: '⌛',
    minLevel: 2,
    maxRank: 1,
    column: 2,
    row: 1,
    parentId: 'bal_tendon_cut',
  },
  bal_retreating_step: {
    id: 'bal_retreating_step',
    branch: 'balanced',
    kind: 'skill',
    name: WORLD_WARRIOR_SKILLS.retreating_step.name,
    description: WORLD_WARRIOR_SKILLS.retreating_step.description,
    icon: '↶',
    minLevel: 4,
    maxRank: 1,
    column: 1,
    row: 2,
    parentId: 'bal_tendon_cut',
    skillId: 'retreating_step',
  },
  bal_agile_retreat: {
    id: 'bal_agile_retreat',
    branch: 'balanced',
    kind: 'modifier',
    name: 'Recuo Ágil',
    description:
      '+5 px de recuo e -0,4 s de recarga por ponto no Passo de Retorno.',
    icon: '◆',
    minLevel: 4,
    maxRank: 2,
    column: 2,
    row: 2,
    parentId: 'bal_retreating_step',
  },
  bal_steel_cadence: {
    id: 'bal_steel_cadence',
    branch: 'balanced',
    kind: 'skill',
    name: WORLD_WARRIOR_SKILLS.steel_cadence.name,
    description: WORLD_WARRIOR_SKILLS.steel_cadence.description,
    icon: '✦',
    minLevel: 6,
    maxRank: 1,
    column: 1,
    row: 3,
    parentId: 'bal_retreating_step',
    skillId: 'steel_cadence',
  },
  bal_riposte_mastery: {
    id: 'bal_riposte_mastery',
    branch: 'balanced',
    kind: 'passive',
    name: 'Mestre do Aparo',
    description:
      '+15 ms na janela de aparo e +10% de dano de contra-ataque por ponto.',
    icon: '⛨',
    minLevel: 6,
    maxRank: 3,
    column: 0,
    row: 3,
    parentId: 'bal_steel_cadence',
  },
  bal_arc_counter: {
    id: 'bal_arc_counter',
    branch: 'balanced',
    kind: 'skill',
    name: WORLD_WARRIOR_SKILLS.arc_counter.name,
    description: WORLD_WARRIOR_SKILLS.arc_counter.description,
    icon: '◠',
    minLevel: 8,
    maxRank: 1,
    column: 1,
    row: 4,
    parentId: 'bal_steel_cadence',
    skillId: 'arc_counter',
  },
  bal_battle_rhythm: {
    id: 'bal_battle_rhythm',
    branch: 'balanced',
    kind: 'passive',
    name: 'Ritmo de Batalha',
    description:
      'Bloquear ou aparar reduz as recargas em 0,35 s por ponto e concede +3% de dano.',
    icon: '◈',
    minLevel: 8,
    maxRank: 3,
    column: 2,
    row: 4,
    parentId: 'bal_arc_counter',
  },
  bal_duelist_flurry: {
    id: 'bal_duelist_flurry',
    branch: 'balanced',
    kind: 'skill',
    name: WORLD_WARRIOR_SKILLS.duelist_flurry.name,
    description: WORLD_WARRIOR_SKILLS.duelist_flurry.description,
    icon: '⚔',
    minLevel: 10,
    maxRank: 1,
    column: 1,
    row: 5,
    parentId: 'bal_arc_counter',
    skillId: 'duelist_flurry',
  },
  bal_duelist_mark: {
    id: 'bal_duelist_mark',
    branch: 'balanced',
    kind: 'passive',
    name: 'Marca do Duelista',
    description:
      'Acertos de habilidade marcam o alvo por 4 s; o próximo golpe básico ou contra-ataque causa +15% de dano por ponto.',
    icon: '◎',
    minLevel: 10,
    maxRank: 2,
    column: 1,
    row: 6,
    parentId: 'bal_duelist_flurry',
  },

  // === DEFENSIVO (Tank & Controle) ===
  def_shield_rebuff: {
    id: 'def_shield_rebuff',
    branch: 'defensive',
    kind: 'starter',
    name: WORLD_WARRIOR_SKILLS.shield_rebuff.name,
    description: WORLD_WARRIOR_SKILLS.shield_rebuff.description,
    icon: '⛨',
    minLevel: 1,
    maxRank: 0,
    column: 1,
    row: 0,
    parentId: null,
    skillId: 'shield_rebuff',
  },
  def_iron_skin: {
    id: 'def_iron_skin',
    branch: 'defensive',
    kind: 'passive',
    name: 'Pele de Ferro',
    description: '+2 de defesa física e +12 de vida máxima por ponto.',
    icon: '♥',
    minLevel: 1,
    maxRank: 3,
    column: 0,
    row: 1,
    parentId: 'def_shield_rebuff',
  },
  def_slow: {
    id: 'def_slow',
    branch: 'defensive',
    kind: 'modifier',
    name: 'Retardante de Escudo',
    description:
      'Golpes de escudo reduzem a velocidade do alvo em 25% por 1,5 s.',
    icon: '⌛',
    minLevel: 2,
    maxRank: 1,
    column: 2,
    row: 1,
    parentId: 'def_shield_rebuff',
  },
  def_shield_wall: {
    id: 'def_shield_wall',
    branch: 'defensive',
    kind: 'skill',
    name: WORLD_WARRIOR_SKILLS.shield_wall.name,
    description: WORLD_WARRIOR_SKILLS.shield_wall.description,
    icon: '▣',
    minLevel: 4,
    maxRank: 1,
    column: 1,
    row: 2,
    parentId: 'def_shield_rebuff',
    skillId: 'shield_wall',
  },
  def_firm_guard: {
    id: 'def_firm_guard',
    branch: 'defensive',
    kind: 'modifier',
    name: 'Guarda Firme',
    description:
      'Reduz dano sofrido durante Muralha (20% → 16% → 12%) e aumenta duração em +200 ms por ponto.',
    icon: '◆',
    minLevel: 4,
    maxRank: 2,
    column: 2,
    row: 2,
    parentId: 'def_shield_wall',
  },
  def_taunt_challenge: {
    id: 'def_taunt_challenge',
    branch: 'defensive',
    kind: 'skill',
    name: WORLD_WARRIOR_SKILLS.taunt_challenge.name,
    description: WORLD_WARRIOR_SKILLS.taunt_challenge.description,
    icon: '⚑',
    minLevel: 6,
    maxRank: 1,
    column: 1,
    row: 3,
    parentId: 'def_shield_wall',
    skillId: 'taunt_challenge',
  },
  def_stalwart: {
    id: 'def_stalwart',
    branch: 'defensive',
    kind: 'passive',
    name: 'Postura Firme',
    description:
      'Reduz dano na guarda comum (20% → 17% → 14% → 11%) e +10% alcance/duração de provocar por ponto.',
    icon: '⛨',
    minLevel: 6,
    maxRank: 3,
    column: 0,
    row: 3,
    parentId: 'def_taunt_challenge',
  },
  def_shield_bash: {
    id: 'def_shield_bash',
    branch: 'defensive',
    kind: 'skill',
    name: WORLD_WARRIOR_SKILLS.shield_bash.name,
    description: WORLD_WARRIOR_SKILLS.shield_bash.description,
    icon: '❖',
    minLevel: 8,
    maxRank: 1,
    column: 1,
    row: 4,
    parentId: 'def_taunt_challenge',
    skillId: 'shield_bash',
  },
  def_guardian_aura: {
    id: 'def_guardian_aura',
    branch: 'defensive',
    kind: 'passive',
    name: 'Cobertura do Guardião',
    description:
      'Enquanto você está em guarda ou Muralha, aliados do grupo a até 180 px sofrem -5% de dano por ponto.',
    icon: '✚',
    minLevel: 8,
    maxRank: 3,
    column: 2,
    row: 4,
    parentId: 'def_shield_bash',
  },
  def_iron_bastion: {
    id: 'def_iron_bastion',
    branch: 'defensive',
    kind: 'skill',
    name: WORLD_WARRIOR_SKILLS.iron_bastion.name,
    description: WORLD_WARRIOR_SKILLS.iron_bastion.description,
    icon: '♜',
    minLevel: 10,
    maxRank: 1,
    column: 1,
    row: 5,
    parentId: 'def_shield_bash',
    skillId: 'iron_bastion',
  },
  def_last_stand: {
    id: 'def_last_stand',
    branch: 'defensive',
    kind: 'passive',
    name: 'Última Linha',
    description:
      'Abaixo de 40% de vida recebe -10% de dano por ponto e cada bloqueio restaura +3 de HP por ponto (recarga 2 s).',
    icon: '★',
    minLevel: 10,
    maxRank: 2,
    column: 1,
    row: 6,
    parentId: 'def_iron_bastion',
  },
};

export const WARRIOR_BRANCH_NODES: Record<
  WarriorBranch,
  readonly WarriorTalentNodeDef[]
> = {
  offensive: WARRIOR_TALENT_NODE_IDS.map((id) => WARRIOR_TALENT_NODES[id]).filter(
    (n) => n.branch === 'offensive',
  ),
  balanced: WARRIOR_TALENT_NODE_IDS.map((id) => WARRIOR_TALENT_NODES[id]).filter(
    (n) => n.branch === 'balanced',
  ),
  defensive: WARRIOR_TALENT_NODE_IDS.map((id) => WARRIOR_TALENT_NODES[id]).filter(
    (n) => n.branch === 'defensive',
  ),
};

export const WARRIOR_SKILL_NODE = Object.fromEntries(
  WARRIOR_TALENT_NODE_IDS.flatMap((id) => {
    const node = WARRIOR_TALENT_NODES[id];
    return node.skillId ? [[node.skillId, node] as const] : [];
  }),
) as Record<WorldWarriorSkillId, WarriorTalentNodeDef>;

const skillId = z.enum(WORLD_WARRIOR_SKILL_IDS);
const nodeId = z.enum(WARRIOR_TALENT_NODE_IDS);

export const WarriorBuildSchema = z
  .object({
    branch: z.enum(WARRIOR_BRANCH_IDS),
    skills: z
      .tuple([skillId, skillId, skillId])
      .refine(
        (skills) => new Set(skills).size === 3,
        'Equipe três habilidades diferentes.',
      ),
    nodes: z.partialRecord(nodeId, z.number().int().min(1).max(3)).default({}),
  })
  .strict();

export type WarriorBuild = z.infer<typeof WarriorBuildSchema>;
export type WarriorTalentRanks = WarriorBuild['nodes'];

export const STARTER_WARRIOR_SKILLS: readonly [
  WorldWarriorSkillId,
  WorldWarriorSkillId,
  WorldWarriorSkillId,
] = ['step_cut', 'shield_rebuff', 'tendon_cut'];

export const DEFAULT_WARRIOR_BUILD: WarriorBuild = {
  branch: 'balanced',
  skills: ['step_cut', 'shield_rebuff', 'tendon_cut'],
  nodes: {},
};

export const WARRIOR_BUILD_ERROR =
  'A build contém habilidades ou efeitos indisponíveis.';
export const WARRIOR_BUILD_IN_COMBAT =
  'Aguarde sair de combate para trocar a build.';
export const WARRIOR_BUILD_LOCK_MS = 5000;
export const WARRIOR_MODIFIER_LEVEL = 2;

export function warriorTotalTalentPoints(level: number) {
  return Math.max(1, Math.floor(level));
}

export function warriorSpentTalentPoints(nodes?: WarriorTalentRanks) {
  if (!nodes) return 0;
  let total = 0;
  for (const id of WARRIOR_TALENT_NODE_IDS) {
    total += nodes[id] ?? 0;
  }
  return total;
}

export function warriorNodeRank(
  build: Pick<WarriorBuild, 'branch' | 'nodes'> | undefined,
  id: WarriorTalentNodeId,
) {
  if (!build || WARRIOR_TALENT_NODES[id].branch !== build.branch) return 0;
  return build.nodes?.[id] ?? 0;
}

export function warriorNodeUnlocked(
  id: WarriorTalentNodeId,
  build: Pick<WarriorBuild, 'branch' | 'nodes'>,
  level: number,
) {
  const node = WARRIOR_TALENT_NODES[id];
  if (node.branch !== build.branch || level < node.minLevel) return false;
  if (!node.parentId) return true;
  const parent = WARRIOR_TALENT_NODES[node.parentId];
  return parent.maxRank === 0 || (build.nodes?.[parent.id] ?? 0) >= 1;
}

export function warriorSkillAvailable(
  id: WorldWarriorSkillId,
  buildOrBranch: Pick<WarriorBuild, 'branch' | 'nodes'> | WarriorBranch,
  level: number,
) {
  const skill = WORLD_WARRIOR_SKILLS[id];
  if (skill.level === 1) return true;
  if (typeof buildOrBranch === 'string') {
    return level >= skill.level && skill.branch === buildOrBranch;
  }
  const node = WARRIOR_SKILL_NODE[id];
  return (
    skill.branch === buildOrBranch.branch &&
    level >= node.minLevel &&
    (buildOrBranch.nodes?.[node.id] ?? 0) >= 1
  );
}

export function warriorAvailableSkills(
  build: Pick<WarriorBuild, 'branch' | 'nodes'>,
  level: number,
) {
  return WORLD_WARRIOR_SKILL_IDS.filter((id) =>
    warriorSkillAvailable(id, build, level),
  );
}

export interface WarriorBuildBonuses {
  damageMultiplier: number;
  chainDamageBonus: number;
  executeBonusPerHalfHp: number;
  freeSkillCooldownMultiplier: number;
  hitCooldownReductionMs: number;
  dodgeCooldownReductionMs: number;
  actionSpeedBonus: number;
  parryWindowBonusMs: number;
  riposteDamageBonus: number;
  blockCooldownReductionMs: number;
  duelistMarkBonus: number;
  bonusDefense: number;
  bonusMaxHealth: number;
  guardDamageMultiplier: number;
  wallDamageMultiplier: number;
  wallDurationBonusMs: number;
  tauntScaleBonus: number;
  guardianAuraReduction: number;
  lastStandDamageReduction: number;
  lastStandBlockHeal: number;
  slowEnabled: boolean;
  slowMultiplier: number;
  slowDurationMs: number;
}

export function warriorBuildBonuses(
  build?: Pick<WarriorBuild, 'branch' | 'nodes'>,
): WarriorBuildBonuses {
  const rank = (id: WarriorTalentNodeId) => warriorNodeRank(build, id);

  const ferocity = rank('off_ferocity');
  const offSlow = rank('off_slow');
  const momentum = rank('off_momentum');
  const executioner = rank('off_executioner');
  const relentless = rank('off_relentless');

  const footwork = rank('bal_footwork');
  const balSlow = rank('bal_slow');
  const riposteMastery = rank('bal_riposte_mastery');
  const battleRhythm = rank('bal_battle_rhythm');
  const duelistMark = rank('bal_duelist_mark');

  const ironSkin = rank('def_iron_skin');
  const defSlow = rank('def_slow');
  const firmGuard = rank('def_firm_guard');
  const stalwart = rank('def_stalwart');
  const guardianAura = rank('def_guardian_aura');
  const lastStand = rank('def_last_stand');

  const slowEnabled = offSlow > 0 || balSlow > 0 || defSlow > 0;

  return {
    damageMultiplier: Number((1 + ferocity * 0.04 + battleRhythm * 0.03).toFixed(2)),
    chainDamageBonus: momentum > 0 ? 0.1 : 0,
    executeBonusPerHalfHp: executioner * 0.06,
    freeSkillCooldownMultiplier: 1 - momentum * 0.06,
    hitCooldownReductionMs: relentless * 500,
    dodgeCooldownReductionMs: footwork * 50,
    actionSpeedBonus: footwork * 0.04,
    parryWindowBonusMs: riposteMastery * 15,
    riposteDamageBonus: riposteMastery * 0.1,
    blockCooldownReductionMs: battleRhythm * 350,
    duelistMarkBonus: duelistMark * 0.15,
    bonusDefense: ironSkin * 2,
    bonusMaxHealth: ironSkin * 12,
    guardDamageMultiplier: Number(Math.max(0.08, 0.2 - stalwart * 0.03).toFixed(2)),
    wallDamageMultiplier: Number(Math.max(0.08, 0.2 - firmGuard * 0.04).toFixed(2)),
    wallDurationBonusMs: firmGuard * 200,
    tauntScaleBonus: stalwart * 0.1,
    guardianAuraReduction: guardianAura * 0.05,
    lastStandDamageReduction: lastStand * 0.1,
    lastStandBlockHeal: lastStand * 3,
    slowEnabled,
    slowMultiplier: defSlow > 0 ? 0.75 : 0.8,
    slowDurationMs: defSlow > 0 ? 1500 : 1200,
  };
}

export function warriorSkillAppliesSlow(
  id: WorldWarriorSkillId,
  build?: Pick<WarriorBuild, 'branch' | 'nodes'>,
) {
  if (!build) return false;
  if (build.branch === 'offensive' && warriorNodeRank(build, 'off_slow') > 0) {
    return WORLD_WARRIOR_SKILLS[id].branch === 'offensive';
  }
  if (build.branch === 'balanced' && warriorNodeRank(build, 'bal_slow') > 0) {
    return (
      id === 'step_cut' ||
      id === 'retreating_step' ||
      id === 'steel_cadence' ||
      id === 'arc_counter' ||
      id === 'duelist_flurry'
    );
  }
  if (build.branch === 'defensive' && warriorNodeRank(build, 'def_slow') > 0) {
    return id === 'shield_rebuff' || id === 'shield_bash';
  }
  return false;
}

export function warriorSkillProfile(
  id: WorldWarriorSkillId,
  build: Pick<WarriorBuild, 'branch' | 'nodes'>,
): SkillProfile {
  const base = WORLD_WARRIOR_SKILLS[id];
  const bonuses = warriorBuildBonuses(build);
  let profile: SkillProfile = { ...base };

  if (
    bonuses.freeSkillCooldownMultiplier < 1 &&
    base.family === 'step_cut'
  ) {
    profile.cooldownMs = Math.round(
      profile.cooldownMs * bonuses.freeSkillCooldownMultiplier,
    );
  }

  if (id === 'crushing_blow') {
    const precise = warriorNodeRank(build, 'off_precise_edge');
    if (precise > 0) {
      profile.damage += precise * 3;
      profile.arc = Number(Math.max(1.1, profile.arc - precise * 0.12).toFixed(2));
    }
  } else if (id === 'retreating_step') {
    const agile = warriorNodeRank(build, 'bal_agile_retreat');
    if (agile > 0) {
      profile.movement = {
        speed: 280 + agile * 50,
        backward: true,
      };
      profile.cooldownMs = Math.max(3000, profile.cooldownMs - agile * 400);
    }
  } else if (id === 'shield_wall') {
    profile.guardDamageMultiplier = bonuses.wallDamageMultiplier;
    profile.active += bonuses.wallDurationBonusMs;
  } else if (id === 'iron_bastion') {
    profile.guardDamageMultiplier = bonuses.wallDamageMultiplier;
    if (bonuses.tauntScaleBonus > 0) {
      profile.tauntRadius = Math.round(
        (profile.tauntRadius ?? 120) * (1 + bonuses.tauntScaleBonus),
      );
      profile.tauntDurationMs = Math.round(
        (profile.tauntDurationMs ?? 3000) * (1 + bonuses.tauntScaleBonus),
      );
    }
  } else if (id === 'taunt_challenge' && bonuses.tauntScaleBonus > 0) {
    profile.tauntRadius = Math.round(
      (profile.tauntRadius ?? 160) * (1 + bonuses.tauntScaleBonus),
    );
    profile.tauntDurationMs = Math.round(
      (profile.tauntDurationMs ?? 4000) * (1 + bonuses.tauntScaleBonus),
    );
  }

  return profile;
}

export function warriorBuildAllowed(build: WarriorBuild, xp: number) {
  const level = combatLevel(xp);
  const nodes = build.nodes ?? {};

  for (const [rawId, rawRank] of Object.entries(nodes)) {
    const id = rawId as WarriorTalentNodeId;
    const def = WARRIOR_TALENT_NODES[id];
    if (!def || def.branch !== build.branch || def.maxRank === 0) return false;
    if (
      typeof rawRank !== 'number' ||
      !Number.isInteger(rawRank) ||
      rawRank < 1 ||
      rawRank > def.maxRank
    )
      return false;
    if (!warriorNodeUnlocked(id, build, level)) return false;
  }

  if (warriorSpentTalentPoints(nodes) > warriorTotalTalentPoints(level)) {
    return false;
  }

  return (
    new Set(build.skills).size === 3 &&
    build.skills.every((id) => warriorSkillAvailable(id, build, level))
  );
}

function migrateLegacyWarriorBuild(
  raw: Record<string, unknown>,
  xp: number,
): WarriorBuild | undefined {
  const branchRaw = raw.branch;
  if (
    typeof branchRaw !== 'string' ||
    !(WARRIOR_BRANCH_IDS as readonly string[]).includes(branchRaw)
  ) {
    return undefined;
  }
  const branch = branchRaw as WarriorBranch;
  if (!Array.isArray(raw.skills) || raw.skills.length !== 3) return undefined;
  const skillsValid = raw.skills.every(
    (s): s is WorldWarriorSkillId =>
      typeof s === 'string' &&
      (WORLD_WARRIOR_SKILL_IDS as readonly string[]).includes(s),
  );
  if (!skillsValid || new Set(raw.skills).size !== 3) return undefined;

  const level = combatLevel(xp);
  const budget = warriorTotalTalentPoints(level);
  const nodes: WarriorTalentRanks = {};
  let spent = 0;

  const lvl4SkillNode: Record<WarriorBranch, WarriorTalentNodeId> = {
    offensive: 'off_crushing_blow',
    balanced: 'bal_retreating_step',
    defensive: 'def_shield_wall',
  };
  const lvl4SkillId = WARRIOR_TALENT_NODES[lvl4SkillNode[branch]].skillId!;
  if (raw.skills.includes(lvl4SkillId) && spent < budget) {
    nodes[lvl4SkillNode[branch]] = 1;
    spent++;
  }

  if (raw.specialized === true && nodes[lvl4SkillNode[branch]] === 1 && spent < budget) {
    const sigNode: Record<WarriorBranch, WarriorTalentNodeId> = {
      offensive: 'off_precise_edge',
      balanced: 'bal_agile_retreat',
      defensive: 'def_firm_guard',
    };
    nodes[sigNode[branch]] = 1;
    spent++;
  } else if (typeof raw.slowingSkill === 'string' && spent < budget) {
    const slowNode: Record<WarriorBranch, WarriorTalentNodeId> = {
      offensive: 'off_slow',
      balanced: 'bal_slow',
      defensive: 'def_slow',
    };
    if (level >= WARRIOR_TALENT_NODES[slowNode[branch]].minLevel) {
      nodes[slowNode[branch]] = 1;
      spent++;
    }
  }

  const candidate: WarriorBuild = {
    branch,
    skills: raw.skills as WarriorBuild['skills'],
    nodes,
  };
  return warriorBuildAllowed(candidate, xp) ? candidate : undefined;
}

export function readWarriorBuild(value: unknown, xp: number): WarriorBuild {
  const parsed = WarriorBuildSchema.safeParse(value);
  if (parsed.success && warriorBuildAllowed(parsed.data, xp)) {
    return parsed.data;
  }
  if (value && typeof value === 'object' && !('nodes' in value)) {
    const migrated = migrateLegacyWarriorBuild(
      value as Record<string, unknown>,
      xp,
    );
    if (migrated) return migrated;
  }
  return DEFAULT_WARRIOR_BUILD;
}
