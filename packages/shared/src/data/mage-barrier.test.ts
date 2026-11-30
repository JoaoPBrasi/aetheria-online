import { it, expect } from 'vitest';
import { absorbMageDamage, MAGE_CONFIG } from './MageConfig.js';

it('absorve ataques consecutivos só até o limite e expira na hora certa', () => {
  const until = 1000 + MAGE_CONFIG.barrierDurationMs;
  const first = absorbMageDamage(30, { remaining: MAGE_CONFIG.barrierAbsorption, until }, 1100);
  expect(first).toEqual({ damage: 0, absorbed: 30, remaining: 20 });
  expect(absorbMageDamage(25, { remaining: first.remaining, until }, 1200))
    .toEqual({ damage: 5, absorbed: 20, remaining: 0 });
  expect(absorbMageDamage(10, { remaining: 20, until }, until))
    .toEqual({ damage: 10, absorbed: 0, remaining: 0 });
});
