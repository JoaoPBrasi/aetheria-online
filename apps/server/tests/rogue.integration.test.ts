import { afterAll, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import type { GameplaySnapshot, RogueAbilityEvent, WorldState } from '@aetheria/shared';
import { createDatabase } from '../src/database/client.js';
import { IdentityRepository } from '../src/repositories/identity-repository.js';
import { GameplayRepository } from '../src/repositories/gameplay-repository.js';
import { GameplayService } from '../src/services/gameplay-service.js';
if (!process.env.DATABASE_URL?.includes('/aetheria_test_')) throw new Error('Use test:integration com banco isolado.');
const db = createDatabase(process.env.DATABASE_URL);
const identities = new IdentityRepository(db), repository = new GameplayRepository(db);
const accounts: string[] = [], rooms: Room[] = [];
const position = () => ({ x: 1040, y: 1040, direction: 'right', health: 100 });
async function identity() {
  const session = await identities.session(); const account = await identities.authenticate(session.token); accounts.push(account.id);
  const character = await identities.createCharacter(session.token, { name: 'Ladino Teste', class: 'rogue', appearance: 'sage' });
  return { ...session, character };
}
afterAll(async () => {
  for (const room of rooms) if (room.connection.isOpen) await room.leave();
  await db.account.deleteMany({ where: { id: { in: accounts } } }); await db.$disconnect();
});
it('cria o kit uma vez e persiste classe, energia, recargas e progressão entre instâncias', async () => {
  const { character } = await identity(), service = new GameplayService(repository);
  const initial = await service.sync(character.id);
  expect(initial.class).toBe('rogue'); expect(initial.equipment).toContainEqual({ slot: 'tool', itemId: 'daggers' });
  const inventory = initial.inventory;
  expect((await service.sync(character.id)).inventory).toEqual(inventory);
  const action = { id: crypto.randomUUID(), revision: initial.revision, kind: 'skill', skillId: 'poisoned_blades' };
  const cast = await service.act(character.id, action, position);
  expect(cast.energy).toBe(80);
  const restarted = new GameplayService(new GameplayRepository(db));
  const restored = await restarted.sync(character.id);
  expect(restored.rogueState?.cooldowns.poisoned_blades).toBe(cast.rogueState?.cooldowns.poisoned_blades);
  expect(restored.energy).toBeGreaterThanOrEqual(80); expect(restored.energy).toBeLessThan(90);
  await expect(restarted.act(character.id, { ...action, id: crypto.randomUUID(), revision: restored.revision }, position)).rejects.toThrow('recarga');
  const duplicate = await restarted.act(character.id, action, position); expect(duplicate.revision).toBe(cast.revision);
  await db.characterSkill.update({ where: { characterId_profession: { characterId: character.id, profession: 'warrior' } }, data: { xp: 400 } });
  expect((await restarted.sync(character.id)).skills).toContainEqual({ profession: 'warrior', xp: 400 });
});
it('preserva a espada de Ladinos antigos e entrega adagas sem duplicação', async () => {
  const { character } = await identity();
  await db.characterEquipment.update({ where: { characterId_slot: { characterId: character.id, slot: 'tool' } }, data: { itemId: 'iron_sword' } });
  const service = new GameplayService(repository), before = await service.sync(character.id), after = await service.sync(character.id);
  expect(before.equipment).toContainEqual({ slot: 'tool', itemId: 'daggers' });
  expect(before.inventory.filter((slot) => slot.itemId === 'iron_sword')).toHaveLength(1);
  expect(after.inventory).toEqual(before.inventory);
});

async function join(token: string) {
  const response = await fetch(`${process.env.TEST_SERVER_URL}/api/world/seat`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  expect(response.status).toBe(200);
  const reservation = await response.json();
  const room = await new Client(process.env.TEST_SERVER_URL!).consumeSeatReservation<WorldState>(reservation);
  rooms.push(room);
  const state: { snapshot?: GameplaySnapshot; events: RogueAbilityEvent[]; errors: string[] } = { events: [], errors: [] };
  room.onMessage('gameplay', (snapshot: GameplaySnapshot) => { state.snapshot = snapshot; });
  room.onMessage('rogueAbility', (event: RogueAbilityEvent) => state.events.push(event));
  room.onMessage('gameplayError', (message: string) => state.errors.push(message));
  for (const type of ['resources', 'forage', 'plots', 'monsters', 'quests', 'combat']) room.onMessage(type, () => {});
  room.send('sync'); await expect.poll(() => state.snapshot).toBeDefined();
  return { room, state };
}
it('sincroniza a habilidade com dois clientes e conserva recarga após sair e retornar', async () => {
  const owner = await identity(), watcher = await identity();
  const a = await join(owner.token), b = await join(watcher.token);
  const action = { id: crypto.randomUUID(), revision: a.state.snapshot!.revision, kind: 'skill', skillId: 'smoke_bomb' };
  a.room.send('action', action);
  await expect.poll(() => a.state.events.find((e) => e.actionId === action.id && e.phase === 'start')).toBeDefined();
  await expect.poll(() => b.state.events.find((e) => e.actionId === action.id && e.phase === 'start')).toEqual(a.state.events.find((e) => e.actionId === action.id && e.phase === 'start'));
  await expect.poll(() => a.room.state.players.get(a.room.sessionId)?.stealthUntil ?? 0).toBeGreaterThan(Date.now());
  await expect.poll(() => a.room.state.players.get(a.room.sessionId)?.energy ?? 100).toBeLessThan(80);
  a.room.send('action', action);
  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(a.state.events.filter((e) => e.actionId === action.id && e.phase === 'start')).toHaveLength(1);
  const cooldown = a.state.snapshot!.rogueState!.cooldowns.smoke_bomb;
  await a.room.leave();
  const rejoined = await join(owner.token);
  expect(rejoined.state.snapshot?.rogueState?.cooldowns.smoke_bomb).toBe(cooldown);
  rejoined.room.send('action', { ...action, id: crypto.randomUUID(), revision: rejoined.state.snapshot!.revision });
  await expect.poll(() => rejoined.state.errors).toContain('Habilidade em recarga.');
});
