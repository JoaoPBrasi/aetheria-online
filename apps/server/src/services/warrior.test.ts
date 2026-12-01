import { expect, it } from 'vitest';
import {
  GameActionSchema,
  WARRIOR_EQUIPPED_SKILLS_ONLY,
  type CombatFeedback,
  type GameAction,
  type GameplaySnapshot,
} from '@aetheria/shared';
import { GameplayService } from './gameplay-service.js';
import type { GameplayRepository } from '../repositories/gameplay-repository.js';

function fixture(characterClass: 'warrior' | 'mage' = 'warrior') {
  let snapshot: GameplaySnapshot = {
    characterId: 'hero',
    class: characterClass,
    revision: 0,
    gold: 0,
    inventory: [],
    equipment: [{ slot: 'tool', itemId: 'sword' }],
    skills: [],
  };
  const receipts = new Set<string>();
  const events: CombatFeedback[] = [];
  const service = new GameplayService({
    receipt: async (_: string, id: string) => receipts.has(id),
    execute: async (_: string, action?: GameAction) => {
      if (action) {
        if (action.revision !== snapshot.revision)
          throw new Error('Revisão inválida');
        receipts.add(action.id);
        snapshot = { ...snapshot, revision: snapshot.revision + 1 };
      }
      return structuredClone(snapshot);
    },
  } as unknown as GameplayRepository);
  const monster = service.monstersManager.get('south-slime-1')!;
  const position = {
    x: monster.x - 40,
    y: monster.y,
    direction: 'right',
    health: 100,
  };
  monster.health = monster.maxHealth = 1000;
  const command = (skillId: string, targetId?: string) => ({
    kind: 'skill',
    skillId,
    targetId,
    id: crypto.randomUUID(),
    revision: snapshot.revision,
  });
  const send = (action: unknown) =>
    service.act(
      'hero',
      action,
      () => position,
      (event) => events.push(event),
    );
  return { monster, position, events, command, send, receipts };
}

it('rejeita comandos legados de outras classes e parâmetros de dano', async () => {
  for (const skill of ['shield_bash', 'bulwark', 'taunt']) {
    const f = fixture('mage');
    expect(GameActionSchema.safeParse(f.command(skill)).success).toBe(true);
    await expect(f.send(f.command(skill, f.monster.id))).rejects.toThrow(
      'Guerreiro',
    );
    expect(
      GameActionSchema.safeParse({ ...f.command(skill), damage: 999 }).success,
    ).toBe(false);
  }
});

it('rejeita a antiga Muralha sem persistir um efeito', async () => {
  const f = fixture();
  const action = f.command('bulwark');
  await expect(f.send(action)).rejects.toThrow(WARRIOR_EQUIPPED_SKILLS_ONLY);
  expect(f.receipts.has(action.id)).toBe(false);
  expect(f.events).toEqual([]);
  f.position.health = 0;
  await expect(f.send(f.command('taunt'))).rejects.toThrow('renascimento');
});

it('rejeita o antigo Golpe de Escudo e mantém o ataque do monstro', async () => {
  const f = fixture();
  f.position.x = f.monster.x;
  f.monster.strikeAt = 101700;
  await expect(f.send(f.command('shield_bash', f.monster.id))).rejects.toThrow(
    WARRIOR_EQUIPPED_SKILLS_ONLY,
  );
  expect(f.monster.health).toBe(1000);
  expect(f.monster.stunnedUntil).toBeUndefined();
  expect(f.monster.strikeAt).toBe(101700);
});

it('rejeita a antiga Provocação sem trocar o alvo do monstro', async () => {
  const f = fixture();
  f.monster.targetCharacterId = 'outro';
  await expect(f.send(f.command('taunt'))).rejects.toThrow(
    WARRIOR_EQUIPPED_SKILLS_ONLY,
  );
  expect(f.monster.tauntedBy).toBeUndefined();
  expect(f.monster.targetCharacterId).toBe('outro');
});
