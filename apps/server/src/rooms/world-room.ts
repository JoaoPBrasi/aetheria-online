import { Room, ServerError, type Client } from '@colyseus/core';
import {
  JoinWorldSchema,
  MAX_PLAYERS,
  PlayerPresence,
  WorldState,
  MovementQueue,
  canStand,
  moveInWorld,
  WorldWarriorInputSchema,
  WARRIOR_EQUIPPED_SKILLS_ONLY,
  WARRIOR_BUILD_ERROR,
  WARRIOR_BUILD_IN_COMBAT,
  WARRIOR_BUILD_LOCK_MS,
  WORLD_SPAWN,
  isNearRestCampfire,
  ROASTED_TURNIP_HEAL,
  BASE_MOVEMENT_SPEED,
  FOOD_BUFF_DURATION_MS,
  activeFoodBuff,
  isFoodBuff,
  ChatSendSchema,
  ITEMS,
  PartyCommandSchema,
  CHAT_COOLDOWN_MS,
  type ChatMessage,
  type CombatFeedback,
  type CharacterSummary,
  calculateCharacterStats,
  equippedWeapon,
  type CharacterAttributes,
  ROGUE_CONFIG,
  MAGE_CONFIG,
  absorbMageDamage,
} from '@aetheria/shared';
import { RogueActionError } from '../services/RogueAbilitySystem.js';
import type { IdentityRepository } from '../repositories/identity-repository.js';
import type { PresenceRegistry } from '../services/presence-registry.js';
import { AppError } from '../services/errors.js';
import type { GameplayService } from '../services/gameplay-service.js';
import { WorldWarriorCombat } from '../services/world-warrior-combat.js';
import { PartyError, PartyManager } from '../services/party-manager.js';
const PARTY_REWARD_RANGE = 320;

export class WorldRoom extends Room<{
  state: WorldState;
  client: Client<{ auth: CharacterSummary }>;
}> {
  private inputs = new Map<string, MovementQueue>();
  private warriorCombat = new Map<string, WorldWarriorCombat>();
  private warriorStatus = new Map<string, string>();
  private warriorLimits = new Map<string, { second: number; count: number }>();
  private warriorBuilding = new Set<string>();
  private lastSync = new Map<string, number>();
  private lastCombat = new Map<string, number>();
  private eating = new Set<string>();
  private mageBarriers = new Map<string, { remaining: number; until: number }>();
  private lastChat = new Map<string, number>();
  private lastPartyCommand = new Map<string, number>();
  private partyStates = new Map<string, string>();
  private parties = new PartyManager((sessionId) => {
    const player = this.state?.players.get(sessionId);
    return player && { sessionId, name: player.name, connected: player.connected,
      health: player.health, maxHealth: player.maxHealth };
  });
  private pendingSaves = new Map<
    string,
    { x: number; y: number; direction: string }
  >();
  private characterStats = new Map<string, CharacterAttributes>();
  private broadcastMonsters?: ReturnType<GameplayService['monsters']>;
  private reconnecting = new Map<
    string,
    ReturnType<WorldRoom['allowReconnection']>
  >();
  constructor(
    private identities: IdentityRepository,
    private leases: PresenceRegistry,
    private devIdentity: boolean,
    private gameplay: GameplayService,
  ) {
    super();
  }
  onCreate() {
    this.gameplay.partyHunt = (characterId, at) => {
      const actor = [...this.state.players].find(([, player]) => player.characterId === characterId && player.connected);
      const group = actor && this.parties.rewardGroup(actor[0]);
      if (!group) return;
      const members = group.members.flatMap((id) => {
        const player = this.state.players.get(id);
        return player ? [player] : [];
      });
      const allies = members.filter((player) =>
        player.characterId !== characterId && player.connected && player.health > 0 &&
        Math.hypot(player.x - at.x, player.y - at.y) <= PARTY_REWARD_RANGE,
      );
      return {
        key: group.key,
        allies: allies.map((player) => player.characterId),
        order: members.map((player) => player.characterId),
        lootMode: group.lootMode,
      };
    };
    this.gameplay.partyLootResult = (result, participants) => {
      const names = new Map([...this.state.players.values()].map((player) => [player.characterId, player.name]));
      const winner = names.get(result.winnerId) ?? 'Aventureiro';
      const dice = result.rolls.map(({ characterId, value }) => `${names.get(characterId) ?? 'Aventureiro'} ${value}`);
      const rule = result.mode === 'dice' ? 'Dados livres' : 'Prioridade para quem não possui';
      const message: ChatMessage = {
        id: crypto.randomUUID(),
        sessionId: '',
        characterId: '',
        author: 'Saque do grupo',
        channel: 'system',
        text: `${winner} ganhou ${result.quantity} × ${ITEMS[result.itemId].name}. ${rule} · ${dice.join(' · ')}.`,
        createdAt: Date.now(),
      };
      for (const client of this.clients) {
        const player = this.state.players.get(client.sessionId);
        if (player?.connected && participants.includes(player.characterId)) client.send('chat', message);
      }
    };
    this.gameplay.partyRewards = (allies) => {
      for (const [sessionId, player] of this.state.players)
        if (player.connected && allies.includes(player.characterId)) {
          void Promise.all([this.gameplay.sync(player.characterId), this.gameplay.quests(player.characterId)])
            .then(([gameplay, quests]) => {
              this.clients.find(client => client.sessionId === sessionId)?.send('partyReward', { gameplay, quests });
            })
            .catch(() => undefined);
        }
    };
    this.gameplay.rogueFeedback = (event) => {
      if (event.phase === 'start') {
        for (const [sessionId, player] of this.state.players) if (player.characterId === event.actorId) {
          player.x = event.destination.x; player.y = event.destination.y;
          if (event.origin.x !== event.destination.x || event.origin.y !== event.destination.y) this.inputs.get(sessionId)?.clear();
          break;
        }
      }
      this.broadcast('rogueAbility', event);
    };
    this.maxClients = MAX_PLAYERS;
    this.autoDispose = false;
    this.setState(new WorldState());
    this.setPatchRate(100);
    this.maxMessagesPerSecond = 60;
    this.onMessage('sync', async (client) => {
      if (Date.now() - (this.lastSync.get(client.sessionId) ?? 0) < 500) return;
      this.lastSync.set(client.sessionId, Date.now());
      const p = this.state.players.get(client.sessionId);
      if (!p?.connected) return;
      client.send('partyState', this.parties.stateFor(client.sessionId));
      try {
        client.send('gameplay', await this.gameplay.sync(p.characterId));
        client.send('resources', await this.gameplay.resources());
        client.send('forage', this.gameplay.forage.nodes());
        client.send('plots', await this.gameplay.plots());
        client.send('monsters', this.gameplay.monsters());
        client.send('quests', await this.gameplay.quests(p.characterId));
      } catch {
        client.send('gameplayError', 'Banco indisponível. Tente novamente.');
      }
    });
    this.onMessage('party', (client, raw: unknown) => {
      const id = client.sessionId;
      if (!this.state.players.get(id)?.connected) return;
      const now = Date.now();
      if (now - (this.lastPartyCommand.get(id) ?? 0) < 200) return;
      this.lastPartyCommand.set(id, now);
      const parsed = PartyCommandSchema.safeParse(raw);
      if (!parsed.success) {
        client.send('partyError', 'Comando de grupo inválido.');
        return;
      }
      try {
        this.parties.command(id, parsed.data, now);
        if (parsed.data.kind === 'invite')
          client.send('partyFeedback', 'Convite enviado.');
      } catch (error) {
        client.send('partyError', error instanceof PartyError ? error.message : 'Não foi possível atualizar o grupo.');
      }
      this.publishParties(now);
    });
    this.onMessage('chat', (client, raw: unknown) => {
      const p = this.state.players.get(client.sessionId);
      if (!p?.connected) return;

      const now = Date.now();
      const last = this.lastChat.get(client.sessionId) ?? 0;
      if (now - last < CHAT_COOLDOWN_MS) {
        client.send(
          'gameplayError',
          'Aguarde um momento antes de enviar outra mensagem.',
        );
        return;
      }

      const parsed = ChatSendSchema.safeParse(raw);
      if (!parsed.success) {
        client.send(
          'gameplayError',
          parsed.error.issues[0]?.message ?? 'Mensagem inválida.',
        );
        return;
      }

      const group = parsed.data.channel === 'party' ? this.parties.memberIds(client.sessionId) : [];
      if (parsed.data.channel === 'party' && !group.length) {
        client.send('partyError', 'Entre em um grupo para usar esse canal.');
        return;
      }
      this.lastChat.set(client.sessionId, now);

      const message: ChatMessage = {
        id: crypto.randomUUID(),
        sessionId: client.sessionId,
        characterId: p.characterId,
        author: p.name,
        channel: parsed.data.channel,
        text: parsed.data.text,
        createdAt: now,
        mapId: this.state.mapId || 'brumavale',
        x: p.x,
        y: p.y,
      };

      // Chat Geral transmite para todo o servidor; Chat Local transmite apenas para quem está no mesmo mapa
      if (parsed.data.channel === 'global') {
        this.broadcast('chat', message);
      } else {
        for (const clientItem of this.clients) {
          const clientPlayer = this.state.players.get(clientItem.sessionId);
          if (clientPlayer?.connected && (message.channel !== 'party' || group.includes(clientItem.sessionId))) {
            clientItem.send('chat', message);
          }
        }
      }
    });
    this.onMessage('action', async (client, raw: unknown) => {
      const id = client.sessionId;
      const p = this.state.players.get(id);
      if (!p?.connected) return;
      const changingBuild = !!raw && typeof raw === 'object' && 'kind' in raw && raw.kind === 'warrior_build';
      if (changingBuild) {
        if (this.warriorBuilding.has(id) || this.warriorCombat.get(id)?.busy ||
            Date.now() - (this.lastCombat.get(id) ?? 0) < WARRIOR_BUILD_LOCK_MS ||
            this.gameplay.monstersManager.threatens(p.characterId)) {
          client.send('gameplayError', WARRIOR_BUILD_IN_COMBAT);
          return;
        }
        this.warriorBuilding.add(id);
      }
      if (p.class === 'warrior' && raw && typeof raw === 'object' && 'kind' in raw &&
          (raw.kind === 'attack' || raw.kind === 'skill')) {
        client.send('gameplayError', raw.kind === 'attack' ? 'Use a mira livre para atacar.' : WARRIOR_EQUIPPED_SKILLS_ONLY);
        return;
      }
      let startedEating = false;
      try {
        const snapshot = await this.gameplay.act(
          p.characterId,
          raw,
          () => {
            if (!p.connected || !this.state.players.has(client.sessionId))
              return undefined;
            return { x: p.x, y: p.y, direction: p.direction, health: p.health };
          },
          (event) => {
            if (this.state.players.has(client.sessionId))
              this.lastCombat.set(client.sessionId, Date.now());
            if (event.kind === 'heal' && event.source === 'skill') {
              const amount = Math.min(p.maxHealth - p.health, event.amount);
              p.health += amount;
              event = { ...event, amount };
            }
            if (event.kind === 'barrier' && p.connected && p.health > 0)
              this.mageBarriers.set(client.sessionId, {
                remaining: event.amount, until: Date.now() + MAGE_CONFIG.barrierDurationMs,
              });
            this.sendCombat(event);
          },
          (food) => {
            if (!p.connected || !this.state.players.has(client.sessionId))
              throw new Error('Entre na vila para agir.');
            if (p.health <= 0) throw new Error('Aguarde o renascimento.');
            if (isFoodBuff(food))
              return () => {
                p.foodBuff = food;
                p.foodBuffUntil = Date.now() + FOOD_BUFF_DURATION_MS;
              };
            if (p.health >= p.maxHealth)
              throw new Error('Sua vida já está cheia.');
            this.eating.add(client.sessionId);
            startedEating = true;
            return () => {
              const amount = Math.min(
                ROASTED_TURNIP_HEAL,
                p.maxHealth - p.health,
              );
              p.health += amount;
              if (amount > 0)
                this.sendCombat({
                  kind: 'heal',
                  source: 'food',
                  playerId: p.characterId,
                  x: p.x,
                  y: p.y,
                  amount,
                });
            };
          },
        );
        if (changingBuild && snapshot.warriorBuild && this.state.players.get(id) === p)
          this.getWarrior(id).setBuild(snapshot.warriorBuild);
        client.send('gameplay', snapshot);
        const stats = calculateCharacterStats(
          snapshot.equipment,
          undefined,
          snapshot.attributes,
          snapshot.talents,
          snapshot.warriorBuild,
        );
        this.characterStats.set(p.characterId, stats);
        p.maxHealth = stats.maxHealth;
        p.weapon = equippedWeapon(snapshot.equipment) ?? '';
        if (p.health > p.maxHealth) p.health = p.maxHealth;
        if (
          raw &&
          typeof raw === 'object' &&
          'kind' in raw &&
          raw.kind === 'gather'
        ) {
          this.broadcast('forage', this.gameplay.forage.nodes());
          this.broadcast('resources', await this.gameplay.resources());
        }
        client.send('quests', await this.gameplay.quests(p.characterId));
        if (
          raw &&
          typeof raw === 'object' &&
          'kind' in raw &&
          raw.kind === 'farm'
        )
          this.broadcast('plots', await this.gameplay.plots());
        if (
          raw &&
          typeof raw === 'object' &&
          'kind' in raw &&
          (raw.kind === 'attack' || raw.kind === 'skill')
        )
          this.publishMonsters();
      } catch (error) {
        const safe = [
          'Parcela fora de alcance.',
          'Esta parcela pertence a outro jogador.',
          'Equipe a enxada.',
          'A parcela já está preparada ou plantada.',
          'Limite de quatro parcelas por personagem.',
          'Prepare a parcela primeiro.',
          'Prepare a terra e escolha uma cultura.',
          'Sementes insuficientes.',
          'Equipe o regador.',
          'Plante primeiro; cada cultura precisa de uma rega.',
          'Cultura inválida.',
          'A cultura ainda não está pronta.',
          'Colha antes de liberar a parcela.',
          'Comando inválido.',
          'Aguarde a operação anterior.',
          'Entre na vila para agir.',
          'Recurso fora de alcance.',
          'Recurso se recuperando. Aguarde.',
          'Estado desatualizado. Tente novamente.',
          'Inventário cheio.',
          'Escolha outro slot.',
          'Quantidade indisponível.',
          'Para trocar, mova a pilha inteira.',
          'Limite da pilha excedido.',
          'Escolha uma ferramenta.',
          'Escolha um nabo assado.',
          'Sua vida já está cheia.',
          'Recurso indisponível.',
          'Equipe a ferramenta adequada.',
          'Receita desconhecida.',
          'Estação de trabalho desconhecida.',
          'Estação incorreta para esta receita.',
          'Estação de trabalho fora de alcance.',
          'Materiais insuficientes.',
          'Monstro não encontrado.',
          'Monstro já derrotado.',
          'Monstro fora de alcance.',
          'Aguarde o golpe anterior.',
          'Investimento de talento indisponível.',
          WARRIOR_EQUIPPED_SKILLS_ONLY,
          WARRIOR_BUILD_ERROR,
          'Sem pontos de atributo.',
          'Atributo no grau máximo.',
        ];
        client.send(
          'gameplayError',
          error instanceof RogueActionError || (error instanceof Error && safe.includes(error.message))
            ? error.message
            : 'Banco indisponível. A operação não foi confirmada.',
        );
      } finally {
        if (startedEating) this.eating.delete(client.sessionId);
        if (changingBuild) this.warriorBuilding.delete(id);
      }
    });
    this.clock.setInterval(() => {
      void this.flushPositions();
    }, 30000);
    this.onMessage('move', (client, message: unknown) => {
      if (this.state.players.get(client.sessionId)?.connected)
        this.inputs.get(client.sessionId)?.accept(message);
    });
    this.onMessage('warriorInput', (client, message: unknown) => {
      const id = client.sessionId;
      const player = this.state.players.get(id);
      if (!player?.connected || player.class !== 'warrior' || player.health <= 0 ||
          this.eating.has(id) || this.warriorBuilding.has(id)) return;
      const now = Date.now();
      const second = Math.floor(now / 1000);
      let limit = this.warriorLimits.get(id);
      if (!limit || limit.second !== second) {
        limit = { second, count: 0 };
        this.warriorLimits.set(id, limit);
      }
      if (++limit.count > 40) return;
      const result = WorldWarriorInputSchema.safeParse(message);
      if (result.success) this.getWarrior(id).receive(result.data, now);
    });
    for (const kind of ['quest:accept', 'quest:turn_in'] as const) {
      this.onMessage(kind, async (client, raw: unknown) => {
        const player = this.state.players.get(client.sessionId);
        if (!player?.connected) return;
        const position = () =>
          player.connected && this.state.players.has(client.sessionId)
            ? { x: player.x, y: player.y, direction: player.direction }
            : undefined;
        try {
          if (kind === 'quest:accept') {
            client.send(
              'gameplay',
              await this.gameplay.acceptQuest(
                player.characterId,
                raw,
                position,
              ),
            );
          } else {
            client.send(
              'gameplay',
              await this.gameplay.turnInQuest(
                player.characterId,
                raw,
                position,
              ),
            );
          }
          client.send('quests', await this.gameplay.quests(player.characterId));
        } catch (error) {
          const safe = [
            'Comando de missão inválido.',
            'Aproxime-se do Ancião Eldrin.',
            'Entre na vila para agir.',
            'Você ainda não aceitou esta missão.',
            'Você ainda não cumpriu todos os objetivos da missão.',
            'Conclua Primeiros Passos em Brumavale para aceitar esta missão.',
            'Inventário cheio.',
          ];
          client.send(
            'gameplayError',
            error instanceof Error && safe.includes(error.message)
              ? error.message
              : 'Não foi possível confirmar a missão. Tente novamente.',
          );
        }
      });
    }
    let monsterBroadcastCounter = 0;
    this.setSimulationInterval(() => {
      const now = Date.now();
      for (const [id, barrier] of this.mageBarriers)
        if (barrier.until <= now) this.mageBarriers.delete(id);
      if (this.gameplay.forage.tick(Date.now()))
        this.broadcast('forage', this.gameplay.forage.nodes());
      for (const [id, player] of this.state.players) {
        if (!player.connected) continue;
        const warrior = player.class === 'warrior' ? this.getWarrior(id) : undefined;
        if (player.health <= 0) {
          this.inputs.get(id)?.clear();
          warrior?.cancel();
          if (now < player.deadUntil) continue;
          player.health = player.maxHealth; player.deadUntil = 0;
          player.x = WORLD_SPAWN.x; player.y = WORLD_SPAWN.y;
          this.broadcast('rogueAbility', { phase: 'start', actorId: player.characterId, actionId: crypto.randomUUID(), animation: 'respawn', serverTime: now, durationMs: 500, direction: player.direction, origin: { x: player.x, y: player.y }, destination: { x: player.x, y: player.y } });
        }
        const rogue = this.gameplay.rogue.states.get(player.characterId);
        if (player.foodBuff && player.foodBuffUntil <= now) {
          player.foodBuff = '';
          player.foodBuffUntil = 0;
        }
        if (rogue && player.class === 'rogue') {
          player.energy = Math.floor(this.gameplay.rogue.energy(player.characterId, now));
          player.stealthUntil = rogue.stealthUntil;
          player.poisonUntil = rogue.poisonUntil;
        }
        const meal = activeFoodBuff(player.foodBuff, player.foodBuffUntil, now);
        const stealthSpeed = player.class === 'rogue' && player.stealthUntil > now
          ? ROGUE_CONFIG.stealthSpeed : 1;
        player.movementSpeed =
          (this.characterStats.get(player.characterId)?.movementSpeed ?? BASE_MOVEMENT_SPEED) *
          stealthSpeed * (meal?.speedMultiplier ?? 1);
        if (warrior) {
          warrior.tick(now, (motion) => {
            this.lastCombat.set(id, now);
            this.broadcast('warriorMotion', { ...motion, sessionId: id });
          }, (strike) => {
            const present = () => player.connected && player.health > 0 && this.state.players.get(id) === player;
            return this.gameplay.directionalWarriorStrike(player.characterId,
              { x: player.x, y: player.y, direction: player.direction, health: player.health }, strike, present,
              (event, snapshot) => {
                this.lastCombat.set(id, Date.now());
                this.sendCombat(event);
                this.publishMonsters();
                const peer = this.clients.find(item => item.sessionId === id);
                if (peer && snapshot) {
                  peer.send('gameplay', snapshot);
                  void this.gameplay.quests(player.characterId).then(quests => peer.send('quests', quests)).catch(() => undefined);
                }
              });
          }, (effect) => {
            if (effect.tauntRadius) {
              this.gameplay.monstersManager.taunt(
                player.characterId,
                { x: player.x, y: player.y },
                effect.tauntRadius,
                effect.tauntDurationMs ?? 4000,
              );
              this.publishMonsters();
            }
            if (effect.shieldHealthRatio) {
              const amount = warrior.activateShield(
                Math.max(10, Math.round(player.maxHealth * effect.shieldHealthRatio)),
                effect.shieldDurationMs ?? 4000,
                now,
              );
              if (amount > 0) {
                this.sendCombat({
                  kind: 'barrier',
                  playerId: player.characterId,
                  x: player.x,
                  y: player.y,
                  amount,
                  skillId: 'iron_bastion',
                });
              }
            }
          });
          const motion = warrior.movement(now);
          player.warriorGuarding = warrior.guarding(now);
          player.movementSpeed *= motion.multiplier;
          if (motion.advance) {
            const { aim, seconds, speed } = motion.advance;
            for (let remaining = seconds; remaining > 0; remaining -= 0.05) {
              Object.assign(player, moveInWorld(player.x, player.y, Math.cos(aim), Math.sin(aim), remaining, speed));
            }
          }
          this.publishWarrior(id, warrior);
        }
        const next = this.inputs
          .get(id)
          ?.step(player.x, player.y, player.movementSpeed);
        if (next) {
          player.x = next.x;
          player.y = next.y;
          player.ack = next.seq;
          if (next.direction && !player.warriorGuarding) player.direction = next.direction;
        }
        if (warrior && player.warriorGuarding) {
          const x = Math.cos(warrior.aim), y = Math.sin(warrior.aim);
          player.direction = Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
        }
      }

      const playerTargets = new Map<
        string,
        import('../services/monster-manager.js').PlayerTarget
      >();
      for (const [sessionId, p] of this.state.players) {
        if (!p.connected) continue;
        playerTargets.set(p.characterId, {
          sessionId,
          characterId: p.characterId,
          x: p.x,
          y: p.y,
          health: p.health,
          connected: p.connected,
          directional: p.class === 'warrior',
          perceptionRange: p.stealthUntil > now ? ROGUE_CONFIG.detectionRadius : undefined,
        });
      }

      const { playerDamages } = this.gameplay.monstersManager.tick(
        0.05,
        playerTargets,
        now,
        [...this.gameplay.rogue.states.values()].flatMap((state) => state.smoke && state.smoke.until > now ? [{ ...state.smoke, radius: ROGUE_CONFIG.smokeRadius }] : []),
      );
      void this.gameplay.tickRogue(now, (characterId) => {
        const p = [...this.state.players.values()].find((player) => player.characterId === characterId && player.connected);
        return p ? { x: p.x, y: p.y, direction: p.direction, health: p.health } : undefined;
      }, (event) => this.sendCombat(event), (snapshot) => {
        const session = [...this.state.players].find(([, player]) => player.characterId === snapshot.characterId)?.[0];
        this.clients.find((client) => client.sessionId === session)?.send('gameplay', snapshot);
        this.publishMonsters();
      }).catch((error: unknown) => { console.error('rogue_tick_failed', error instanceof Error ? error.message : 'unknown'); });
      for (const hit of playerDamages) {
        const player = this.state.players.get(hit.sessionId);
        if (player && player.connected) {
          const stats = this.characterStats.get(player.characterId);
          this.lastCombat.set(hit.sessionId, Date.now());
          const warrior = this.warriorCombat.get(hit.sessionId);
          const defenseResult = warrior?.defend(Math.atan2(hit.origin.y - player.y, hit.origin.x - player.x), !!hit.unblockable, now);
          if (defenseResult === 'parry') {
            this.gameplay.monstersManager.stun(hit.monsterId, 700);
            this.sendCombat({ kind: 'parry', playerId: player.characterId, x: player.x, y: player.y, amount: 0 });
            if (warrior) this.publishWarrior(hit.sessionId, warrior);
            continue;
          }
          if (defenseResult === 'dodge' || (this.gameplay.rogue.states.get(player.characterId)?.dodgeUntil ?? 0) > now ||
              (defenseResult !== 'block' && stats?.dodgeChance && Math.random() < stats.dodgeChance)) {
            this.sendCombat({
              kind: 'dodge',
              playerId: player.characterId,
              x: player.x,
              y: player.y,
              amount: 0,
            });
            continue;
          }
          const meal = activeFoodBuff(player.foodBuff, player.foodBuffUntil, now);
          const defense = (stats?.defense ?? 0) + (meal?.defense ?? 0);
          const barrier = this.mageBarriers.get(hit.sessionId);
          let guardianAura = 0;
          for (const allyId of this.parties.memberIds(hit.sessionId)) {
            if (allyId === hit.sessionId) continue;
            const ally = this.state.players.get(allyId);
            if (!ally?.connected || ally.health <= 0 || ally.class !== 'warrior') continue;
            if (Math.hypot(ally.x - player.x, ally.y - player.y) > 180) continue;
            const allyReduction = this.warriorCombat.get(allyId)?.guardianAuraReduction(now) ?? 0;
            if (allyReduction > guardianAura) guardianAura = allyReduction;
          }
          const rawGuardedDamage = Math.max(1, Math.round(hit.damage - defense));
          const auraReducedDamage = guardianAura > 0
            ? Math.max(1, Math.round(rawGuardedDamage * (1 - guardianAura)))
            : rawGuardedDamage;
          const afterBlockDamage = defenseResult === 'block'
            ? Math.max(1, Math.round(auraReducedDamage * (warrior?.blockDamageMultiplier(now) ?? 0.2)))
            : auraReducedDamage;
          const afterLastStandDamage = warrior
            ? Math.max(1, Math.round(afterBlockDamage * warrior.lastStandReduction(player.health, player.maxHealth)))
            : afterBlockDamage;
          const warriorShield = warrior?.absorbShield(afterLastStandDamage, now) ?? { damage: afterLastStandDamage, absorbed: 0 };
          if (warriorShield.absorbed > 0) {
            this.sendCombat({
              kind: 'absorb',
              playerId: player.characterId,
              x: player.x,
              y: player.y,
              amount: warriorShield.absorbed,
              skillId: 'iron_bastion',
            });
          }
          const impact = absorbMageDamage(warriorShield.damage, barrier, now);
          if (barrier && impact.remaining > 0) barrier.remaining = impact.remaining;
          else if (barrier) this.mageBarriers.delete(hit.sessionId);
          if (impact.absorbed > 0) this.sendCombat({
            kind: 'absorb', playerId: player.characterId, x: player.x, y: player.y,
            amount: impact.absorbed, skillId: 'arcane_barrier',
          });
          const finalDamage = impact.damage;
          if (defenseResult === 'block' && warrior) {
            const healAmount = warrior.consumeLastStandBlockHeal(player.health, player.maxHealth, now);
            if (healAmount > 0) {
              player.health += healAmount;
              this.sendCombat({
                kind: 'heal',
                source: 'skill',
                playerId: player.characterId,
                x: player.x,
                y: player.y,
                amount: healAmount,
                skillId: 'last_stand',
              });
            }
          }
          if (finalDamage === 0) {
            if (warrior) this.publishWarrior(hit.sessionId, warrior);
            continue;
          }
          this.gameplay.rogue.breakStealth(player.characterId);
          if (defenseResult !== 'block') warrior?.hurt();
          this.sendCombat({
            kind: defenseResult === 'block' ? 'block' : 'hurt',
            playerId: player.characterId,
            x: player.x,
            y: player.y,
            amount: Math.min(finalDamage, player.health),
          });
          player.health = Math.max(0, player.health - finalDamage);
          if (player.health <= 0) {
            warrior?.cancel();
            player.warriorGuarding = false;
            player.bulwarkUntil = 0;
            this.gameplay.cancelRogue(player.characterId, 'Personagem derrotado.');
            player.deadUntil = now + ROGUE_CONFIG.respawnDelayMs;
            this.broadcast('rogueAbility', { phase: 'start', actorId: player.characterId, actionId: crypto.randomUUID(), animation: 'death', serverTime: now, durationMs: ROGUE_CONFIG.respawnDelayMs, direction: player.direction, origin: { x: player.x, y: player.y }, destination: { x: player.x, y: player.y } });
            this.inputs.get(hit.sessionId)?.clear();
            const client = this.clients.find(
              (c) => c.sessionId === hit.sessionId,
            );
            client?.send(
              'gameplayError',
              'Você foi derrotado e retornou à praça de Brumavale.',
            );
          }
          if (warrior) this.publishWarrior(hit.sessionId, warrior);
        }
      }

      monsterBroadcastCounter++;
      if (monsterBroadcastCounter % 20 === 0) this.restoreAtCamp();
      if (monsterBroadcastCounter % 2 === 0) {
        this.publishMonsters();
        this.parties.expire(now);
        this.publishParties(now);
      }
    }, 50);
  }
  private publishParties(now = Date.now()) {
    for (const client of this.clients) {
      const id = client.sessionId;
      if (!this.state.players.get(id)?.connected) continue;
      const state = this.parties.stateFor(id, now);
      const key = JSON.stringify(state);
      if (this.partyStates.get(id) === key) continue;
      this.partyStates.set(id, key);
      client.send('partyState', state);
    }
  }
  private publishMonsters() {
    const snapshot = this.gameplay.monsters();
    if (snapshot === this.broadcastMonsters) return;
    this.broadcastMonsters = snapshot;
    this.broadcast('monsters', snapshot);
  }
  private getWarrior(id: string) {
    let combat = this.warriorCombat.get(id);
    if (!combat) {
      combat = new WorldWarriorCombat();
      this.warriorCombat.set(id, combat);
    }
    return combat;
  }
  private publishWarrior(id: string, combat: WorldWarriorCombat) {
    const key = JSON.stringify(combat.status);
    if (this.warriorStatus.get(id) === key) return;
    this.warriorStatus.set(id, key);
    this.clients.find(item => item.sessionId === id)?.send('warriorStatus', combat.status);
  }
  private sendCombat(event: CombatFeedback) {
    this.broadcast('combat', event);
  }
  private restoreAtCamp() {
    const now = Date.now();
    for (const [sessionId, player] of this.state.players) {
      if (
        !player.connected ||
        player.health <= 0 ||
        this.eating.has(sessionId) ||
        player.health >= player.maxHealth ||
        now - (this.lastCombat.get(sessionId) ?? 0) < 4_000 ||
        !isNearRestCampfire(player) ||
        this.gameplay.monstersManager.threatens(player.characterId)
      )
        continue;
      const amount = Math.min(8, player.maxHealth - player.health);
      player.health += amount;
      this.sendCombat({
        kind: 'heal',
        playerId: player.characterId,
        x: player.x,
        y: player.y,
        amount,
      });
    }
  }
  async onAuth(client: Client, options: unknown) {
    if (!this.devIdentity) throw new ServerError(503, 'AUTH_NOT_CONFIGURED');
    const parsed = JoinWorldSchema.safeParse(options);
    if (!parsed.success) throw new ServerError(400, 'INVALID_JOIN');
    try {
      const character = await this.identities.loadCharacter(parsed.data.token);
      const previousSession = this.leases.acquire(
        character.id,
        client.sessionId,
        true,
      );
      if (previousSession && previousSession !== client.sessionId) {
        const oldPlayer = this.state.players.get(previousSession);
        if (oldPlayer) {
          oldPlayer.connected = false;
          this.pendingSaves.set(character.id, {
            x: oldPlayer.x,
            y: oldPlayer.y,
            direction: oldPlayer.direction,
          });
          this.state.players.delete(previousSession);
        }
        this.reconnecting.get(previousSession)?.reject(false);
        this.clients.find((c) => c.sessionId === previousSession)?.leave(4001);
      }
      return character;
    } catch (error) {
      if (error instanceof AppError)
        throw new ServerError(error.status, error.code);
      console.error('world_auth_failed');
      throw new ServerError(503, 'PERSISTENCE_UNAVAILABLE');
    }
  }
  async onJoin(client: Client, _options: unknown, character: CharacterSummary) {
    if (this.leases.getActive(character.id) !== client.sessionId)
      throw new ServerError(409, 'ALREADY_CONNECTED');
    const recovery = this.pendingSaves.get(character.id);
    let snapshot: import('@aetheria/shared').GameplaySnapshot | undefined;
    try {
      if (recovery) {
        snapshot = await this.gameplay.save(character.id, recovery);
        if (this.pendingSaves.get(character.id) === recovery)
          this.pendingSaves.delete(character.id);
      } else snapshot = await this.gameplay.sync(character.id);
    } catch {
      this.leases.release(character.id, client.sessionId);
      throw new ServerError(503, 'PERSISTENCE_UNAVAILABLE');
    }
    if (this.leases.getActive(character.id) !== client.sessionId)
      throw new ServerError(409, 'ALREADY_CONNECTED');
    const player = new PlayerPresence();
    player.characterId = character.id;
    player.class = character.class;
    player.energy = snapshot?.energy ?? 100;
    player.stealthUntil = snapshot?.rogueState?.stealthUntil ?? 0;
    player.poisonUntil = snapshot?.rogueState?.poisonUntil ?? 0;
    player.name = character.name;
    player.appearance = character.appearance;
    player.clothingColor = character.clothingColor;
    player.hairColor = character.hairColor;
    player.skinColor = character.skinColor;
    player.eyeColor = character.eyeColor ?? '#2b4d59';
    player.hairStyle = character.hairStyle;
    player.gender = character.gender ?? 'male';
    const stats = calculateCharacterStats(
      snapshot?.equipment ?? [],
      undefined,
      snapshot?.attributes,
      snapshot?.talents,
      snapshot?.warriorBuild,
    );
    this.characterStats.set(character.id, stats);
    player.maxHealth = stats.maxHealth;
    player.movementSpeed = stats.movementSpeed;
    player.weapon = equippedWeapon(snapshot?.equipment ?? []) ?? '';
    player.health = Math.min(
      player.maxHealth,
      character.health || player.maxHealth,
    );
    const candidate = recovery ?? character;
    const pos = canStand(candidate.x, candidate.y) ? candidate : WORLD_SPAWN;
    player.x = pos.x;
    player.y = pos.y;
    player.direction = candidate.direction;
    this.inputs.set(client.sessionId, new MovementQueue());
    if (snapshot?.warriorBuild) this.getWarrior(client.sessionId).setBuild(snapshot.warriorBuild);
    this.state.players.set(client.sessionId, player);
    try {
      client.send('plots', await this.gameplay.plots());
      client.send('resources', await this.gameplay.resources());
      client.send('forage', this.gameplay.forage.nodes());
      client.send('monsters', this.gameplay.monsters());
    } catch {
      // Ignora erro eventual de envio imediato; sync regular garante sincronização
    }
  }
  async onLeave(client: Client) {
    this.parties.remove(client.sessionId);
    this.lastPartyCommand.delete(client.sessionId);
    this.partyStates.delete(client.sessionId);
    this.warriorCombat.delete(client.sessionId);
    this.warriorStatus.delete(client.sessionId);
    this.warriorLimits.delete(client.sessionId);
    this.warriorBuilding.delete(client.sessionId);
    this.lastSync.delete(client.sessionId);
    this.lastCombat.delete(client.sessionId);
    this.mageBarriers.delete(client.sessionId);
    this.lastChat.delete(client.sessionId);
    this.inputs.delete(client.sessionId);
    const player = this.state.players.get(client.sessionId);
    if (player) {
      this.gameplay.cancelRogue(player.characterId, 'Saiu da vila.');
      player.connected = false;
      this.publishParties();
      this.characterStats.delete(player.characterId);
      this.pendingSaves.set(player.characterId, {
        x: player.x,
        y: player.y,
        direction: player.direction,
      });
      await this.flushPositions(player.characterId);
      this.gameplay.rogue.states.delete(player.characterId);
      this.leases.release(player.characterId, client.sessionId);
    }
    this.state.players.delete(client.sessionId);
  }
  onDrop(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (
      !player ||
      this.leases.getActive(player.characterId) !== client.sessionId
    )
      return;
    player.connected = false;
    this.publishParties();
    player.warriorGuarding = false;
    this.warriorCombat.get(client.sessionId)?.cancel();
    this.inputs.get(client.sessionId)?.clear();
    const lease = this.allowReconnection(client, 3);
    this.reconnecting.set(client.sessionId, lease);
    void lease.then(
      () => this.reconnecting.delete(client.sessionId),
      () => this.reconnecting.delete(client.sessionId),
    );
  }
  onReconnect(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (player) player.connected = true;
    this.partyStates.delete(client.sessionId);
    this.publishParties();
    this.warriorStatus.delete(client.sessionId);
    this.inputs.get(client.sessionId)?.clear();
  }
  private async flushPositions(onlyId?: string) {
    for (const p of this.state.players.values())
      if (!onlyId || p.characterId === onlyId)
        this.pendingSaves.set(p.characterId, {
          x: p.x,
          y: p.y,
          direction: p.direction,
        });
    await Promise.all(
      [...this.pendingSaves]
        .filter(([id]) => !onlyId || id === onlyId)
        .map(async ([id, pos]) => {
          try {
            const snapshot = await this.gameplay.save(id, pos);
            if (this.pendingSaves.get(id) === pos) this.pendingSaves.delete(id);
            const client = this.clients.find(
              (c) => this.state.players.get(c.sessionId)?.characterId === id,
            );
            client?.send('gameplay', snapshot);
          } catch {
            console.error('position_save_failed');
          }
        }),
    );
  }
  async onDispose() {
    await this.flushPositions();
    for (const [sessionId, player] of this.state.players)
      this.leases.release(player.characterId, sessionId);
  }
}
