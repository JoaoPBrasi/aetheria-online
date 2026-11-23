import { z } from 'zod';

export const ROGUE_BASE_ACTIONS = [
  'carry_idle',
  'carry_run',
  'carry_walk',
  'collect',
  'crush',
  'death',
  'fishing',
  'hit',
  'idle',
  'pierce',
  'run',
  'slice',
  'walk',
  'watering',
] as const;
export type RogueBaseAction = (typeof ROGUE_BASE_ACTIONS)[number];
export const RogueMaterialSchema = z.enum(['wood', 'bone']);
export type RogueMaterial = z.infer<typeof RogueMaterialSchema>;
export const ROGUE_WEAPONS = {
  wood: {
    itemId: 'wood_daggers',
    texture: 'rogue-wood-sheet',
    damage: 22,
    range: 64,
    compatibleAnimations: ROGUE_BASE_ACTIONS,
    gripSource: 'rogue-atlas-v2.json#grips',
    spriteRect: [32, 16, 16, 32],
    origin: [0.5, 0.75],
    strike: 'slice',
    color: 0xb58a50,
  },
  bone: {
    itemId: 'bone_daggers',
    texture: 'rogue-bone-sheet',
    damage: 27,
    range: 64,
    compatibleAnimations: ROGUE_BASE_ACTIONS,
    gripSource: 'rogue-atlas-v2.json#grips',
    spriteRect: [32, 16, 16, 32],
    origin: [0.5, 0.75],
    strike: 'pierce',
    color: 0xe5d8ad,
  },
} as const;
export function rogueMaterial(item?: string): RogueMaterial | undefined {
  if (item === 'wood_daggers' || item === 'daggers') return 'wood';
  if (item === 'bone_daggers') return 'bone';
  return undefined;
}
export function rogueActionPriority(action: string): number {
  if (action === 'death') return 100;
  if (action === 'hit' || action === 'stunned') return 80;
  if (
    action.startsWith('attack') ||
    ['slice', 'pierce', 'crush', 'backstab', 'shadow_strike', 'dodge'].includes(
      action,
    )
  )
    return 60;
  return 30;
}
