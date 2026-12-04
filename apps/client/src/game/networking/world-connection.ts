import { Client, type Room } from '@colyseus/sdk';
import {
  ITEMS,
  isMageSkill,
  isWarriorSkill,
  type WorldState,
  type GameplaySnapshot,
  type CombatFeedback,
  type WorldWarriorMotion,
  type WorldWarriorStatus,
  type PartyCommand,
  type PartyState,
  type ChatSendInput,
  type CharacterQuestState,
} from '@aetheria/shared';
import { gameBridge } from '../managers/game-bridge';
import { request, RequestError } from './api';
import { movement } from './movement';
import { unlockCombatAudio } from '../combat-audio';
import { rememberConfirmedPlanting } from '../farming-preferences';
const connectionErrors: Record<string, string> = {
  ALREADY_CONNECTED: 'Personagem já conectado em outra janela.',
  INVALID_SESSION: 'Sessão inválida. Crie uma nova identidade local.',
  PERSISTENCE_UNAVAILABLE: 'Banco de dados indisponível. Tente novamente.',
  INVALID_JOIN: 'Não foi possível validar a entrada na vila.',
  AUTH_NOT_CONFIGURED: 'Autenticação indisponível neste ambiente.',
};
const connectionMessage = (message?: string) =>
  (message && connectionErrors[message]) ||
  'Não foi possível conectar à vila. Tente novamente.';
export class WorldConnection {
  private room?: Room<WorldState>;
  private disposed = false;
  private lastAction?: Record<string, unknown>;
  private actionTimeout?: ReturnType<typeof setTimeout>;
  refresh() {
    if (gameBridge.getSnapshot().status === 'connected')
      this.room?.send('sync');
  }
  sendParty(command: PartyCommand) {
    if (gameBridge.getSnapshot().status !== 'connected') return;
    gameBridge.update({ partyError: null });
    this.room?.send('party', command);
  }
  sendChat(text: string, channel: ChatSendInput['channel'] = 'local') {
    if (this.disposed || gameBridge.getSnapshot().status !== 'connected')
      return;
    this.room?.send('chat', { text, channel });
  }
  action(payload: Record<string, unknown>) {
    const current = gameBridge.getSnapshot();
    if (
      current.status !== 'connected' ||
      current.actionPending ||
      current.questPending ||
      !current.gameplay
    )
      return;
    if (payload.kind === 'attack') unlockCombatAudio();
    this.lastAction = {
      ...payload,
      id: crypto.randomUUID(),
      revision: current.gameplay.revision,
    };
    this.retryAction();
  }
  retryAction() {
    if (!this.lastAction || gameBridge.getSnapshot().status !== 'connected')
      return;
    gameBridge.update({ actionPending: true, gameplayError: null });
    if (this.actionTimeout) clearTimeout(this.actionTimeout);
    this.actionTimeout = setTimeout(() => {
      if (gameBridge.getSnapshot().actionPending) {
        gameBridge.update({ actionPending: false });
      }
    }, 1500);
    this.room?.send('action', this.lastAction);
  }
  async connect(token: string) {
    gameBridge.update({ status: 'connecting', error: null });
    movement.reset();
    gameBridge.update({
      gameplay: undefined,
      activityLog: [],
      chatMessages: [],
      gameplayError: null,
      actionPending: false,
      questPending: false,
      quests: undefined,
      plots: undefined,
      farmTarget: undefined,
      resources: undefined,
      forage: undefined,
      combatText: undefined,
      combatAt: undefined,
      warriorCombat: undefined,
      partyState: undefined,
      partyError: null,
      partyPlayers: undefined,
      selfSessionId: undefined,
    });
    try {
      const reservation = (await request(
        '/api/world/seat',
        token,
      )) as Parameters<Client['consumeSeatReservation']>[0];
      if (this.disposed) return;
      const client = new Client(
        `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/socket`,
      );
      const room = await client.consumeSeatReservation<WorldState>(reservation);
      if (this.disposed) {
        await room.leave();
        return;
      }
      room.reconnection.enabled = true;
      room.reconnection.maxRetries = 12;
      room.reconnection.maxDelay = 2000;
      this.room = room;
      room.onMessage('partyState', (partyState: PartyState) => {
        if (!this.disposed) gameBridge.update({ partyState, selfSessionId: room.sessionId });
      });
      room.onMessage('partyError', (partyError: string) => {
        if (!this.disposed) gameBridge.update({ partyError });
      });
      room.onMessage('partyFeedback', (feedback: string) => {
        if (!this.disposed) gameBridge.update({ partyError: null, feedback, feedbackAt: Date.now() });
      });
      room.onMessage('partyReward', ({ gameplay, quests }: {
        gameplay: GameplaySnapshot; quests: CharacterQuestState[];
      }) => {
        const current = gameBridge.getSnapshot().gameplay;
        if (this.disposed || !current || current.characterId !== gameplay.characterId ||
            current.revision >= gameplay.revision) return;
        gameBridge.update({ gameplay, quests });
      });
      room.onMessage('warriorMotion', (motion: WorldWarriorMotion) => {
        if (!this.disposed) gameBridge.warriorMotion?.(motion, motion.sessionId === room.sessionId);
      });
      room.onMessage('warriorStatus', (warriorCombat: WorldWarriorStatus) => {
        if (!this.disposed) gameBridge.update({ warriorCombat });
      });
      gameBridge.warriorSend = input => {
        if (!this.disposed && gameBridge.getSnapshot().status === 'connected') room.send('warriorInput', input);
      };
      room.onMessage('rogueAbility', (event: import('@aetheria/shared').RogueAbilityEvent) => {
        if (this.disposed) return;
        const session = [...room.state.players].find(([, player]) => player.characterId === event.actorId)?.[0];
        const local = session === room.sessionId;
        if (local && event.phase === 'start' && (event.origin.x !== event.destination.x || event.origin.y !== event.destination.y)) {
          movement.pending = []; movement.position = { ...event.destination };
        }
        gameBridge.rogueFeedback?.(event, local, session);
      });
      room.onMessage(
        'plots',
        (plots: import('@aetheria/shared').FarmSnapshot[]) => {
          if (!this.disposed) gameBridge.update({ plots });
        },
      );
      room.onMessage(
        'resources',
        (resources: import('@aetheria/shared').ResourceStates) => {
          if (!this.disposed) gameBridge.update({ resources });
        },
      );
      room.onMessage(
        'forage',
        (forage: import('@aetheria/shared').ForageNode[]) => {
          if (!this.disposed) gameBridge.update({ forage });
        },
      );
      room.onMessage(
        'monsters',
        (monsters: import('@aetheria/shared').MonsterSnapshot[]) => {
          if (!this.disposed) gameBridge.update({ monsters });
        },
      );
      room.onMessage(
        'quests',
        (quests: import('@aetheria/shared').CharacterQuestState[]) => {
          if (!this.disposed)
            gameBridge.update({ quests, questPending: false });
        },
      );
      room.onMessage('gameplay', (snapshot: GameplaySnapshot) => {
        if (this.disposed) return;
        const old = gameBridge.getSnapshot().gameplay;
        if (old && snapshot.revision > old.revision) {
          if (this.lastAction)
            rememberConfirmedPlanting(this.lastAction, old, snapshot);
          if (
            gameBridge.getSnapshot().actionPending &&
            this.lastAction &&
            this.lastAction.kind !== 'attack' &&
            this.lastAction.kind !== 'equip' &&
            this.lastAction.kind !== 'unequip' &&
            this.lastAction.kind !== 'warrior_build' &&
            !(
              this.lastAction.kind === 'skill' &&
              typeof this.lastAction.skillId === 'string' &&
              (this.lastAction.skillId === 'cleave' || isMageSkill(this.lastAction.skillId) || isWarriorSkill(this.lastAction.skillId))
            )
          )
            gameBridge.animateCharacter?.(this.lastAction);
          const balances = new Map<keyof typeof ITEMS, number>();
          for (const { itemId, quantity } of old.inventory)
            balances.set(itemId, (balances.get(itemId) ?? 0) - quantity);
          for (const { itemId, quantity } of snapshot.inventory)
            balances.set(itemId, (balances.get(itemId) ?? 0) + quantity);
          const gains = (Object.keys(ITEMS) as (keyof typeof ITEMS)[])
            .map((id) => ({ id, n: balances.get(id) ?? 0 }))
            .filter(
              (g) =>
                g.n > 0 &&
                (!ITEMS[g.id].tool ||
                  (g.id === 'sword' && gameBridge.getSnapshot().questPending)),
            );
          if (gains.length)
            gameBridge.update({
              feedback: gains
                .map((g) => `+${g.n} ${ITEMS[g.id].name}`)
                .join(' · '),
              feedbackAt: Date.now(),
            });
        }
        if (!old || snapshot.revision >= old.revision)
          gameBridge.update({
            gameplay: snapshot,
            actionPending: false,
            gameplayError: gameBridge.getSnapshot().actionPending
              ? null
              : gameBridge.getSnapshot().gameplayError,
          });
      });
      room.onMessage('combat', (event: CombatFeedback) => {
        if (this.disposed) return;
        const characterId =
          event.kind === 'strike' ? event.attackerId : event.playerId;
        const local =
          room.state.players.get(room.sessionId)?.characterId === characterId;
        const attackerSession =
          (event.kind === 'strike' || event.kind === 'heal' || event.kind === 'barrier' || event.kind === 'warrior') && !local
            ? [...room.state.players].find(
                ([, player]) => player.characterId === characterId,
              )?.[0]
            : undefined;
        gameBridge.combatFeedback?.(event, local, attackerSession);
        if (!local) return;
        const source = 'source' in event ? event.source : undefined;
        const combatText =
          event.kind === 'warrior'
            ? event.skillId === 'bulwark' ? 'Muralha ativa' : `Provocação · ${event.amount} monstros`
            : event.kind === 'strike'
            ? event.lethal
              ? 'Alvo derrotado'
              : `${event.amount} de dano causado`
            : event.kind === 'hurt'
              ? `${event.amount} de dano recebido`
              : event.kind === 'dodge'
                ? 'Esquivou do ataque'
                : event.kind === 'parry'
                  ? 'Aparo! Ataque para contra-atacar'
                  : event.kind === 'block'
                    ? `Bloqueio · ${event.amount} de dano · E para rebater`
                : event.kind === 'barrier'
                  ? 'Barreira Arcana ativa'
                  : event.kind === 'absorb'
                    ? `${event.amount} de dano absorvido`
                    : `${event.skillId === 'heal_pillar' ? 'Pilar Celestial' : source === 'skill' ? 'Primeiros Socorros' : source === 'food' ? ITEMS.roasted_turnip.name : 'Fogueira'} · +${event.amount} de vida`;
        gameBridge.update({ combatText, combatAt: Date.now() });
      });
      room.onMessage('gameplayError', (message: string) => {
        if (this.disposed) return;
        gameBridge.update({
          gameplayError: message,
          actionPending: false,
          questPending: false,
        });
        room.send('sync');
      });
      room.onMessage(
        'chat',
        (message: import('@aetheria/shared').ChatMessage) => {
          if (this.disposed) return;
          gameBridge.pushChatMessage(message);
        },
      );
      room.send('sync');
      movement.send = (input) => room.send('move', input);
      const questCommand = (
        kind: 'quest:accept' | 'quest:turn_in',
        questId: string,
      ) => {
        const current = gameBridge.getSnapshot();
        if (
          this.disposed ||
          current.status !== 'connected' ||
          current.actionPending ||
          current.questPending
        )
          return;
        gameBridge.update({ questPending: true, gameplayError: null });
        room.send(kind, { questId });
      };
      gameBridge.acceptQuest = (questId) =>
        questCommand('quest:accept', questId);
      gameBridge.turnInQuest = (questId) =>
        questCommand('quest:turn_in', questId);
      room.onDrop(() => {
        if (this.disposed) return;
        movement.send = undefined;
        movement.pending = [];
        gameBridge.update({
          status: 'connecting',
          warriorCombat: undefined,
          error: 'Reconectando à vila…',
        });
      });
      room.onReconnect(() => {
        if (this.disposed) return;
        movement.pending = [];
        movement.reconcile(room.state, room.sessionId);
        movement.send = (input) => room.send('move', input);
        const self = room.state.players.get(room.sessionId);
        gameBridge.update({
          status: 'connected',
          error: null,
          health: self?.health ?? 100,
          maxHealth: self?.maxHealth ?? 100,
        });
        room.send('sync');
      });
      const applyState = (state: WorldState) => {
        if (this.disposed) return;
        movement.reconcile(state, room.sessionId);
        const self = state.players.get(room.sessionId);
        if (!this.disposed)
          gameBridge.update({
            players: state.players.size,
            selfSessionId: room.sessionId,
            partyPlayers: [...state.players].flatMap(([sessionId, player]) =>
              player.connected ? [{ sessionId, name: player.name }] : []),
            health: self?.health ?? 100,
            maxHealth: self?.maxHealth ?? 100,
            energy: self?.energy ?? 100,
            stealthUntil: self?.stealthUntil ?? 0,
            poisonUntil: self?.poisonUntil ?? 0,
            foodBuff: self?.foodBuff ?? '',
            foodBuffUntil: self?.foodBuffUntil ?? 0,
            deadUntil: self?.deadUntil ?? 0,
          });
      };
      room.onStateChange(applyState);
      if (room.state?.players?.has(room.sessionId)) applyState(room.state);
      gameBridge.update({
        status: 'connected',
        players: room.state?.players?.size ?? 0,
      });
      room.onLeave(() => {
        if (this.disposed) return;
        movement.send = undefined;
        movement.pending = [];
        movement.remotes.clear();
        if (!this.disposed)
          gameBridge.update({
            status: 'offline',
            warriorCombat: undefined,
            partyState: undefined,
            partyPlayers: undefined,
            players: 0,
            error: 'Conexão encerrada. Entre novamente na vila.',
          });
      });
      room.onError((_code, message) => {
        if (!this.disposed)
          gameBridge.update({
            status: 'error',
            error: connectionMessage(message),
          });
      });
    } catch (error) {
      if (!this.disposed)
        gameBridge.update({
          status: 'error',
          players: 0,
          error:
            error instanceof RequestError
              ? error.message
              : connectionMessage(
                  error instanceof Error ? error.message : undefined,
                ),
        });
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.actionTimeout) clearTimeout(this.actionTimeout);
    movement.send = undefined;
    movement.pending = [];
    movement.remotes.clear();
    if (this.room) void this.room.leave();
    gameBridge.acceptQuest = undefined;
    gameBridge.turnInQuest = undefined;
    gameBridge.warriorSend = undefined;
    gameBridge.update({
      status: 'offline',
      players: 0,
      quests: undefined,
      questPending: false,
      warriorCombat: undefined,
    });
  }
}
