import { ARENA_WARRIOR_SKILLS, type ArenaSkillId } from '@aetheria/shared';
import { describe, expect, it } from 'vitest';
import { strikeFrame } from './combat-presentation';
import { WarriorRigMotion, type RigInput } from './warrior-rig-pose';

const input: RigInput = {
  phase: 'active',
  elapsed: 0,
  combo: 0,
  aim: 0,
  dx: 0,
  dy: 0,
  dt: 1 / 60,
  now: 0,
};

describe('apresentação das habilidades do Guerreiro', () => {
  it('alinha o contato do atlas à janela de cada habilidade, independentemente do combo anterior', () => {
    for (const skill of Object.keys(ARENA_WARRIOR_SKILLS) as ArenaSkillId[]) {
      const timing = ARENA_WARRIOR_SKILLS[skill];
      expect(strikeFrame('windup', timing.windup - 1, 2, skill)).toBe(2);
      expect(strikeFrame('active', timing.windup, 2, skill)).toBe(3);
      expect(
        strikeFrame('recovery', timing.windup + timing.active, 2, skill),
      ).toBe(5);
      expect(
        strikeFrame(
          'recovery',
          timing.windup + timing.active + timing.recovery,
          2,
          skill,
        ),
      ).toBe(7);
    }
  });

  it('avança o escudo no rebate e mantém o corte de tendão mais baixo que o passo cortante', () => {
    const sample = (skill: ArenaSkillId) => {
      const timing = ARENA_WARRIOR_SKILLS[skill];
      return new WarriorRigMotion().sample({
        ...input,
        skill,
        elapsed: timing.windup + timing.active / 2,
      });
    };
    const step = sample('step_cut');
    const shield = sample('shield_rebuff');
    const tendon = sample('tendon_cut');
    expect(shield.shield.x - shield.chest.x).toBeGreaterThan(
      step.shield.x - step.chest.x + 12,
    );
    expect(tendon.swordTip.height).toBeLessThan(step.swordTip.height - 12);
    expect(tendon.chest.height).toBeLessThan(step.chest.height);
  });
});
