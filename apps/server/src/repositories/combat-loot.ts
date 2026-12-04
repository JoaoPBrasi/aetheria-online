import { randomInt } from 'node:crypto';
import {
  addItem,
  getEquipmentSlot,
  INVENTORY_SIZE,
  ITEMS,
  type ItemId,
  type PartyLootMode,
  type PartyLootRollResult,
  type Slot,
} from '@aetheria/shared';
import type { Prisma } from '../generated/prisma/client.js';

type LootStack = { itemId: ItemId; quantity: number };

export type LootRecipient = {
  inventory: Slot[];
  equipment: readonly { itemId: ItemId }[];
  pendingLoot: LootStack[];
};

export type PartyLootOutcome = {
  turnOrder?: readonly string[];
  rolls: PartyLootRollResult[];
};

export type PartyLootPlan = {
  mode: PartyLootMode;
  order: readonly string[];
  turnOrder?: readonly string[];
  onCommitted: (outcome: PartyLootOutcome) => void;
};

function placeInBag(recipient: LootRecipient, { itemId, quantity }: LootStack) {
  const limit = ITEMS[itemId].stack;
  const space = recipient.inventory.reduce(
    (total, slot) =>
      total + (slot.itemId === itemId ? limit - slot.quantity : 0),
    (INVENTORY_SIZE - recipient.inventory.length) * limit,
  );
  const placed = Math.min(quantity, space);
  if (placed > 0)
    recipient.inventory = addItem(recipient.inventory, itemId, placed);
  return quantity - placed;
}

function giveLoot(recipient: LootRecipient, stack: LootStack) {
  const quantity = placeInBag(recipient, stack);
  if (quantity === 0) return;
  const existing = recipient.pendingLoot.find(
    ({ itemId }) => itemId === stack.itemId,
  );
  if (existing) existing.quantity += quantity;
  else recipient.pendingLoot.push({ itemId: stack.itemId, quantity });
}

export function deliverPendingLoot(recipient: LootRecipient) {
  const previous = recipient.inventory;
  recipient.pendingLoot = recipient.pendingLoot.flatMap((stack) => {
    const quantity = placeInBag(recipient, stack);
    return quantity > 0 ? [{ itemId: stack.itemId, quantity }] : [];
  });
  return previous !== recipient.inventory;
}

export async function persistPendingLoot(
  tx: Prisma.TransactionClient,
  characterId: string,
  previous: readonly LootStack[],
  next: readonly LootStack[],
) {
  const remaining = new Set(next.map(({ itemId }) => itemId));
  const removed = previous
    .filter(({ itemId }) => !remaining.has(itemId))
    .map(({ itemId }) => itemId);
  if (removed.length)
    await tx.pendingLoot.deleteMany({
      where: { characterId, itemId: { in: removed } },
    });

  const previousQuantities = new Map(
    previous.map(({ itemId, quantity }) => [itemId, quantity]),
  );
  for (const { itemId, quantity } of next) {
    if (previousQuantities.get(itemId) === quantity) continue;
    await tx.pendingLoot.upsert({
      where: { characterId_itemId: { characterId, itemId } },
      create: { characterId, itemId, quantity },
      update: { quantity },
    });
  }
}

function owns(recipient: LootRecipient, itemId: ItemId) {
  return [recipient.inventory, recipient.equipment, recipient.pendingLoot].some(
    (contents) => contents.some((item) => item.itemId === itemId),
  );
}

export function awardCombatLoot(
  recipients: ReadonlyMap<string, LootRecipient>,
  finisher: string,
  commonDrop: LootStack,
  rareDrop: LootStack | undefined,
  plan: PartyLootPlan | undefined,
): PartyLootOutcome {
  const outcome: PartyLootOutcome = { turnOrder: plan?.turnOrder, rolls: [] };
  if (!plan || recipients.size < 2) {
    const player = recipients.get(finisher)!;
    giveLoot(player, commonDrop);
    if (rareDrop) giveLoot(player, rareDrop);
    return outcome;
  }

  const order = [...new Set([...plan.order, ...[...recipients.keys()].sort()])];
  const successor = plan.turnOrder?.find((id) => order.includes(id));
  const start = successor ? order.indexOf(successor) : 0;
  const cycle = [...order.slice(start), ...order.slice(0, start)];
  const eligible = cycle.filter((id) => recipients.has(id));
  const rollDrop = ({ itemId, quantity }: LootStack) => {
    const unowned =
      plan.mode === 'unowned_first'
        ? eligible.filter((id) => !owns(recipients.get(id)!, itemId))
        : [];
    const candidates = unowned.length ? unowned : eligible;
    const rolls = candidates.map((characterId) => ({
      characterId,
      value: randomInt(1, 101),
    }));
    const highest = Math.max(...rolls.map(({ value }) => value));
    const tied = rolls.filter(({ value }) => value === highest);
    const winnerId = tied[randomInt(tied.length)]!.characterId;
    giveLoot(recipients.get(winnerId)!, { itemId, quantity });
    outcome.rolls.push({ itemId, quantity, mode: plan.mode, winnerId, rolls });
  };

  if (getEquipmentSlot(commonDrop.itemId)) {
    rollDrop(commonDrop);
  } else {
    // Quantas unidades cada integrante recebe ao percorrer o rodízio.
    const perMember = Math.floor(commonDrop.quantity / eligible.length);
    const extra = commonDrop.quantity % eligible.length;
    for (const [index, id] of eligible.entries()) {
      const quantity = perMember + Number(index < extra);
      if (quantity)
        giveLoot(recipients.get(id)!, { itemId: commonDrop.itemId, quantity });
    }
    if (commonDrop.quantity) {
      const lastRecipient =
        eligible[(commonDrop.quantity - 1) % eligible.length]!;
      const next = cycle.indexOf(lastRecipient) + 1;
      outcome.turnOrder = [...cycle.slice(next), ...cycle.slice(0, next)];
    }
  }
  if (rareDrop) rollDrop(rareDrop);
  return outcome;
}
