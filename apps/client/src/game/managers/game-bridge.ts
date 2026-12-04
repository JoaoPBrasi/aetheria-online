import type {
  ChatMessage,
  CombatFeedback,
  GameSnapshot,
  WorldWarriorAction,
  WorldWarriorInput,
  WorldWarriorMotion,
} from '@aetheria/shared';
import { interaction, nearbyFarmTarget } from '@aetheria/shared';
import { gameplayGains } from './gameplay-gains';

export interface ActiveCast {
  id: string;
  label: string;
  icon: string;
  durationMs: number;
  startedAt: number;
  endsAt: number;
  status: 'channeling' | 'completed' | 'interrupted';
  interruptedReason?: string;
  payload?: Record<string, unknown>;
  onComplete?: () => void;
  onCancel?: () => void;
}

/** External store: React receives coarse snapshots, never frame-by-frame updates. */
export class GameBridge {
  warriorCommand?: (action: WorldWarriorAction, useTarget?: boolean) => void;
  warriorSend?: (input: WorldWarriorInput) => void;
  warriorMotion?: (motion: WorldWarriorMotion, local: boolean) => void;
  rogueFeedback?: (event: import('@aetheria/shared').RogueAbilityEvent, local: boolean, sessionId?: string) => void;
  interact?: (
    target?: string,
    options?: {
      fromFarmPanel?: boolean;
      crop?: import('@aetheria/shared').CropId;
    },
  ) => void;
  acceptQuest?: (questId: string) => void;
  turnInQuest?: (questId: string) => void;
  animateCharacter?: (action: Record<string, unknown>) => void;
  combatFeedback?: (
    event: CombatFeedback,
    local: boolean,
    attackerSession?: string,
  ) => void;
  speechBubble?: (message: ChatMessage) => void;
  private snapshot: GameSnapshot = {
    status: 'offline',
    players: 0,
    error: null,
    fps: 0,
    health: 100,
    maxHealth: 100,
    monsters: [],
    chatMessages: [],
    activityLog: [],
    currentTargetId: null,
  };
  private listeners = new Set<() => void>();
  private nearbySnapshot?: GameSnapshot;
  private nearby?: ReturnType<typeof interaction>;
  private activeCast: ActiveCast | null = null;
  private castListeners = new Set<() => void>();

  getSnapshot = () => this.snapshot;
  getNearbyInteraction() {
    const snapshot = this.snapshot;
    if (snapshot === this.nearbySnapshot) return this.nearby;
    const {
      gameplay,
      position,
      plots,
      resources,
      worldTime,
      farmTarget,
      monsters,
      forage,
    } = snapshot;
    this.nearbySnapshot = snapshot;
    this.nearby =
      gameplay && position
        ? interaction(
            gameplay,
            position,
            plots ?? [],
            resources ?? {},
            worldTime ?? 0,
            undefined,
            nearbyFarmTarget(plots ?? [], farmTarget, position),
            monsters,
            forage,
          )
        : undefined;
    return this.nearby;
  }
  subscribe = (callback: () => void) => {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  };
  update(patch: Partial<GameSnapshot>) {
    const keys = Object.keys(patch) as (keyof GameSnapshot)[];
    if (keys.every((key) => Object.is(patch[key], this.snapshot[key]))) return;
    const previous = this.snapshot.gameplay;
    const next = patch.gameplay;
    if (previous && next && previous.characterId === next.characterId && next.revision > previous.revision) {
      const text = gameplayGains(previous, next);
      if (text) {
        patch = {
          ...patch,
          activityLog: [
            ...(this.snapshot.activityLog ?? []).slice(-99),
            { revision: next.revision, createdAt: Date.now(), text },
          ],
        };
      }
    }
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  pushChatMessage(message: ChatMessage) {
    const list = this.snapshot.chatMessages ?? [];
    const next = [...list.slice(-49), message];
    this.update({ chatMessages: next });
    if (message.channel === 'local' || message.channel === 'global')
      this.speechBubble?.(message);
  }

  selectTarget(targetId: string | null) {
    if (this.snapshot.currentTargetId !== targetId) {
      this.update({ currentTargetId: targetId });
    }
  }

  getCast = () => this.activeCast;

  subscribeCast = (callback: () => void) => {
    this.castListeners.add(callback);
    return () => {
      this.castListeners.delete(callback);
    };
  };

  startCast(params: {
    label: string;
    icon: string;
    durationMs: number;
    payload?: Record<string, unknown>;
    onComplete?: () => void;
    onCancel?: () => void;
  }) {
    // Cancela cast anterior se houver
    if (this.activeCast && this.activeCast.status === 'channeling') {
      this.cancelCast('Nova ação iniciada.');
    }
    const now = Date.now();
    const cast: ActiveCast = {
      id: Math.random().toString(36).slice(2, 9),
      label: params.label,
      icon: params.icon,
      durationMs: params.durationMs,
      startedAt: now,
      endsAt: now + params.durationMs,
      status: 'channeling',
      payload: params.payload,
      onComplete: params.onComplete,
      onCancel: params.onCancel,
    };
    this.activeCast = cast;
    this.notifyCast();

    // Timer de conclusão
    setTimeout(() => {
      if (
        this.activeCast &&
        this.activeCast.id === cast.id &&
        this.activeCast.status === 'channeling'
      ) {
        this.activeCast = { ...cast, status: 'completed' };
        this.notifyCast();
        try {
          cast.onComplete?.();
        } finally {
          // Desvanece após pulso de conclusão
          setTimeout(() => {
            if (this.activeCast && this.activeCast.id === cast.id) {
              this.activeCast = null;
              this.notifyCast();
            }
          }, 450);
        }
      }
    }, params.durationMs);
  }

  cancelCast(reason: string = 'Ação interrompida!') {
    if (!this.activeCast || this.activeCast.status !== 'channeling') return;
    const cast = this.activeCast;
    this.activeCast = {
      ...cast,
      status: 'interrupted',
      interruptedReason: reason,
    };
    this.notifyCast();
    cast.onCancel?.();
    setTimeout(() => {
      if (this.activeCast && this.activeCast.id === cast.id) {
        this.activeCast = null;
        this.notifyCast();
      }
    }, 550);
  }

  private notifyCast() {
    this.castListeners.forEach((fn) => fn());
  }
}
export const gameBridge = new GameBridge();
