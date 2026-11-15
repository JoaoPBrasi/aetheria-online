import { describe, expect, it } from 'vitest';
import { levelForXp, XP_PER_LEVEL } from '@aetheria/shared';

describe('Painéis de Identificação e de Status do Personagem', () => {
  it('calcula o nível e o progresso de XP corretamente', () => {
    // Nível 1 com 0 XP
    const lvl1 = levelForXp(0);
    expect(lvl1).toBe(1);

    // Próximo nível base
    const currentLevelBaseXp = Math.pow(lvl1 - 1, 2) * XP_PER_LEVEL;
    const nextLevelBaseXp = Math.pow(lvl1, 2) * XP_PER_LEVEL;
    const xpNeeded = nextLevelBaseXp - currentLevelBaseXp;
    expect(xpNeeded).toBe(XP_PER_LEVEL);

    // Nível superior
    const xpForLevel3 = Math.pow(2, 2) * XP_PER_LEVEL;
    expect(levelForXp(xpForLevel3)).toBe(3);
  });

  it('determina corretamente os recursos por classe (Mana, Energia, Vigor)', () => {
    function getResourceType(className?: string): 'mana' | 'energy' | 'vigor' {
      const normalized = className?.toLowerCase() ?? '';
      if (
        normalized === 'mage' ||
        normalized === 'mago' ||
        normalized === 'priest' ||
        normalized === 'sacerdote'
      ) {
        return 'mana';
      }
      if (
        normalized === 'rogue' ||
        normalized === 'ladino' ||
        normalized === 'hunter' ||
        normalized === 'caçador' ||
        normalized === 'cacador'
      ) {
        return 'energy';
      }
      return 'vigor';
    }

    expect(getResourceType('mage')).toBe('mana');
    expect(getResourceType('mago')).toBe('mana');
    expect(getResourceType('rogue')).toBe('energy');
    expect(getResourceType('ladino')).toBe('energy');
    expect(getResourceType('warrior')).toBe('vigor');
    expect(getResourceType('guerreiro')).toBe('vigor');
    expect(getResourceType(undefined)).toBe('vigor');
  });

  it('garante cálculo de percentual de vida e energia dentro do limite [0, 100]', () => {
    function calcPct(val: number, max: number): number {
      const safeMax = Math.max(1, max || 100);
      return Math.max(0, Math.min(100, (val / safeMax) * 100));
    }

    expect(calcPct(50, 100)).toBe(50);
    expect(calcPct(120, 100)).toBe(100); // Não passa de 100%
    expect(calcPct(-10, 100)).toBe(0); // Não fica negativo
    expect(calcPct(108, 120)).toBe(90);
  });
});
