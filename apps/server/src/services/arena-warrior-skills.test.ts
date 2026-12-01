import { describe, expect, it } from 'vitest';
import {
  ARENA,
  ARENA_WARRIOR_SKILLS,
  arenaEnemyAttack,
  canStandArena,
  type ArenaInput,
} from '@aetheria/shared';
import { ArenaCombatService } from './arena-combat-service.js';

function input(sim: ArenaCombatService, values: Partial<ArenaInput> = {}) {
  return sim.receive({
    seq: sim.state.ack + 1,
    moveX: 0,
    moveY: 0,
    aim: 0,
    ...values,
  });
}
function tick(sim: ArenaCombatService, ms: number, held?: Partial<ArenaInput>) {
  for (let elapsed = 0; elapsed < ms; elapsed += 10) {
    if (held) input(sim, held);
    sim.tick(Math.min(10, ms - elapsed));
  }
}
function dummy() {
  const sim = new ArenaCombatService(() => 0);
  Object.assign(sim.state.enemy, {
    x: 455,
    y: 320,
    phase: 'stunned',
    actionUntil: 10000,
  });
  return sim;
}
function strikeReady(sim: ArenaCombatService, strikeIn = 250) {
  const attack = arenaEnemyAttack('sweep', false);
  Object.assign(sim.state.enemy, {
    x: sim.state.player.x + 55,
    y: sim.state.player.y,
    phase: 'windup',
    aim: Math.PI,
    attack: 'sweep',
    actionStarted: sim.state.time - attack.windup + strikeIn,
    actionUntil: sim.state.time + strikeIn + attack.active + attack.recovery,
  });
}
function secondHit(sim: ArenaCombatService) {
  input(sim, { attack: true });
  tick(sim, 230);
  input(sim, { attack: true });
  tick(sim, 240);
  expect(sim.state.player.combo).toBe(1);
  expect(sim.state.enemy.hp).toBe(138);
}

describe('habilidades do guerreiro na arena', () => {
  it('valida IDs e rejeita estado, dano e recargas enviados pelo cliente', () => {
    const sim = dummy();
    const base = { seq: 0, moveX: 0, moveY: 0, aim: 0 };
    for (const extra of [
      { skill: 'unknown' },
      { skill: 'step_cut', damage: 999 },
      { skillCooldowns: {} },
      { tendonUntil: 9999 },
      { shieldUntil: 9999 },
    ])
      expect(sim.receive({ ...base, ...extra })).toBe(false);
    expect(sim.state.ack).toBe(-1);
    expect(sim.state.player.skillCooldowns.step_cut).toBe(0);
  });

  it('Q avança exatamente 48px sem acelerar na diagonal, mantendo mira e avanço independentes', () => {
    const sim = dummy();
    sim.state.enemy.hp = 0;
    input(sim, { skill: 'step_cut', moveX: 1, moveY: 1, aim: Math.PI });
    tick(sim, 110, { moveX: 1, moveY: 1, aim: Math.PI });
    const p = sim.state.player;
    expect(Math.hypot(p.x - 400, p.y - 320)).toBeCloseTo(48);
    expect(p.actionAim).toBe(Math.PI);
    expect(p.skillMoveAim).toBeCloseTo(Math.PI / 4);
    expect(p.skillCooldowns.step_cut).toBe(5510);
    const stationary = dummy();
    stationary.state.enemy.hp = 0;
    input(stationary, { skill: 'step_cut', aim: -Math.PI / 2 });
    tick(stationary, 110);
    expect(stationary.state.player.y).toBeCloseTo(272);
  });

  it('Q respeita pilares e não concede invulnerabilidade', () => {
    const sim = dummy();
    Object.assign(sim.state.player, { x: 240, y: 230 });
    sim.state.enemy.hp = 0;
    input(sim, { skill: 'step_cut' });
    tick(sim, 110);
    expect(sim.state.player.x).toBeLessThanOrEqual(256);
    expect(canStandArena(sim.state.player.x, sim.state.player.y)).toBe(true);
    const vulnerable = dummy();
    strikeReady(vulnerable, 50);
    input(vulnerable, { skill: 'step_cut' });
    tick(vulnerable, 60);
    expect(vulnerable.state.player.hp).toBe(80);
  });

  it('Q causa 16 uma única vez, usa recarga e não mistura ataque ou esquiva', () => {
    const sim = dummy();
    input(sim, { skill: 'step_cut', attack: true });
    tick(sim, 250);
    expect(sim.state.enemy.hp).toBe(164);
    expect(sim.state.events.filter((e) => e.kind === 'hit')).toHaveLength(1);
    expect(sim.state.events.at(-1)).toMatchObject({
      amount: 16,
      skill: 'step_cut',
    });
    const readyAt = sim.state.player.skillCooldowns.step_cut;
    for (let i = 0; i < 20; i++) {
      input(sim, { skill: 'step_cut' });
      tick(sim, 20);
    }
    expect(sim.state.player.skill).toBeNull();
    expect(sim.state.player.skillCooldowns.step_cut).toBe(readyAt);
    expect(sim.state.enemy.hp).toBe(164);
    const dodge = dummy();
    input(dodge, { skill: 'step_cut', attack: true, dodge: true });
    tick(dodge, 20);
    expect(dodge.state.player.phase).toBe('dodge');
    expect(dodge.state.player.skillCooldowns.step_cut).toBe(0);
  });

  it('E abre somente após bloqueio comum e funciona mantendo a guarda', () => {
    const sim = dummy();
    input(sim, { skill: 'shield_rebuff' });
    tick(sim, 10);
    expect(sim.state.player.skill).toBeNull();
    strikeReady(sim);
    input(sim, { guard: true });
    tick(sim, 260, { guard: true });
    expect(sim.state.player.shieldUntil).toBe(960);
    const enemyX = sim.state.enemy.x;
    input(sim, { skill: 'shield_rebuff', guard: true });
    tick(sim, 80, { guard: true });
    expect(sim.state.player.skill).toBe('shield_rebuff');
    expect(sim.state.player.shieldUntil).toBe(0);
    expect(sim.state.enemy.hp).toBe(168);
    expect(sim.state.enemy.x - enemyX).toBeCloseTo(40);
    expect(sim.state.events.at(-1)).toMatchObject({
      amount: 12,
      skill: 'shield_rebuff',
    });
    const parry = dummy();
    strikeReady(parry, 100);
    input(parry, { guard: true });
    tick(parry, 110, { guard: true });
    expect(parry.state.player.riposteUntil).toBeGreaterThan(0);
    expect(parry.state.player.shieldUntil).toBe(0);
    input(parry, { skill: 'shield_rebuff', guard: true });
    tick(parry, 10);
    expect(parry.state.player.skillCooldowns.shield_rebuff).toBe(0);
  });

  it('janela de E expira, dano pelas costas não abre e empurrão respeita colisão', () => {
    const sim = dummy();
    strikeReady(sim);
    input(sim, { guard: true });
    tick(sim, 260, { guard: true });
    Object.assign(sim.state.enemy, { phase: 'stunned', actionUntil: 10000 });
    tick(sim, 710);
    input(sim, { skill: 'shield_rebuff' });
    tick(sim, 10);
    expect(sim.state.player.skillCooldowns.shield_rebuff).toBe(0);
    const back = dummy();
    strikeReady(back, 50);
    input(back, { guard: true, aim: Math.PI });
    tick(back, 60);
    expect(back.state.player.shieldUntil).toBe(0);
    const collision = dummy();
    Object.assign(collision.state.player, { x: 195, y: 230 });
    strikeReady(collision);
    input(collision, { guard: true });
    tick(collision, 260, { guard: true });
    input(collision, { skill: 'shield_rebuff', guard: true });
    tick(collision, 80, { guard: true });
    expect(collision.state.enemy.x).toBeLessThanOrEqual(256);
    expect(
      canStandArena(collision.state.enemy.x, collision.state.enemy.y),
    ).toBe(true);
  });

  it('F exige acerto do segundo golpe e substitui o terceiro já enfileirado', () => {
    const sim = dummy();
    input(sim, { skill: 'tendon_cut' });
    tick(sim, 10);
    expect(sim.state.player.skillCooldowns.tendon_cut).toBe(0);
    secondHit(sim);
    expect(sim.state.player.tendonUntil).toBe(
      sim.state.player.actionUntil + ARENA.tendonWindow,
    );
    input(sim, { skill: 'tendon_cut' });
    tick(sim, 150);
    input(sim, { attack: true });
    tick(sim, 200);
    expect(sim.state.player.skill).toBe('tendon_cut');
    expect(sim.state.player.combo).toBe(2);
    tick(sim, 500);
    expect(sim.state.enemy.hp).toBe(111);
    expect(
      sim.state.events.filter((e) => e.skill === 'tendon_cut'),
    ).toHaveLength(1);
    expect(sim.state.events.at(-1)).toMatchObject({
      amount: 27,
      skill: 'tendon_cut',
    });
    expect(sim.state.events.at(-1)?.finisher).toBeUndefined();
    expect(sim.state.player.tendonUntil).toBe(0);
    expect(sim.state.enemy.phase).toBe('stunned');
    expect(sim.state.enemy.actionUntil).toBe(10000);
  });

  it('F não abre ao errar golpe2 e expira 450ms após seu término', () => {
    const miss = dummy();
    input(miss, { attack: true });
    tick(miss, 230);
    input(miss, { attack: true, aim: Math.PI });
    tick(miss, 240);
    input(miss, { skill: 'tendon_cut' });
    tick(miss, 300);
    expect(miss.state.player.skillCooldowns.tendon_cut).toBe(0);
    expect(miss.state.player.tendonUntil).toBe(0);
    const expired = dummy();
    secondHit(expired);
    tick(expired, expired.state.player.tendonUntil - expired.state.time + 10);
    input(expired, { skill: 'tendon_cut' });
    tick(expired, 10);
    expect(expired.state.player.skillCooldowns.tendon_cut).toBe(0);
  });

  it('F reduz exclusivamente perseguição por1600ms e mantém duração do ataque anunciado', () => {
    const sim = dummy();
    secondHit(sim);
    input(sim, { skill: 'tendon_cut' });
    tick(sim, 370);
    const slowUntil = sim.state.enemy.slowUntil;
    expect(slowUntil - sim.state.time).toBe(1590);
    Object.assign(sim.state.enemy, { x: 700, y: 320, phase: 'chase' });
    const x = sim.state.enemy.x;
    tick(sim, 100);
    expect(x - sim.state.enemy.x).toBeCloseTo(8.75);
    Object.assign(sim.state.enemy, { x: 455, y: 320 });
    tick(sim, 10);
    const enemy = sim.state.enemy;
    const move = arenaEnemyAttack(enemy.attack, enemy.enraged);
    expect(enemy.actionUntil - enemy.actionStarted).toBe(
      move.windup + move.active + move.recovery,
    );
    const until = enemy.actionUntil;
    tick(sim, 200);
    expect(enemy.actionUntil).toBe(until);
    Object.assign(enemy, {
      x: 800,
      y: 320,
      phase: 'stunned',
      actionUntil: slowUntil + 50,
    });
    tick(sim, slowUntil - sim.state.time + 60);
    expect(enemy.slowUntil).toBe(0);
    const after = enemy.x;
    tick(sim, 100);
    expect(after - enemy.x).toBeCloseTo(12.5);
  });

  it('reinício limpa habilidades, recargas, aberturas e lentidão', () => {
    const sim = dummy();
    secondHit(sim);
    input(sim, { skill: 'tendon_cut' });
    tick(sim, 370);
    expect(sim.state.enemy.slowUntil).toBeGreaterThan(0);
    expect(sim.state.player.skillCooldowns.tendon_cut).toBeGreaterThan(0);
    sim.restart();
    expect(sim.state.player).toMatchObject({
      skill: null,
      skillCooldowns: { step_cut: 0, shield_rebuff: 0, tendon_cut: 0 },
      skillMoveAim: 0,
      shieldUntil: 0,
      tendonUntil: 0,
    });
    expect(sim.state.enemy.slowUntil).toBe(0);
    expect(ARENA_WARRIOR_SKILLS.step_cut.cooldownMs).toBe(5500);
  });
});
