import { expect, it } from 'vitest';
import { terrainAt, TILE_SIZE } from '@aetheria/shared';
import { LAKE_SWIM_ROUTES } from './world-ambience';

it('mantém a silhueta dos peixes submersa durante todo o percurso', () => {
  for (const [cx, cy, rx, ry] of LAKE_SWIM_ROUTES) {
    for (let step = 0; step < 360; step++) {
      const angle = (step * Math.PI) / 180;
      for (const dx of [-14, 14]) {
        for (const dy of [-10, 10]) {
          const x = Math.floor((cx + Math.cos(angle) * rx + dx) / TILE_SIZE);
          const y = Math.floor((cy + Math.sin(angle) * ry + dy) / TILE_SIZE);
          expect(terrainAt(x, y)).toBe(3);
        }
      }
    }
  }
});
