import { ITEMS, PROFESSION_NAMES, type GameplaySnapshot, type ItemId } from '@aetheria/shared';

export function gameplayGains(previous: GameplaySnapshot, next: GameplaySnapshot) {
  const gains: string[] = [];
  const previousXp = new Map(previous.skills.map(({ profession, xp }) => [profession, xp]));
  for (const { profession, xp } of next.skills) {
    const gained = xp - (previousXp.get(profession) ?? 0);
    const label = profession === 'warrior' ? 'Combate' : (PROFESSION_NAMES[profession] ?? profession);
    if (gained > 0) gains.push(`+${gained} XP de ${label}`);
  }

  const gold = next.gold - previous.gold;
  if (gold > 0) gains.push(`+${gold} ouro`);

  const quantityChanges = new Map<ItemId, number>();
  function countItems(snapshot: GameplaySnapshot, sign: number) {
    for (const { itemId, quantity } of snapshot.inventory) {
      quantityChanges.set(itemId, (quantityChanges.get(itemId) ?? 0) + quantity * sign);
    }
    for (const { itemId } of snapshot.equipment) {
      quantityChanges.set(itemId, (quantityChanges.get(itemId) ?? 0) + sign);
    }
    for (const { itemId, quantity } of snapshot.pendingLoot ?? []) {
      quantityChanges.set(itemId, (quantityChanges.get(itemId) ?? 0) + quantity * sign);
    }
  }
  countItems(previous, -1);
  countItems(next, 1);
  for (const [itemId, quantity] of quantityChanges) {
    if (quantity <= 0) continue;
    const before = previous.pendingLoot?.find((item) => item.itemId === itemId)?.quantity ?? 0;
    const after = next.pendingLoot?.find((item) => item.itemId === itemId)?.quantity ?? 0;
    const reserved = Math.min(quantity, after - before);
    const destination = reserved > 0 ? ` (${reserved} em reserva)` : '';
    gains.push(`+${quantity} ${ITEMS[itemId].name}${destination}`);
  }
  return gains.join(' · ');
}
