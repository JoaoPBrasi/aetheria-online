import { describe, expect, it } from 'vitest';
import {
  ARENA,
  ARENA_ENEMY_ATTACKS,
  ArenaInputSchema,
  arenaArcHits,
  arenaEnemyAttack,
  canStandArena,
  moveArenaBody,
  type ArenaInput,
} from '@aetheria/shared';
import { ArenaCombatService } from './arena-combat-service.js';

const send = (sim: ArenaCombatService, values: Partial<ArenaInput> = {}) =>
  sim.receive({
    seq: sim.state.ack + 1,
    moveX: 0,
    moveY: 0,
    aim: 0,
    ...values,
  });
function advance(
  sim: ArenaCombatService,
  ms: number,
  held?: Partial<ArenaInput>,
) {
  for (let elapsed = 0; elapsed < ms; elapsed += 10) {
    if (held) send(sim, held);
    sim.tick(Math.min(10, ms - elapsed));
  }
}
function enemyReady(sim: ArenaCombatService, strikeIn = 100) {
  Object.assign(sim.state.enemy, {
    x: sim.state.player.x + 55,
    y: sim.state.player.y,
    aim: Math.PI,
    phase: 'windup',
    actionStarted: sim.state.time - ARENA.enemyWindup + strikeIn,
    actionUntil:
      sim.state.time + strikeIn + ARENA.enemyActive + ARENA.enemyRecovery,
  });
}

describe('arena de combate autoritativa', () => {
  it('rejeita dano injetado, vetores inválidos e repetição de sequência', () => {
    const sim = new ArenaCombatService();
    const valid = { seq: 1, moveX: 1, moveY: 0, aim: 0 };
    expect(sim.receive({ ...valid, damage: 999 })).toBe(false);
    expect(sim.receive({ ...valid, riposte: true, chain: 99 })).toBe(false);
    expect(sim.receive({ ...valid, moveX: Infinity })).toBe(false);
    expect(sim.receive({ ...valid, aim: NaN })).toBe(false);
    expect(ArenaInputSchema.safeParse({ ...valid, moveY: 2 }).success).toBe(
      false,
    );
    expect(sim.receive(valid)).toBe(true);
    expect(sim.receive(valid)).toBe(false);
    expect(sim.state.ack).toBe(1);
  });

  it('normaliza diagonais e interrompe movimento e guarda com entrada expirada', () => {
    const sim = new ArenaCombatService();
    send(sim, { moveX: 1, moveY: 1, aim: Math.PI });
    const origin = { ...sim.state.player };
    advance(sim, 100);
    expect(
      Math.hypot(sim.state.player.x - origin.x, sim.state.player.y - origin.y),
    ).toBeCloseTo(24);
    expect(sim.state.player.aim).toBe(Math.PI);
    advance(sim, 400);
    const stopped = { ...sim.state.player };
    advance(sim, 200);
    expect(sim.state.player.x).toBe(stopped.x);
    send(sim, { guard: true });
    advance(sim, 10);
    expect(sim.state.player.phase).toBe('guard');
    advance(sim, 310);
    expect(sim.state.player.phase).toBe('idle');
  });

  it('acerta somente o arco frontal no tempo ativo, uma vez por golpe', () => {
    const sim = new ArenaCombatService();
    Object.assign(sim.state.enemy, {
      x: 460,
      y: 320,
      phase: 'stunned',
      actionUntil: 5000,
    });
    send(sim, { attack: true });
    advance(sim, 80);
    expect(sim.state.enemy.hp).toBe(180);
    send(sim, { aim: Math.PI });
    advance(sim, 30);
    expect(sim.state.enemy.hp).toBe(162);
    expect(sim.state.player.actionAim).toBe(0);
    advance(sim, 100);
    expect(sim.state.enemy.hp).toBe(162);
    expect(
      arenaArcHits({ x: 400, y: 320 }, { x: 340, y: 320 }, 0, 82, 1.9),
    ).toBe(false);
    expect(
      arenaArcHits({ x: 250, y: 220 }, { x: 350, y: 220 }, 0, 150, 1.9),
    ).toBe(false);
  });

  it('encadeia três golpes sem adiantar fases e expira cliques antecipados', () => {
    const sim = new ArenaCombatService();
    sim.state.enemy.hp = 0;
    send(sim, { attack: true });
    advance(sim, 200);
    send(sim, { attack: true });
    advance(sim, 180);
    expect(sim.state.player.combo).toBe(1);
    expect(sim.state.player.phase).toBe('windup');
    advance(sim, 200);
    send(sim, { attack: true });
    advance(sim, 160);
    expect(sim.state.player.combo).toBe(2);
    send(sim, { attack: true });
    advance(sim, 600);
    expect(sim.state.player.phase).toBe('idle');
    advance(sim, 500);
    send(sim, { attack: true });
    advance(sim, 10);
    expect(sim.state.player.combo).toBe(0);
  });

  it('não atravessa pilares na esquiva e respeita sua recarga', () => {
    const sim = new ArenaCombatService();
    Object.assign(sim.state.player, { x: 240, y: 230 });
    sim.state.enemy.hp = 0;
    send(sim, { dodge: true, moveX: 1 });
    advance(sim, 240);
    expect(sim.state.player.x).toBeLessThanOrEqual(270 - ARENA.radius);
    expect(canStandArena(sim.state.player.x, sim.state.player.y)).toBe(true);
    send(sim, { dodge: true });
    expect(sim.state.player.phase).not.toBe('dodge');
    expect(moveArenaBody(50, 50, -500, -500).x).toBeGreaterThanOrEqual(
      ARENA.radius,
    );
  });

  it('esquiva parado segue mira e evita um impacto apenas na janela invulnerável', () => {
    const sim = new ArenaCombatService();
    Object.assign(sim.state.player, { x: 254, y: 230 });
    enemyReady(sim, 50);
    // O pilar impede deslocamento, permitindo testar invulnerabilidade sem sair do alcance.
    Object.assign(sim.state.enemy, { x: 210, y: 230, aim: 0 });
    send(sim, { dodge: true, aim: 0 });
    advance(sim, 60);
    expect(sim.state.player.hp).toBe(100);
    expect(sim.state.events.some((e) => e.kind === 'dodge')).toBe(true);
    expect(sim.state.player.actionAim).toBe(0);
    const vulnerable = new ArenaCombatService();
    Object.assign(vulnerable.state.player, { x: 254, y: 230 });
    enemyReady(vulnerable, 200);
    Object.assign(vulnerable.state.enemy, { x: 210, y: 230, aim: 0 });
    send(vulnerable, { dodge: true });
    advance(vulnerable, 210);
    expect(vulnerable.state.player.hp).toBe(80);
  });

  it('defesa só protege pela frente e parry não renova ao manter botão', () => {
    const parry = new ArenaCombatService();
    enemyReady(parry);
    advance(parry, 40);
    send(parry, { guard: true });
    advance(parry, 70, { guard: true });
    expect(parry.state.events.at(-1)?.kind).toBe('parry');
    expect(parry.state.enemy.phase).toBe('stunned');
    expect(parry.state.player.hp).toBe(100);
    const block = new ArenaCombatService();
    enemyReady(block, 250);
    send(block, { guard: true });
    advance(block, 260, { guard: true });
    expect(block.state.player.hp).toBe(96);
    expect(block.state.events.at(-1)?.kind).toBe('block');
    const back = new ArenaCombatService();
    enemyReady(back);
    send(back, { guard: true, aim: Math.PI });
    advance(back, 110, { guard: true, aim: Math.PI });
    expect(back.state.player.hp).toBe(80);
  });

  it('anuncia ataque inimigo e permite sair de sua área antes do impacto', () => {
    const sim = new ArenaCombatService(() => 0);
    Object.assign(sim.state.enemy, { x: 455, y: 320 });
    advance(sim, 10);
    expect(sim.state.enemy.phase).toBe('windup');
    expect(sim.state.player.hp).toBe(100);
    const aim = sim.state.enemy.aim;
    advance(sim, 750, { moveY: 1 });
    expect(sim.state.enemy.aim).toBe(aim);
    expect(sim.state.player.hp).toBe(100);
  });

  it('morte bloqueia ações e reinício limpa combate mantendo sequência e relógio monotônicos', () => {
    const sim = new ArenaCombatService();
    sim.state.player.hp = 1;
    enemyReady(sim);
    advance(sim, 110);
    expect(sim.state.player.phase).toBe('dead');
    const position = { ...sim.state.player };
    send(sim, { moveX: 1, attack: true, dodge: true });
    advance(sim, 100);
    expect(sim.state.player.x).toBe(position.x);
    const { time, ack } = sim.state;
    sim.restart();
    expect(sim.state.time).toBe(time);
    expect(sim.state.ack).toBe(ack);
    expect(sim.state.player.hp).toBe(100);
    expect(sim.state.enemy.hp).toBe(180);
    expect(sim.state.events).toEqual([]);
    advance(sim, 100);
    expect(sim.state.player.phase).toBe('idle');
    expect(sim.state.player.x).toBe(400);
  });
});

describe('decisões e contra-ataques da arena', () => {
  it('limita aparo à janela de 130ms e mantém a guarda depois dela', () => {
    for (const [strikeIn, expected] of [
      [130, 'parry'],
      [140, 'block'],
    ] as const) {
      const sim = new ArenaCombatService();
      enemyReady(sim, strikeIn);
      send(sim, { guard: true });
      advance(sim, strikeIn, { guard: true });
      expect(sim.state.events.at(-1)?.kind).toBe(expected);
    }
  });
  it('aceita duas varridas sorteadas seguidas e evita uma terceira', () => {
    const sim = new ArenaCombatService(() => 0);
    Object.assign(sim.state.enemy, { x: 455, y: 320 });
    advance(sim, 10);
    expect(sim.state.enemy.attack).toBe('sweep');
    expect(sim.state.enemy.actionUntil - sim.state.enemy.actionStarted).toBe(
      1440,
    );
    advance(sim, 1440);
    expect(sim.state.enemy.attack).toBe('sweep');
    expect(sim.state.player.hp).toBe(80);
    advance(sim, 1440);
    expect(sim.state.enemy.attack).toBe('slam');
    expect(sim.state.enemy.phase).toBe('windup');
    expect(sim.state.enemy.actionUntil - sim.state.enemy.actionStarted).toBe(
      1960,
    );
    expect(sim.state.player.hp).toBe(60);
  });

  it('sorteia um bote direcional, trava a mira e permite sair pela lateral', () => {
    const setup = () => {
      const sim = new ArenaCombatService(() => 0.99);
      Object.assign(sim.state.enemy, { x: 470, y: 320 });
      advance(sim, 10);
      expect(sim.state.enemy.attack).toBe('pounce');
      expect(sim.state.enemy.phase).toBe('windup');
      return sim;
    };
    const stationary = setup();
    advance(stationary, 630);
    expect(stationary.state.player.hp).toBe(77);
    const sidestep = setup();
    const aim = sidestep.state.enemy.aim;
    advance(sidestep, 630, { moveY: 1 });
    expect(sidestep.state.enemy.aim).toBe(aim);
    expect(sidestep.state.player.hp).toBe(100);
  });

  it('o texto de dano letal recebe somente a vida que o alvo perdeu', () => {
    const sim = new ArenaCombatService();
    Object.assign(sim.state.enemy, {
      x: 455,
      hp: 7,
      phase: 'stunned',
      actionUntil: 5000,
    });
    send(sim, { attack: true });
    advance(sim, 130);
    expect(sim.state.enemy.hp).toBe(0);
    expect(sim.state.events.at(-1)).toMatchObject({ kind: 'kill', amount: 7 });
  });

  it('impacto circular ignora guarda e aparo, mas respeita esquiva, alcance e obstáculos', () => {
    const readySlam = () => {
      const sim = new ArenaCombatService();
      Object.assign(sim.state.player, { x: 254, y: 230 });
      Object.assign(sim.state.enemy, {
        x: 210,
        y: 230,
        aim: Math.PI,
        phase: 'windup',
        attack: 'slam',
        actionStarted: -950,
        actionUntil: 1010,
      });
      return sim;
    };
    const guard = readySlam();
    send(guard, { guard: true, aim: Math.PI });
    advance(guard, 60, { guard: true, aim: Math.PI });
    expect(guard.state.player.hp).toBe(71);
    expect(guard.state.events.at(-1)?.kind).toBe('enemy-hit');
    expect(guard.state.player.riposteUntil).toBe(0);
    const dodge = readySlam();
    send(dodge, { dodge: true, aim: 0 });
    advance(dodge, 60);
    expect(dodge.state.player.hp).toBe(100);
    expect(dodge.state.events.at(-1)?.kind).toBe('dodge');
    const away = readySlam();
    away.state.player.x = 400;
    advance(away, 60);
    expect(away.state.player.hp).toBe(100);
    const behindWall = readySlam();
    Object.assign(behindWall.state.player, { x: 355, y: 230 });
    Object.assign(behindWall.state.enemy, { x: 250, y: 230 });
    advance(behindWall, 60);
    expect(behindWall.state.player.hp).toBe(100);
  });

  it('fúria acelera próxima ação e perseguição sem antecipar um golpe já anunciado', () => {
    const rolls = [0, 0.5];
    const sim = new ArenaCombatService(() => rolls.shift() ?? 0);
    Object.assign(sim.state.enemy, { x: 455, y: 320 });
    advance(sim, 10);
    const until = sim.state.enemy.actionUntil;
    sim.state.enemy.hp = 89;
    advance(sim, 100);
    expect(sim.state.enemy.enraged).toBe(false);
    expect(sim.state.enemy.actionUntil).toBe(until);
    advance(sim, 1340);
    expect(sim.state.enemy.enraged).toBe(true);
    expect(sim.state.enemy.attack).toBe('slam');
    const enraged = arenaEnemyAttack('slam', true);
    expect(sim.state.enemy.actionUntil - sim.state.enemy.actionStarted).toBe(
      enraged.windup + enraged.active + enraged.recovery,
    );
    for (const attack of ['slam', 'sweep', 'pounce'] as const) {
      expect(arenaEnemyAttack(attack, true).windup).toBeGreaterThan(400);
      expect(arenaEnemyAttack(attack, true).windup).toBeLessThan(
        ARENA_ENEMY_ATTACKS[attack].windup,
      );
    }
    const chase = new ArenaCombatService();
    chase.state.enemy.hp = 89;
    const x = chase.state.enemy.x;
    advance(chase, 100);
    expect(x - chase.state.enemy.x).toBeCloseTo(16.5);
  });

  it('aparo abre um contra-ataque de uso único que inicia o combo, inclusive com guarda mantida', () => {
    const sim = new ArenaCombatService();
    enemyReady(sim, 100);
    send(sim, { guard: true });
    advance(sim, 110, { guard: true });
    expect(sim.state.player.riposteUntil).toBe(1100);
    sim.state.player.combo = 2;
    send(sim, { attack: true, guard: true });
    advance(sim, 100, { guard: true });
    expect(sim.state.player.riposte).toBe(true);
    expect(sim.state.player.combo).toBe(0);
    expect(sim.state.player.riposteUntil).toBe(0);
    expect(sim.state.enemy.hp).toBe(148);
    expect(sim.state.player.chain).toBe(1);
    expect(sim.state.events.at(-1)).toMatchObject({
      kind: 'hit',
      amount: 32,
      riposte: true,
    });
    advance(sim, 130);
    send(sim, { attack: true });
    advance(sim, 220);
    expect(sim.state.player.combo).toBe(1);
    expect(sim.state.enemy.hp).toBe(124);
    expect(sim.state.events.at(-1)?.riposte).toBeUndefined();
  });

  it('expira contra-ataque e não reaproveita clique enviado antes do aparo', () => {
    const sim = new ArenaCombatService();
    enemyReady(sim, 100);
    send(sim, { attack: true, guard: true });
    advance(sim, 120, { guard: true });
    expect(sim.state.player.phase).toBe('guard');
    expect(sim.state.player.riposteUntil).toBe(1100);
    Object.assign(sim.state.enemy, { phase: 'stunned', actionUntil: 5000 });
    advance(sim, 1000, { guard: true });
    expect(sim.state.player.riposteUntil).toBe(0);
    send(sim, { attack: true });
    advance(sim, 100);
    expect(sim.state.player.riposte).toBe(false);
    expect(sim.state.events.at(-1)).toMatchObject({ kind: 'hit', amount: 18 });
  });

  it('série aumenta por acerto, zera ao errar ou expirar e não concede dano extra', () => {
    const sim = new ArenaCombatService();
    Object.assign(sim.state.enemy, {
      x: 455,
      y: 320,
      phase: 'stunned',
      actionUntil: 10000,
    });
    send(sim, { attack: true });
    advance(sim, 230);
    expect(sim.state.player.chain).toBe(1);
    send(sim, { attack: true });
    advance(sim, 240);
    expect(sim.state.player.chain).toBe(2);
    expect(sim.state.enemy.hp).toBe(138);
    advance(sim, 110);
    send(sim, { attack: true, aim: Math.PI });
    advance(sim, 450);
    expect(sim.state.player.chain).toBe(0);
    advance(sim, 700);
    send(sim, { attack: true });
    advance(sim, 100);
    expect(sim.state.player.chain).toBe(1);
    advance(sim, 1410);
    expect(sim.state.player.chain).toBe(0);
  });

  it('dano direto quebra série e oportunidade; reinício limpa todos os novos estados', () => {
    const sim = new ArenaCombatService();
    Object.assign(sim.state.enemy, {
      x: 455,
      y: 320,
      phase: 'stunned',
      actionUntil: 5000,
    });
    send(sim, { attack: true });
    advance(sim, 400);
    expect(sim.state.player.chain).toBe(1);
    sim.state.player.riposteUntil = sim.state.time + 1000;
    enemyReady(sim, 100);
    advance(sim, 110);
    expect(sim.state.player.chain).toBe(0);
    expect(sim.state.player.riposteUntil).toBe(0);
    sim.restart();
    expect(sim.state.player).toMatchObject({
      chain: 0,
      riposte: false,
      riposteUntil: 0,
    });
    expect(sim.state.enemy).toMatchObject({ attack: 'sweep', enraged: false });
  });
});
