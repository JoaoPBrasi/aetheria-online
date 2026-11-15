import { afterAll, expect, it } from 'vitest';
import { CLASS_QUEST_WEAPONS, IRON_BLADE_QUEST_ID } from '@aetheria/shared';
import { createDatabase } from '../src/database/client.js';
import { IdentityRepository } from '../src/repositories/identity-repository.js';
import { advanceQuests } from '../src/repositories/quest-repository.js';
if (!process.env.DATABASE_URL?.includes('/aetheria_test_'))
  throw new Error('Execute test:integration com banco isolado.');
const db = createDatabase(process.env.DATABASE_URL),
  identities = new IdentityRepository(db);
const accounts: string[] = [];
afterAll(async () => {
  await db.account.deleteMany({ where: { id: { in: accounts } } });
  await db.$disconnect();
});
for (const characterClass of ['warrior', 'rogue', 'mage'] as const) {
  it(`valida arma equipada da classe ${characterClass} no PostgreSQL`, async () => {
    const session = await identities.session();
    accounts.push((await identities.authenticate(session.token)).id);
    const character = await identities.createCharacter(session.token, {
      name: 'Arma Teste',
      appearance: 'sage',
      class: characterClass,
    });
    const weapon = CLASS_QUEST_WEAPONS[characterClass].itemId;
    const where = {
      characterId_questId: {
        characterId: character.id,
        questId: IRON_BLADE_QUEST_ID,
      },
    };
    await db.characterQuest.create({
      data: {
        characterId: character.id,
        questId: IRON_BLADE_QUEST_ID,
        status: 'in_progress',
        progress: {
          gather_iron: 4,
          smelt_iron: 2,
          forge_blade: 1,
          defeat_scout: 0,
        },
      },
    });
    await db.characterEquipment.deleteMany({
      where: { characterId: character.id, slot: 'tool' },
    });
    await db.inventorySlot.create({
      data: {
        characterId: character.id,
        index: 0,
        itemId: weapon,
        quantity: 1,
      },
    });
    const defeat = () =>
      db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Character" WHERE "id"=${character.id}::uuid FOR UPDATE`;
        await advanceQuests(tx, character.id, 'defeat', 'orc', 1, {
          monsterId: 'orc-1',
          weapon,
        });
      });
    await defeat();
    expect((await db.characterQuest.findUniqueOrThrow({ where })).status).toBe(
      'in_progress',
    );
    await db.characterEquipment.create({
      data: {
        characterId: character.id,
        slot: 'tool',
        itemId: characterClass === 'warrior' ? 'oak_staff' : 'iron_sword',
      },
    });
    await defeat();
    expect((await db.characterQuest.findUniqueOrThrow({ where })).status).toBe(
      'in_progress',
    );
    await db.characterEquipment.update({
      where: { characterId_slot: { characterId: character.id, slot: 'tool' } },
      data: { itemId: weapon },
    });
    await defeat();
    expect((await db.characterQuest.findUniqueOrThrow({ where })).status).toBe(
      'ready_to_turn_in',
    );
    await defeat();
    expect(
      (await db.characterQuest.findUniqueOrThrow({ where })).progress,
    ).toMatchObject({ defeat_scout: 1 });
  });
}
