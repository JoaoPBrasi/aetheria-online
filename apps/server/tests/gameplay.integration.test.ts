import { afterAll, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import {
  GROVE_RESOURCES,
  QUARRY_RESOURCES,
  CRAFTING_STATIONS,
  ROASTED_TURNIP_HEAL,
  WARRIOR_SKILL_IDS,
  WARRIOR_EQUIPPED_SKILLS_ONLY,
  type FoodId,
  type CombatFeedback,
  type ItemId,
  type PartyLootMode,
  type PartyLootRollResult,
  INVENTORY_SIZE,
  cosmeticsOf,
  treeStage,
} from '@aetheria/shared';
import { createDatabase } from '../src/database/client.js';
import { GameplayRepository } from '../src/repositories/gameplay-repository.js';
import { GameplayService } from '../src/services/gameplay-service.js';
import { IdentityRepository } from '../src/repositories/identity-repository.js';
if (!process.env.DATABASE_URL?.includes('/aetheria_test_'))
  throw new Error('Use test:integration');
const db = createDatabase(process.env.DATABASE_URL);
const identities = new IdentityRepository(db),
  repo = new GameplayRepository(db),
  service = new GameplayService(repo);
const accounts: string[] = [];
const position = () => ({ x: 1040, y: 1040, direction: 'down' });
const tree = GROVE_RESOURCES[0]!;
const stone = QUARRY_RESOURCES.find((node) => node.kind === 'rock')!;
const at =
  ({ x, y }: { x: number; y: number }) =>
  () => ({
    x,
    y,
    direction: 'down',
  });
async function fixture(characterClass: 'warrior' | 'mage' = 'warrior') {
  const s = await identities.session();
  const a = await identities.authenticate(s.token);
  accounts.push(a.id);
  const c = await identities.createCharacter(s.token, {
    name: 'Coleta Teste',
    appearance: 'sage',
    class: characterClass,
  });
  // Estes cenários exercitam personagens desarmados, sem bônus de classe.
  await db.characterEquipment.deleteMany({ where: { characterId: c.id } });
  await db.character.update({ where: { id: c.id }, data: { attributes: {} } });
  return c.id;
}

function finishSlime(
  gameplay: GameplayService,
  playerId: string,
  monster: NonNullable<ReturnType<GameplayService['monstersManager']['get']>>,
) {
  monster.health = 1;
  return gameplay.directionalWarriorStrike(playerId,
    { x: monster.x, y: monster.y, direction: 'down' },
    { aim: 0, range: 1, arc: 1, damage: 30, riposte: false, finisher: false },
    () => true,
    () => undefined,
  );
}

it('bonifica XP e ouro entre seis aliados mesmo com abates simultâneos', async () => {
  const members = await Promise.all(Array.from({ length: 6 }, () => fixture()));
  const local = new GameplayService(repo);
  const key = {};
  local.partyHunt = (id) => ({ key, order: members, allies: members.filter((member) => member !== id) });

  const first = local.monstersManager.get('slime-1')!;
  const second = local.monstersManager.get('south-slime-2')!;
  const attack = (id: string, monster: typeof first) => finishSlime(local, id, monster);

  expect(await Promise.all([attack(members[0]!, first), attack(members[1]!, second)])).toEqual([true, true]);
  for (let kill = 0; kill < 3; kill++) {
    local.monstersManager.tick(0, new Map(), first.respawnTime);
    expect(await attack(members[0]!, first)).toBe(true);
  }

  const rewards = await Promise.all(members.map((id) => local.sync(id)));
  const baseXp = first.xp * 4 + second.xp;
  expect(rewards.reduce((total, reward) => total + reward.gold - 50, 0)).toBe(33);
  expect(rewards.reduce((total, reward) => total + (reward.skills.find(({ profession }) => profession === 'warrior')?.xp ?? 0), 0))
    .toBe(Math.floor(baseXp * 1.1));
  expect(rewards.every((reward) => reward.gold >= 55)).toBe(true);
  expect(rewards.map(({ inventory }) => inventory.find(({ itemId }) => itemId === 'slime_goo')?.quantity))
    .toEqual([2, 2, 2, 2, 1, 1]);
});

it('mantém o próximo turno do saque comum após a saída do último premiado', async () => {
  const [finisher, leaving, next, last] = await Promise.all(Array.from({ length: 4 }, () => fixture()));
  const local = new GameplayService(repo);
  const key = {};
  let order = [finisher!, leaving!, next!, last!];
  local.partyHunt = (id) => ({ key, order, allies: order.filter((member) => member !== id) });
  const first = local.monstersManager.get('slime-1')!;
  const second = local.monstersManager.get('south-slime-2')!;
  expect(await finishSlime(local, finisher!, first)).toBe(true);
  order = order.filter((id) => id !== leaving);
  expect(await finishSlime(local, finisher!, second)).toBe(true);
  const rewards = await Promise.all([finisher!, leaving!, next!, last!].map((id) => local.sync(id)));
  expect(rewards.map(({ inventory }) => inventory.find(({ itemId }) => itemId === 'slime_goo')?.quantity))
    .toEqual([1, 1, 1, 1]);
});

it('rola raros inteiros, prioriza quem ainda não possui e persiste os dados da rolagem no recibo', async () => {
  const ids = await Promise.all(Array.from({ length: 4 }, () => fixture()));
  const [finisher, equipped, reserved, newOwner] = ids as [string, string, string, string];
  await Promise.all(ids.map((id) => repo.execute(id)));
  await db.character.update({ where: { id: finisher }, data: { attributes: { luck: 1 } } });
  await db.inventorySlot.create({ data: { characterId: finisher, index: 23, itemId: 'forest_amulet', quantity: 1 } });
  await db.characterEquipment.create({ data: { characterId: equipped, slot: 'accessory', itemId: 'forest_amulet' } });
  await db.inventorySlot.deleteMany({ where: { characterId: reserved } });
  await db.inventorySlot.createMany({
    data: Array.from({ length: INVENTORY_SIZE }, (_, index) => ({ characterId: reserved, index, itemId: 'wood', quantity: 99 })),
  });
  await db.pendingLoot.create({ data: { characterId: reserved, itemId: 'forest_amulet', quantity: 1 } });

  const local = new GameplayService(repo);
  const key = {};
  let lootMode: PartyLootMode = 'unowned_first';
  local.partyHunt = (id) => ({ key, order: ids, allies: ids.filter((member) => member !== id), lootMode });
  const results: PartyLootRollResult[] = [];
  local.partyLootResult = (result, participants) => {
    expect(participants).toEqual(ids);
    results.push(result);
  };
  const rare = vi.spyOn(Math, 'random').mockReturnValue(0);
  try {
    expect(await finishSlime(local, finisher, local.monstersManager.get('slime-1')!)).toBe(true);
    expect(results[0]).toMatchObject({
      itemId: 'forest_amulet', quantity: 1, mode: 'unowned_first', winnerId: newOwner,
      rolls: [{ characterId: newOwner, value: expect.any(Number) }],
    });
    expect((await local.sync(newOwner)).inventory).toContainEqual(
      expect.objectContaining({ itemId: 'forest_amulet', quantity: 1 }),
    );

    expect(await finishSlime(local, finisher, local.monstersManager.get('south-slime-2')!)).toBe(true);
    expect(results[1]!.rolls.map(({ characterId }) => characterId).sort()).toEqual([...ids].sort());
    await db.inventorySlot.deleteMany({ where: { characterId: newOwner, itemId: 'forest_amulet' } });
    lootMode = 'dice';
    expect(await finishSlime(local, finisher, local.monstersManager.get('south-slime-3')!)).toBe(true);
    expect(results[2]).toMatchObject({ mode: 'dice', quantity: 1 });
    expect(results[2]!.rolls.map(({ characterId }) => characterId).sort()).toEqual([...ids].sort());
    for (const roll of results) {
      expect(roll.rolls.every(({ value }) => value >= 1 && value <= 100)).toBe(true);
      expect(roll.rolls.find(({ characterId }) => characterId === roll.winnerId)?.value)
        .toBe(Math.max(...roll.rolls.map(({ value }) => value)));
    }
    const receipts = await db.gameActionReceipt.findMany({ where: { characterId: finisher } });
    expect(receipts.map(({ partyLootRolls }) => partyLootRolls))
      .toEqual(expect.arrayContaining(results.map((roll) => [roll])));
  } finally {
    rare.mockRestore();
  }
});

it('reserva duravelmente o excedente e entrega ao abrir espaço sem reaplicar o abate', async () => {
  const id = await fixture();
  const initial = await repo.execute(id);
  await db.inventorySlot.deleteMany({ where: { characterId: id } });
  await db.inventorySlot.createMany({
    data: Array.from({ length: INVENTORY_SIZE }, (_, index) => ({
      characterId: id,
      index,
      itemId: (index === 0 ? 'slime_goo' : index === 1 ? 'roasted_turnip' : 'wood') satisfies ItemId,
      quantity: index === 0 ? 98 : index === 1 ? 1 : 99,
    })),
  });
  const action = { id: randomUUID(), revision: initial.revision, kind: 'attack', targetId: 'slime-1' } as const;
  const reward = { item: 'slime_goo', quantity: 3, profession: 'warrior', xp: 30, gold: 6 } as const;
  const result = await repo.execute(id, action, reward);
  expect(result.pendingLoot).toEqual([{ itemId: 'slime_goo', quantity: 2 }]);
  expect(result.inventory[0]).toMatchObject({ itemId: 'slime_goo', quantity: 99 });
  const restored = await new GameplayRepository(db).execute(id);
  expect(restored.pendingLoot).toEqual(result.pendingLoot);
  const consumed = await repo.execute(id, {
    kind: 'consume', id: randomUUID(), revision: restored.revision, from: 1,
  }, undefined, undefined, undefined, () => () => undefined);
  expect(consumed.pendingLoot).toEqual([]);
  expect(consumed.inventory[1]).toMatchObject({ itemId: 'slime_goo', quantity: 2 });
  const retried = await repo.execute(id, action, reward);
  expect(retried).toEqual(consumed);
});

it('atribui uma pilha de equipamentos inteira ao vencedor da rolagem', async () => {
  const [id, other] = (await Promise.all([fixture(), fixture()])) as [string, string];
  const initial = await repo.execute(id);
  await repo.execute(other);
  const onCommitted = vi.fn();
  const action = { id: randomUUID(), revision: initial.revision, kind: 'attack', targetId: 'slime-1' } as const;
  const reward = {
    item: 'iron_helmet', quantity: 2, profession: 'warrior', allies: [other],
    loot: { mode: 'dice', order: [id, other], onCommitted },
  } as const;
  await repo.execute(id, action, reward);
  const roll = onCommitted.mock.calls[0]![0].rolls[0] as PartyLootRollResult;
  expect(roll).toMatchObject({ itemId: 'iron_helmet', quantity: 2, mode: 'dice' });
  expect(roll.rolls).toHaveLength(2);
  const amount = (snapshot: Awaited<ReturnType<GameplayRepository['execute']>>) =>
    snapshot.inventory.filter(({ itemId }) => itemId === 'iron_helmet').reduce((total, item) => total + item.quantity, 0);
  expect(amount(await repo.execute(roll.winnerId))).toBe(2);
  expect(amount(await repo.execute(roll.winnerId === id ? other : id))).toBe(0);
  await repo.execute(id, action, reward);
  expect(onCommitted).toHaveBeenCalledTimes(1);
});

it('preserva a aprendiz feminina e confirma a Barreira Arcana uma vez', async () => {
  const session = await identities.session();
  accounts.push((await identities.authenticate(session.token)).id);
  const mage = await identities.createCharacter(session.token, {
    name: 'Aprendiz Teste', appearance: 'sage', class: 'mage', gender: 'female',
  });
  expect((await identities.loadCharacter(session.token)).gender).toBe('female');
  await identities.customize(session.token, { ...cosmeticsOf(mage), gender: 'male' });
  expect((await identities.loadCharacter(session.token)).gender).toBe('male');
  const snapshot = await service.sync(mage.id);
  expect(snapshot.equipment).toEqual(expect.arrayContaining([
    { slot: 'tool', itemId: 'apprentice_staff' },
    { slot: 'chest', itemId: 'apprentice_mantle' },
  ]));
  const action = {
    id: randomUUID(), revision: snapshot.revision, kind: 'skill', skillId: 'arcane_barrier',
  };
  const feedback = vi.fn<(event: CombatFeedback) => void>();
  await service.act(mage.id, action, position, feedback);
  await service.act(mage.id, action, position, feedback);
  expect(feedback).toHaveBeenCalledTimes(1);
  expect(feedback).toHaveBeenCalledWith(expect.objectContaining({ kind: 'barrier', amount: 50 }));
});
it.each([
  { name: 'ataque básico', range: 128, skillId: undefined },
  { name: 'Dardo Arcano', range: 400, skillId: 'magic_dart' },
  { name: 'Bola de Fogo', range: 360, skillId: 'fireball' },
] as const)('valida o alcance dobrado de $name do Mago', async ({ range, skillId }) => {
  const session = await identities.session();
  accounts.push((await identities.authenticate(session.token)).id);
  const mage = await identities.createCharacter(session.token, {
    name: 'Mago de Alcance', appearance: 'sage', class: 'mage',
  });
  const gameplay = new GameplayService(repo);
  const snapshot = await gameplay.sync(mage.id);
  const monster = gameplay.monsters().find((entry) => entry.id === 'slime-1')!;
  const action = {
    id: randomUUID(), revision: snapshot.revision, targetId: monster.id,
    ...(skillId ? { kind: 'skill', skillId } : { kind: 'attack' }),
  };
  const feedback = vi.fn<(event: CombatFeedback) => void>();
  await expect(gameplay.act(mage.id, action, at({ x: monster.x + range + 1, y: monster.y }), feedback))
    .rejects.toThrow('fora de alcance');
  expect(feedback).not.toHaveBeenCalled();
  await gameplay.act(mage.id, action, at({ x: monster.x + range, y: monster.y }), feedback);
  expect(feedback).toHaveBeenCalledWith(expect.objectContaining({ kind: 'strike', monsterId: monster.id }));
});

it('preserva os slots e equipamentos que uma coleta não altera', async () => {
  const characterId = await fixture();
  const initial = await service.sync(characterId);
  const tool = initial.inventory.find(({ itemId }) => itemId === 'axe')!;
  const local = new GameplayService(repo);
  const equipped = await local.act(
    characterId,
    {
      id: randomUUID(),
      revision: initial.revision,
      kind: 'equip',
      from: tool.index,
    },
    position,
  );
  const unchanged = {
    inventory: await db.inventorySlot.findMany({
      where: { characterId },
      orderBy: { index: 'asc' },
    }),
    equipment: await db.characterEquipment.findMany({ where: { characterId } }),
  };
  const gathered = await local.act(
    characterId,
    {
      id: randomUUID(),
      revision: equipped.revision,
      kind: 'gather',
      node: stone.id,
    },
    at(stone),
  );
  expect(gathered.inventory).toContainEqual(
    expect.objectContaining({ itemId: 'stone', quantity: 3 }),
  );
  expect(gathered.skills).toContainEqual({ profession: 'miner', xp: 10 });
  expect(await service.sync(characterId)).toEqual(gathered);
  expect(
    await db.inventorySlot.findMany({
      where: { characterId, itemId: { not: 'stone' } },
      orderBy: { index: 'asc' },
    }),
  ).toEqual(unchanged.inventory);
  expect(
    await db.characterEquipment.findMany({ where: { characterId } }),
  ).toEqual(unchanged.equipment);
});
it('aposenta os comandos de habilidade legados do Guerreiro', async () => {
  const id = await fixture();
  const before = await service.sync(id);
  const feedback = vi.fn();
  for (const skillId of [...WARRIOR_SKILL_IDS, 'heal']) {
    await expect(service.act(id, {
      id: randomUUID(), revision: before.revision, kind: 'skill', skillId,
    }, position, feedback)).rejects.toThrow(WARRIOR_EQUIPPED_SKILLS_ONLY);
  }
  expect(feedback).not.toHaveBeenCalled();
  expect((await service.sync(id)).revision).toBe(before.revision);
});

it('persists talents, validates prerequisites and never spends a point twice', async () => {
  const id = await fixture('mage');
  const before = await service.sync(id);
  const action = {
    id: randomUUID(),
    revision: before.revision,
    kind: 'allocate_talent',
    talent: 'strength',
  };
  await expect(
    service.act(id, { ...action, talent: 'cleave' }, position),
  ).rejects.toThrow('indisponível');
  const after = await service.act(id, action, position);
  expect(after.talents).toEqual({ strength: 1 });
  expect((await service.act(id, action, position)).talents).toEqual(
    after.talents,
  );
  await expect(
    service.act(
      id,
      {
        ...action,
        id: randomUUID(),
        revision: after.revision,
        talent: 'cleave',
      },
      position,
    ),
  ).rejects.toThrow('indisponível');
  await db.characterSkill.update({
    where: {
      characterId_profession: { characterId: id, profession: 'warrior' },
    },
    data: { xp: 100 },
  });
  await service.act(
    id,
    { ...action, id: randomUUID(), revision: after.revision, talent: 'cleave' },
    position,
  );
  expect((await new GameplayRepository(db).execute(id)).talents).toEqual({
    strength: 1,
    cleave: 1,
  });
});
it('gives attributes a separate budget and applies Luck to gathering and kills', async () => {
  const id = await fixture();
  const previousTalents = { strength: 1, intellect: 2 };
  await db.character.update({ where: { id }, data: { talents: previousTalents } });
  const local = new GameplayService(new GameplayRepository(db));
  const initial = await local.sync(id);
  expect(initial.talents).toEqual({});
  const learn = {
    id: randomUUID(),
    revision: initial.revision,
    kind: 'allocate_attribute',
    attribute: 'luck',
  };
  const allocated = await local.act(id, learn, position);
  expect((await local.act(id, learn, position)).attributes).toEqual({
    luck: 1,
  });
  await expect(
    local.act(
      id,
      {
        ...learn,
        id: randomUUID(),
        revision: allocated.revision,
        attribute: 'vitality',
      },
      position,
    ),
  ).rejects.toThrow('Sem pontos');
  await expect(local.act(
    id,
    {
      id: randomUUID(),
      revision: allocated.revision,
      kind: 'allocate_talent',
      talent: 'strength',
    },
    position,
  )).rejects.toThrow('Investimento de talento indisponível.');
  const roll = vi.spyOn(Math, 'random').mockReturnValue(0.025);
  try {
    const collected = await local.act(
      id,
      {
        id: randomUUID(),
        revision: allocated.revision,
        kind: 'gather',
        node: stone.id,
      },
      at(stone),
    );
    expect(
      collected.inventory.find((slot) => slot.itemId === 'stone')?.quantity,
    ).toBe(4);
    const monster = local.monstersManager.get('slime-1')!;
    monster.health = 1;
    const defeated = await local.act(
      id,
      {
        id: randomUUID(),
        revision: collected.revision,
        kind: 'attack',
        targetId: monster.id,
      },
      at(monster),
    );
    expect(
      defeated.inventory.find((slot) => slot.itemId === 'forest_amulet')
        ?.quantity,
    ).toBe(1);
  } finally {
    roll.mockRestore();
  }
  const restored = await new GameplayRepository(db).execute(id);
  expect(restored.attributes).toEqual({ luck: 1 });
  expect(restored.talents).toEqual({});
  expect((await db.character.findUniqueOrThrow({ where: { id } })).talents).toEqual(previousTalents);
});
afterAll(async () => {
  await db.account.deleteMany({ where: { id: { in: accounts } } });
  await db.$disconnect();
});
it('grants starter tools once, equips, gathers atomically and prevents replay', async () => {
  const id = await fixture();
  let s = await service.sync(id);
  expect(s.inventory).toHaveLength(7);
  expect((await service.sync(id)).inventory).toHaveLength(7);
  s = await service.act(
    id,
    { id: randomUUID(), revision: s.revision, kind: 'equip', from: 0 },
    position,
  );
  expect(s.equipment[0]?.itemId).toBe('axe');
  const action = {
    id: randomUUID(),
    revision: s.revision,
    kind: 'gather',
    node: tree.id,
  };
  s = await service.act(id, action, at(tree));
  expect(s.inventory.find((i) => i.itemId === 'wood')?.quantity).toBe(3);
  expect(s.skills.find((i) => i.profession === 'lumberjack')?.xp).toBe(10);
  const again = await service.act(id, action, position);
  expect(again.revision).toBe(s.revision);
  expect(again.inventory.find((i) => i.itemId === 'wood')?.quantity).toBe(3);
  await expect(
    service.act(
      id,
      { ...action, id: randomUUID(), revision: s.revision },
      at(tree),
    ),
  ).rejects.toThrow('recuperando');
  await service.save(id, { x: 1200, y: 1040, direction: 'right' });
  const c = await db.character.findUniqueOrThrow({ where: { id } });
  expect(c.x).toBe(1200);
  const restored = await new GameplayRepository(db).execute(id);
  expect(restored.inventory.find((i) => i.itemId === 'wood')?.quantity).toBe(3);
  expect(restored.equipment[0]?.itemId).toBe('axe');
});
it('rejects invalid or out-of-range requests and rolls back without taking items', async () => {
  const id = await fixture();
  let s = await service.sync(id);
  await expect(
    service.act(
      id,
      {
        id: randomUUID(),
        revision: s.revision,
        kind: 'gather',
        node: tree.id,
      },
      position,
    ),
  ).rejects.toThrow('alcance');
  await expect(
    service.act(
      id,
      {
        id: randomUUID(),
        revision: s.revision,
        kind: 'transfer',
        from: 0,
        to: 23,
        quantity: 2,
      },
      position,
    ),
  ).rejects.toThrow('Quantidade');
  expect((await service.sync(id)).revision).toBe(s.revision);
  s = await service.act(
    id,
    { id: randomUUID(), revision: s.revision, kind: 'equip', from: 1 },
    position,
  );
  const requests = [1, 2].map(() =>
    service.act(
      id,
      { id: randomUUID(), revision: s.revision, kind: 'unequip' },
      position,
    ),
  );
  const results = await Promise.allSettled(requests);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  const restored = await service.sync(id);
  expect(restored.inventory.filter((i) => i.itemId === 'pickaxe')).toHaveLength(
    1,
  );
  expect(restored.equipment).toHaveLength(0);
});

it('roasts turnips at the requested campfire and consumes one serving exactly once', async () => {
  const id = await fixture();
  const fire = CRAFTING_STATIONS.find(
    (station) => station.id === 'campfire-plaza',
  )!;
  let snapshot = await service.sync(id);
  const roast = () => ({
    id: randomUUID(),
    revision: snapshot.revision,
    kind: 'craft',
    recipeId: 'roasted_turnip',
    stationId: fire.id,
  });
  await expect(service.act(id, roast(), at(fire))).rejects.toThrow(
    'Materiais insuficientes',
  );
  await db.inventorySlot.create({
    data: { characterId: id, index: 10, itemId: 'turnip', quantity: 2 },
  });
  const before = await service.sync(id);
  await expect(
    service.act(id, { ...roast(), stationId: 'workbench-plaza' }, at(fire)),
  ).rejects.toThrow('Estação incorreta');
  await expect(
    service.act(id, roast(), at({ x: fire.x, y: fire.y + 67 })),
  ).rejects.toThrow('fora de alcance');
  expect(await service.sync(id)).toEqual(before);
  snapshot = await service.act(id, roast(), at(fire));
  snapshot = await service.act(id, roast(), at(fire));
  expect(snapshot.inventory.some((slot) => slot.itemId === 'turnip')).toBe(
    false,
  );
  const food = snapshot.inventory.find(
    (slot) => slot.itemId === 'roasted_turnip',
  )!;
  expect(food.quantity).toBe(2);
  expect(
    snapshot.skills.find((skill) => skill.profession === 'farmer')?.xp,
  ).toBe(10);

  let health = 70;
  const prepareConsumption = () => () => {
    health += ROASTED_TURNIP_HEAL;
  };
  const eat = {
    id: randomUUID(),
    revision: snapshot.revision,
    kind: 'consume',
    from: food.index,
  };
  const otherServer = new GameplayService(new GameplayRepository(db));
  await expect(
    service.act(
      id,
      { ...eat, from: 0 },
      position,
      undefined,
      prepareConsumption,
    ),
  ).rejects.toThrow('alimento preparado');
  const results = await Promise.all([
    service.act(id, eat, position, undefined, prepareConsumption),
    otherServer.act(id, eat, position, undefined, prepareConsumption),
  ]);
  expect(health).toBe(90);
  for (const result of results)
    expect(
      result.inventory.find((slot) => slot.index === food.index)?.quantity,
    ).toBe(1);
});

it('prepara e consome pratos de aventura com confirmação única por ação', async () => {
  const id = await fixture();
  const fire = CRAFTING_STATIONS.find((station) => station.id === 'campfire-plaza')!;
  await db.inventorySlot.createMany({
    data: [
      { characterId: id, index: 10, itemId: 'turnip', quantity: 3 },
      { characterId: id, index: 11, itemId: 'pumpkin', quantity: 3 },
    ],
  });
  let snapshot = await service.sync(id);
  const applyMeal = vi.fn();
  const prepareMeal = vi.fn((food: FoodId) => () => applyMeal(food));
  for (const recipe of ['pumpkin_broth', 'watch_stew'] as const) {
    const craft = {
      id: randomUUID(), revision: snapshot.revision, kind: 'craft',
      recipeId: recipe, stationId: fire.id,
    };
    snapshot = await service.act(id, craft, at(fire));
    const cooked = snapshot.inventory.find((slot) => slot.itemId === recipe)!;
    expect(cooked.quantity).toBe(1);
    const eat = { id: randomUUID(), revision: snapshot.revision, kind: 'consume', from: cooked.index };
    await expect(service.act(id, eat, position, undefined, () => {
      throw new Error('Bloqueado antes de consumir.');
    })).rejects.toThrow('Bloqueado antes de consumir.');
    expect(await service.sync(id)).toEqual(snapshot);
    snapshot = await service.act(id, eat, position, undefined, prepareMeal);
    expect(snapshot.inventory.some((slot) => slot.itemId === recipe)).toBe(false);
    await service.act(id, eat, position, undefined, prepareMeal);
  }
  expect(prepareMeal.mock.calls).toEqual([['pumpkin_broth'], ['watch_stew']]);
  expect(applyMeal.mock.calls).toEqual(prepareMeal.mock.calls);
  expect(snapshot.inventory.some((slot) => slot.itemId === 'pumpkin' || slot.itemId === 'turnip')).toBe(false);
});

it('rolls back a full bag and permits the same uncommitted request after fixing space', async () => {
  const fiber = service.forage.nodes().find((node) => node.kind === 'fiber')!;
  const id = await fixture();
  const s = await service.sync(id);
  await db.inventorySlot.deleteMany({ where: { characterId: id } });
  await db.inventorySlot.createMany({
    data: Array.from({ length: 24 }, (_, index) => ({
      characterId: id,
      index,
      itemId: 'stone',
      quantity: 99,
    })),
  });
  await db.characterEquipment.create({
    data: { characterId: id, slot: 'tool', itemId: 'sickle' },
  });
  const action = {
    id: randomUUID(),
    revision: s.revision,
    kind: 'gather',
    node: fiber.id,
  };
  await expect(service.act(id, action, at(fiber))).rejects.toThrow('cheio');
  expect(service.forage.get(fiber.id)).toBeDefined();
  expect(await repo.receipt(id, action.id)).toBeNull();
  expect(
    (await service.sync(id)).skills.find((v) => v.profession === 'farmer')?.xp,
  ).toBe(0);
  await db.inventorySlot.deleteMany({ where: { characterId: id, index: 23 } });
  const result = await service.act(id, action, at(fiber));
  expect(result.inventory.find((v) => v.itemId === 'fiber')?.quantity).toBe(3);
  expect(result.skills.find((v) => v.profession === 'farmer')?.xp).toBe(10);
  expect(service.forage.get(fiber.id)).toBeUndefined();
  const otherIds = new Set(service.forage.nodes().map((node) => node.id));
  expect(service.forage.tick(Date.now() + 5_001)).toBe(true);
  const replacement = service.forage
    .nodes()
    .find((node) => !otherIds.has(node.id));
  expect(replacement?.kind).toBe('fiber');
  expect(
    Math.hypot(replacement!.x - fiber.x, replacement!.y - fiber.y),
  ).toBeGreaterThanOrEqual(128);
});

it('lets only one character collect a shared node concurrently', async () => {
  const a = await fixture(),
    b = await fixture();
  const sa = await service.sync(a),
    sb = await service.sync(b);
  const ea = await service.act(
    a,
    { kind: 'equip', id: randomUUID(), revision: sa.revision, from: 1 },
    position,
  );
  const eb = await service.act(
    b,
    { kind: 'equip', id: randomUUID(), revision: sb.revision, from: 1 },
    position,
  );
  const result = await Promise.allSettled([
    service.act(
      a,
      {
        kind: 'gather',
        id: randomUUID(),
        revision: ea.revision,
        node: stone.id,
      },
      at(stone),
    ),
    service.act(
      b,
      {
        kind: 'gather',
        id: randomUUID(),
        revision: eb.revision,
        node: stone.id,
      },
      at(stone),
    ),
  ]);
  expect(result.filter((v) => v.status === 'fulfilled')).toHaveLength(1);
  const total = await db.inventorySlot.aggregate({
    where: { characterId: { in: [a, b] }, itemId: 'stone' },
    _sum: { quantity: true },
  });
  expect(total._sum.quantity).toBe(3);
});
it('crafts planks at workbench and sword at forge atomically granting blacksmith xp', async () => {
  const id = await fixture();
  let s = await service.sync(id);
  await db.inventorySlot.createMany({
    data: [
      {
        id: randomUUID(),
        characterId: id,
        index: 10,
        itemId: 'wood',
        quantity: 10,
      },
      {
        id: randomUUID(),
        characterId: id,
        index: 11,
        itemId: 'stone',
        quantity: 5,
      },
    ],
  });
  s = await service.sync(id);
  const workbench = CRAFTING_STATIONS.find(
    (station) => station.type === 'workbench',
  )!;
  const forge = CRAFTING_STATIONS.find((station) => station.type === 'forge')!;
  s = await service.act(
    id,
    {
      id: randomUUID(),
      revision: s.revision,
      kind: 'craft',
      recipeId: 'plank',
      stationId: 'workbench-plaza',
    },
    () => ({ x: workbench.x, y: workbench.y, direction: 'down' }),
  );
  expect(s.inventory.find((i) => i.itemId === 'plank')?.quantity).toBe(1);
  expect(s.inventory.find((i) => i.itemId === 'wood')?.quantity).toBe(8);
  expect(s.skills.find((i) => i.profession === 'blacksmith')?.xp).toBe(10);

  s = await service.act(
    id,
    {
      id: randomUUID(),
      revision: s.revision,
      kind: 'craft',
      recipeId: 'sword',
      stationId: 'forge-blacksmith',
    },
    () => ({ x: forge.x, y: forge.y, direction: 'down' }),
  );
  expect(s.inventory.find((i) => i.itemId === 'sword')?.quantity).toBe(1);
  expect(s.inventory.find((i) => i.itemId === 'wood')?.quantity).toBe(5);
  expect(s.inventory.find((i) => i.itemId === 'stone')?.quantity).toBe(3);
  expect(s.skills.find((i) => i.profession === 'blacksmith')?.xp).toBe(35);
});
it('funds the iron equipment cycle and preserves inventory and tree growth across services', async () => {
  const id = await fixture();
  let state = await service.sync(id);
  const furnace = CRAFTING_STATIONS.find(
    (station) => station.type === 'furnace',
  )!;
  const forge = CRAFTING_STATIONS.find((station) => station.type === 'forge')!;
  const craft = (recipeId: string, station: typeof furnace | typeof forge) =>
    service.act(
      id,
      {
        id: randomUUID(),
        revision: state.revision,
        kind: 'craft',
        recipeId,
        stationId: station.id,
      },
      at(station),
    );
  const gather = async (node: (typeof GROVE_RESOURCES)[number]) => {
    state = await service.act(
      id,
      {
        id: randomUUID(),
        revision: state.revision,
        kind: 'gather',
        node: node.id,
      },
      at(node),
    );
  };
  for (const node of GROVE_RESOURCES.slice(4, 7)) await gather(node);
  for (const node of QUARRY_RESOURCES.filter(
    (node) => node.kind === 'ore',
  ).slice(0, 2))
    await gather(node);
  state = await craft('charcoal', furnace);
  state = await craft('charcoal', furnace);
  for (let i = 0; i < 3; i++) state = await craft('iron_ingot', furnace);
  state = await craft('iron_axe', forge);
  state = await craft('iron_sword', forge);
  expect(state.inventory).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ itemId: 'iron_axe', quantity: 1 }),
      expect.objectContaining({ itemId: 'iron_sword', quantity: 1 }),
      expect.objectContaining({ itemId: 'charcoal', quantity: 1 }),
      expect.objectContaining({ itemId: 'wood', quantity: 2 }),
    ]),
  );
  await expect(craft('iron_axe', forge)).rejects.toThrow(
    'Materiais insuficientes.',
  );
  expect(await service.sync(id)).toEqual(state);

  await db.inventorySlot.deleteMany({
    where: { characterId: id, itemId: 'axe' },
  });
  const target = GROVE_RESOURCES[7]!;
  const other = await fixture();
  const otherState = await service.sync(other);
  const restarted = new GameplayService(new GameplayRepository(db));
  const race = await Promise.allSettled([
    gather(target),
    restarted.act(
      other,
      {
        id: randomUUID(),
        revision: otherState.revision,
        kind: 'gather',
        node: target.id,
      },
      at(target),
    ),
  ]);
  expect(race.filter((result) => result.status === 'fulfilled')).toHaveLength(
    1,
  );
  const growth = (await restarted.resources())[target.id]!;
  expect(growth.readyAt - growth.cutAt!).toBe(120_000);
  expect(treeStage(growth, growth.cutAt!)).toBe('seedling');
  expect(treeStage(growth, growth.cutAt! + 60_000)).toBe('young');
  expect(treeStage(growth, growth.readyAt)).toBe('adult');
  await expect(gather(target)).rejects.toThrow('recuperando');

  await db.groveTree.update({
    where: { nodeId: target.id },
    data: {
      cutAt: new Date(Date.now() - 121_000),
      maturesAt: new Date(Date.now() - 1000),
    },
  });
  await gather(target);
  expect(state.inventory.find((slot) => slot.itemId === 'wood')?.quantity).toBe(
    race[0]?.status === 'fulfilled' ? 8 : 5,
  );
});
it('attacks slimes within range, validates cooldown, takes damage, awards warrior xp and slime goo on kill', async () => {
  const id = await fixture();
  let s = await service.sync(id);

  // Fora de alcance
  await expect(
    service.act(
      id,
      {
        id: randomUUID(),
        revision: s.revision,
        kind: 'attack',
        targetId: 'slime-1',
      },
      () => ({ x: 1040, y: 1040, direction: 'down' }),
    ),
  ).rejects.toThrow('alcance');

  // No alcance do slime-1 (1540, 1700)
  const slimePos = () => ({ x: 1540, y: 1700, direction: 'down' });
  const slime = service.monstersManager.get('slime-1')!;
  slime.health = slime.maxHealth;
  slime.state = 'idle';
  const feedback: number[] = [];
  const strike = {
    id: randomUUID(),
    revision: s.revision,
    kind: 'attack',
    targetId: 'slime-1',
  };
  await expect(
    service.act(
      id,
      { ...strike, revision: s.revision + 1 },
      slimePos,
      (event) => feedback.push(event.amount),
    ),
  ).rejects.toThrow('desatualizado');
  expect(slime.health).toBe(60);

  // 1º ataque desarmado (dano: 20 -> vida vai para 40)
  s = await service.act(id, strike, slimePos, (event) =>
    feedback.push(event.amount),
  );
  expect(slime.health).toBe(40);
  await service.act(id, strike, slimePos, (event) =>
    feedback.push(event.amount),
  );
  expect(slime.health).toBe(40);
  expect(feedback).toEqual([20]);

  // Rejeitado de imediato pelo cooldown de 400ms
  await expect(
    service.act(
      id,
      {
        id: randomUUID(),
        revision: s.revision,
        kind: 'attack',
        targetId: 'slime-1',
      },
      slimePos,
    ),
  ).rejects.toThrow('Aguarde o golpe anterior');

  // Aguardar fim do cooldown
  await new Promise((resolve) => setTimeout(resolve, 450));

  // Conceder espada para testar bônus de dano (dano: 30)
  await db.inventorySlot.create({
    data: {
      id: randomUUID(),
      characterId: id,
      index: 15,
      itemId: 'sword',
      quantity: 1,
    },
  });
  s = await service.sync(id);

  // 2º ataque com espada (dano 30 -> vida vai de 40 para 10)
  s = await service.act(
    id,
    {
      id: randomUUID(),
      revision: s.revision,
      kind: 'attack',
      targetId: 'slime-1',
    },
    slimePos,
  );
  expect(slime.health).toBe(10);

  await new Promise((resolve) => setTimeout(resolve, 450));

  // 3º ataque (golpe fatal -> derrota o slime)
  s = await service.act(
    id,
    {
      id: randomUUID(),
      revision: s.revision,
      kind: 'attack',
      targetId: 'slime-1',
    },
    slimePos,
  );
  expect(slime.health).toBe(0);
  expect(slime.state).toBe('dead');
  expect(s.inventory.find((i) => i.itemId === 'slime_goo')?.quantity).toBe(2);
  expect(s.skills.find((i) => i.profession === 'warrior')?.xp).toBe(30);

  // Atacar monstro derrotado é rejeitado
  await new Promise((resolve) => setTimeout(resolve, 450));
  await expect(
    service.act(
      id,
      {
        id: randomUUID(),
        revision: s.revision,
        kind: 'attack',
        targetId: 'slime-1',
      },
      slimePos,
    ),
  ).rejects.toThrow('derrotado');
});
