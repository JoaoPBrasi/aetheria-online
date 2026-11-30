import { ARENA } from '@aetheria/shared';
import { describe, expect, it } from 'vitest';
import { WarriorRigMotion, type RigInput } from './warrior-rig-pose';

const idle: RigInput = {
  phase: 'idle',
  elapsed: 0,
  combo: 0,
  aim: 0,
  dx: 0,
  dy: 0,
  dt: 1 / 60,
  now: 0,
};

describe('pose articulada do Guerreiro', () => {
  it('mantém o pé de apoio estável ao correr de costas com a defesa voltada para a mira', () => {
    const motion = new WarriorRigMotion();
    const input = { ...idle, phase: 'guard' as const, dx: -2 };
    let previous = motion.sample(input);
    let plantSamples = 0;
    for (let i = 0; i < 100; i++) {
      const current = motion.sample(input);
      expect(current.upperYaw).toBeCloseTo(0);
      expect(current.shield.x).toBeGreaterThan(current.chest.x);
      for (const [index, leg] of current.legs.entries()) {
        const lastFoot = previous.legs[index]!.end;
        if (i > 30 && lastFoot.height === 2 && leg.end.height === 2) {
          expect(leg.end.x + input.dx).toBeCloseTo(lastFoot.x, 1);
          plantSamples++;
        }
      }
      previous = current;
    }
    expect(plantSamples).toBeGreaterThan(30);
  });

  it('aceita passada lateral e limita a torção ao mover e mirar em direções diferentes', () => {
    const motion = new WarriorRigMotion();
    let pose = motion.sample(idle);
    for (let i = 0; i < 90; i++) pose = motion.sample({ ...idle, dy: 3 });
    expect(pose.upperYaw).toBeCloseTo(idle.aim);
    expect(pose.lowerYaw).toBeCloseTo(Math.PI / 3);
    expect(Math.abs(pose.legs[0]!.end.y - pose.legs[1]!.end.y)).toBeGreaterThan(
      4,
    );
    for (let i = 0; i < 90; i++) pose = motion.sample(idle);
    expect(pose.lowerYaw).toBeCloseTo(idle.aim);
    expect(pose.legs.every((leg) => Math.abs(leg.end.height - 2) < 0.01)).toBe(
      true,
    );
  });

  it('passa a espada pelo centro da mira no impacto e eleva a preparação do golpe pesado', () => {
    const motion = new WarriorRigMotion();
    const aim = -2.8;
    for (const [combo, timing] of ARENA.combo.entries()) {
      const impact = motion.sample({
        ...idle,
        combo,
        aim,
        phase: 'active',
        elapsed: timing.windup + timing.active / 2,
      });
      const tipAngle = Math.atan2(
        impact.swordTip.y - impact.sword.y,
        impact.swordTip.x - impact.sword.x,
      );
      expect(tipAngle).toBeCloseTo(aim);
    }
    const light = motion.sample({
      ...idle,
      phase: 'windup',
      elapsed: ARENA.combo[0].windup,
    });
    const heavy = motion.sample({
      ...idle,
      combo: 2,
      phase: 'windup',
      elapsed: ARENA.combo[2].windup,
    });
    expect(heavy.swordTip.height).toBeGreaterThan(light.swordTip.height + 10);
    const dodge = motion.sample({
      ...idle,
      phase: 'dodge',
      elapsed: ARENA.dodgeDuration / 2,
    });
    expect(dodge.chest.height).toBeLessThan(light.chest.height);
  });
});
