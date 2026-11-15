import { describe, it, expect } from 'vitest';
import { warriorFrame } from './WarriorAnimations';

describe('WarriorAnimations', () => {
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
