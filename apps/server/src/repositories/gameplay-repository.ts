import type { Database } from '../database/client.js';
import { QuestRepository, advanceQuests } from './quest-repository.js';
import { persistInventory } from './inventory-persistence.js';
import {
  awardCombatLoot,
  deliverPendingLoot,
  persistPendingLoot,
  type LootRecipient,
  type PartyLootOutcome,
  type PartyLootPlan,
} from './combat-loot.js';
import {
  addItem,
  attributeBonuses,
  availableAttributePoints,
  MAX_ATTRIBUTE_RANK,
  readAttributeRanks,
  readTalentRanks,
  talentBlock,
  readWarriorBuild,
  warriorBuildAllowed,
  WARRIOR_BUILD_ERROR,
  transferItem,
  CROPS,
  FARM_RANGE,
  MAX_OWNED_PLOTS,
  HARVEST_YIELD,
  plotPosition,
  hasTool,
  isFood,
  CRAFTING_RECIPES,
  CRAFTING_STATIONS,
  CRAFTING_SERVER_MAX_RANGE,
  craftingStationRange,
  craftItem,
  DEFAULT_TREE_GROWTH_MS,
  MARKET_BUY_PRICES,
  MARKET_SELL_PRICES,
  TREASURE_CHESTS,
  CHEST_INTERACTION_RANGE,
  getEquipmentSlot,
  type CropId,
  type FarmSnapshot,
  type GameAction,
  type FoodId,
  type GameplaySnapshot,
  type ItemId,
  type Slot,
  type MonsterKind,
  type ResourceStates,
  type ResourceDefinition,
  readRogueState,
  rogueEnergy,
  type RogueState,
  type CharacterClass,
} from '@aetheria/shared';
type Position = { x: number; y: number; direction: string };
const RARE_MONSTER_LOOT = {
  slime: 'forest_amulet',
  orc: 'iron_helmet',
  skeleton: 'iron_greaves',
} satisfies Record<MonsterKind, ItemId>;

function tryBonusItem(slots: Slot[], item: ItemId, chance: number) {
  if (chance <= 0 || Math.random() >= chance) return slots;
  try {
    return addItem(slots, item, 1);
  } catch (error) {
    if (error instanceof Error && error.message === 'Inventário cheio.')
      return slots;
    throw error;
  }
}

export class GameplayRepository {
  constructor(
    private db: Database,
    private treeGrowthMs = DEFAULT_TREE_GROWTH_MS,
  ) {}
  quests() {
    return new QuestRepository(this.db);
  }
  async execute(
    characterId: string,
    action?: GameAction,
    reward?: {
      item: ItemId;
      profession: string;
      quantity?: number;
      xp?: number;
      gold?: number;
      authoritativeStrike?: true;
      monster?: MonsterKind;
      weapon?: ItemId;
      allies?: readonly string[];
      loot?: PartyLootPlan;
    },
    position?: Position,
    gatherNode?: ResourceDefinition,
    prepareConsumption?: (food: FoodId) => () => void,
    rogueCommit?: RogueState,
  ): Promise<GameplaySnapshot> {
    let commitConsumption: (() => void) | undefined;
    let committedLoot: PartyLootOutcome | undefined;
    const result = await this.db.$transaction(async (tx) => {
      const allies = [...new Set(reward?.allies)].filter(id => id !== characterId);
      // Dois abates simultâneos do mesmo grupo adquirem os bloqueios na mesma ordem.
      for (const id of [characterId, ...allies].sort())
        await tx.$queryRaw`SELECT "id" FROM "Character" WHERE "id"=${id}::uuid FOR UPDATE`;
      const c = await tx.character.findUniqueOrThrow({
        where: { id: characterId },
        include: {
          inventory: { orderBy: { index: 'asc' } },
          pendingLoot: { orderBy: { itemId: 'asc' } },
          equipment: true,
          skills: { orderBy: { profession: 'asc' } },
        },
      });
      const initial = {
        class: c.class as CharacterClass,
        energy: c.energy,
        rogueState:
          c.class === 'rogue'
            ? readRogueState(c.rogueState, c.energy)
            : undefined,
        characterId,
        revision: c.revision,
        talents: c.class === 'warrior' ? {} : readTalentRanks(c.talents),
        warriorBuild: c.class === 'warrior'
          ? readWarriorBuild(c.warriorBuild, c.skills.find((skill) => skill.profession === 'warrior')?.xp ?? 0)
          : undefined,
        attributes: readAttributeRanks(c.attributes),
        gold: c.gold,
        inventory: c.inventory.map((s) => ({
          index: s.index,
          itemId: s.itemId as ItemId,
          quantity: s.quantity,
        })),
        pendingLoot: c.pendingLoot.map(({ itemId, quantity }) => ({ itemId: itemId as ItemId, quantity })),
        equipment: c.equipment.map((s) => ({
          slot: s.slot,
          itemId: s.itemId as ItemId,
        })),
        skills: c.skills.map((s) => ({ profession: s.profession, xp: s.xp })),
      } satisfies GameplaySnapshot;
      if (
        action &&
        (await tx.gameActionReceipt.findUnique({
          where: { characterId_actionId: { characterId, actionId: action.id } },
        }))
      )
        return initial;
      // A recompensa de outro membro pode avançar a revisão durante um golpe do servidor.
      const serverAttack = action?.kind === 'attack' && reward?.authoritativeStrike;
      if (action && action.revision !== c.revision && !serverAttack)
        throw new Error('Estado desatualizado. Tente novamente.');
      let slots = initial.inventory.map((slot) => ({ ...slot }));
      let pendingLoot = initial.pendingLoot.map((item) => ({ ...item }));
      const { talents, attributes } = initial;
      const skills = new Map(
        initial.skills.map((skill) => [skill.profession, skill.xp]),
      );
      const build = action?.kind === 'warrior_build' ? action.build : undefined;
      if (build && (c.class !== 'warrior' || !warriorBuildAllowed(build, skills.get('warrior') ?? 0)))
        throw new Error(WARRIOR_BUILD_ERROR);
      let equipment = initial.equipment;
      let currentGold = c.gold;
      let changed = false;
      let kitGranted = c.farmingKitGranted;
      if (c.class === 'rogue' && !initial.rogueState?.kitGranted) {
        const state = initial.rogueState!;
        if (
          !equipment.some((piece) =>
            [
              'daggers',
              'iron_daggers',
              'wood_daggers',
              'bone_daggers',
            ].includes(piece.itemId),
          ) &&
          !slots.some((slot) =>
            [
              'daggers',
              'iron_daggers',
              'wood_daggers',
              'bone_daggers',
            ].includes(slot.itemId),
          )
        ) {
          const previous = equipment.find((piece) => piece.slot === 'tool');
          if (previous) slots = addItem(slots, previous.itemId, 1);
          equipment = [
            ...equipment.filter((piece) => piece.slot !== 'tool'),
            { slot: 'tool', itemId: 'daggers' as const },
          ];
        }
        rogueCommit = { ...state, kitGranted: true };
        changed = true;
      }
      if (!c.starterGranted) {
        for (const tool of ['axe', 'pickaxe', 'sickle'] as const)
          slots = addItem(slots, tool, 1);
        changed = true;
      }
      if (!kitGranted) {
        try {
          let kit = addItem(slots, 'hoe', 1);
          kit = addItem(kit, 'watering_can', 1);
          kit = addItem(kit, 'turnip_seed', 5);
          kit = addItem(kit, 'pumpkin_seed', 5);
          slots = kit;
          kitGranted = true;
          changed = true;
        } catch {
          /* A full bag can claim its kit later; never block entry. */
        }
      }
      if (!action && !position && !changed && !rogueCommit && !pendingLoot.length) return initial;
      if (action?.kind === 'allocate_talent') {
        const xp =
          c.skills.find((skill) => skill.profession === 'warrior')?.xp ?? 0;
        if (c.class === 'warrior' || talentBlock(action.talent, talents, xp))
          throw new Error('Investimento de talento indisponível.');
        talents[action.talent] = (talents[action.talent] ?? 0) + 1;
      }
      if (action?.kind === 'allocate_attribute') {
        const xp =
          c.skills.find((skill) => skill.profession === 'warrior')?.xp ?? 0;
        const rank = attributes[action.attribute] ?? 0;
        if (rank >= MAX_ATTRIBUTE_RANK)
          throw new Error('Atributo no grau máximo.');
        if (!availableAttributePoints(xp, attributes))
          throw new Error('Sem pontos de atributo.');
        attributes[action.attribute] = rank + 1;
      }
      if (action?.kind === 'farm') {
        await tx.$queryRaw`SELECT "id" FROM "FarmPlot" WHERE "id"=${action.plot} FOR UPDATE`;
        const plot = await tx.farmPlot.findUnique({
          where: { id: action.plot },
        });
        const point = plot && plotPosition(plot);
        if (
          !plot ||
          !point ||
          !position ||
          Math.hypot(point.x - position.x, point.y - position.y) > FARM_RANGE
        )
          throw new Error('Parcela fora de alcance.');
        if (plot.ownerId && plot.ownerId !== characterId)
          throw new Error('Esta parcela pertence a outro jogador.');
        if (action.operation === 'prepare') {
          if (!hasTool({ inventory: slots, equipment }, 'hoe'))
            throw new Error('Equipe a enxada.');
          if (plot.cropId || plot.prepared)
            throw new Error('A parcela já está preparada ou plantada.');
          if (
            !plot.ownerId &&
            (await tx.farmPlot.count({ where: { ownerId: characterId } })) >=
              MAX_OWNED_PLOTS
          )
            throw new Error('Limite de quatro parcelas por personagem.');
          await tx.farmPlot.update({
            where: { id: plot.id },
            data: { ownerId: characterId, prepared: true },
          });
        } else {
          if (plot.ownerId !== characterId)
            throw new Error('Prepare a parcela primeiro.');
          if (action.operation === 'plant') {
            if (!plot.prepared || plot.cropId || !action.crop)
              throw new Error('Prepare a terra e escolha uma cultura.');
            const crop = CROPS[action.crop];
            const seed = slots.find((s) => s.itemId === crop.seed);
            if (!seed) throw new Error('Sementes insuficientes.');
            seed.quantity--;
            slots = slots.filter((s) => s.quantity > 0);
            await tx.farmPlot.update({
              where: { id: plot.id },
              data: {
                cropId: action.crop,
                plantedAt: new Date(),
                wateredAt: null,
                harvestAt: null,
              },
            });
          } else if (action.operation === 'water') {
            if (!hasTool({ inventory: slots, equipment }, 'watering_can'))
              throw new Error('Equipe o regador.');
            if (!plot.cropId || plot.wateredAt)
              throw new Error(
                'Plante primeiro; cada cultura precisa de uma rega.',
              );
            const crop = CROPS[plot.cropId as CropId];
            if (!crop) throw new Error('Cultura inválida.');
            const now = new Date();
            await tx.farmPlot.update({
              where: { id: plot.id },
              data: {
                wateredAt: now,
                harvestAt: new Date(now.getTime() + crop.growMs),
              },
            });
          } else if (action.operation === 'harvest') {
            if (
              !plot.cropId ||
              !plot.harvestAt ||
              plot.harvestAt.getTime() > Date.now()
            )
              throw new Error('A cultura ainda não está pronta.');
            const crop = CROPS[plot.cropId as CropId];
            if (!crop) throw new Error('Cultura inválida.');
            slots = addItem(slots, crop.item, HARVEST_YIELD.produce);
            slots = addItem(slots, crop.seed, HARVEST_YIELD.seeds);
            const harvest = tryBonusItem(
              slots,
              crop.item,
              attributeBonuses(attributes).extraResourceChance,
            );
            await advanceQuests(
              tx,
              characterId,
              'gather',
              crop.item,
              HARVEST_YIELD.produce + Number(harvest !== slots),
            );
            slots = harvest;
            const trained = await tx.characterSkill.update({
              where: {
                characterId_profession: { characterId, profession: 'farmer' },
              },
              data: { xp: { increment: 25 } },
            });
            skills.set(trained.profession, trained.xp);
            await tx.farmPlot.update({
              where: { id: plot.id },
              data: {
                prepared: false,
                cropId: null,
                plantedAt: null,
                wateredAt: null,
                harvestAt: null,
              },
            });
          } else {
            if (plot.cropId)
              throw new Error('Colha antes de liberar a parcela.');
            await tx.farmPlot.update({
              where: { id: plot.id },
              data: { ownerId: null, prepared: false },
            });
          }
        }
        changed = true;
      }
      if (action?.kind === 'transfer') {
        slots = transferItem(slots, action.from, action.to, action.quantity);
        changed = true;
      }
      if (action?.kind === 'equip') {
        const item = slots.find((s) => s.index === action.from);
        if (!item) throw new Error('Item não encontrado.');
        const targetSlot = action.slot || getEquipmentSlot(item.itemId);
        if (!targetSlot) throw new Error('Este item não pode ser equipado.');

        // Remove a peça da mochila
        slots = slots.filter((s) => s.index !== action.from);

        // Se já houver um item naquele mesmo slot, devolve o antigo para a mochila
        const existing = equipment.find((e) => e.slot === targetSlot);
        if (existing) {
          slots = addItem(slots, existing.itemId, 1);
        }

        equipment = [
          ...equipment.filter((e) => e.slot !== targetSlot),
          { slot: targetSlot, itemId: item.itemId },
        ];
        changed = true;
      }
      if (action?.kind === 'unequip') {
        const targetSlot = action.slot;
        if (targetSlot) {
          const existing = equipment.find((e) => e.slot === targetSlot);
          if (existing) {
            slots = addItem(slots, existing.itemId, 1);
            equipment = equipment.filter((e) => e.slot !== targetSlot);
            changed = true;
          }
        } else {
          // Desequipa a ferramenta principal ou o primeiro item equipado
          const existingTool =
            equipment.find((e) => e.slot === 'tool') ?? equipment[0];
          if (existingTool) {
            slots = addItem(slots, existingTool.itemId, 1);
            equipment = equipment.filter((e) => e.slot !== existingTool.slot);
            changed = true;
          }
        }
        changed = true;
      }
      if (action?.kind === 'consume') {
        const item = slots.find((slot) => slot.index === action.from);
        if (!item || !isFood(item.itemId))
          throw new Error('Escolha um alimento preparado.');
        if (!prepareConsumption) throw new Error('Entre na vila para agir.');
        commitConsumption = prepareConsumption(item.itemId);
        item.quantity -= 1;
        slots = slots.filter((slot) => slot.quantity > 0);
        changed = true;
      }
      if (action?.kind === 'gather') {
        const node = gatherNode;
        if (!node || node.id !== action.node)
          throw new Error('Recurso indisponível.');
        if (
          !position ||
          Math.hypot(node.x - position.x, node.y - position.y) > 72
        )
          throw new Error('Recurso fora de alcance.');
        if (node.tool && !hasTool({ inventory: slots, equipment }, node.tool))
          throw new Error('Equipe a ferramenta adequada.');
        if (node.kind === 'tree') {
          const affected = await tx.$executeRaw`
            INSERT INTO "GroveTree" ("nodeId", "cutAt", "maturesAt")
            VALUES (${node.id}, statement_timestamp() AT TIME ZONE 'UTC',
              (statement_timestamp() AT TIME ZONE 'UTC') + (${this.treeGrowthMs}::double precision * INTERVAL '1 millisecond'))
            ON CONFLICT ("nodeId") DO UPDATE
            SET "cutAt" = EXCLUDED."cutAt", "maturesAt" = EXCLUDED."maturesAt"
            WHERE "GroveTree"."maturesAt" <= EXCLUDED."cutAt"
          `;
          if (!affected) throw new Error('Recurso se recuperando. Aguarde.');
        }
        slots = addItem(slots, node.item, 3);
        const collected = tryBonusItem(
          slots,
          node.item,
          attributeBonuses(attributes).extraResourceChance,
        );
        await advanceQuests(
          tx,
          characterId,
          'gather',
          node.item,
          3 + Number(collected !== slots),
        );
        slots = collected;
        const trained = await tx.characterSkill.update({
          where: {
            characterId_profession: {
              characterId,
              profession: node.profession,
            },
          },
          data: { xp: { increment: 10 } },
        });
        skills.set(trained.profession, trained.xp);
        changed = true;
      }
      if (action?.kind === 'craft') {
        const recipe = CRAFTING_RECIPES[action.recipeId];
        if (!recipe) throw new Error('Receita desconhecida.');
        const namedStation = CRAFTING_STATIONS.find(
          (s) => s.id === action.stationId,
        );
        if (
          (recipe.station === 'campfire' ||
            namedStation?.type === 'campfire') &&
          namedStation?.type !== recipe.station
        )
          throw new Error('Estação incorreta para esta receita.');
        const matchingStation = CRAFTING_STATIONS.find(
          (s) =>
            recipe.station !== 'campfire' &&
            s.type === recipe.station &&
            position &&
            Math.hypot(s.x - position.x, s.y - position.y) <=
              CRAFTING_SERVER_MAX_RANGE,
        );
        const station = namedStation ?? matchingStation;
        if (!station) throw new Error('Estação de trabalho desconhecida.');
        if (station.type !== recipe.station && !matchingStation)
          throw new Error('Estação incorreta para esta receita.');
        const activeStation = matchingStation ?? station;
        if (
          !position ||
          Math.hypot(
            activeStation.x - position.x,
            activeStation.y - position.y,
          ) >
            craftingStationRange(activeStation.type, CRAFTING_SERVER_MAX_RANGE)
        )
          throw new Error('Estação de trabalho fora de alcance.');
        slots = craftItem(slots, recipe);
        await advanceQuests(
          tx,
          characterId,
          'craft',
          recipe.output.itemId,
          recipe.output.quantity,
        );
        const trained = await tx.characterSkill.upsert({
          where: {
            characterId_profession: {
              characterId,
              profession: recipe.profession,
            },
          },
          update: { xp: { increment: recipe.xp } },
          create: {
            characterId,
            profession: recipe.profession,
            xp: recipe.xp,
          },
        });
        skills.set(trained.profession, trained.xp);
        changed = true;
      }
      if (action?.kind === 'attack' || action?.kind === 'skill') {
        if (reward) {
          const primary = { inventory: slots, equipment, pendingLoot };
          const members = new Map<string, LootRecipient>([[characterId, primary]]);
          const alliesBefore = allies.length ? await tx.character.findMany({
            where: { id: { in: allies } },
            select: { id: true, inventory: true, equipment: true, pendingLoot: { orderBy: { itemId: 'asc' } } },
          }) : [];
          if (alliesBefore.length !== allies.length)
            throw new Error('Um integrante do grupo não está disponível para receber a recompensa.');
          for (const ally of alliesBefore) {
            members.set(ally.id, {
              inventory: ally.inventory.map(({ index, itemId, quantity }) => ({ index, itemId: itemId as ItemId, quantity })),
              equipment: ally.equipment.map(({ itemId }) => ({ itemId: itemId as ItemId })),
              pendingLoot: ally.pendingLoot.map(({ itemId, quantity }) => ({ itemId: itemId as ItemId, quantity })),
            });
          }
          for (const member of members.values()) deliverPendingLoot(member);
          const chance = attributeBonuses(attributes).rareDropChance;
          const rare = reward.monster && chance > 0 && Math.random() < chance
            ? { itemId: RARE_MONSTER_LOOT[reward.monster], quantity: 1 }
            : undefined;
          committedLoot = awardCombatLoot(
            members,
            characterId,
            { itemId: reward.item, quantity: reward.quantity ?? 1 },
            rare,
            reward.loot,
          );
          ({ inventory: slots, pendingLoot } = primary);
          for (const before of alliesBefore) {
            const next = members.get(before.id)!;
            await persistInventory(tx, before.id, before.inventory.map(
              ({ index, itemId, quantity }) => ({ index, itemId: itemId as ItemId, quantity }),
            ), next.inventory);
            await persistPendingLoot(tx, before.id, before.pendingLoot.map(
              ({ itemId, quantity }) => ({ itemId: itemId as ItemId, quantity }),
            ), next.pendingLoot);
          }
          await advanceQuests(
            tx,
            characterId,
            'defeat',
            reward.monster ?? 'slime',
            1,
            { monsterId: action.targetId ?? '', weapon: reward.weapon },
          );
          const totalXp = reward.xp ?? 30;
          const xpPerAlly = Math.floor(totalXp / (allies.length + 1));
          const totalGold = reward.gold ?? 0;
          const goldPerAlly = Math.floor(totalGold / (allies.length + 1));
          for (const ally of allies) {
            await tx.characterSkill.upsert({
              where: { characterId_profession: { characterId: ally, profession: 'warrior' } },
              create: { characterId: ally, profession: 'warrior', xp: xpPerAlly },
              update: { xp: { increment: xpPerAlly } },
            });
            await advanceQuests(tx, ally, 'defeat', reward.monster ?? 'slime', 1,
              { monsterId: action.targetId ?? '' });
            await tx.character.update({
              where: { id: ally },
              data: { revision: { increment: 1 }, gold: { increment: goldPerAlly } },
            });
          }
          currentGold += totalGold - goldPerAlly * allies.length;
          const trained = await tx.characterSkill.update({
            where: {
              characterId_profession: {
                characterId,
                profession: 'warrior',
              },
            },
            data: { xp: { increment: totalXp - xpPerAlly * allies.length } },
          });
          skills.set(trained.profession, trained.xp);
          changed = true;
        }
      }
      if (action?.kind === 'buy') {
        const itemPrice = MARKET_BUY_PRICES[action.itemId];
        if (!itemPrice) throw new Error('Este item não está à venda.');
        const totalCost = itemPrice * action.quantity;
        if (currentGold < totalCost)
          throw new Error(
            `Ouro insuficiente (${currentGold}/${totalCost} ouro).`,
          );
        slots = addItem(slots, action.itemId, action.quantity);
        currentGold -= totalCost;
        changed = true;
      }
      if (action?.kind === 'sell') {
        const item = slots.find((s) => s.index === action.from);
        if (!item || item.quantity < action.quantity)
          throw new Error('Quantidade insuficiente para venda.');
        const itemPrice = MARKET_SELL_PRICES[item.itemId];
        if (!itemPrice)
          throw new Error('A comerciante não compra este tipo de item.');
        const revenue = itemPrice * action.quantity;
        item.quantity -= action.quantity;
        slots = slots.filter((s) => s.quantity > 0);
        currentGold += revenue;
        changed = true;
      }
      if (action?.kind === 'open_chest') {
        const chest = TREASURE_CHESTS.find((c) => c.id === action.chestId);
        if (!chest) throw new Error('Baú não encontrado.');
        if (
          !position ||
          Math.hypot(chest.x - position.x, chest.y - position.y) >
            CHEST_INTERACTION_RANGE + 30
        ) {
          throw new Error('Aproxime-se para abrir o baú.');
        }
        const alreadyOpened = await tx.characterQuest.findUnique({
          where: {
            characterId_questId: {
              characterId,
              questId: 'chest:' + chest.id,
            },
          },
        });
        if (alreadyOpened) {
          throw new Error('Este baú de tesouro já foi saqueado.');
        }

        currentGold += chest.gold;
        for (const it of chest.items) {
          slots = addItem(slots, it.itemId, it.quantity);
        }
        await tx.characterQuest.create({
          data: {
            characterId,
            questId: 'chest:' + chest.id,
            status: 'completed',
            progress: {},
            completedAt: new Date(),
          },
        });
        changed = true;
      }
      const claims = { inventory: slots, equipment, pendingLoot };
      if (pendingLoot.length && deliverPendingLoot(claims)) {
        ({ inventory: slots, pendingLoot } = claims);
        changed = true;
      }
      if (changed) {
        await persistInventory(tx, characterId, initial.inventory, slots);
        await persistPendingLoot(tx, characterId, initial.pendingLoot, pendingLoot);
      }
      if (equipment !== initial.equipment) {
        for (const previous of initial.equipment) {
          if (!equipment.some((item) => item.slot === previous.slot))
            await tx.characterEquipment.delete({
              where: { characterId_slot: { characterId, slot: previous.slot } },
            });
        }
        for (const item of equipment) {
          if (
            initial.equipment.some(
              (previous) =>
                previous.slot === item.slot && previous.itemId === item.itemId,
            )
          )
            continue;
          await tx.characterEquipment.upsert({
            where: { characterId_slot: { characterId, slot: item.slot } },
            create: { ...item, characterId },
            update: { itemId: item.itemId },
          });
        }
      }
      let revision = c.revision;
      if (
        changed ||
        build ||
        rogueCommit ||
        position ||
        action?.kind === 'allocate_talent' ||
        action?.kind === 'allocate_attribute'
      ) {
        const updated = await tx.character.update({
          where: { id: characterId },
          data: {
            ...(rogueCommit
              ? {
                  rogueState: JSON.parse(JSON.stringify(rogueCommit)),
                  energy: Math.floor(rogueEnergy(rogueCommit, Date.now())),
                }
              : {}),
            x: position?.x,
            y: position?.y,
            direction: position?.direction,
            starterGranted: true,
            farmingKitGranted: kitGranted,
            gold: currentGold,
            talents: action?.kind === 'allocate_talent' ? talents : undefined,
            warriorBuild: build,
            attributes:
              action?.kind === 'allocate_attribute' ? attributes : undefined,
            revision: { increment: 1 },
          },
          select: { revision: true },
        });
        revision = updated.revision;
      }
      if (action)
        await tx.gameActionReceipt.create({
          data: {
            characterId,
            actionId: action.id,
            partyLootRolls: committedLoot?.rolls,
          },
        });
      return {
        class: c.class as CharacterClass,
        energy: rogueCommit
          ? Math.floor(rogueEnergy(rogueCommit, Date.now()))
          : c.energy,
        rogueState: rogueCommit ?? initial.rogueState,
        characterId,
        revision,
        talents,
        warriorBuild: build ?? initial.warriorBuild,
        attributes,
        gold: currentGold,
        inventory: slots.sort((a, b) => a.index - b.index),
        pendingLoot,
        equipment,
        skills: Array.from(skills, ([profession, xp]) => ({
          profession,
          xp,
        })).sort((a, b) => a.profession.localeCompare(b.profession)),
      };
    });
    commitConsumption?.();
    if (committedLoot) reward?.loot?.onCommitted(committedLoot);
    return result;
  }
  async receipt(characterId: string, actionId: string) {
    return this.db.gameActionReceipt.findUnique({
      where: { characterId_actionId: { characterId, actionId } },
    });
  }
  async growingTrees(): Promise<ResourceStates> {
    const trees = await this.db.groveTree.findMany({
      where: { maturesAt: { gt: new Date() } },
    });
    return Object.fromEntries(
      trees.map(({ nodeId, cutAt, maturesAt }) => [
        nodeId,
        { cutAt: cutAt.getTime(), readyAt: maturesAt.getTime() },
      ]),
    );
  }
  async plots(): Promise<FarmSnapshot[]> {
    const plots = await this.db.farmPlot.findMany({
      orderBy: [{ tileY: 'asc' }, { tileX: 'asc' }],
    });
    return plots.map((p) => ({
      id: p.id,
      tileX: p.tileX,
      tileY: p.tileY,
      ownerId: p.ownerId,
      prepared: p.prepared,
      cropId: p.cropId as CropId | null,
      plantedAt: p.plantedAt?.getTime() ?? null,
      wateredAt: p.wateredAt?.getTime() ?? null,
      harvestAt: p.harvestAt?.getTime() ?? null,
    }));
  }
}
