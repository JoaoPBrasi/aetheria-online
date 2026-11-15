import type { CharacterClass } from './classes.js';
/** Equipamento exigido na primeira missão de especialização. */
export const CLASS_QUEST_WEAPONS = {
  warrior: {
    itemId: 'iron_sword',
    name: 'Espada de Ferro',
    materials: '2 lingotes de ferro e 1 madeira',
  },
  hunter: {
    itemId: 'hunting_bow',
    name: 'Arco de Caça',
    materials: '1 lingote de ferro, 2 madeiras e 2 fibras',
  },
  rogue: {
    itemId: 'iron_daggers',
    name: 'Adagas de Ferro',
    materials: '2 lingotes de ferro, 1 madeira e 1 fibra',
  },
  mage: {
    itemId: 'oak_staff',
    name: 'Cajado de Carvalho',
    materials: '2 lingotes de ferro, 2 madeiras de carvalho e 1 fibra',
  },
} as const;
export function classQuestWeapon(characterClass?: string) {
  return (
    CLASS_QUEST_WEAPONS[characterClass as CharacterClass] ??
    CLASS_QUEST_WEAPONS.warrior
  );
}
