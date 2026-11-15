import {
  CharacterQuestStateSchema,
  QUESTS,
  questsForClass,
  equippedWeapon,
  type CharacterClass,
  advanceQuestObjective,
  createInitialQuestState,
  isQuestObjectivesMet,
  addItem,
  IRON_BLADE_QUEST_ID,
  ironBladeStartingProgress,
  type CharacterQuestState,
  type ItemId,
  type QuestObjectiveType,
  type QuestObjectiveContext,
} from '@aetheria/shared';
import type { Database } from '../database/client.js';
import type { Prisma } from '../generated/prisma/client.js';
import { persistInventory } from './inventory-persistence.js';

type QuestRow = {
  questId: string;
  status: string;
  progress: unknown;
  completedAt: Date | null;
};

function stateOf(row: QuestRow): CharacterQuestState {
  return CharacterQuestStateSchema.parse({
    ...row,
    completedAt: row.completedAt?.getTime(),
  });
}

// Called inside the same transaction as the inventory/XP change. The caller
// holds the character row lock, so parallel actions cannot lose progress.
export async function advanceQuests(
  tx: Prisma.TransactionClient,
  characterId: string,
  type: QuestObjectiveType,
  targetId: string,
  amount: number,
  context?: QuestObjectiveContext,
) {
  const rows = await tx.characterQuest.findMany({
    where: { characterId, status: 'in_progress' },
  });
  if (!rows.length) return;
  const character = await tx.character.findUniqueOrThrow({
    where: { id: characterId },
    include: { equipment: true },
  });
  const definitions = questsForClass(character.class);
  const equipped = equippedWeapon(
    character.equipment.map((item) => ({
      ...item,
      itemId: item.itemId as ItemId,
    })),
  );
  const confirmedContext = {
    ...context,
    weapon: context?.weapon === equipped ? equipped : undefined,
  };
  for (const row of rows) {
    const definition = definitions[row.questId];
    if (!definition) continue;
    const { updatedState, changed } = advanceQuestObjective(
      stateOf(row),
      definition,
      type,
      targetId,
      amount,
      confirmedContext,
    );
    if (changed)
      await tx.characterQuest.update({
        where: { characterId_questId: { characterId, questId: row.questId } },
        data: { status: updatedState.status, progress: updatedState.progress },
      });
  }
}

export class QuestRepository {
  constructor(private db: Database) {}

  async list(characterId: string) {
    const rows = await this.db.characterQuest.findMany({
      where: { characterId },
      orderBy: { questId: 'asc' },
    });
    return rows.map(stateOf);
  }

  async accept(characterId: string, questId: string) {
    const definition = QUESTS[questId];
    if (!definition) throw new Error('Missão desconhecida.');
    const initial = createInitialQuestState(questId);
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Character" WHERE "id"=${characterId}::uuid FOR UPDATE`;
      const where = { characterId_questId: { characterId, questId } };
      if (await tx.characterQuest.findUnique({ where })) return;
      if (definition.requires) {
        const prerequisite = await tx.characterQuest.findUnique({
          where: {
            characterId_questId: { characterId, questId: definition.requires },
          },
          select: { status: true },
        });
        if (prerequisite?.status !== 'completed') {
          const reqTitle =
            QUESTS[definition.requires]?.title ??
            'Primeiros Passos em Brumavale';
          throw new Error(`Conclua ${reqTitle} para aceitar esta missão.`);
        }
      }
      if (questId === IRON_BLADE_QUEST_ID) {
        const character = await tx.character.findUniqueOrThrow({
          where: { id: characterId },
          include: { inventory: true, equipment: true },
        });
        initial.progress = ironBladeStartingProgress({
          class: character.class as CharacterClass,
          inventory: character.inventory.map((slot) => ({
            ...slot,
            itemId: slot.itemId as ItemId,
          })),
          equipment: character.equipment.map((slot) => ({
            ...slot,
            itemId: slot.itemId as ItemId,
          })),
        });
      }
      await tx.characterQuest.create({
        data: {
          characterId,
          questId,
          status: initial.status,
          progress: initial.progress,
        },
      });
      const itemId = definition.startingItem;
      if (!itemId) return;
      const inventory = await tx.inventorySlot.findMany({
        where: { characterId },
      });
      if (
        inventory.some((slot) => slot.itemId === itemId) ||
        (await tx.characterEquipment.findFirst({
          where: { characterId, itemId },
        }))
      )
        return;
      const slots = inventory.map((slot) => ({
        index: slot.index,
        itemId: slot.itemId as ItemId,
        quantity: slot.quantity,
      }));
      const added = addItem(slots, itemId, 1).find(
        (slot) => slot.itemId === itemId,
      )!;
      await tx.inventorySlot.create({ data: { ...added, characterId } });
      await tx.character.update({
        where: { id: characterId },
        data: { revision: { increment: 1 } },
      });
    });
  }

  async turnIn(characterId: string, questId: string) {
    const definition = QUESTS[questId];
    if (!definition) throw new Error('Missão desconhecida.');
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Character" WHERE "id"=${characterId}::uuid FOR UPDATE`;
      const where = { characterId_questId: { characterId, questId } };
      const row = await tx.characterQuest.findUnique({ where });
      if (!row) throw new Error('Você ainda não aceitou esta missão.');
      // A retry after a lost response returns the same result without granting again.
      if (row.status === 'completed') return;
      if (
        row.status !== 'ready_to_turn_in' ||
        !isQuestObjectivesMet(definition, stateOf(row).progress)
      )
        throw new Error('Você ainda não cumpriu todos os objetivos da missão.');

      if (definition.rewards.items.length) {
        const inventory = await tx.inventorySlot.findMany({
          where: { characterId },
        });
        const previous = inventory.map((s) => ({
          index: s.index,
          itemId: s.itemId as ItemId,
          quantity: s.quantity,
        }));
        let slots = previous;
        for (const item of definition.rewards.items)
          slots = addItem(slots, item.itemId, item.quantity);
        await persistInventory(tx, characterId, previous, slots);
      }
      const xp = definition.rewards.xp;
      await tx.characterSkill.upsert({
        where: {
          characterId_profession: { characterId, profession: xp.profession },
        },
        create: { characterId, profession: xp.profession, xp: xp.amount },
        update: { xp: { increment: xp.amount } },
      });
      await tx.characterQuest.update({
        where,
        data: { status: 'completed', completedAt: new Date() },
      });
      await tx.character.update({
        where: { id: characterId },
        data: { revision: { increment: 1 } },
      });
    });
  }
}
