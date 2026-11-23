import { afterAll, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import type {
  GameplaySnapshot,
  RogueAbilityEvent,
  WorldState,
} from '@aetheria/shared';
import { createDatabase } from '../src/database/client.js';
import { IdentityRepository } from '../src/repositories/identity-repository.js';
import { GameplayRepository } from '../src/repositories/gameplay-repository.js';
import { GameplayService } from '../src/services/gameplay-service.js';
if (!process.env.DATABASE_URL?.includes('/aetheria_test_'))
  throw new Error('Use test:integration com banco isolado.');
const db = createDatabase(process.env.DATABASE_URL);
const identities = new IdentityRepository(db),
  repository = new GameplayRepository(db);
const accounts: string[] = [],
  rooms: Room[] = [];
const position = () => ({ x: 1040, y: 1040, direction: 'right', health: 100 });
async function identity() {
  const session = await identities.session();
  const account = await identities.authenticate(session.token);
  accounts.push(account.id);
  const character = await identities.createCharacter(session.token, {
    name: 'Ladino Teste',
    class: 'rogue',
    appearance: 'sage',
  });
  return { ...session, character };
}
afterAll(async () => {
  for (const room of rooms) if (room.connection.isOpen) await room.leave();
  await db.account.deleteMany({ where: { id: { in: accounts } } });
  await db.$disconnect();
});
it('cria o kit uma vez e persiste classe, energia, recargas e progressão entre instâncias', async () => {
  const { character } = await identity(),
    service = new GameplayService(repository);
  const initial = await service.sync(character.id);
  expect(initial.class).toBe('rogue');
  expect(initial.equipment).toContainEqual({ slot: 'tool', itemId: 'daggers' });
  const inventory = initial.inventory;
  expect((await service.sync(character.id)).inventory).toEqual(inventory);
  const action = {
    id: crypto.randomUUID(),
    revision: initial.revision,
    kind: 'skill',
    skillId: 'poisoned_blades',
  };
  const cast = await service.act(character.id, action, position);
  expect(cast.energy).toBe(80);
  const restarted = new GameplayService(new GameplayRepository(db));
  const restored = await restarted.sync(character.id);
  expect(restored.rogueState?.cooldowns.poisoned_blades).toBe(
    cast.rogueState?.cooldowns.poisoned_blades,
  );
  expect(restored.energy).toBeGreaterThanOrEqual(80);
  expect(restored.energy).toBeLessThan(90);
  await expect(
    restarted.act(
      character.id,
      { ...action, id: crypto.randomUUID(), revision: restored.revision },
      position,
    ),
  ).rejects.toThrow('recarga');
  const duplicate = await restarted.act(character.id, action, position);
  expect(duplicate.revision).toBe(cast.revision);
  await db.characterSkill.update({
    where: {
      characterId_profession: {
        characterId: character.id,
        profession: 'warrior',
      },
    },
    data: { xp: 400 },
  });
  expect((await restarted.sync(character.id)).skills).toContainEqual({
    profession: 'warrior',
    xp: 400,
  });
});
it('preserva a espada de Ladinos antigos e entrega adagas sem duplicação', async () => {
  const { character } = await identity();
  await db.characterEquipment.update({
    where: { characterId_slot: { characterId: character.id, slot: 'tool' } },
    data: { itemId: 'iron_sword' },
  });
  const service = new GameplayService(repository),
    before = await service.sync(character.id),
    after = await service.sync(character.id);
  expect(before.equipment).toContainEqual({ slot: 'tool', itemId: 'daggers' });
  expect(
    before.inventory.filter((slot) => slot.itemId === 'iron_sword'),
  ).toHaveLength(1);
  expect(after.inventory).toEqual(before.inventory);
});

async function join(token: string) {
  const response = await fetch(
    `${process.env.TEST_SERVER_URL}/api/world/seat`,
    { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
  );
  expect(response.status).toBe(200);
  const reservation = await response.json();
  const room = await new Client(
    process.env.TEST_SERVER_URL!,
  ).consumeSeatReservation<WorldState>(reservation);
  rooms.push(room);
  const state: {
    snapshot?: GameplaySnapshot;
    events: RogueAbilityEvent[];
    errors: string[];
  } = { events: [], errors: [] };
  room.onMessage('gameplay', (snapshot: GameplaySnapshot) => {
    state.snapshot = snapshot;
  });
  room.onMessage('rogueAbility', (event: RogueAbilityEvent) =>
    state.events.push(event),
  );
  room.onMessage('gameplayError', (message: string) =>
    state.errors.push(message),
  );
  for (const type of [
    'resources',
    'forage',
    'plots',
    'monsters',
    'quests',
    'combat',
  ])
    room.onMessage(type, () => {});
  room.send('sync');
  await expect.poll(() => state.snapshot).toBeDefined();
  return { room, state };
}
it('sincroniza a habilidade com dois clientes e conserva recarga após sair e retornar', async () => {
  const owner = await identity(),
    watcher = await identity();
  const a = await join(owner.token),
    b = await join(watcher.token);
  const action = {
    id: crypto.randomUUID(),
    revision: a.state.snapshot!.revision,
    kind: 'skill',
    skillId: 'smoke_bomb',
  };
  a.room.send('action', action);
  await expect
    .poll(() =>
      a.state.events.find(
        (e) => e.actionId === action.id && e.phase === 'start',
      ),
    )
    .toBeDefined();
  await expect
    .poll(() =>
      b.state.events.find(
        (e) => e.actionId === action.id && e.phase === 'start',
      ),
    )
    .toEqual(
      a.state.events.find(
        (e) => e.actionId === action.id && e.phase === 'start',
      ),
    );
  await expect
    .poll(() => a.room.state.players.get(a.room.sessionId)?.stealthUntil ?? 0)
    .toBeGreaterThan(Date.now());
  await expect
    .poll(() => a.room.state.players.get(a.room.sessionId)?.energy ?? 100)
    .toBeLessThan(80);
  a.room.send('action', action);
  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(
    a.state.events.filter(
      (e) => e.actionId === action.id && e.phase === 'start',
    ),
  ).toHaveLength(1);
  const cooldown = a.state.snapshot!.rogueState!.cooldowns.smoke_bomb;
  await a.room.leave();
  const rejoined = await join(owner.token);
  expect(rejoined.state.snapshot?.rogueState?.cooldowns.smoke_bomb).toBe(
    cooldown,
  );
  rejoined.room.send('action', {
    ...action,
    id: crypto.randomUUID(),
    revision: rejoined.state.snapshot!.revision,
  });
  await expect
    .poll(() => rejoined.state.errors)
    .toContain('Habilidade em recarga.');
});
it('fabrica, equipa e sincroniza madeira e osso para dois clientes e após reconexão', async () => {
  const owner = await identity(),
    watcher = await identity();
  await repository.execute(owner.character.id);
  await db.inventorySlot.deleteMany({
    where: { characterId: owner.character.id },
  });
  await db.inventorySlot.createMany({
    data: [
      {
        characterId: owner.character.id,
        index: 0,
        itemId: 'wood',
        quantity: 10,
      },
      {
        characterId: owner.character.id,
        index: 1,
        itemId: 'fiber',
        quantity: 10,
      },
      {
        characterId: owner.character.id,
        index: 2,
        itemId: 'bone_fragment',
        quantity: 10,
      },
    ],
  });
  const service = new GameplayService(repository);
  let snapshot = await service.sync(owner.character.id);
  const station = () => ({ x: 1456, y: 832, direction: 'down', health: 100 });
  for (const recipeId of ['wood_daggers', 'bone_daggers'])
    snapshot = await service.act(
      owner.character.id,
      {
        id: crypto.randomUUID(),
        revision: snapshot.revision,
        kind: 'craft',
        recipeId,
        stationId: 'workbench-plaza',
      },
      station,
    );
  const a = await join(owner.token),
    b = await join(watcher.token);
  for (const itemId of ['wood_daggers', 'bone_daggers']) {
    const slot = a.state.snapshot!.inventory.find(
      (slot) => slot.itemId === itemId,
    )!;
    expect(slot).toBeDefined();
    a.room.send('action', {
      id: crypto.randomUUID(),
      revision: a.state.snapshot!.revision,
      kind: 'equip',
      from: slot.index,
    });
    await expect
      .poll(() => a.room.state.players.get(a.room.sessionId)?.weapon)
      .toBe(itemId);
    await expect
      .poll(() => b.room.state.players.get(a.room.sessionId)?.weapon)
      .toBe(itemId);
    await expect
      .poll(
        () =>
          a.state.snapshot?.equipment.find((piece) => piece.slot === 'tool')
            ?.itemId,
      )
      .toBe(itemId);
    await new Promise((resolve) => setTimeout(resolve, 400));
    const skillId =
      itemId === 'wood_daggers' ? 'poisoned_blades' : 'smoke_bomb';
    const id = crypto.randomUUID();
    a.room.send('action', {
      id,
      revision: a.state.snapshot!.revision,
      kind: 'skill',
      skillId,
    });
    await expect
      .poll(() =>
        a.state.events.some(
          (event) => event.actionId === id && event.phase === 'start',
        ),
      )
      .toBe(true);
    await expect
      .poll(() =>
        b.state.events.some(
          (event) => event.actionId === id && event.phase === 'start',
        ),
      )
      .toBe(true);
  }
  await a.room.leave();
  const restored = await join(owner.token);
  await expect
    .poll(
      () => restored.room.state.players.get(restored.room.sessionId)?.weapon,
    )
    .toBe('bone_daggers');
  expect(restored.state.snapshot?.equipment).toContainEqual({
    slot: 'tool',
    itemId: 'bone_daggers',
  });
});
