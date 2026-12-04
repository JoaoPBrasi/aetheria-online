import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { GameBridge } from './game-bridge';
import { ITEMS, type GameplaySnapshot } from '@aetheria/shared';

it('registra ganhos confirmados uma vez e ignora itens que só foram equipados', () => {
  const bridge = new GameBridge();
  const initial: GameplaySnapshot = {
    characterId: 'heroi', revision: 1, gold: 50,
    skills: [{ profession: 'warrior', xp: 10 }],
    inventory: [{ index: 0, itemId: 'sword', quantity: 1 }], equipment: [],
  };
  bridge.update({ gameplay: initial });
  expect(bridge.getSnapshot().activityLog).toEqual([]);

  const reward: GameplaySnapshot = {
    ...initial, revision: 2, gold: 53, skills: [{ profession: 'warrior', xp: 25 }],
    inventory: [{ index: 1, itemId: 'slime_goo', quantity: 2 }],
    equipment: [{ slot: 'tool', itemId: 'sword' }],
  };
  bridge.update({ gameplay: reward });
  bridge.update({ gameplay: { ...reward } });
  expect(bridge.getSnapshot().activityLog).toEqual([
    { revision: 2, createdAt: expect.any(Number), text: `+15 XP de Combate · +3 ouro · +2 ${ITEMS.slime_goo.name}` },
  ]);
});

it('registra o saque reservado sem duplicar o ganho na entrega à mochila', () => {
  const bridge = new GameBridge();
  const initial: GameplaySnapshot = {
    characterId: 'heroi', revision: 1, gold: 50, skills: [], inventory: [], equipment: [],
  };
  bridge.update({ gameplay: initial });
  bridge.update({ gameplay: {
    ...initial, revision: 2, pendingLoot: [{ itemId: 'forest_amulet', quantity: 1 }],
  } });
  bridge.update({ gameplay: {
    ...initial, revision: 3, inventory: [{ index: 0, itemId: 'forest_amulet', quantity: 1 }],
  } });
  expect(bridge.getSnapshot().activityLog?.map(({ text }) => text)).toEqual([
    `+1 ${ITEMS.forest_amulet.name} (1 em reserva)`,
  ]);
});

describe('GameBridge - Sistema de Cast e Canalização', () => {
  let bridge: GameBridge;

  beforeEach(() => {
    vi.useFakeTimers();
    bridge = new GameBridge();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('inicia uma canalização com status "channeling"', () => {
    let notified = 0;
    bridge.subscribeCast(() => {
      notified++;
    });

    bridge.startCast({
      label: 'Derrubando Árvore…',
      icon: '🪓',
      durationMs: 2500,
    });

    const cast = bridge.getCast();
    expect(cast).not.toBeNull();
    expect(cast?.label).toBe('Derrubando Árvore…');
    expect(cast?.icon).toBe('🪓');
    expect(cast?.status).toBe('channeling');
    expect(cast?.durationMs).toBe(2500);
    expect(notified).toBeGreaterThan(0);
  });

  it('cancela a canalização ativa e define a razão do cancelamento', () => {
    const onCancel = vi.fn();
    bridge.startCast({
      label: 'Minerando Ferro…',
      icon: '⛏️',
      durationMs: 3000,
      onCancel,
    });

    bridge.cancelCast('Movimento cancelou a ação!');

    const cast = bridge.getCast();
    expect(cast?.status).toBe('interrupted');
    expect(cast?.interruptedReason).toBe('Movimento cancelou a ação!');
    expect(onCancel).toHaveBeenCalledTimes(1);

    // Após 550ms, o cast deve ser limpo do estado
    vi.advanceTimersByTime(600);
    expect(bridge.getCast()).toBeNull();
  });

  it('conclui a canalização com sucesso ao expirar o tempo e executa onComplete', () => {
    const onComplete = vi.fn();
    bridge.startCast({
      label: 'Forjando Espada de Ferro…',
      icon: '🔨',
      durationMs: 3500,
      onComplete,
    });

    expect(bridge.getCast()?.status).toBe('channeling');

    // Avança o tempo até a conclusão
    vi.advanceTimersByTime(3500);
    expect(bridge.getCast()?.status).toBe('completed');
    expect(onComplete).toHaveBeenCalledTimes(1);

    // Após o pulso de 450ms, o cast é removido
    vi.advanceTimersByTime(500);
    expect(bridge.getCast()).toBeNull();
  });

  it('iniciar nova ação enquanto outra canaliza cancela a anterior', () => {
    const cancel1 = vi.fn();
    bridge.startCast({
      label: 'Primeira Ação',
      icon: '🌿',
      durationMs: 2000,
      onCancel: cancel1,
    });

    bridge.startCast({
      label: 'Segunda Ação',
      icon: '🌱',
      durationMs: 1500,
    });

    expect(cancel1).toHaveBeenCalledTimes(1);
    expect(bridge.getCast()?.label).toBe('Segunda Ação');
    expect(bridge.getCast()?.status).toBe('channeling');
  });

  it('armazena mensagens de chat no snapshot e dispara o balão de fala', () => {
    const bubbleSpy = vi.fn();
    bridge.speechBubble = bubbleSpy;

    const msg = {
      id: 'msg-1',
      sessionId: 'session-a',
      characterId: 'char-a',
      author: 'Guerreiro',
      channel: 'local' as const,
      text: 'Olá mundo!',
      createdAt: Date.now(),
    };

    bridge.pushChatMessage(msg);

    const snapshot = bridge.getSnapshot();
    expect(snapshot.chatMessages).toContainEqual(msg);
    expect(bubbleSpy).toHaveBeenCalledWith(msg);
  });

  it('limita o histórico do chat a no máximo 50 mensagens mais recentes', () => {
    for (let i = 1; i <= 60; i++) {
      bridge.pushChatMessage({
        id: `msg-${i}`,
        sessionId: 'session-a',
        characterId: 'char-a',
        author: 'Guerreiro',
        channel: 'local',
        text: `Mensagem ${i}`,
        createdAt: Date.now(),
      });
    }

    const messages = bridge.getSnapshot().chatMessages ?? [];
    expect(messages).toHaveLength(50);
    expect(messages[0]?.id).toBe('msg-11');
    expect(messages[49]?.id).toBe('msg-60');
  });
});

