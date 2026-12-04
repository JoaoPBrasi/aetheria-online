import { expect, it, vi } from 'vitest';
import {
  ARENA,
  DEFAULT_WARRIOR_BUILD,
  WorldWarriorInputSchema,
  WarriorBuildSchema,
  calculateCharacterStats,
  readWarriorBuild,
  warriorBuildAllowed,
  warriorSkillProfile,
  warriorTotalTalentPoints,
  type WarriorBuild,
} from '@aetheria/shared';
import { MonsterManager } from './monster-manager.js';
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

it('concede 1 ponto por nível e valida pré-requisitos, ramo e migração legada', () => {
  expect(warriorTotalTalentPoints(1)).toBe(1);
  expect(warriorTotalTalentPoints(10)).toBe(10);

  const lvl1Build: WarriorBuild = {
    branch: 'offensive',
    skills: ['step_cut', 'shield_rebuff', 'tendon_cut'],
    nodes: { off_ferocity: 1 },
  };
  expect(warriorBuildAllowed(lvl1Build, 0)).toBe(true);
  expect(
    warriorBuildAllowed({ ...lvl1Build, nodes: { off_ferocity: 2 } }, 0),
  ).toBe(false);
  expect(
    warriorBuildAllowed({ ...lvl1Build, nodes: { off_ferocity: 2 } }, 100),
  ).toBe(true);

  const build: WarriorBuild = {
    branch: 'offensive',
    skills: ['step_cut', 'shield_rebuff', 'crushing_blow'],
    nodes: { off_crushing_blow: 1, off_precise_edge: 1, off_slow: 1 },
  };
  expect(warriorBuildAllowed(build, 299)).toBe(false);
  expect(warriorBuildAllowed(build, 300)).toBe(true);
  expect(warriorBuildAllowed({ ...build, branch: 'defensive' }, 300)).toBe(false);
  expect(
    warriorBuildAllowed(
      { ...build, nodes: { off_precise_edge: 1 } },
      300,
    ),
  ).toBe(false);
  expect(
    WarriorBuildSchema.safeParse({
      ...build,
      skills: ['step_cut', 'step_cut', 'tendon_cut'],
    }).success,
  ).toBe(false);

  expect(readWarriorBuild({}, 0)).toEqual(DEFAULT_WARRIOR_BUILD);
  const migrated = readWarriorBuild(
    {
      branch: 'offensive',
      skills: ['step_cut', 'shield_rebuff', 'crushing_blow'],
      slowingSkill: null,
      specialized: true,
    },
    300,
  );
  expect(migrated).toEqual({
    branch: 'offensive',
    skills: ['step_cut', 'shield_rebuff', 'crushing_blow'],
    nodes: { off_crushing_blow: 1, off_precise_edge: 1 },
  });
});

it('Muralha exige bloco, protege num arco maior e preserva recarga por habilidade ao trocar build', () => {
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
    nodes: { def_shield_wall: 1 },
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
  expect(combat.status.cooldowns.shield_wall).toBe(10730);
  expect(combat.status.cooldowns.shield_rebuff).toBeUndefined();
});

it('Passo de Retorno golpeia antes de recuar e aplica Retardante e Recuo Ágil', () => {
  const combat = new WorldWarriorCombat();
  const start = vi.fn();
  const hit = vi.fn().mockResolvedValue(true);
  combat.setBuild({
    branch: 'balanced',
    skills: ['step_cut', 'retreating_step', 'tendon_cut'],
    nodes: { bal_retreating_step: 1, bal_slow: 1, bal_agile_retreat: 2 },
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
      push: 12,
    }),
  );
  const move = combat.movement(1280).advance!;
  expect(move.aim).toBe(Math.PI);
  expect(move.seconds * move.speed).toBeCloseTo(38);
  expect(warriorSkillProfile('retreating_step', combat.build).cooldownMs).toBe(
    4700,
  );
});

it('aplica nós ofensivos de DPS, multi-alvo, vulnerável e redução de recarga', async () => {
  const combat = new WorldWarriorCombat();
  const build: WarriorBuild = {
    branch: 'offensive',
    skills: ['wide_slash', 'rupture_strike', 'crushing_blow'],
    nodes: {
      off_ferocity: 2,
      off_crushing_blow: 1,
      off_precise_edge: 2,
      off_wide_slash: 1,
      off_momentum: 2,
      off_rupture_strike: 1,
      off_decisive_charge: 1,
      off_relentless: 2,
    },
  };
  expect(warriorBuildAllowed(build, 1200)).toBe(true);
  expect(warriorSkillProfile('crushing_blow', build)).toMatchObject({
    damage: 42,
    arc: 1.21,
  });

  combat.setBuild(build);
  combat.status.cooldowns.rupture_strike = 10_000;
  const start = vi.fn();
  const hit = vi.fn().mockResolvedValue(true);
  combat.receive({ kind: 'skill', skill: 'wide_slash', aim: 0 }, 1000);
  combat.tick(1000, start, hit);
  combat.tick(1170, start, hit);
  expect(hit).toHaveBeenCalledWith(
    expect.objectContaining({
      buildSkill: 'wide_slash',
      maxTargets: 3,
      damage: 26,
    }),
  );
  await Promise.resolve();
  expect(combat.status.cooldowns.rupture_strike).toBe(9000);
});

it('árvore Equilibrada abre finalizador com Cadência, reduz recarga no bloqueio e guarda no Duelo', async () => {
  const combat = new WorldWarriorCombat();
  const build: WarriorBuild = {
    branch: 'balanced',
    skills: ['steel_cadence', 'arc_counter', 'duelist_flurry'],
    nodes: {
      bal_footwork: 2,
      bal_retreating_step: 1,
      bal_steel_cadence: 1,
      bal_riposte_mastery: 2,
      bal_arc_counter: 1,
      bal_battle_rhythm: 2,
      bal_duelist_flurry: 1,
      bal_duelist_mark: 1,
    },
  };
  expect(warriorBuildAllowed(build, 1200)).toBe(true);
  combat.setBuild(build);
  combat.status.cooldowns.duelist_flurry = 8000;

  combat.receive({ kind: 'guard', aim: 0, held: true }, 1000);
  expect(combat.defend(0, false, 1150)).toBe('parry');
  expect(combat.status.cooldowns.duelist_flurry).toBe(7300);

  const start = vi.fn();
  const hit = vi.fn().mockResolvedValue(true);
  combat.receive({ kind: 'skill', skill: 'steel_cadence', aim: 0 }, 1200);
  combat.tick(1200, start, hit);
  combat.tick(1300, start, hit);
  await Promise.resolve();
  expect(combat.status.tendonUntil).toBeGreaterThan(1575);

  combat.tick(1600, start, hit);
  combat.status.cooldowns.duelist_flurry = 0;
  combat.receive({ kind: 'skill', skill: 'duelist_flurry', aim: 0 }, 1650);
  combat.tick(1650, start, hit);
  // 1650 + windup(110) + active(120) = 1880 -> entra na janela de guarda pós-ataque (400 ms)
  expect(combat.guarding(1950)).toBe(true);
  expect(combat.defend(0, false, 1950)).toBe('block');
});

it('árvore Defensiva aplica Pele de Ferro, Desafio, Bastião com absorção, Última Linha e imunidade de stun', () => {
  const combat = new WorldWarriorCombat();
  const build: WarriorBuild = {
    branch: 'defensive',
    skills: ['taunt_challenge', 'shield_wall', 'iron_bastion'],
    nodes: {
      def_iron_skin: 3,
      def_shield_wall: 1,
      def_firm_guard: 2,
      def_taunt_challenge: 1,
      def_stalwart: 3,
      def_shield_bash: 1,
      def_guardian_aura: 2,
      def_iron_bastion: 1,
      def_last_stand: 2,
    },
  };
  expect(warriorBuildAllowed(build, 1800)).toBe(true);

  const stats = calculateCharacterStats([], 20, undefined, undefined, build);
  expect(stats.maxHealth).toBe(136);
  expect(stats.defense).toBe(6);

  combat.setBuild(build);
  const start = vi.fn();
  const hit = vi.fn();
  const onUtility = vi.fn();
  combat.receive({ kind: 'skill', skill: 'iron_bastion', aim: 0 }, 1000);
  combat.tick(1000, start, hit, onUtility);
  combat.tick(1070, start, hit, onUtility);
  expect(onUtility).toHaveBeenCalledWith(
    expect.objectContaining({
      skill: 'iron_bastion',
      shieldHealthRatio: 0.35,
      tauntRadius: 156,
    }),
  );
  expect(combat.guarding(1200)).toBe(true);
  expect(combat.guardianAuraReduction(1200)).toBeCloseTo(0.1);
  expect(combat.blockDamageMultiplier(1200)).toBe(0.12);

  combat.activateShield(40, 4000, 1200);
  expect(combat.absorbShield(25, 1300)).toEqual({ damage: 0, absorbed: 25 });
  expect(combat.absorbShield(25, 1400)).toEqual({ damage: 10, absorbed: 15 });

  expect(combat.lastStandReduction(35, 100)).toBeCloseTo(0.8);
  expect(combat.consumeLastStandBlockHeal(35, 100, 1500)).toBe(6);
  expect(combat.consumeLastStandBlockHeal(35, 100, 2000)).toBe(0);
  expect(combat.consumeLastStandBlockHeal(35, 100, 3600)).toBe(6);

  const monsters = new MonsterManager();
  const multi = monsters.directionalTargets(
    { x: 1540, y: 1700 },
    { aim: 0, range: 400, arc: Math.PI * 2 },
    3,
  );
  expect(multi.length).toBeGreaterThanOrEqual(1);
  const target = multi[0]!;
  monsters.stun(target.id, 1100);
  expect((target.stunnedUntil ?? 0)).toBeGreaterThan(Date.now());
  const firstImmune = target.ccImmuneUntil!;
  monsters.stun(target.id, 1100);
  expect(target.ccImmuneUntil).toBe(firstImmune);
});
