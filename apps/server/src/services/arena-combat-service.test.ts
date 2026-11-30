import { describe, expect, it } from 'vitest';
import {
  ARENA,
  ArenaInputSchema,
  arenaArcHits,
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
    expect(vulnerable.state.player.hp).toBe(82);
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
    expect(back.state.player.hp).toBe(82);
  });

  it('anuncia ataque inimigo e permite sair de sua área antes do impacto', () => {
    const sim = new ArenaCombatService();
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
