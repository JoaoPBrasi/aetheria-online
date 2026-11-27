export const ROASTED_TURNIP_HEAL = 20;
export const FOOD_BUFF_DURATION_MS = 5 * 60 * 1000;

export const FOOD_BUFFS = {
  pumpkin_broth: {
    label: 'Passo ligeiro',
    speedMultiplier: 1.1,
    defense: 0,
    description: '+10% de velocidade de movimento',
  },
  watch_stew: {
    label: 'Vigor da Vigia',
    speedMultiplier: 1,
    defense: 2,
    description: '+2 de defesa',
  },
} as const;

export type FoodBuffId = keyof typeof FOOD_BUFFS;
export type FoodId = FoodBuffId | 'roasted_turnip';

export function isFoodBuff(id: string | undefined): id is FoodBuffId {
  return !!id && Object.hasOwn(FOOD_BUFFS, id);
}

export function isFood(id: string | undefined): id is FoodId {
  return id === 'roasted_turnip' || isFoodBuff(id);
}

export function activeFoodBuff(id: string, until: number, now: number) {
  return until > now && isFoodBuff(id) ? FOOD_BUFFS[id] : undefined;
}

export function foodDescription(id: FoodId) {
  if (id === 'roasted_turnip')
    return `Recupera até ${ROASTED_TURNIP_HEAL} pontos de vida.`;
  return `${FOOD_BUFFS[id].description} por ${FOOD_BUFF_DURATION_MS / 60_000} minutos. Um bônus de comida por vez.`;
}
