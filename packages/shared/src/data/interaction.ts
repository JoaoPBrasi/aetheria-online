import {
  ITEMS,
  RESOURCES,
  treeStage,
  CRAFTING_STATIONS,
  craftingStationRange,
  MONSTERS,
  basicAttackRange,
  addItem,
  type GameplaySnapshot,
  type ItemId,
  type CraftingStationType,
  type MonsterSnapshot,
  type ResourceStates,
  type ForageNode,
} from './gameplay.js';
import {
  CROPS,
  FARM_RANGE,
  MAX_OWNED_PLOTS,
  HARVEST_YIELD,
  plotPosition,
  cropStatus,
  cropStatusLabel,
  type FarmSnapshot,
  type CropId,
} from './farming.js';
import { NPCS, type NPCDefinition } from './npcs.js';
import { SIGNPOSTS, type Signpost } from './world.js';
import {
  TREASURE_CHESTS,
  CHEST_INTERACTION_RANGE,
  type TreasureChest,
} from './chests.js';
const monsterNames = new Map(MONSTERS.map(({ id, name }) => [id, name]));
export function hasTool(
  s: Pick<GameplaySnapshot, 'inventory' | 'equipment'>,
  tool: ItemId,
) {
  const matches = (itemId: ItemId) =>
    itemId === tool || (tool === 'axe' && itemId === 'iron_axe');
  return (
    s.inventory.some((i) => matches(i.itemId) && i.quantity > 0) ||
    s.equipment.some((i) => matches(i.itemId))
  );
}

export function seedCount(s: GameplaySnapshot, crop: CropId) {
  return s.inventory.reduce(
    (sum, slot) => sum + (slot.itemId === CROPS[crop].seed ? slot.quantity : 0),
    0,
  );
}

export function nearbyFarmTarget(
  plots: FarmSnapshot[],
  id: string | undefined,
  position: { x: number; y: number },
) {
  const plot = plots.find((p) => p.id === id);
  if (!plot) return;
  const { x, y } = plotPosition(plot);
  if (Math.hypot(x - position.x, y - position.y) <= FARM_RANGE) return plot.id;
}

export function farmInteraction(
  s: GameplaySnapshot,
  p: FarmSnapshot,
  plots: FarmSnapshot[],
  position: { x: number; y: number } | undefined,
  now: number,
  crop?: CropId,
) {
  const point = plotPosition(p);
  const distance = position
    ? Math.hypot(point.x - position.x, point.y - position.y)
    : Infinity;
  const state = cropStatus(p, now);
  const operation = {
    empty: 'prepare',
    prepared: 'plant',
    thirsty: 'water',
    ready: 'harvest',
    growing: undefined,
  }[state];
  const name = p.cropId ? CROPS[p.cropId].name.toLocaleLowerCase('pt-BR') : '';
  const label = {
    empty: 'Preparar terra',
    prepared: crop
      ? `Plantar ${CROPS[crop].name.toLocaleLowerCase('pt-BR')}`
      : 'Escolher semente',
    thirsty: `Regar ${name}`,
    ready: `Colher ${name}`,
    growing: cropStatusLabel(p, now),
  }[state];
  let reason: string | undefined;
  if (distance > FARM_RANGE) reason = 'Aproxime-se da parcela';
  else if (p.ownerId && p.ownerId !== s.characterId)
    reason = 'Parcela de outro jogador';
  else if (state === 'empty' && !hasTool(s, 'hoe'))
    reason = 'Enxada necessária na mochila';
  else if (
    state === 'empty' &&
    !p.ownerId &&
    plots.filter((plot) => plot.ownerId === s.characterId).length >=
      MAX_OWNED_PLOTS
  )
    reason = 'Limite de quatro parcelas';
  else if (state === 'prepared' && crop && seedCount(s, crop) === 0)
    reason = `Sem sementes de ${CROPS[crop].name.toLocaleLowerCase('pt-BR')}`;
  else if (state === 'thirsty' && !hasTool(s, 'watering_can'))
    reason = 'Regador necessário na mochila';
  else if (state === 'ready' && p.cropId) {
    const plant = CROPS[p.cropId];
    try {
      addItem(
        addItem(s.inventory, plant.item, HARVEST_YIELD.produce),
        plant.seed,
        HARVEST_YIELD.seeds,
      );
    } catch {
      reason = 'Mochila cheia para a colheita';
    }
  }
  return {
    label,
    reason,
    enabled: !!operation && !reason,
    distance,
    payload: {
      kind: 'farm',
      plot: p.id,
      operation,
      ...(operation === 'plant' && crop ? { crop } : {}),
    },
  };
}
export function interaction(
  s: GameplaySnapshot,
  position: { x: number; y: number },
  plots: FarmSnapshot[],
  resources: ResourceStates,
  now: number,
  crop?: CropId,
  target?: string,
  monsters: MonsterSnapshot[] = [],
  forage: ForageNode[] = [],
) {
  const nearNpc = NPCS.some(
    (npc) => Math.hypot(npc.x - position.x, npc.y - position.y) <= 72,
  );
  type Candidate = {
    id: string;
    x: number;
    y: number;
    name: string;
    node?: (typeof RESOURCES)[number] | ForageNode;
    plot?: FarmSnapshot;
    station?: { id: string; name: string; type: CraftingStationType };
    monster?: MonsterSnapshot;
    npc?: NPCDefinition;
    signpost?: Signpost;
    chest?: TreasureChest;
    distance: number;
  };
  // Mantém a prioridade original em empate e só materializa o candidato mais próximo.
  const nearest: { value?: Candidate; squared: number } = { squared: Infinity };
  function consider(
    id: string,
    x: number,
    y: number,
    describe: () => Pick<
      Candidate,
      'name' | 'node' | 'plot' | 'station' | 'monster' | 'npc' | 'signpost' | 'chest'
    >,
  ) {
    if (target && id !== target) return;
    const squared = (x - position.x) ** 2 + (y - position.y) ** 2;
    if (squared >= nearest.squared) return;
    nearest.squared = squared;
    nearest.value = {
      id,
      x,
      y,
      ...describe(),
      distance: Math.hypot(x - position.x, y - position.y),
    };
  }
  for (const node of RESOURCES)
    consider(node.id, node.x, node.y, () => ({ name: node.name, node }));
  for (const node of forage)
    consider(node.id, node.x, node.y, () => ({ name: node.name, node }));
  for (const plot of plots) {
    const { x, y } = plotPosition(plot);
    consider(plot.id, x, y, () => ({
      name: 'Parcela ' + plot.id.split('-').at(-1),
      plot,
    }));
  }
  for (const station of CRAFTING_STATIONS) {
    if (
      !target &&
      station.type === 'campfire' &&
      (nearNpc ||
        Math.hypot(station.x - position.x, station.y - position.y) >
          craftingStationRange(station.type))
    )
      continue;
    consider(station.id, station.x, station.y, () => ({
      name: station.name,
      station,
    }));
  }
  for (const monster of monsters) {
    if (monster.state === 'dead') continue;
    consider(monster.id, monster.x, monster.y, () => ({
      name: monsterNames.get(monster.id) ?? 'Monstro',
      monster,
    }));
  }
  for (const npc of NPCS)
    consider(npc.id, npc.x, npc.y, () => ({ name: npc.name, npc }));
  for (const signpost of SIGNPOSTS)
    consider(signpost.id, signpost.x, signpost.y, () => ({
      name: signpost.name,
      signpost,
    }));
  for (const chest of TREASURE_CHESTS)
    consider(chest.id, chest.x, chest.y, () => ({
      name: chest.name,
      chest,
    }));
  const chosen = nearest.value;
  if (!chosen) return undefined;
  const attackRange = basicAttackRange(s.class);
  const maxRange = chosen.station
    ? craftingStationRange(chosen.station.type)
    : chosen.plot
      ? FARM_RANGE
      : chosen.chest
        ? CHEST_INTERACTION_RANGE
        : chosen.monster ? Math.max(72, attackRange) : 72;
  if (chosen.distance > maxRange && !(target && chosen.plot)) return undefined;
  let label = '',
    tool: ItemId | undefined,
    enabled = true,
    payload: Record<string, unknown> = {};
  if (chosen.node) {
    const r = chosen.node;
    tool = r.tool;
    label = r.kind === 'tree' ? 'Cortar ' + r.name : 'Coletar ' + r.name;
    payload = { kind: 'gather', node: r.id };
    const state = resources[r.id];
    if (state && state.readyAt > now) {
      enabled = false;
      if (r.kind === 'tree') {
        const stage =
          treeStage(state, now) === 'seedling' ? 'Muda' : 'Árvore jovem';
        label = `${stage} · ${Math.ceil((state.readyAt - now) / 1000)} s até amadurecer`;
      } else label = 'Recurso se recuperando';
    }
  } else if (chosen.plot) {
    const farm = farmInteraction(s, chosen.plot, plots, position, now, crop);
    label = farm.reason ?? farm.label;
    enabled = farm.enabled;
    payload = farm.payload;
  } else if (chosen.station) {
    label = 'Usar ' + chosen.station.name;
    payload = {
      kind: 'open_crafting',
      stationId: chosen.station.id,
      stationType: chosen.station.type,
    };
  } else if (chosen.monster) {
    label = `Atacar ${chosen.name} (${chosen.monster.health}/${chosen.monster.maxHealth} HP)`;
    if (chosen.distance > attackRange) {
      enabled = false;
      label = 'Aproxime-se para atacar';
    }
    payload = {
      kind: 'attack',
      targetId: chosen.monster.id,
    };
  } else if (chosen.npc) {
    label = 'Conversar com ' + chosen.npc.name;
    payload = {
      kind: 'open_dialogue',
      npcId: chosen.npc.id,
    };
  } else if (chosen.signpost) {
    label = 'Ler ' + chosen.signpost.name;
    payload = {
      kind: 'read_signpost',
      signpostId: chosen.signpost.id,
    };
  } else if (chosen.chest) {
    label = 'Abrir ' + chosen.chest.name;
    payload = {
      kind: 'open_chest',
      chestId: chosen.chest.id,
    };
  }
  if (enabled && tool && !hasTool(s, tool)) {
    enabled = false;
    label =
      (tool === 'axe' ? 'Machado' : ITEMS[tool].name) +
      ' necessário para esta ação';
  }
  return { ...chosen, label, enabled, payload, tool };
}
