import { isFood, type FoodId } from '@aetheria/shared';

export type ConsumableIndex = 0 | 1;
export type WarriorConsumables = [FoodId | null, FoodId | null];
export type WarriorConsumableSettings = {
  slots: WarriorConsumables;
  onAssign: (index: ConsumableIndex, item: FoodId | null) => void;
};

const storageKey = (characterId: string) =>
  `aetheria:warrior:consumables:${characterId}`;

export function readWarriorConsumables(
  characterId: string,
): WarriorConsumables {
  try {
    const value: unknown = JSON.parse(
      localStorage.getItem(storageKey(characterId)) ?? 'null',
    );
    if (Array.isArray(value)) {
      const [first, second] = value;
      return [
        typeof first === 'string' && isFood(first) ? first : null,
        typeof second === 'string' && isFood(second) ? second : null,
      ];
    }
  } catch {
    // O navegador pode bloquear o armazenamento local.
  }
  return [null, null];
}

export function saveWarriorConsumables(
  characterId: string,
  slots: WarriorConsumables,
) {
  try {
    localStorage.setItem(storageKey(characterId), JSON.stringify(slots));
  } catch {
    // A configuração continua disponível na sessão.
  }
}
