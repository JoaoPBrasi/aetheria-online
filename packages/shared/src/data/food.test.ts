import { expect, it } from 'vitest';
import { activeFoodBuff, FOOD_BUFF_DURATION_MS } from './food.js';
import { craftItem, CRAFTING_RECIPES } from './gameplay.js';

it.each([
  {
    meal: 'pumpkin_broth',
    pumpkin: 2,
    turnip: 1,
    speedMultiplier: 1.1,
    defense: 0,
  },
  { meal: 'watch_stew', pumpkin: 1, turnip: 2, speedMultiplier: 1, defense: 2 },
] as const)(
  'cozinha $meal com vegetais e expira seu bônus em cinco minutos',
  ({ meal, pumpkin, turnip, speedMultiplier, defense }) => {
    const recipe = CRAFTING_RECIPES[meal];
    expect(recipe.station).toBe('campfire');
    expect(
      craftItem(
        [
          { index: 0, itemId: 'pumpkin', quantity: pumpkin },
          { index: 1, itemId: 'turnip', quantity: turnip },
        ],
        recipe,
      ),
    ).toEqual([{ index: 0, itemId: meal, quantity: 1 }]);
    const expires = 1_000 + FOOD_BUFF_DURATION_MS;
    expect(activeFoodBuff(meal, expires, expires - 1)).toMatchObject({
      speedMultiplier,
      defense,
    });
    expect(activeFoodBuff(meal, expires, expires)).toBeUndefined();
  },
);
