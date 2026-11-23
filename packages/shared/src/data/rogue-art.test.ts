import { expect, it } from 'vitest';
import {
  RogueMaterialSchema,
  ROGUE_WEAPONS,
  rogueMaterial,
  rogueActionPriority,
} from './rogue-art.js';
import {
  GameActionSchema,
  CRAFTING_RECIPES,
  equippedWeapon,
  WEAPON_DAMAGE,
} from './gameplay.js';
import { getEquipmentSlot } from './equipment.js';
import { PlayerPresence } from '../events/world-state.js';
it('valida materiais e rejeita materiais desconhecidos', () => {
  for (const material of ['wood', 'bone'])
    expect(RogueMaterialSchema.safeParse(material).success).toBe(true);
  expect(RogueMaterialSchema.safeParse('gold').success).toBe(false);
});
it('troca armas no contrato sincronizado e preserva o equipamento legado', () => {
  const presence = new PlayerPresence();
  for (const material of ['wood', 'bone'] as const) {
    const itemId = ROGUE_WEAPONS[material].itemId;
    expect(getEquipmentSlot(itemId)).toBe('tool');
    presence.weapon = equippedWeapon([{ slot: 'tool', itemId }]) ?? '';
    expect(rogueMaterial(presence.weapon)).toBe(material);
    expect(WEAPON_DAMAGE[itemId]).toBeGreaterThan(0);
    expect(CRAFTING_RECIPES[itemId].output.itemId).toBe(itemId);
    expect(
      GameActionSchema.safeParse({
        kind: 'craft',
        id: '12345678-1234-4123-8123-123456789012',
        revision: 0,
        stationId: 'workbench',
        recipeId: itemId,
      }).success,
    ).toBe(true);
  }
  expect(equippedWeapon([{ slot: 'tool', itemId: 'iron_daggers' }])).toBe(
    'iron_daggers',
  );
  expect(equippedWeapon([])).toBeUndefined();
});
it('prioriza morte e dano sobre ataque e locomoção', () => {
  expect(rogueActionPriority('death')).toBeGreaterThan(
    rogueActionPriority('hit'),
  );
  expect(rogueActionPriority('hit')).toBeGreaterThan(
    rogueActionPriority('slice'),
  );
  expect(rogueActionPriority('slice')).toBeGreaterThan(
    rogueActionPriority('walk'),
  );
});
