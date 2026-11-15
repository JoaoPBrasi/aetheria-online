import { describe, it, expect } from 'vitest';
import { TREASURE_CHESTS, CHEST_INTERACTION_RANGE } from './chests.js';
import { canStand, WORLD_SPAWN } from './world.js';
import { ITEMS } from './gameplay.js';

describe('Sistema de Baús de Tesouro e Exploração', () => {
  it('contém os 3 baús temáticos com dados válidos', () => {
    expect(TREASURE_CHESTS.length).toBe(3);
    const ids = TREASURE_CHESTS.map((c) => c.id);
    expect(ids).toContain('chest-cemetery');
    expect(ids).toContain('chest-orcs');
    expect(ids).toContain('chest-grove');
  });

  it('todos os baús possuem posições transitáveis e itens válidos no jogo', () => {
    for (const chest of TREASURE_CHESTS) {
      expect(canStand(chest.x, chest.y), `${chest.id} transitável`).toBe(true);
      expect(chest.gold).toBeGreaterThan(0);
      expect(chest.items.length).toBeGreaterThan(0);

      // Distância do spawn inicial deve incentivar a exploração
      const distToSpawn = Math.hypot(
        chest.x - WORLD_SPAWN.x,
        chest.y - WORLD_SPAWN.y,
      );
      expect(distToSpawn, `${chest.id} distante do spawn`).toBeGreaterThan(
        CHEST_INTERACTION_RANGE * 4,
      );

      // Todos os itens precisam existir no registro de itens do jogo
      for (const it of chest.items) {
        expect(ITEMS[it.itemId], `Item ${it.itemId} registrado`).toBeDefined();
        expect(it.quantity).toBeGreaterThan(0);
      }
    }
  });

  it('o alcance de interação de baús é coerente para ação do jogador', () => {
    expect(CHEST_INTERACTION_RANGE).toBeGreaterThanOrEqual(64);
    expect(CHEST_INTERACTION_RANGE).toBeLessThanOrEqual(100);
  });
});
