import { expect, it, vi } from 'vitest';
import {
  ARENA,
  DEFAULT_WARRIOR_BUILD,
  WorldWarriorInputSchema,
  WarriorBuildSchema,
  readWarriorBuild,
  warriorBuildAllowed,
  warriorSkillProfile,
  type WarriorBuild,
} from '@aetheria/shared';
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

it('valida níveis, ramo ativo, espaços únicos e o ponto de modificação', () => {
  const build: WarriorBuild = {
    branch: 'offensive',
    skills: ['step_cut', 'shield_rebuff', 'crushing_blow'],
    slowingSkill: 'crushing_blow',
  };
  expect(warriorBuildAllowed(build, 299)).toBe(false);
  expect(warriorBuildAllowed(build, 300)).toBe(true);
  expect(warriorBuildAllowed({ ...build, branch: 'defensive' }, 300)).toBe(
    false,
  );
  expect(
    warriorBuildAllowed({ ...build, slowingSkill: 'retreating_step' }, 300),
  ).toBe(false);
  expect(
    WarriorBuildSchema.safeParse({
      ...build,
      skills: ['step_cut', 'step_cut', 'tendon_cut'],
    }).success,
  ).toBe(false);
  expect(readWarriorBuild({}, 0)).toEqual(DEFAULT_WARRIOR_BUILD);
  const starterSlow = {
    ...DEFAULT_WARRIOR_BUILD,
    slowingSkill: 'step_cut',
  } as const;
  expect(warriorBuildAllowed(starterSlow, 99)).toBe(false);
  expect(warriorBuildAllowed(starterSlow, 100)).toBe(true);
});

it('Muralha exige bloco, protege num arco maior e mantém a recarga ao trocar a build', () => {
  const combat = new WorldWarriorCombat();
  const start = vi.fn();
  const hit = vi.fn();
  const wall = { kind: 'skill', skill: 'shield_wall', aim: 0 } as const;
  combat.status.shieldUntil = 1500;
  combat.receive(wall, 1000);
  combat.tick(1000, start, hit);
  expect(start).not.toHaveBeenCalled();

  combat.setBuild({
    branch: 'defensive',
    skills: ['step_cut', 'shield_wall', 'tendon_cut'],
    slowingSkill: null,
  });
  combat.receive({ kind: 'guard', aim: 0, held: true }, 1000);
  expect(combat.defend(0, false, 1200)).toBe('block');
  combat.receive(wall, 1230);
  combat.tick(1230, start, hit);
  combat.tick(1300, start, hit);
  expect(combat.defend(Math.PI * 0.45, false, 1350)).toBe('block');
  expect(combat.defend(0, true, 1350)).toBeUndefined();
  expect(combat.defend(Math.PI, false, 1350)).toBeUndefined();
  expect(hit).not.toHaveBeenCalled();
  combat.tick(2700, start, hit);
  combat.setBuild(DEFAULT_WARRIOR_BUILD);
  expect(combat.status.cooldowns.shield_rebuff).toBe(10730);
});

it('Passo de Retorno golpeia antes de recuar e aplica o modificador equipado', () => {
  const combat = new WorldWarriorCombat();
  const start = vi.fn();
  const hit = vi.fn().mockResolvedValue(true);
  combat.setBuild({
    branch: 'balanced',
    skills: ['step_cut', 'retreating_step', 'tendon_cut'],
    slowingSkill: 'retreating_step',
  });
  combat.status.shieldUntil = 1400;
  combat.receive({ kind: 'skill', skill: 'retreating_step', aim: 0 }, 1000);
  combat.tick(1000, start, hit);
  combat.tick(1100, start, hit);
  expect(combat.movement(1100).advance).toBeUndefined();
  expect(hit).toHaveBeenCalledWith(
    expect.objectContaining({
      buildSkill: 'retreating_step',
      slowing: true,
      damage: 10,
    }),
  );
  const move = combat.movement(1280).advance!;
  expect(move.aim).toBe(Math.PI);
  expect(move.seconds * move.speed).toBeCloseTo(28);
});

it('ativa apenas um modificador e exige a habilidade do ramo equipada', () => {
  const build: WarriorBuild = {
    branch: 'offensive',
    skills: ['step_cut', 'shield_rebuff', 'crushing_blow'],
    slowingSkill: null,
    specialized: true,
  };
  expect(warriorBuildAllowed(build, 299)).toBe(false);
  expect(warriorBuildAllowed(build, 300)).toBe(true);
  expect(warriorBuildAllowed({ ...build, slowingSkill: 'step_cut' }, 300)).toBe(
    false,
  );
  expect(
    warriorBuildAllowed({ ...DEFAULT_WARRIOR_BUILD, specialized: true }, 300),
  ).toBe(false);
  expect(warriorSkillProfile('crushing_blow', build)).toMatchObject({
    damage: 42,
    arc: 1.2,
  });
  expect(warriorSkillProfile('step_cut', build).damage).toBe(16);
});

it('Guarda Firme reduz o dano recebido somente durante a Muralha', () => {
  const combat = new WorldWarriorCombat();
  combat.setBuild({
    branch: 'defensive',
    skills: ['step_cut', 'shield_wall', 'tendon_cut'],
    slowingSkill: null,
    specialized: true,
  });
  combat.status.shieldUntil = 1500;
  combat.receive({ kind: 'skill', skill: 'shield_wall', aim: 0 }, 1000);
  combat.tick(1000, vi.fn(), vi.fn());
  expect(combat.blockDamageMultiplier(1000)).toBe(0.2);
  expect(combat.defend(0, false, 1170)).toBe('block');
  expect(combat.blockDamageMultiplier(1170)).toBe(0.12);
  expect(combat.defend(0, true, 1170)).toBeUndefined();
  expect(combat.blockDamageMultiplier(2500)).toBe(0.2);
});
