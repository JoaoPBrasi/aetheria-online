import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GameActionSchema, type CombatFeedback, type GameAction, type GameplaySnapshot } from '@aetheria/shared';
import { GameplayService } from './gameplay-service.js';
import type { GameplayRepository } from '../repositories/gameplay-repository.js';
import type { PlayerTarget } from './monster-manager.js';

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(100000); });
afterEach(() => vi.useRealTimers());

function fixture(characterClass: 'warrior' | 'mage' = 'warrior') {
  let snapshot: GameplaySnapshot = { characterId: 'hero', class: characterClass, revision: 0, gold: 0, inventory: [], equipment: [{ slot: 'tool', itemId: 'sword' }], skills: [] };
  const receipts = new Set<string>();
  const events: CombatFeedback[] = [];
  let fail = false;
  const service = new GameplayService({
    receipt: async (_: string, id: string) => receipts.has(id),
    execute: async (_: string, action?: GameAction) => {
      if (action) {
        if (fail) throw new Error('Falha de persistência');
        if (action.revision !== snapshot.revision) throw new Error('Revisão inválida');
        receipts.add(action.id);
        snapshot = { ...snapshot, revision: snapshot.revision + 1 };
      }
      return structuredClone(snapshot);
    },
  } as unknown as GameplayRepository);
  const monster = service.monstersManager.get('south-slime-1')!;
  const position = { x: monster.x - 40, y: monster.y, direction: 'right', health: 100 };
  monster.health = monster.maxHealth = 1000;
  const command = (skillId: string, targetId?: string) => ({ kind: 'skill', skillId, targetId, id: crypto.randomUUID(), revision: snapshot.revision });
  const send = (action: unknown) => service.act('hero', action, () => position, event => events.push(event));
  return { service, monster, position, events, command, send, fail: () => { fail = true; } };
}

it('autoriza as três ações e rejeita classe incorreta e parâmetros de dano', async () => {
  for (const skill of ['shield_bash', 'bulwark', 'taunt']) {
    const f = fixture('mage');
    expect(GameActionSchema.safeParse(f.command(skill)).success).toBe(true);
    await expect(f.send(f.command(skill, f.monster.id))).rejects.toThrow('Guerreiro');
    expect(GameActionSchema.safeParse({ ...f.command(skill), damage: 999 }).success).toBe(false);
  }
});

it('confirma muralha uma vez, respeita recarga, morte e falha de persistência', async () => {
  const f = fixture();
  const action = f.command('bulwark');
  await f.send(action); await f.send(action);
  expect(f.events).toHaveLength(1);
  expect(f.events[0]).toMatchObject({ kind: 'warrior', skillId: 'bulwark', durationMs: 6000 });
  await expect(f.send(f.command('bulwark'))).rejects.toThrow('recarga');
  f.position.health = 0;
  await expect(f.send(f.command('taunt'))).rejects.toThrow('renascimento');
  const failed = fixture(); failed.fail();
  await expect(failed.send(failed.command('taunt'))).rejects.toThrow('persistência');
  expect(failed.events).toHaveLength(0); expect(failed.monster.tauntedBy).toBeUndefined();
});

it('golpe de escudo verifica alcance e interrompe o ataque durante um segundo', async () => {
  const f = fixture(); f.position.x = f.monster.x - 65;
  await expect(f.send(f.command('shield_bash', f.monster.id))).rejects.toThrow('alcance');
  f.position.x = f.monster.x;
  await f.send(f.command('shield_bash', f.monster.id));
  expect(f.monster.health).toBeLessThan(1000);
  expect(f.monster.stunnedUntil).toBe(101000);
  expect(f.monster.strikeAt).toBeUndefined();
  const target: PlayerTarget = { ...f.position, sessionId: 's', characterId: 'hero', connected: true };
  const targets = new Map([['hero', target]]);
  expect(f.service.monstersManager.tick(.05, targets, 100999).playerDamages).toEqual([]);
  expect(f.monster.strikeAt).toBeUndefined();
  f.service.monstersManager.tick(.05, targets, 101000);
  expect(f.monster.strikeAt).toBe(101700);
});

it('provocação fixa o alvo por três segundos e libera ao expirar ou desconectar', async () => {
  const f = fixture();
  await f.send(f.command('taunt'));
  expect(f.monster.tauntedBy).toBe('hero');
  f.service.monstersManager.takeDamage(f.monster.id, 1, 'outro');
  expect(f.monster.targetCharacterId).toBe('hero');
  vi.setSystemTime(103001);
  f.service.monstersManager.takeDamage(f.monster.id, 1, 'outro');
  expect(f.monster.targetCharacterId).toBe('outro');
  f.service.monstersManager.tick(.05, new Map(), 103001);
  expect(f.monster.tauntedBy).toBeUndefined();
  expect(f.monster.targetCharacterId).toBeUndefined();
});
