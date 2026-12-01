import { expect, it, vi } from 'vitest';
import { ARENA, WorldWarriorInputSchema } from '@aetheria/shared';
import { WorldWarriorCombat } from './world-warrior-combat.js';

it('valida intenção sem aceitar alvos, dano ou uma direção infinita', () => {
  const input = { kind: 'skill', skill: 'step_cut', aim: 0 };
  expect(WorldWarriorInputSchema.safeParse(input).success).toBe(true);
  for (const extra of [
    { damage: 999 },
    { targetId: 'slime' },
    { aim: Infinity },
    { dx: 2 },
    { skill: 'taunt' },
  ]) {
    expect(
      WorldWarriorInputSchema.safeParse({ ...input, ...extra }).success,
    ).toBe(false);
  }
});

it('mede o avanço e a esquiva em tempo real, sem somar passos em ticks irregulares', () => {
  const combat = new WorldWarriorCombat();
  const start = vi.fn();
  const strike = vi.fn();
  combat.receive(
    { kind: 'skill', skill: 'step_cut', aim: 0, dx: 0, dy: -1 },
    1000,
  );
  combat.tick(1000, start, strike);
  const advances = [1000, 1048, 1079, 1131].map(
    (now) => combat.movement(now).advance,
  );
  expect(advances[0]?.aim).toBe(-Math.PI / 2);
  expect(
    advances.reduce(
      (total, movement) =>
        total + (movement?.speed ?? 0) * (movement?.seconds ?? 0),
      0,
    ),
  ).toBeCloseTo(48);
  expect(combat.defend(0, false, 1060)).toBeUndefined();
  combat.tick(1500, start, strike);
  combat.receive({ kind: 'dodge', aim: 0 }, 1550);
  combat.tick(1550, start, strike);
  expect(combat.defend(0, true, 1650)).toBe('dodge');
  const first = combat.movement(1695).advance!;
  combat.tick(1800, start, strike);
  const last = combat.movement(1800).advance!;
  expect((first.seconds + last.seconds) * first.speed).toBeCloseTo(
    (ARENA.dodgeDuration * ARENA.dodgeSpeed) / 1000,
  );
});

it('distingue aparo, bloqueio e golpe indefensável e só consome recarga ao aceitar E', () => {
  const combat = new WorldWarriorCombat();
  const start = vi.fn();
  const strike = vi.fn();
  combat.receive({ kind: 'guard', aim: 0, held: true }, 1000);
  expect(combat.defend(Math.PI, false, 1060)).toBeUndefined();
  expect(combat.defend(0, true, 1060)).toBeUndefined();
  expect(combat.defend(0, false, 1060)).toBe('parry');
  expect(combat.status.shieldUntil).toBe(0);
  combat.receive({ kind: 'skill', skill: 'shield_rebuff', aim: 0 }, 1080);
  combat.tick(1100, start, strike);
  expect(start).not.toHaveBeenCalled();
  expect(combat.defend(0, false, 1200)).toBe('block');
  combat.receive({ kind: 'skill', skill: 'shield_rebuff', aim: 0 }, 1230);
  combat.tick(1240, start, strike);
  expect(start).toHaveBeenCalledWith(
    expect.objectContaining({ skill: 'shield_rebuff' }),
  );
  expect(combat.status.cooldowns.shield_rebuff).toBe(6240);
  expect(combat.status.shieldUntil).toBe(0);
});

it('só libera F após confirmação do segundo acerto e o executa no lugar do terceiro', async () => {
  const combat = new WorldWarriorCombat();
  const start = vi.fn();
  const strike = vi.fn().mockResolvedValue(true);
  combat.receive({ kind: 'attack', aim: 0 }, 1000);
  combat.tick(1000, start, strike);
  combat.tick(1100, start, strike);
  await Promise.resolve();
  combat.receive({ kind: 'attack', aim: 0 }, 1250);
  combat.tick(1360, start, strike);
  combat.tick(1450, start, strike);
  expect(combat.status.tendonUntil).toBe(0);
  await Promise.resolve();
  expect(combat.status.tendonUntil).toBeGreaterThan(1720);
  combat.receive({ kind: 'skill', skill: 'tendon_cut', aim: 0 }, 1470);
  combat.receive({ kind: 'attack', aim: 0 }, 1650);
  combat.tick(1720, start, strike);
  combat.tick(1830, start, strike);
  expect(strike.mock.lastCall?.[0]).toMatchObject({
    skill: 'tendon_cut',
    damage: 27,
    finisher: false,
  });
  expect(start).toHaveBeenCalledTimes(3);
});
