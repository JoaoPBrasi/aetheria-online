import { z } from 'zod';
import { ROGUE_SKILL_IDS, type RogueState } from './RogueConfig.js';
import { MAGE_SKILL_IDS } from './MageConfig.js';
import { WARRIOR_SKILL_IDS } from './WarriorConfig.js';
import { HUNTER_SKILL_IDS } from './HunterConfig.js';
import { CAMPFIRE, CAMPFIRE_REST_RANGE, PLAZA_CAMPFIRE } from './world.js';
import { EQUIPMENT_SLOTS } from './equipment.js';
import { TALENT_IDS, type TalentRanks } from './talents.js';
import { WarriorBuildSchema, type WarriorBuild } from './warrior-build.js';
import { ATTRIBUTE_IDS, type AttributeRanks } from './attributes.js';
import { cemeteryPosition } from './cemetery.js';
export * from './resources.js';
export const ITEMS = {
  wood_daggers: { name: 'Adagas de madeira', stack: 1, tool: true },
  bone_daggers: { name: 'Adagas de osso', stack: 1, tool: true },
  wood: { name: 'Madeira', stack: 99, tool: false },
  stone: { name: 'Pedra', stack: 99, tool: false },
  fiber: { name: 'Fibra', stack: 99, tool: false },
  flower: { name: 'Flor silvestre', stack: 99, tool: false },
  iron_ore: { name: 'Minério de ferro', stack: 99, tool: false },
  iron_ingot: { name: 'Lingote de ferro', stack: 99, tool: false },
  charcoal: { name: 'Carvão vegetal', stack: 99, tool: false },
  axe: { name: 'Machado inicial', stack: 1, tool: true },
  iron_axe: { name: 'Machado de ferro', stack: 1, tool: true },
  pickaxe: { name: 'Picareta inicial', stack: 1, tool: true },
  sickle: { name: 'Foice inicial', stack: 1, tool: true },
  hoe: { name: 'Enxada', stack: 1, tool: true },
  watering_can: { name: 'Regador', stack: 1, tool: true },
  turnip_seed: { name: 'Semente de nabo', stack: 99, tool: false },
  pumpkin_seed: { name: 'Semente de abóbora', stack: 99, tool: false },
  turnip: { name: 'Nabo', stack: 99, tool: false },
  roasted_turnip: { name: 'Nabo assado', stack: 99, tool: false },
  pumpkin_broth: { name: 'Caldo de abóbora', stack: 99, tool: false },
  watch_stew: { name: 'Ensopado da Vigia', stack: 99, tool: false },
  pumpkin: { name: 'Abóbora', stack: 99, tool: false },
  plank: { name: 'Tábua de madeira', stack: 99, tool: false },
  sword: { name: 'Espada de treino', stack: 1, tool: true },
  iron_sword: { name: 'Espada de ferro', stack: 1, tool: true },
  daggers: { name: 'Adagas de treino', stack: 1, tool: true },
  oak_staff: { name: 'Cajado de Carvalho', stack: 1, tool: true },
  apprentice_staff: { name: 'Cajado de Aprendiz', stack: 1, tool: true },
  apprentice_mantle: { name: 'Manto de Aprendiz', stack: 1, tool: false },
  iron_daggers: { name: 'Adagas de ferro', stack: 1, tool: true },
  bow: { name: 'Arco de treino', stack: 1, tool: true },
  hunting_bow: { name: 'Arco de caça', stack: 1, tool: true },
  slime_goo: { name: 'Gosma de slime', stack: 99, tool: false },
  cloth_hood: { name: 'Capuz de pano', stack: 1, tool: false },
  iron_helmet: { name: 'Elmo de ferro', stack: 1, tool: false },
  leather_tunic: { name: 'Túnica de couro', stack: 1, tool: false },
  iron_armor: { name: 'Armadura de ferro', stack: 1, tool: false },
  linen_pants: { name: 'Calças de linho', stack: 1, tool: false },
  iron_greaves: { name: 'Grevas de ferro', stack: 1, tool: false },
  leather_boots: { name: 'Botas de couro', stack: 1, tool: false },
  wooden_shield: { name: 'Escudo de madeira', stack: 1, tool: false },
  iron_shield: { name: 'Escudo de ferro', stack: 1, tool: false },
  forest_amulet: { name: 'Amuleto da floresta', stack: 1, tool: false },
  bone_fragment: { name: 'Fragmento de osso', stack: 99, tool: false },
  orc_leather: { name: 'Couro de saqueador', stack: 99, tool: false },
} as const;
export type ItemId = keyof typeof ITEMS;
export { ROASTED_TURNIP_HEAL } from './food.js';
export const PLAYER_ATTACK_RANGE = 64;
export function basicAttackRange(characterClass?: string) {
  return characterClass === 'mage' ? PLAYER_ATTACK_RANGE * 2 : PLAYER_ATTACK_RANGE;
}
export const PLAYER_ATTACK_COOLDOWN_MS = 400;
export const UNARMED_DAMAGE = 20;
export const WEAPON_DAMAGE = {
  wood_daggers: 22,
  bone_daggers: 27,
  sword: 30,
  iron_sword: 45,
  daggers: 22,
  iron_daggers: 32,
  oak_staff: 28,
  apprentice_staff: 24,
  bow: 24,
  hunting_bow: 36,
} as const;
export type WeaponId = keyof typeof WEAPON_DAMAGE;

export function equippedWeapon(
  equipment: readonly { slot: string; itemId: ItemId }[],
): WeaponId | undefined {
  const item = equipment.find(({ slot }) => slot === 'tool')?.itemId;
  return item && item in WEAPON_DAMAGE ? (item as WeaponId) : undefined;
}
export interface Slot {
  index: number;
  itemId: ItemId;
  quantity: number;
}
export interface GameplaySnapshot {
  class?: import('./classes.js').CharacterClass;
  energy?: number;
  rogueState?: RogueState;
  characterId: string;
  revision: number;
  gold: number;
  inventory: Slot[];
  pendingLoot?: { itemId: ItemId; quantity: number }[];
  equipment: { slot: string; itemId: ItemId }[];
  skills: { profession: string; xp: number }[];
  talents?: TalentRanks;
  warriorBuild?: WarriorBuild;
  attributes?: AttributeRanks;
}
export function combatWeapon({
  equipment,
  inventory,
}: Pick<GameplaySnapshot, 'equipment' | 'inventory'>): WeaponId | undefined {
  const selected = equippedWeapon(equipment);
  if (selected) return selected;
  if (
    inventory.some((item) => item.itemId === 'iron_sword' && item.quantity > 0)
  )
    return 'iron_sword';
  if (inventory.some((item) => item.itemId === 'sword' && item.quantity > 0))
    return 'sword';
  if (
    inventory.some(
      (item) => item.itemId === 'iron_daggers' && item.quantity > 0,
    )
  )
    return 'iron_daggers';
  if (inventory.some((item) => item.itemId === 'daggers' && item.quantity > 0))
    return 'daggers';
  if (
    inventory.some((item) => item.itemId === 'oak_staff' && item.quantity > 0)
  )
    return 'oak_staff';
  if (inventory.some((item) => item.itemId === 'apprentice_staff' && item.quantity > 0))
    return 'apprentice_staff';
  if (
    inventory.some((item) => item.itemId === 'hunting_bow' && item.quantity > 0)
  )
    return 'hunting_bow';
  if (inventory.some((item) => item.itemId === 'bow' && item.quantity > 0))
    return 'bow';
  return undefined;
}
export const PROFESSION_NAMES: Record<string, string> = {
  lumberjack: 'Lenhador',
  miner: 'Mineiro',
  farmer: 'Agricultor',
  blacksmith: 'Ferreiro',
  warrior: 'Guerreiro',
};
export const XP_PER_LEVEL = 100;
export const levelForXp = (xp: number) =>
  1 + Math.floor(Math.sqrt(xp / XP_PER_LEVEL));
export const CRAFTING_INTERACTION_RANGE = 140;
export const CRAFTING_SERVER_MAX_RANGE = 160;

export const CRAFTING_STATIONS = [
  {
    id: 'workbench-plaza',
    name: 'Bancada de trabalho',
    type: 'workbench',
    x: 1456,
    y: 832,
  },
  {
    id: 'forge-blacksmith',
    name: 'Forja do Ferreiro',
    type: 'forge',
    x: 1552,
    y: 832,
  },
  {
    id: 'furnace-blacksmith',
    name: 'Fornalha',
    type: 'furnace',
    x: 1648,
    y: 832,
  },
  {
    id: 'campfire-plaza',
    name: 'Fogueira da Praça',
    type: 'campfire',
    ...PLAZA_CAMPFIRE,
  },
  {
    id: 'campfire-woodland',
    name: 'Fogueira do Bosque',
    type: 'campfire',
    ...CAMPFIRE,
  },
] as const;
export type CraftingStationId = (typeof CRAFTING_STATIONS)[number]['id'];
export type CraftingStationType = (typeof CRAFTING_STATIONS)[number]['type'];

export function craftingStationRange(
  type: CraftingStationType,
  defaultRange = CRAFTING_INTERACTION_RANGE,
) {
  return type === 'campfire' ? CAMPFIRE_REST_RANGE : defaultRange;
}

const recipeIds = [
  'plank',
  'sword',
  'charcoal',
  'iron_ingot',
  'iron_axe',
  'iron_sword',
  'iron_daggers',
  'wood_daggers',
  'bone_daggers',
  'oak_staff',
  'apprentice_staff',
  'apprentice_mantle',
  'hunting_bow',
  'roasted_turnip',
  'pumpkin_broth',
  'watch_stew',
] as const;
export type RecipeId = (typeof recipeIds)[number];

export interface CraftingRecipe {
  id: RecipeId;
  name: string;
  station: CraftingStationType;
  inputs: { itemId: ItemId; quantity: number }[];
  output: { itemId: ItemId; quantity: number };
  profession: string;
  xp: number;
}

export const CRAFTING_RECIPES: Record<RecipeId, CraftingRecipe> = {
  apprentice_staff: {
    id: 'apprentice_staff',
    name: ITEMS.apprentice_staff.name,
    station: 'workbench',
    inputs: [{ itemId: 'wood', quantity: 2 }, { itemId: 'fiber', quantity: 1 }],
    output: { itemId: 'apprentice_staff', quantity: 1 },
    profession: 'blacksmith',
    xp: 8,
  },
  apprentice_mantle: {
    id: 'apprentice_mantle',
    name: ITEMS.apprentice_mantle.name,
    station: 'workbench',
    inputs: [{ itemId: 'fiber', quantity: 3 }],
    output: { itemId: 'apprentice_mantle', quantity: 1 },
    profession: 'blacksmith',
    xp: 8,
  },
  wood_daggers: {
    id: 'wood_daggers',
    name: 'Adagas de madeira',
    station: 'workbench',
    inputs: [
      { itemId: 'wood', quantity: 2 },
      { itemId: 'fiber', quantity: 1 },
    ],
    output: { itemId: 'wood_daggers', quantity: 1 },
    profession: 'blacksmith',
    xp: 15,
  },
  bone_daggers: {
    id: 'bone_daggers',
    name: 'Adagas de osso',
    station: 'workbench',
    inputs: [
      { itemId: 'bone_fragment', quantity: 3 },
      { itemId: 'wood', quantity: 1 },
      { itemId: 'fiber', quantity: 1 },
    ],
    output: { itemId: 'bone_daggers', quantity: 1 },
    profession: 'blacksmith',
    xp: 25,
  },
  iron_daggers: {
    id: 'iron_daggers',
    name: 'Adagas de ferro',
    station: 'forge',
    inputs: [
      { itemId: 'iron_ingot', quantity: 2 },
      { itemId: 'wood', quantity: 1 },
      { itemId: 'fiber', quantity: 1 },
    ],
    output: { itemId: 'iron_daggers', quantity: 1 },
    profession: 'blacksmith',
    xp: 35,
  },
  oak_staff: {
    id: 'oak_staff',
    name: 'Cajado de Carvalho',
    station: 'forge',
    inputs: [
      { itemId: 'iron_ingot', quantity: 2 },
      { itemId: 'wood', quantity: 2 },
      { itemId: 'fiber', quantity: 1 },
    ],
    output: { itemId: 'oak_staff', quantity: 1 },
    profession: 'blacksmith',
    xp: 35,
  },
  hunting_bow: {
    id: 'hunting_bow',
    name: 'Arco de Caça',
    station: 'forge',
    inputs: [
      { itemId: 'iron_ingot', quantity: 1 },
      { itemId: 'wood', quantity: 2 },
      { itemId: 'fiber', quantity: 2 },
    ],
    output: { itemId: 'hunting_bow', quantity: 1 },
    profession: 'blacksmith',
    xp: 35,
  },
  roasted_turnip: {
    id: 'roasted_turnip',
    name: 'Nabo assado',
    station: 'campfire',
    inputs: [{ itemId: 'turnip', quantity: 1 }],
    output: { itemId: 'roasted_turnip', quantity: 1 },
    profession: 'farmer',
    xp: 5,
  },
  pumpkin_broth: {
    id: 'pumpkin_broth',
    name: ITEMS.pumpkin_broth.name,
    station: 'campfire',
    inputs: [
      { itemId: 'pumpkin', quantity: 2 },
      { itemId: 'turnip', quantity: 1 },
    ],
    output: { itemId: 'pumpkin_broth', quantity: 1 },
    profession: 'farmer',
    xp: 15,
  },
  watch_stew: {
    id: 'watch_stew',
    name: ITEMS.watch_stew.name,
    station: 'campfire',
    inputs: [
      { itemId: 'pumpkin', quantity: 1 },
      { itemId: 'turnip', quantity: 2 },
    ],
    output: { itemId: 'watch_stew', quantity: 1 },
    profession: 'farmer',
    xp: 15,
  },
  plank: {
    id: 'plank',
    name: 'Tábua de madeira',
    station: 'workbench',
    inputs: [{ itemId: 'wood', quantity: 2 }],
    output: { itemId: 'plank', quantity: 1 },
    profession: 'blacksmith',
    xp: 10,
  },
  sword: {
    id: 'sword',
    name: 'Espada de treino',
    station: 'forge',
    inputs: [
      { itemId: 'wood', quantity: 3 },
      { itemId: 'stone', quantity: 2 },
    ],
    output: { itemId: 'sword', quantity: 1 },
    profession: 'blacksmith',
    xp: 25,
  },
  charcoal: {
    id: 'charcoal',
    name: 'Carvão vegetal',
    station: 'furnace',
    inputs: [{ itemId: 'wood', quantity: 2 }],
    output: { itemId: 'charcoal', quantity: 2 },
    profession: 'blacksmith',
    xp: 10,
  },
  iron_ingot: {
    id: 'iron_ingot',
    name: 'Lingote de ferro',
    station: 'furnace',
    inputs: [
      { itemId: 'iron_ore', quantity: 2 },
      { itemId: 'charcoal', quantity: 1 },
    ],
    output: { itemId: 'iron_ingot', quantity: 1 },
    profession: 'blacksmith',
    xp: 15,
  },
  iron_axe: {
    id: 'iron_axe',
    name: 'Machado de ferro',
    station: 'forge',
    inputs: [
      { itemId: 'iron_ingot', quantity: 1 },
      { itemId: 'wood', quantity: 2 },
    ],
    output: { itemId: 'iron_axe', quantity: 1 },
    profession: 'blacksmith',
    xp: 30,
  },
  iron_sword: {
    id: 'iron_sword',
    name: 'Espada de ferro',
    station: 'forge',
    inputs: [
      { itemId: 'iron_ingot', quantity: 2 },
      { itemId: 'wood', quantity: 1 },
    ],
    output: { itemId: 'iron_sword', quantity: 1 },
    profession: 'blacksmith',
    xp: 40,
  },
};

export type MonsterKind = 'slime' | 'orc' | 'skeleton';

function cemeterySpawn(column: number, row: number) {
  const { x, y } = cemeteryPosition(column, row);
  return { spawnX: x, spawnY: y };
}
export interface MonsterDefinition {
  id: string;
  kind: MonsterKind;
  name: string;
  spawnX: number;
  spawnY: number;
  maxHealth: number;
  damage: number;
  speed: number;
  aggroRange: number;
  attackRange: number;
  returnRange: number;
  xp: number;
  drop: { itemId: ItemId; quantity: number };
}

export const MONSTERS: readonly MonsterDefinition[] = [
  {
    id: 'slime-1',
    kind: 'slime',
    name: 'Slime Saltitante',
    spawnX: 1540,
    spawnY: 1700,
    maxHealth: 60,
    damage: 10,
    speed: 80,
    aggroRange: 120,
    attackRange: 36,
    returnRange: 220,
    xp: 30,
    drop: { itemId: 'slime_goo', quantity: 2 },
  },
  {
    id: 'slime-2',
    kind: 'slime',
    name: 'Slime Espinhoso',
    spawnX: 1580,
    spawnY: 1730,
    maxHealth: 60,
    damage: 10,
    speed: 80,
    aggroRange: 120,
    attackRange: 36,
    returnRange: 220,
    xp: 30,
    drop: { itemId: 'slime_goo', quantity: 2 },
  },
  {
    id: 'slime-3',
    kind: 'slime',
    name: 'Slime Musgoso',
    spawnX: 1500,
    spawnY: 1740,
    maxHealth: 60,
    damage: 10,
    speed: 80,
    aggroRange: 120,
    attackRange: 36,
    returnRange: 220,
    xp: 30,
    drop: { itemId: 'slime_goo', quantity: 2 },
  },
  {
    id: 'south-slime-1',
    kind: 'slime',
    name: 'Slime do Campo',
    spawnX: 1232,
    spawnY: 2480,
    maxHealth: 60,
    damage: 10,
    speed: 80,
    aggroRange: 120,
    attackRange: 36,
    returnRange: 220,
    xp: 30,
    drop: { itemId: 'slime_goo', quantity: 2 },
  },
  {
    id: 'south-slime-2',
    kind: 'slime',
    name: 'Slime do Campo',
    spawnX: 1392,
    spawnY: 2544,
    maxHealth: 60,
    damage: 10,
    speed: 80,
    aggroRange: 120,
    attackRange: 36,
    returnRange: 220,
    xp: 30,
    drop: { itemId: 'slime_goo', quantity: 2 },
  },
  {
    id: 'south-slime-3',
    kind: 'slime',
    name: 'Slime do Campo',
    spawnX: 1456,
    spawnY: 2640,
    maxHealth: 60,
    damage: 10,
    speed: 80,
    aggroRange: 120,
    attackRange: 36,
    returnRange: 220,
    xp: 30,
    drop: { itemId: 'slime_goo', quantity: 2 },
  },
  {
    id: 'orc-1',
    kind: 'orc',
    name: 'Orc Batedor',
    spawnX: 2480,
    spawnY: 1392,
    maxHealth: 110,
    damage: 16,
    speed: 76,
    aggroRange: 140,
    attackRange: 42,
    returnRange: 220,
    xp: 55,
    drop: { itemId: 'orc_leather', quantity: 1 },
  },
  {
    id: 'orc-2',
    kind: 'orc',
    name: 'Orc Saqueador',
    spawnX: 2672,
    spawnY: 1456,
    maxHealth: 110,
    damage: 16,
    speed: 76,
    aggroRange: 140,
    attackRange: 42,
    returnRange: 220,
    xp: 55,
    drop: { itemId: 'orc_leather', quantity: 1 },
  },
  {
    id: 'orc-3',
    kind: 'orc',
    name: 'Orc Batedor',
    spawnX: 2544,
    spawnY: 1648,
    maxHealth: 110,
    damage: 16,
    speed: 76,
    aggroRange: 140,
    attackRange: 42,
    returnRange: 220,
    xp: 55,
    drop: { itemId: 'orc_leather', quantity: 1 },
  },
  {
    id: 'orc-4',
    kind: 'orc',
    name: 'Orc Saqueador',
    spawnX: 2768,
    spawnY: 1616,
    maxHealth: 110,
    damage: 16,
    speed: 76,
    aggroRange: 140,
    attackRange: 42,
    returnRange: 220,
    xp: 55,
    drop: { itemId: 'orc_leather', quantity: 1 },
  },
  {
    id: 'skeleton-1',
    kind: 'skeleton',
    name: 'Vigia Esquecido',
    ...cemeterySpawn(8, 7),
    maxHealth: 85,
    damage: 13,
    speed: 68,
    aggroRange: 130,
    attackRange: 38,
    returnRange: 200,
    xp: 45,
    drop: { itemId: 'bone_fragment', quantity: 2 },
  },
  {
    id: 'skeleton-2',
    kind: 'skeleton',
    name: 'Vigia Esquecido',
    ...cemeterySpawn(4, 7),
    maxHealth: 85,
    damage: 13,
    speed: 68,
    aggroRange: 130,
    attackRange: 38,
    returnRange: 200,
    xp: 45,
    drop: { itemId: 'bone_fragment', quantity: 2 },
  },
  {
    id: 'skeleton-3',
    kind: 'skeleton',
    name: 'Vigia Esquecido',
    ...cemeterySpawn(12, 7),
    maxHealth: 85,
    damage: 13,
    speed: 68,
    aggroRange: 130,
    attackRange: 38,
    returnRange: 200,
    xp: 45,
    drop: { itemId: 'bone_fragment', quantity: 2 },
  },
  {
    id: 'skeleton-4',
    kind: 'skeleton',
    name: 'Vigia Esquecido',
    ...cemeterySpawn(8, 13),
    maxHealth: 85,
    damage: 13,
    speed: 68,
    aggroRange: 130,
    attackRange: 38,
    returnRange: 200,
    xp: 45,
    drop: { itemId: 'bone_fragment', quantity: 2 },
  },
] as const;

export interface MonsterSnapshot {
  id: string;
  x: number;
  y: number;
  health: number;
  maxHealth: number;
  state: 'idle' | 'patrol' | 'chase' | 'windup' | 'attack' | 'return' | 'dead';
  targetId?: string;
  strikeAt?: number;
  attackRange: number;
  telegraph?: { attack: import('./arena-combat.js').ArenaEnemyAttack; aim: number; startedAt: number; windup: number; range: number; recovery: number };
  slowUntil?: number;
}

export type CombatFeedback =
  | {
      kind: 'warrior';
      playerId: string;
      x: number;
      y: number;
      amount: number;
      skillId: 'bulwark' | 'taunt';
      durationMs: number;
    }
  | {
      kind: 'barrier' | 'absorb';
      playerId: string;
      x: number;
      y: number;
      amount: number;
      skillId: 'arcane_barrier' | 'iron_bastion';
    }
  | {
      kind: 'strike';
      attackerId: string;
      weapon: WeaponId | null;
      monsterId: string;
      origin: { x: number; y: number };
      dashFrom?: { x: number; y: number };
      x: number;
      y: number;
      amount: number;
      lethal: boolean;
      isCrit?: boolean;
      skillId?: string;
      rogueAnimation?: import('./RogueConfig.js').RogueAnimation;
      periodic?: boolean;
      directional?: boolean;
      riposte?: boolean;
      finisher?: boolean;
    }
  | {
      kind: 'hurt' | 'heal' | 'dodge' | 'block' | 'parry';
      source?: 'food' | 'skill';
      playerId: string;
      x: number;
      y: number;
      amount: number;
      isCrit?: boolean;
      skillId?: string;
    };

const itemIds = Object.keys(ITEMS) as [ItemId, ...ItemId[]];
const slot = z.number().int().min(0).max(23);
const base = { id: z.uuid(), revision: z.number().int().nonnegative() };
export const GameActionSchema = z.discriminatedUnion('kind', [
  z.object({
    ...base,
    kind: z.literal('warrior_build'),
    build: WarriorBuildSchema,
  }).strict(),
  z
    .object({
      ...base,
      kind: z.literal('allocate_attribute'),
      attribute: z.enum(ATTRIBUTE_IDS),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('allocate_talent'),
      talent: z.enum(TALENT_IDS),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('farm'),
      plot: z.string().max(50),
      operation: z.enum(['prepare', 'plant', 'water', 'harvest', 'abandon']),
      crop: z.enum(['turnip', 'pumpkin']).optional(),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('transfer'),
      from: slot,
      to: slot,
      quantity: z.number().int().min(1).max(99),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('equip'),
      from: slot,
      slot: z.enum(EQUIPMENT_SLOTS).optional(),
    })
    .strict(),
  z.object({ ...base, kind: z.literal('consume'), from: slot }).strict(),
  z
    .object({
      ...base,
      kind: z.literal('unequip'),
      slot: z.enum(EQUIPMENT_SLOTS).optional(),
    })
    .strict(),
  z
    .object({ ...base, kind: z.literal('gather'), node: z.string().max(40) })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('craft'),
      recipeId: z.enum(recipeIds),
      stationId: z.string().max(40),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('attack'),
      targetId: z.string().max(40),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('buy'),
      itemId: z.enum(itemIds),
      quantity: z.number().int().min(1).max(99),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('sell'),
      from: slot,
      quantity: z.number().int().min(1).max(99),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('skill'),
      skillId: z.enum([
        'cleave',
        'charge',
        'heal',
        'magic_dart',
        ...WARRIOR_SKILL_IDS,
        ...MAGE_SKILL_IDS,
        ...HUNTER_SKILL_IDS,
        ...ROGUE_SKILL_IDS,
      ]),
      targetId: z.string().max(40).optional(),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('open_chest'),
      chestId: z.string().max(40),
    })
    .strict(),
]);
export type GameAction = z.infer<typeof GameActionSchema>;
export function addItem(slots: Slot[], itemId: ItemId, quantity: number) {
  const result = slots.map((s) => ({ ...s }));
  for (const s of result)
    if (s.itemId === itemId) {
      const amount = Math.min(quantity, ITEMS[itemId].stack - s.quantity);
      s.quantity += amount;
      quantity -= amount;
    }
  for (let index = 0; index < 24 && quantity > 0; index++)
    if (!result.some((s) => s.index === index)) {
      const amount = Math.min(quantity, ITEMS[itemId].stack);
      result.push({ index, itemId, quantity: amount });
      quantity -= amount;
    }
  if (quantity) throw new Error('Inventário cheio.');
  return result;
}
export function transferItem(
  slots: Slot[],
  from: number,
  to: number,
  quantity: number,
) {
  if (from === to) throw new Error('Escolha outro slot.');
  const result = slots.map((s) => ({ ...s }));
  const source = result.find((s) => s.index === from),
    target = result.find((s) => s.index === to);
  if (!source || source.quantity < quantity)
    throw new Error('Quantidade indisponível.');
  if (target && target.itemId !== source.itemId) {
    if (quantity !== source.quantity)
      throw new Error('Para trocar, mova a pilha inteira.');
    target.index = from;
    source.index = to;
    return result;
  }
  if (target) {
    if (target.quantity + quantity > ITEMS[source.itemId].stack)
      throw new Error('Limite da pilha excedido.');
    target.quantity += quantity;
  } else result.push({ index: to, itemId: source.itemId, quantity });
  source.quantity -= quantity;
  return result.filter((s) => s.quantity > 0);
}

export function canCraft(slots: Slot[], recipe: CraftingRecipe): boolean {
  for (const input of recipe.inputs) {
    const available = slots
      .filter((s) => s.itemId === input.itemId)
      .reduce((sum, s) => sum + s.quantity, 0);
    if (available < input.quantity) return false;
  }
  return true;
}

export function consumeItems(
  slots: Slot[],
  inputs: { itemId: ItemId; quantity: number }[],
): Slot[] {
  const result = slots.map((s) => ({ ...s }));
  for (const input of inputs) {
    let needed = input.quantity;
    for (const s of result) {
      if (s.itemId === input.itemId && needed > 0) {
        const taken = Math.min(needed, s.quantity);
        s.quantity -= taken;
        needed -= taken;
      }
    }
    if (needed > 0) throw new Error('Materiais insuficientes.');
  }
  return result.filter((s) => s.quantity > 0);
}

export function craftItem(slots: Slot[], recipe: CraftingRecipe): Slot[] {
  if (!canCraft(slots, recipe)) throw new Error('Materiais insuficientes.');
  const afterConsumption = consumeItems(slots, recipe.inputs);
  return addItem(
    afterConsumption,
    recipe.output.itemId,
    recipe.output.quantity,
  );
}
