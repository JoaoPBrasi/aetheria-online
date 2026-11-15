import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameActionSchema, readRogueState, rogueEnergy, ROGUE_SKILL_IDS, type GameAction, type GameplaySnapshot, type RogueState } from '@aetheria/shared';
import { RogueAbilitySystem, rogueSweep } from './RogueAbilitySystem.js';
import { RogueCombatSystem } from './RogueCombatSystem.js';
import { GameplayService } from './gameplay-service.js';
import type { GameplayRepository } from '../repositories/gameplay-repository.js';
import { MonsterManager } from './monster-manager.js';

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(100_000); vi.spyOn(Math, 'random').mockReturnValue(0.99); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

function fixture(characterClass: 'rogue' | 'warrior' = 'rogue') {
  let snapshot: GameplaySnapshot = { characterId: 'jogador', class: characterClass, revision: 0, gold: 0, inventory: [], equipment: [{ slot: 'tool', itemId: 'daggers' }], skills: [{ profession: 'warrior', xp: 0 }], attributes: { agility: 2 }, energy: 100, rogueState: readRogueState({ kitGranted: true }, 100) };
  const receipts = new Set<string>();
  let fail = false;
  const repository = {
    receipt: async (_id: string, id: string) => receipts.has(id),
    execute: vi.fn(async (_id: string, action?: GameAction, _reward?: unknown, _position?: unknown, _node?: unknown, _consume?: unknown, state?: RogueState) => {
      if (action) {
        if (fail) throw new Error('Falha de persistência simulada.');
        if (action.revision !== snapshot.revision) throw new Error('Estado desatualizado. Tente novamente.');
        receipts.add(action.id);
        snapshot = { ...snapshot, revision: snapshot.revision + 1, ...(state ? { rogueState: state, energy: Math.floor(state.energy) } : {}) };
      }
      return structuredClone(snapshot);
    }),
  };
  const service = new GameplayService(repository as unknown as GameplayRepository);
  const monster = service.monstersManager.get('south-slime-1')!;
  Object.assign(monster, { x: 1080, y: 1040, health: 1000, maxHealth: 1000 });
  const position = { x: 1040, y: 1040, direction: 'right', health: 100 };
  const send = (skillId: string, extra = {}) => service.act('jogador', { id: crypto.randomUUID(), revision: snapshot.revision, kind: 'skill', skillId, ...extra }, () => position);
  return { service, monster, position, repository, send, snapshot: () => snapshot, fail: () => { fail = true; } };
}

describe('Ladino autoritativo', () => {
  it('valida o contrato e rejeita dano e energia enviados pelo cliente', () => {
    for (const skillId of ROGUE_SKILL_IDS) expect(GameActionSchema.safeParse({ kind: 'skill', skillId, revision: 0, id: crypto.randomUUID() }).success).toBe(true);
    expect(GameActionSchema.safeParse({ kind: 'skill', skillId: 'shadow_strike', revision: 0, id: crypto.randomUUID(), damage: 999, energy: 100 }).success).toBe(false);
  });
  it('regenera exatamente 8/s, limita em 100 e ignora tempo negativo', () => {
    const state = readRogueState({ energy: 20, updatedAt: 100_000 });
    expect(rogueEnergy(state, 101_000)).toBe(28);
    expect(rogueEnergy(state, 200_000)).toBe(100);
    expect(rogueEnergy(state, 99_000)).toBe(20);
  });
  it('valida cada custo, a recarga, a morte e energia insuficiente sem alterar o estado', () => {
    const system = new RogueAbilitySystem(), position = { x: 0, y: 0, direction: 'down', health: 100 };
    for (const [index, skill] of ROGUE_SKILL_IDS.entries()) {
      const state = readRogueState({}, 100, 100_000), next = system.prepare(skill, state, position, 100_000);
      expect(next.energy).toBe(100 - [25, 30, 20, 35][index]!);
      expect(state.energy).toBe(100);
      expect(() => system.prepare(skill, next, position, 100_001)).toThrow('recarga');
      expect(() => system.prepare(skill, { ...state, energy: 0 }, position, 100_000)).toThrow('Energia');
      expect(() => system.prepare(skill, state, { ...position, health: 0 }, 100_000)).toThrow('renascimento');
    }
  });
  it('varre o trajeto e para antes de paredes mesmo com destino livre', () => {
    expect(rogueSweep({ x: 0, y: 0 }, 1, 0, 96, (x) => x < 20 || x > 30)).toEqual({ x: 18, y: 0 });
    expect(rogueSweep({ x: 0, y: 0 }, 1, 1, 96, () => true)).toEqual({ x: 96 / Math.sqrt(2), y: 96 / Math.sqrt(2) });
  });
  it('executa as quatro habilidades, consome energia e produz deslocamento limitado', async () => {
    const f = fixture(), events: unknown[] = []; f.service.rogueFeedback = (event) => events.push(event);
    const strike = await f.send('shadow_strike', { targetId: f.monster.id });
    expect(strike.energy).toBe(75); expect(f.monster.health).toBeLessThan(1000);
    vi.setSystemTime(105_000);
    const step = await f.send('shadow_step'); expect(step.energy).toBe(70);
    expect(events).toHaveLength(3); // início anterior, cancelamento e novo início
    vi.setSystemTime(110_000);
    expect((await f.send('poisoned_blades')).rogueState?.poisonUntil).toBe(118_000);
    vi.setSystemTime(115_000);
    const smoke = await f.send('smoke_bomb'); expect(smoke.rogueState?.stealthUntil).toBe(123_000); expect(smoke.rogueState?.smoke?.until).toBe(119_000);
  });
  it('não duplica dano ou energia ao retransmitir um comando confirmado', async () => {
    const f = fixture(), action = { kind: 'skill', skillId: 'shadow_strike', targetId: f.monster.id, id: crypto.randomUUID(), revision: 0 };
    await f.service.act('jogador', action, () => f.position);
    const health = f.monster.health;
    await f.service.act('jogador', action, () => f.position);
    expect(f.monster.health).toBe(health); expect(f.snapshot().energy).toBe(75);
  });
  it('não altera dano, energia, recarga ou posição se o banco rejeita', async () => {
    const f = fixture(); f.fail();
    await expect(f.send('shadow_strike', { targetId: f.monster.id })).rejects.toThrow('persistência');
    expect(f.monster.health).toBe(1000); expect(f.service.rogue.states.size).toBe(0); expect(f.position.x).toBe(1040);
  });
  it('rejeita outra classe, alvo fora do alcance, morto, sem adagas e comandos concorrentes', async () => {
    await expect(fixture('warrior').send('smoke_bomb')).rejects.toThrow('exclusiva');
    const f = fixture(); f.monster.x = 2000;
    await expect(f.send('shadow_strike', { targetId: f.monster.id })).rejects.toThrow('alcance');
    f.position.health = 0; await expect(f.send('shadow_step')).rejects.toThrow('renascimento');
    f.position.health = 100; f.snapshot().equipment = [];
    await expect(f.send('shadow_step')).rejects.toThrow('adagas');
    const valid = fixture(); const results = await Promise.allSettled([valid.send('poisoned_blades'), valid.send('smoke_bomb')]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });
  it('alterna três ataques, reinicia o combo e revela a emboscada', () => {
    const system = new RogueCombatSystem(); let state = readRogueState({}, 100, 100_000);
    const names = [];
    for (let i = 0; i < 3; i++) { const result = system.basic(state, 100_000 + i * 500, 22, 2, 0.99); names.push(result.animation); state = result.state; }
    expect(names).toEqual(['attack_01', 'attack_02', 'attack_03']);
    expect(system.basic(state, 110_000, 22, 2, 0.99).animation).toBe('attack_01');
    const ambush = system.basic({ ...state, stealthUntil: 120_000 }, 110_000, 22, 2, 0);
    expect(ambush.animation).toBe('backstab'); expect(ambush.isCrit).toBe(true); expect(ambush.state.stealthUntil).toBe(0);
  });
  it('aplica quatro pulsos de veneno sem reproduzir o golpe e sem acumular por reaplicação', async () => {
    const f = fixture(); await f.send('poisoned_blades'); vi.setSystemTime(101_000);
    await f.service.act('jogador', { kind: 'attack', id: crypto.randomUUID(), revision: f.snapshot().revision, targetId: f.monster.id }, () => f.position);
    const afterHit = f.monster.health, events: { periodic?: boolean }[] = [];
    for (let i = 1; i <= 4; i++) { vi.setSystemTime(101_000 + i * 1000); await f.service.tickRogue(Date.now(), () => f.position, (event) => events.push(event), () => {}); }
    expect(f.monster.health).toBe(afterHit - 16); expect(events).toHaveLength(4);
    expect(events.every((event) => event.periodic)).toBe(true); expect(f.service.rogue.poisons.size).toBe(0);
    f.service.rogue.poison('jogador', f.monster.id, 120_000); f.service.rogue.poison('jogador', f.monster.id, 120_500);
    expect(f.service.rogue.poisons.size).toBe(1);
  });
  it('a fumaça reduz percepção e não oculta jogadores distantes da área', () => {
    const manager = new MonsterManager(), monster = manager.get('south-slime-1')!;
    const player = { sessionId: 's', characterId: 'p', x: monster.x + 60, y: monster.y, health: 100, connected: true };
    manager.tick(0.05, new Map([['p', player]]), 100_000, [{ x: monster.x, y: monster.y, radius: 72 }]);
    expect(monster.targetCharacterId).toBeUndefined();
    manager.tick(0.05, new Map([['p', player]]), 101_000); expect(monster.targetCharacterId).toBe('p');
  });
});
