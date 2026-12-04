import {
  GameActionSchema,
  RESOURCES,
  combatWeapon,
  basicAttackRange,
  PLAYER_ATTACK_COOLDOWN_MS,
  UNARMED_DAMAGE,
  WEAPON_DAMAGE,
  attributeBonuses,
  calculateCharacterStats,
  CRIT_MULTIPLIER,
  arcaneTalentBonus,
  COMBAT_SKILLS,
  calculateSkillDamage,
  type SkillId,
  isMageSkill,
  isWarriorSkill,
  WARRIOR_EQUIPPED_SKILLS_ONLY,
  MAGE_CONFIG,
  type CombatFeedback,
  type GameplaySnapshot,
  type MonsterKind,
  partyHuntBonusPercent,
  type PartyLootMode,
  type PartyLootRollResult,
  type FoodId,
  type ItemId,
  type ResourceStates,
  QuestCommandSchema,
  QUESTS,
  NPCS,
  ROGUE_CONFIG,
  ROGUE_SKILLS,
  isRogueSkill,
  readRogueState,
  rogueEnergy,
  equippedWeapon,
  type RogueState,
  type RogueAbilityEvent,
  type RogueSkillId,
  type GameAction,
} from '@aetheria/shared';
import {
  RogueAbilitySystem,
  RogueActionError,
  rogueSweep,
  rogueLineOfSight,
  facingVector,
  type RoguePosition,
} from './RogueAbilitySystem.js';
import { RogueCombatSystem } from './RogueCombatSystem.js';
import type { GameplayRepository } from '../repositories/gameplay-repository.js';
import type { PartyLootOutcome } from '../repositories/combat-loot.js';
import { MonsterManager } from './monster-manager.js';
import { ARENA, ARENA_WARRIOR_SKILLS, WORLD_WARRIOR_REFERENCE_ATTACK, worldCombatArc, moveInWorld } from '@aetheria/shared';
import type { WarriorStrike } from './world-warrior-combat.js';
import { ForageManager } from './forage-manager.js';

const MONSTER_HUNT_GOLD: Record<MonsterKind, number> = {
  slime: 6,
  skeleton: 9,
  orc: 12,
};

export class GameplayService {
  readonly rogue = new RogueCombatSystem();
  private rogueAbilities = new RogueAbilitySystem();
  private rogueEvents = new Map<string, RogueAbilityEvent>();
  private tickingPoison = false;
  rogueFeedback?: (event: RogueAbilityEvent) => void;
  private queues = new Map<string | object, Promise<unknown>>();
  private huntRemainders = new WeakMap<object, {
    xp: number;
    gold: number;
    turnOrder?: readonly string[];
  }>();
  private cooldowns = new Map<string, number>();
  private attackReadyAt = new Map<string, number>();
  private skillCooldowns = new Map<string, Map<SkillId, number>>();
  readonly forage = new ForageManager();
  readonly monstersManager = new MonsterManager();
  partyHunt?: (characterId: string, at: { x: number; y: number }) =>
    { key: object; allies: string[]; order?: string[]; lootMode?: PartyLootMode } | undefined;
  partyRewards?: (allies: string[]) => void;
  partyLootResult?: (result: PartyLootRollResult, participants: string[]) => void;
  constructor(private repository: GameplayRepository) {}
  private async commitCombat(
    at: { x: number; y: number } | undefined,
    ...args: Parameters<GameplayRepository['execute']>
  ) {
    const reward = args[2];
    if (!at || !reward) return this.repository.execute(...args);

    const baseGold = MONSTER_HUNT_GOLD[reward.monster ?? 'slime'];
    const group = this.partyHunt?.(args[0], at);
    if (!group?.allies.length) {
      args[2] = { ...reward, gold: baseGold };
      return this.repository.execute(...args);
    }

    return this.serial(group.key, async () => {
      const baseXp = reward.xp ?? 30;
      const bonus = partyHuntBonusPercent(group.allies.length + 1);
      const remainder = this.huntRemainders.get(group.key);
      const xpHundredths = baseXp * bonus + (remainder?.xp ?? 0);
      const goldHundredths = baseGold * bonus + (remainder?.gold ?? 0);
      const participants = [args[0], ...group.allies];
      let committed: PartyLootOutcome | undefined;
      args[2] = {
        ...reward,
        allies: group.allies,
        xp: baseXp + Math.floor(xpHundredths / 100),
        gold: baseGold + Math.floor(goldHundredths / 100),
        loot: {
          mode: group.lootMode ?? 'dice',
          order: group.order ?? [...participants].sort(),
          turnOrder: remainder?.turnOrder,
          onCommitted: (outcome) => {
            committed = outcome;
          },
        },
      };
      const snapshot = await this.repository.execute(...args);
      if (committed) {
        this.huntRemainders.set(group.key, {
          xp: xpHundredths % 100,
          gold: goldHundredths % 100,
          turnOrder: committed.turnOrder,
        });
        try {
          this.partyRewards?.(group.allies);
          for (const result of committed.rolls) this.partyLootResult?.(result, participants);
        } catch (error) {
          console.error('Falha ao publicar uma recompensa de grupo.', error);
        }
      }
      return snapshot;
    });
  }
  async resources(): Promise<ResourceStates> {
    const trees = await this.repository.growingTrees();
    const now = Date.now();
    for (const [id, readyAt] of this.cooldowns)
      if (readyAt <= now) this.cooldowns.delete(id);
    return {
      ...Object.fromEntries(
        [...this.cooldowns].map(([id, readyAt]) => [id, { readyAt }]),
      ),
      ...trees,
    };
  }
  plots() {
    return this.repository.plots();
  }
  monsters() {
    return this.monstersManager.snapshots();
  }
  private serial<T>(key: string | object, task: () => Promise<T>): Promise<T> {
    const work = (this.queues.get(key) ?? Promise.resolve())
      .catch(() => undefined)
      .then(task);
    this.queues.set(key, work);
    void work
      .finally(() => {
        if (this.queues.get(key) === work) this.queues.delete(key);
      })
      .catch(() => undefined);
    return work;
  }
  sync(id: string) {
    return this.serial(id, async () =>
      this.withRogue(await this.repository.execute(id)),
    );
  }
  save(id: string, position: { x: number; y: number; direction: string }) {
    return this.serial(id, () =>
      this.repository.execute(
        id,
        undefined,
        undefined,
        position,
        undefined,
        undefined,
        this.rogue.states.get(id),
      ),
    );
  }
  directionalWarriorStrike(
    id: string,
    origin: RoguePosition,
    strike: WarriorStrike,
    stillPresent: () => boolean,
    onHit: (event: CombatFeedback, snapshot?: GameplaySnapshot) => void,
  ): Promise<boolean> | undefined {
    if (this.queues.has(id)) return undefined;
    const targets = this.monstersManager.directionalTargets(
      origin,
      strike,
      strike.maxTargets ?? 1,
    );
    if (!targets.length) return undefined;
    const orderedTargets = [...targets].sort((a, b) => a.id.localeCompare(b.id));
    return this.serial(id, async () => {
      let anyHit = false;
      for (const target of orderedTargets) {
        const hitTarget = await this.serial(`monster:${target.id}`, async () => {
          if (
            !stillPresent() ||
            target.health <= 0 ||
            !worldCombatArc(origin, target, strike.aim, strike.range, strike.arc)
          ) {
            return false;
          }
          const equipment = await this.repository.execute(id);
          if (equipment.class !== 'warrior' || !stillPresent()) return false;
          const now = Date.now();
          const weapon = combatWeapon(equipment);
          const { attack } = calculateCharacterStats(
            equipment.equipment,
            weapon ? WEAPON_DAMAGE[weapon] : UNARMED_DAMAGE,
            equipment.attributes,
            equipment.talents,
            equipment.warriorBuild,
          );
          const attributes = attributeBonuses(equipment.attributes);
          const criticalChance = strike.skill
            ? attributes.skillCritChance
            : attributes.basicCritChance;
          const isCrit = criticalChance > 0 && Math.random() < criticalChance;
          const chainMultiplier =
            strike.chain >= 3 ? 1 + strike.bonuses.chainDamageBonus : 1;
          const executeMultiplier =
            target.health < target.maxHealth / 2
              ? 1 + strike.bonuses.executeBonusPerHalfHp
              : 1;
          const riposteMultiplier = strike.riposte
            ? ARENA.riposteMultiplier + strike.bonuses.riposteDamageBonus
            : 1;
          const vulnerableMultiplier =
            (target.vulnerableUntil ?? 0) > now
              ? (target.vulnerableMultiplier ?? 1)
              : 1;
          const consumeMark =
            (!strike.skill || strike.riposte) &&
            target.markedBy === id &&
            (target.markedUntil ?? 0) > now;
          const markMultiplier = consumeMark ? 1 + (target.markedBonus ?? 0) : 1;
          if (consumeMark) target.markedUntil = 0;

          const damage = Math.max(
            1,
            Math.round(
              ((attack * strike.damage) / WORLD_WARRIOR_REFERENCE_ATTACK) *
                strike.bonuses.damageMultiplier *
                chainMultiplier *
                executeMultiplier *
                riposteMultiplier *
                vulnerableMultiplier *
                markMultiplier *
                (isCrit ? CRIT_MULTIPLIER : 1),
            ),
          );
          const amount = Math.min(damage, target.health);
          const lethal = amount >= target.health;
          // A mesma transação dos golpes antigos concede saque, XP e progresso de missão.
          const snapshot = lethal
            ? await this.commitCombat(
                target,
                id,
                {
                  id: crypto.randomUUID(),
                  revision: equipment.revision,
                  kind: 'attack',
                  targetId: target.id,
                },
                {
                  item: target.drop.itemId,
                  quantity: target.drop.quantity,
                  profession: 'warrior',
                  xp: target.xp,
                  monster: target.kind,
                  weapon,
                  authoritativeStrike: true,
                },
                origin,
              )
            : undefined;
          this.monstersManager.takeDamage(target.id, amount, id);
          const { x, y } = target;
          if (!lethal) {
            if (strike.finisher) this.monstersManager.stun(target.id, 350);
            if (strike.stunMs) this.monstersManager.stun(target.id, strike.stunMs);
            if (strike.vulnerableMs) {
              this.monstersManager.applyVulnerable(
                target.id,
                strike.vulnerableMultiplier ?? 1.2,
                strike.vulnerableMs,
              );
            }
            if (strike.buildSkill === 'tendon_cut') {
              const { slowMultiplier, slowDuration } =
                ARENA_WARRIOR_SKILLS.tendon_cut;
              this.monstersManager.applySlow(
                target.id,
                slowMultiplier,
                slowDuration,
              );
            }
            if (strike.slowing) {
              this.monstersManager.applySlow(
                target.id,
                strike.slowMultiplier ?? 0.8,
                strike.slowDurationMs ?? 1200,
              );
            }
            if (strike.push && strike.push > 0) {
              Object.assign(
                target,
                moveInWorld(
                  x,
                  y,
                  Math.cos(strike.aim),
                  Math.sin(strike.aim),
                  0.05,
                  strike.push / 0.05,
                ),
              );
            }
            if (strike.buildSkill && strike.bonuses.duelistMarkBonus > 0) {
              this.monstersManager.applyMark(
                target.id,
                id,
                strike.bonuses.duelistMarkBonus,
                4000,
              );
            }
          }
          onHit(
            {
              kind: 'strike',
              attackerId: id,
              monsterId: target.id,
              weapon: weapon ?? null,
              origin,
              x,
              y,
              amount,
              lethal,
              isCrit,
              directional: true,
              skillId: strike.skill,
              finisher: strike.finisher,
              riposte: strike.riposte,
            },
            snapshot,
          );
          return true;
        });
        if (hitTarget) anyHit = true;
      }
      return anyHit;
    });
  }
  act(
    id: string,
    raw: unknown,
    getPosition: () => RoguePosition | undefined,
    onStrike?: (feedback: CombatFeedback) => void,
    prepareConsumption?: (food: FoodId) => () => void,
  ): Promise<GameplaySnapshot> {
    const parsed = GameActionSchema.safeParse(raw);
    if (!parsed.success) return Promise.reject(new Error('Comando inválido.'));
    const action = parsed.data;
    // Reject backlogs rather than accumulating unbounded economic actions.
    if (this.queues.has(id))
      return Promise.reject(new Error('Aguarde a operação anterior.'));
    return this.serial(id, async () => {
      const position = getPosition();
      if (!position) throw new Error('Entre na vila para agir.');
      if (position.health !== undefined && position.health <= 0)
        throw new RogueActionError('Aguarde o renascimento.');
      if (await this.repository.receipt(id, action.id))
        return this.repository.execute(id);
      if (action.kind === 'consume') {
        if (!prepareConsumption) throw new Error('Entre na vila para agir.');
        return this.repository.execute(
          id,
          action,
          undefined,
          position,
          undefined,
          prepareConsumption,
        );
      }
      if (action.kind === 'attack') {
        return this.serial(`monster:${action.targetId}`, async () => {
          const monster = this.monstersManager.get(action.targetId);
          if (!monster) throw new Error('Monstro não encontrado.');
          if (monster.state === 'dead' || monster.health <= 0)
            throw new Error('Monstro já derrotado.');
          if (Date.now() < (this.attackReadyAt.get(id) ?? 0))
            throw new Error('Aguarde o golpe anterior.');
          const equipment = await this.repository.execute(id);
          const current = getPosition();
          if (
            !current ||
            Math.hypot(monster.x - current.x, monster.y - current.y) >
              basicAttackRange(equipment.class)
          )
            throw new Error('Monstro fora de alcance.');
          const rogueState =
            equipment.class === 'rogue' ? this.stateFor(equipment) : undefined;
          if (rogueState && rogueState.globalUntil > Date.now())
            throw new RogueActionError('Aguarde a recuperação do golpe.');
          if (rogueState && !rogueLineOfSight(current, monster))
            throw new RogueActionError('Obstáculo entre você e o alvo.');
          const attributes = attributeBonuses(equipment.attributes);

          const weapon = combatWeapon(equipment);
          const { attack } = calculateCharacterStats(
            equipment.equipment,
            weapon ? WEAPON_DAMAGE[weapon] : UNARMED_DAMAGE,
            equipment.attributes,
            equipment.talents,
          );
          let isCrit =
            attributes.basicCritChance > 0 &&
            Math.random() < attributes.basicCritChance;
          let damage = isCrit ? Math.round(attack * CRIT_MULTIPLIER) : attack;
          const rogueAttack = rogueState
            ? this.rogue.basic(
                rogueState,
                Date.now(),
                attack,
                equipment.attributes?.agility ?? 0,
                Math.random(),
              )
            : undefined;
          if (rogueAttack) {
            this.requireDaggers(equipment);
            damage = rogueAttack.damage;
            isCrit = rogueAttack.isCrit;
          }
          const lethal = damage >= monster.health;
          const reward = lethal
            ? {
                item: monster.drop.itemId as ItemId,
                quantity: monster.drop.quantity,
                profession: 'warrior',
                xp: monster.xp,
                monster: monster.kind,
                weapon,
              }
            : undefined;
          const amount = Math.min(damage, monster.health);
          const snapshot = await this.commitCombat(
            monster,
            id,
            action,
            reward,
            current,
            undefined,
            undefined,
            rogueAttack?.state,
          );
          this.monstersManager.takeDamage(monster.id, damage, id);
          if (rogueAttack) {
            this.rogue.commit(id, rogueAttack.state);
            if (!lethal && rogueAttack.state.poisonUntil > Date.now())
              this.rogue.poison(id, monster.id, Date.now(), weapon);
            this.startRogue({
              phase: 'start',
              actionId: action.id,
              actorId: id,
              animation: rogueAttack.animation,
              serverTime: Date.now(),
              direction: current.direction,
              durationMs: 350,
              origin: current,
              destination: current,
            });
          }
          this.attackReadyAt.set(
            id,
            Date.now() +
              (rogueState
                ? ROGUE_CONFIG.attackCooldownMs
                : PLAYER_ATTACK_COOLDOWN_MS) /
                attributes.attackRate,
          );
          onStrike?.({
            kind: 'strike',
            weapon: weapon ?? null,
            attackerId: id,
            monsterId: monster.id,
            origin: { x: current.x, y: current.y },
            x: monster.x,
            y: monster.y,
            amount,
            lethal,
            isCrit,
            rogueAnimation: rogueAttack?.animation,
          });
          return snapshot;
        });
      }
      if (action.kind === 'skill') {
        const equipment = await this.repository.execute(id);
        if (isRogueSkill(action.skillId)) {
          if (equipment.class !== 'rogue')
            throw new RogueActionError('Habilidade exclusiva do Ladino.');
          return this.rogueSkill(
            id,
            action as Extract<GameAction, { kind: 'skill' }> & {
              skillId: RogueSkillId;
            },
            equipment,
            getPosition,
            onStrike,
          );
        }
        if (equipment.class === 'rogue')
          throw new RogueActionError('Esta habilidade não pertence ao Ladino.');
        if (isMageSkill(action.skillId) && equipment.class !== 'mage')
          throw new Error('Esta habilidade pertence ao Mago.');
        if (equipment.class === 'warrior')
          throw new Error(WARRIOR_EQUIPPED_SKILLS_ONLY);
        if (isWarriorSkill(action.skillId))
          throw new Error('Esta habilidade pertence ao Guerreiro.');
        const skill = Object.values(COMBAT_SKILLS).find(
          (definition) => definition.id === action.skillId,
        );
        if (!skill) throw new Error('Habilidade desconhecida.');
        const now = Date.now();
        let playerSkills = this.skillCooldowns.get(id);
        if (!playerSkills) {
          playerSkills = new Map<SkillId, number>();
          this.skillCooldowns.set(id, playerSkills);
        }
        const readyAt = playerSkills.get(action.skillId) ?? 0;
        if (now < readyAt) {
          const remainingSec = ((readyAt - now) / 1000).toFixed(1);
          throw new Error(`${skill.name} em recarga (${remainingSec}s).`);
        }

        if (action.skillId === 'heal' || action.skillId === 'heal_pillar') {
          const snapshot = await this.repository.execute(
            id,
            action,
            undefined,
            position,
          );
          playerSkills.set(action.skillId, now + skill.cooldownMs);
          onStrike?.({
            kind: 'heal',
            source: 'skill',
            playerId: id,
            x: position.x,
            y: position.y,
            amount:
              (skill.healAmount ?? 35) +
              arcaneTalentBonus(snapshot.talents) +
              attributeBonuses(snapshot.attributes).healing +
              (snapshot.talents?.heal ?? 0) * 5,
            skillId: action.skillId,
          });
          return snapshot;
        }

        if (action.skillId === 'arcane_barrier') {
          const snapshot = await this.repository.execute(
            id,
            action,
            undefined,
            position,
          );
          playerSkills.set(action.skillId, now + skill.cooldownMs);
          onStrike?.({
            kind: 'barrier', playerId: id, x: position.x, y: position.y,
            amount: MAGE_CONFIG.barrierAbsorption, skillId: 'arcane_barrier',
          });
          return snapshot;
        }

        if (action.skillId === 'disengage') {
          const snapshot = await this.repository.execute(
            id,
            action,
            undefined,
            position,
          );
          playerSkills.set(action.skillId, now + skill.cooldownMs);
          return snapshot;
        }

        if (!action.targetId)
          throw new Error(`Selecione um alvo para usar ${skill.name}.`);

        return this.serial(`monster:${action.targetId}`, async () => {
          const monster = this.monstersManager.get(action.targetId!);
          if (!monster) throw new Error('Monstro não encontrado.');
          if (monster.state === 'dead' || monster.health <= 0)
            throw new Error('Monstro já derrotado.');

          const current = getPosition();
          if (!current) throw new Error('Entre na vila para agir.');
          const dist = Math.hypot(monster.x - current.x, monster.y - current.y);
          if (dist > skill.range)
            throw new Error(
              `Alvo fora de alcance (${skill.name} requer até ${skill.range}px, você está a ${Math.round(dist)}px).`,
            );

          const equipment = await this.repository.execute(id);
          const weapon = combatWeapon(equipment);
          const ranks = equipment.talents;
          const attributes = attributeBonuses(equipment.attributes);
          const { attack } = calculateCharacterStats(
            equipment.equipment,
            weapon ? WEAPON_DAMAGE[weapon] : UNARMED_DAMAGE,
            equipment.attributes,
            ranks,
          );
          const bonus =
            action.skillId === 'magic_dart' || action.skillId === 'fireball'
              ? arcaneTalentBonus(ranks) +
                attributes.arcaneDamage +
                (ranks?.magic_dart ?? 0) * 4
              : (ranks?.cleave ?? 0) * 4;
          const { damage, isCrit } = calculateSkillDamage(
            action.skillId,
            attack,
            Math.random() < attributes.skillCritChance,
            bonus,
          );
          const dashFrom =
            skill.type === 'dash' ? { x: current.x, y: current.y } : undefined;

          if (skill.type === 'dash') {
            const angle = Math.atan2(
              monster.y - current.y,
              monster.x - current.x,
            );
            current.x = Math.round(monster.x - Math.cos(angle) * 36);
            current.y = Math.round(monster.y - Math.sin(angle) * 36);
          }

          const lethal = damage >= monster.health;
          const reward = lethal
            ? {
                item: monster.drop.itemId as ItemId,
                quantity: monster.drop.quantity,
                profession: 'warrior',
                xp: monster.xp + 10,
                monster: monster.kind,
                weapon,
              }
            : undefined;
          const amount = Math.min(damage, monster.health);
          const snapshot = await this.commitCombat(
            monster,
            id,
            action,
            reward,
            current,
          );
          this.monstersManager.takeDamage(monster.id, damage, id);
          if (action.skillId === 'concussive_shot') {
            this.monstersManager.applySlow(monster.id, 0.5, 3500);
          } else if (action.skillId === 'snare_trap') {
            this.monstersManager.applyRoot(monster.id, 2500);
          }
          playerSkills!.set(action.skillId, now + skill.cooldownMs);
          onStrike?.({
            kind: 'strike',
            weapon: weapon ?? null,
            attackerId: id,
            monsterId: monster.id,
            origin: { x: current.x, y: current.y },
            x: monster.x,
            y: monster.y,
            amount,
            lethal,
            isCrit,
            dashFrom,
            skillId: action.skillId,
          });
          return snapshot;
        });
      }
      if (action.kind === 'craft') {
        const result = await this.repository.execute(
          id,
          action,
          undefined,
          position,
        );
        return result;
      }
      if (action.kind === 'buy' || action.kind === 'sell') {
        const merchant = NPCS.find((n) => n.id === 'mira-merchant');
        if (
          !merchant ||
          !position ||
          Math.hypot(merchant.x - position.x, merchant.y - position.y) > 140
        ) {
          throw new Error('Aproxime-se da Mercadora Mira para negociar.');
        }
        return this.repository.execute(id, action, undefined, position);
      }
      if (action.kind === 'open_chest') {
        return this.repository.execute(id, action, undefined, position);
      }
      if (action.kind !== 'gather')
        return this.repository.execute(id, action, undefined, position);
      const wild = this.forage.get(action.node);
      const node = wild ?? RESOURCES.find((n) => n.id === action.node);
      if (!node || Math.hypot(node.x - position.x, node.y - position.y) > 72)
        throw new Error('Recurso fora de alcance.');
      return this.serial(`node:${node.id}`, async () => {
        if (wild && !this.forage.get(node.id))
          throw new Error('Recurso indisponível.');
        const current = getPosition();
        if (!current || Math.hypot(node.x - current.x, node.y - current.y) > 72)
          throw new Error('Recurso fora de alcance.');
        if ((this.cooldowns.get(node.id) ?? 0) > Date.now())
          throw new Error('Recurso se recuperando. Aguarde.');
        const result = await this.repository.execute(
          id,
          action,
          undefined,
          current,
          node,
        );
        if (wild) this.forage.collect(node.id, Date.now());
        else if (node.kind !== 'tree')
          this.cooldowns.set(node.id, Date.now() + 5000);
        return result;
      });
    });
  }
  quests(id: string) {
    return this.repository.quests().list(id);
  }
  private stateFor(snapshot: GameplaySnapshot): RogueState {
    return (
      this.rogue.states.get(snapshot.characterId) ??
      readRogueState(snapshot.rogueState, snapshot.energy)
    );
  }
  private withRogue(snapshot: GameplaySnapshot): GameplaySnapshot {
    if (snapshot.class !== 'rogue') return snapshot;
    const state = this.stateFor(snapshot);
    this.rogue.commit(snapshot.characterId, state);
    return {
      ...snapshot,
      rogueState: state,
      energy: Math.floor(rogueEnergy(state, Date.now())),
    };
  }
  private requireDaggers(snapshot: GameplaySnapshot) {
    const weapon = equippedWeapon(snapshot.equipment);
    if (
      !weapon ||
      !['daggers', 'iron_daggers', 'wood_daggers', 'bone_daggers'].includes(
        weapon,
      )
    )
      throw new RogueActionError('Equipe suas adagas.');
    return weapon;
  }
  private startRogue(event: RogueAbilityEvent) {
    const previous = this.rogueEvents.get(event.actorId);
    if (previous)
      this.rogueFeedback?.({
        ...previous,
        phase: 'cancel',
        reason: 'Nova ação autorizada.',
        serverTime: event.serverTime,
      });
    this.rogueEvents.set(event.actorId, event);
    this.rogueFeedback?.(event);
  }
  cancelRogue(id: string, reason: string) {
    const event = this.rogueEvents.get(id);
    if (event)
      this.rogueFeedback?.({
        ...event,
        phase: 'cancel',
        reason,
        serverTime: Date.now(),
      });
    this.rogueEvents.delete(id);
    this.rogue.clearEffects(id);
  }
  private async rogueSkill(
    id: string,
    action: Extract<GameAction, { kind: 'skill' }> & { skillId: RogueSkillId },
    snapshot: GameplaySnapshot,
    getPosition: () => RoguePosition | undefined,
    onStrike?: (event: CombatFeedback) => void,
  ): Promise<GameplaySnapshot> {
    const perform = async () => {
      const now = Date.now();
      const position = getPosition();
      if (!position) throw new RogueActionError('Entre na vila para agir.');
      const weapon = this.requireDaggers(snapshot);
      const state = this.stateFor(snapshot);
      const next = this.rogueAbilities.prepare(
        action.skillId,
        state,
        position,
        now,
      );
      let destination = { x: position.x, y: position.y };
      let strike: CombatFeedback | undefined;
      let reward: Parameters<GameplayRepository['execute']>[2];
      let damage = 0;
      let animation: RogueAbilityEvent['animation'] = action.skillId;
      if (action.skillId === 'shadow_strike') {
        const monster =
          action.targetId && this.monstersManager.get(action.targetId);
        if (!monster || monster.state === 'dead' || monster.health <= 0)
          throw new RogueActionError('Selecione um monstro vivo.');
        const distance = Math.hypot(
          monster.x - position.x,
          monster.y - position.y,
        );
        if (distance > ROGUE_SKILLS.shadow_strike.range)
          throw new RogueActionError('Monstro fora de alcance.');
        if (!rogueLineOfSight(position, monster))
          throw new RogueActionError('Obstáculo entre você e o alvo.');
        destination = rogueSweep(
          position,
          monster.x - position.x,
          monster.y - position.y,
          Math.min(ROGUE_CONFIG.strikeAdvance, Math.max(0, distance - 32)),
        );
        const { attack } = calculateCharacterStats(
          snapshot.equipment,
          WEAPON_DAMAGE[weapon],
          snapshot.attributes,
          snapshot.talents,
        );
        const agility = snapshot.attributes?.agility ?? 0;
        const isCrit =
          Math.random() <
          Math.min(0.45, ROGUE_CONFIG.baseCritChance + 0.1 + agility * 0.01);
        const ambush = state.stealthUntil > now;
        if (ambush) animation = 'backstab';
        damage = Math.round(
          (attack + agility * ROGUE_CONFIG.agilityDamage) *
            ROGUE_SKILLS.shadow_strike.damageMultiplier *
            (ambush ? ROGUE_CONFIG.ambushMultiplier : 1) *
            (isCrit ? ROGUE_CONFIG.critMultiplier : 1),
        );
        const lethal = damage >= monster.health;
        if (lethal)
          reward = {
            item: monster.drop.itemId,
            quantity: monster.drop.quantity,
            profession: 'warrior',
            xp: monster.xp,
            monster: monster.kind,
            weapon,
          };
        strike = {
          kind: 'strike',
          attackerId: id,
          monsterId: monster.id,
          weapon,
          origin: destination,
          dashFrom: position,
          x: monster.x,
          y: monster.y,
          amount: Math.min(damage, monster.health),
          lethal,
          isCrit,
          skillId: action.skillId,
          rogueAnimation: animation,
        };
        next.stealthUntil = 0;
      } else if (action.skillId === 'shadow_step') {
        const [dx, dy] = facingVector(position.direction);
        destination = rogueSweep(position, dx!, dy!, ROGUE_CONFIG.dashDistance);
        if (
          Math.hypot(destination.x - position.x, destination.y - position.y) < 2
        )
          throw new RogueActionError('Caminho bloqueado.');
        next.dodgeUntil = now + ROGUE_CONFIG.dodgeDurationMs;
      } else if (action.skillId === 'poisoned_blades')
        next.poisonUntil = now + ROGUE_CONFIG.poisonDurationMs;
      else {
        next.smoke = {
          x: position.x,
          y: position.y,
          until: now + ROGUE_CONFIG.smokeDurationMs,
        };
        next.stealthUntil = now + ROGUE_CONFIG.stealthDurationMs;
      }
      // A confirmação no banco precede qualquer efeito sobre o mundo.
      const result = await this.commitCombat(
        strike?.kind === 'strike' ? strike : undefined,
        id,
        action,
        reward,
        { ...destination, direction: position.direction },
        undefined,
        undefined,
        next,
      );
      this.rogue.commit(id, next);
      if (strike?.kind === 'strike') {
        this.monstersManager.takeDamage(strike.monsterId, damage, id);
        if (!strike.lethal && next.poisonUntil > now)
          this.rogue.poison(id, strike.monsterId, now, weapon);
      }
      this.startRogue({
        phase: 'start',
        actorId: id,
        actionId: action.id,
        skillId: action.skillId,
        animation,
        serverTime: now,
        durationMs: action.skillId === 'shadow_step' ? 420 : 600,
        direction: position.direction,
        origin: position,
        destination,
      });
      if (strike) onStrike?.(strike);
      return result;
    };
    return action.skillId === 'shadow_strike'
      ? this.serial(`monster:${action.targetId}`, perform)
      : perform();
  }
  async tickRogue(
    now: number,
    getPosition: (id: string) => RoguePosition | undefined,
    onStrike: (event: CombatFeedback) => void,
    onSnapshot: (snapshot: GameplaySnapshot) => void,
  ) {
    for (const [id, event] of this.rogueEvents)
      if (now >= event.serverTime + event.durationMs) {
        this.rogueEvents.delete(id);
        this.rogueFeedback?.({ ...event, phase: 'end', serverTime: now });
      }
    if (this.tickingPoison) return;
    this.tickingPoison = true;
    try {
      for (const [key, poison] of this.rogue.poisons) {
        if (poison.nextAt > now) continue;
        await this.serial(poison.ownerId, () =>
          this.serial(`monster:${poison.targetId}`, async () => {
            if (this.rogue.poisons.get(key) !== poison) return;
            const position = getPosition(poison.ownerId);
            const monster = this.monstersManager.get(poison.targetId);
            if (
              !position ||
              position.health === 0 ||
              !monster ||
              monster.health <= 0 ||
              monster.state === 'return'
            ) {
              this.rogue.poisons.delete(key);
              return;
            }
            const snapshot = await this.repository.execute(poison.ownerId);
            const lethal = poison.damage >= monster.health;
            const reward: Parameters<GameplayRepository['execute']>[2] = lethal
              ? {
                  item: monster.drop.itemId,
                  quantity: monster.drop.quantity,
                  profession: 'warrior',
                  xp: monster.xp,
                  monster: monster.kind,
                  weapon: poison.weapon,
                  authoritativeStrike: true,
                }
              : undefined;
            const result = await this.commitCombat(
              monster,
              poison.ownerId,
              {
                kind: 'attack',
                id: crypto.randomUUID(),
                revision: snapshot.revision,
                targetId: monster.id,
              },
              reward,
              position,
            );
            const amount = Math.min(poison.damage, monster.health);
            this.monstersManager.takeDamage(
              monster.id,
              poison.damage,
              poison.ownerId,
            );
            poison.remaining--;
            poison.nextAt = now + ROGUE_CONFIG.poisonTickMs;
            if (lethal || poison.remaining <= 0) this.rogue.poisons.delete(key);
            onStrike({
              kind: 'strike',
              attackerId: poison.ownerId,
              monsterId: monster.id,
              weapon: null,
              origin: position,
              x: monster.x,
              y: monster.y,
              amount,
              lethal,
              periodic: true,
              skillId: 'poisoned_blades',
            });
            onSnapshot(this.withRogue(result));
          }),
        );
      }
    } finally {
      this.tickingPoison = false;
    }
  }
  private questAt(raw: unknown, position: { x: number; y: number }) {
    const parsed = QuestCommandSchema.safeParse(raw);
    if (!parsed.success) throw new Error('Comando de missão inválido.');
    const questId = parsed.data.questId;
    const npc = NPCS.find((n) => n.id === QUESTS[questId]?.giverNpcId);
    if (!npc || Math.hypot(npc.x - position.x, npc.y - position.y) > 72)
      throw new Error('Aproxime-se do Ancião Eldrin.');
    return questId;
  }
  acceptQuest(
    id: string,
    raw: unknown,
    getPosition: () => { x: number; y: number } | undefined,
  ) {
    return this.serial(id, async () => {
      const position = getPosition();
      if (!position) throw new Error('Entre na vila para agir.');
      const questId = this.questAt(raw, position);
      await this.repository.quests().accept(id, questId);
      return this.repository.execute(id);
    });
  }
  turnInQuest(
    id: string,
    raw: unknown,
    getPosition: () => { x: number; y: number } | undefined,
  ) {
    return this.serial(id, async () => {
      const position = getPosition();
      if (!position) throw new Error('Entre na vila para agir.');
      const questId = this.questAt(raw, position);
      await this.repository.quests().turnIn(id, questId);
      return this.repository.execute(id);
    });
  }
}
