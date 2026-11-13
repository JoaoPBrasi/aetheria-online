import type { Slot } from '@aetheria/shared';
import type { Prisma } from '../generated/prisma/client.js';

/** O chamador mantém o lock do personagem durante a gravação. */
export async function persistInventory(
  tx: Prisma.TransactionClient,
  characterId: string,
  previous: readonly Slot[],
  next: readonly Slot[],
) {
  const byIndex = new Map(previous.map((slot) => [slot.index, slot]));
  const nextIndexes = new Set(next.map((slot) => slot.index));
  const removed = previous
    .filter((slot) => !nextIndexes.has(slot.index))
    .map((slot) => slot.index);
  const inserted: Slot[] = [];
  for (const slot of next) {
    const old = byIndex.get(slot.index);
    if (old?.itemId === slot.itemId && old.quantity === slot.quantity) continue;
    if (old) removed.push(slot.index);
    inserted.push(slot);
  }
  if (removed.length)
    await tx.inventorySlot.deleteMany({
      where: { characterId, index: { in: removed } },
    });
  if (inserted.length)
    await tx.inventorySlot.createMany({
      data: inserted.map((slot) => ({ ...slot, characterId })),
    });
}
