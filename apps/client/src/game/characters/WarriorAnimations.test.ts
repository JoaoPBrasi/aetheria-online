import { describe, it, expect } from 'vitest';
import { warriorFrame } from './WarriorAnimations';
import atlas from '../../../public/sprites/warrior/young-atlas.json';

describe('WarriorAnimations', () => {
  it('resolve as sete animações nas quatro direções com células de 64 pixels', () => {
    expect(Object.keys(atlas.frames)).toHaveLength(224);
    for (const animation of ['idle', 'run', 'slice', 'crush', 'shield_bash', 'bulwark', 'taunt'] as const) {
      for (const direction of ['down', 'right', 'up', 'left'] as const) {
        const sequence = atlas.animations[`${animation}-${direction}`];
        expect(sequence.frames).toHaveLength(8);
        for (const key of sequence.frames) expect(atlas.frames[key as keyof typeof atlas.frames]).toMatchObject({
          frame: { w: 64, h: 64 }, pivot: { x: .5, y: .75 },
        });
        expect(warriorFrame(atlas.animations, animation, direction, 0).key).toBe(sequence.frames[0]);
      }
    }
  });
  it('sustenta a muralha nos quadros centrais e reproduz a saída', () => {
    expect(warriorFrame(atlas.animations, 'bulwark', 'down', 1000, 6000).frame).toBe(2);
    expect(warriorFrame(atlas.animations, 'bulwark', 'down', 5900, 6000).frame).toBe(7);
  });
  it('gera chave de frame correta para repouso (idle)', () => {
    const frame = warriorFrame({}, 'idle', 'down', 0);
    expect(frame.key).toBe('warrior-idle-down-0');
    expect(frame.frame).toBe(0);
    expect(frame.flip).toBe(false);
  });

  it('mapeia attack_01 para slice com cálculo proporcional de tempo', () => {
    const frame = warriorFrame({}, 'attack_01', 'right', 250);
    expect(frame.key).toContain('warrior-slice-right-');
    expect(frame.frame).toBeGreaterThanOrEqual(0);
  });

  it('gera chave de golpe pesado (crush) em direção norte', () => {
    const frame = warriorFrame({}, 'crush', 'up', 100);
    expect(frame.key).toContain('warrior-crush-up-');
  });

  it('interrompe no último frame na morte (death)', () => {
    const frame = warriorFrame({}, 'death', 'down', 5000);
    expect(frame.key).toBe('warrior-death-down-7');
    expect(frame.frame).toBe(7);
  });
});
