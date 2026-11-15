import { gameBridge } from '../../game/managers/game-bridge';

export interface GamepadSnapshot {
  connected: boolean;
  id: string;
  index: number | null;
  timestamp: number;
  axes: [number, number, number, number];
  buttons: boolean[];
  moveVector: { x: number; y: number };
}

export interface GamepadControllerOptions {
  deadzone?: number;
  moveThreshold?: number;
}

export class GamepadController {
  private config: Required<GamepadControllerOptions>;
  private snapshot: GamepadSnapshot;
  private listeners = new Set<() => void>();
  private activeKeys = new Set<string>();
  private prevButtonStates: boolean[] = [];
  private rafId: number | null = null;
  private isPolling = false;
  private onActivityCallback?: () => void;

  constructor(options?: GamepadControllerOptions) {
    this.config = {
      deadzone: options?.deadzone ?? 0.18,
      moveThreshold: options?.moveThreshold ?? 0.25,
    };
    this.snapshot = {
      connected: false,
      id: '',
      index: null,
      timestamp: 0,
      axes: [0, 0, 0, 0],
      buttons: [],
      moveVector: { x: 0, y: 0 },
    };
    this.init();
  }

  public getSnapshot = (): GamepadSnapshot => {
    return this.snapshot;
  };

  public subscribe = (callback: () => void): (() => void) => {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  };

  public setOnActivity(callback?: () => void) {
    this.onActivityCallback = callback;
  }

  public setDeadzone(deadzone: number) {
    this.config.deadzone = Math.max(0.01, Math.min(0.9, deadzone));
  }

  public init() {
    if (typeof window === 'undefined') return;

    window.addEventListener('gamepadconnected', this.handleGamepadConnected);
    window.addEventListener(
      'gamepaddisconnected',
      this.handleGamepadDisconnected,
    );

    // Checagem imediata caso o gamepad já esteja conectado
    this.checkInitialGamepad();
  }

  public destroy() {
    if (typeof window === 'undefined') return;
    this.stopPolling();
    this.stopAllKeys();
    window.removeEventListener('gamepadconnected', this.handleGamepadConnected);
    window.removeEventListener(
      'gamepaddisconnected',
      this.handleGamepadDisconnected,
    );
    this.listeners.clear();
  }

  private handleGamepadConnected = (e: GamepadEvent) => {
    const pad = e.gamepad;
    if (!pad) return;
    this.updateConnectedState(pad);
    this.startPolling();
  };

  private handleGamepadDisconnected = (e: GamepadEvent) => {
    if (this.snapshot.index === e.gamepad?.index || this.snapshot.connected) {
      this.stopAllKeys();
      this.snapshot = {
        connected: false,
        id: '',
        index: null,
        timestamp: Date.now(),
        axes: [0, 0, 0, 0],
        buttons: [],
        moveVector: { x: 0, y: 0 },
      };
      this.prevButtonStates = [];
      this.notify();
      this.checkRemainingGamepads();
    }
  };

  private checkInitialGamepad() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function')
      return;
    const pads = navigator.getGamepads();
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (pad && pad.connected) {
        this.updateConnectedState(pad);
        this.startPolling();
        break;
      }
    }
  }

  private checkRemainingGamepads() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function')
      return;
    const pads = navigator.getGamepads();
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (pad && pad.connected) {
        this.updateConnectedState(pad);
        this.startPolling();
        return;
      }
    }
    this.stopPolling();
  }

  private updateConnectedState(pad: Gamepad) {
    this.snapshot = {
      ...this.snapshot,
      connected: true,
      id: pad.id || 'Controle Desconhecido',
      index: pad.index,
      timestamp: Date.now(),
    };
    this.notify();
  }

  private startPolling() {
    if (this.isPolling) return;
    this.isPolling = true;
    this.pollLoop();
  }

  private stopPolling() {
    this.isPolling = false;
    if (this.rafId !== null) {
      if (typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(this.rafId);
      } else {
        clearTimeout(this.rafId);
      }
      this.rafId = null;
    }
  }

  private pollLoop = () => {
    if (!this.isPolling) return;
    this.pollGamepad();
    if (typeof requestAnimationFrame !== 'undefined') {
      this.rafId = requestAnimationFrame(this.pollLoop);
    } else {
      this.rafId = setTimeout(this.pollLoop, 16) as unknown as number;
    }
  };

  private pollGamepad() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function')
      return;

    const pads = navigator.getGamepads();
    let currentPad: Gamepad | null = null;

    if (this.snapshot.index !== null) {
      const padAtIndex = pads[this.snapshot.index];
      if (padAtIndex) {
        currentPad = padAtIndex;
      }
    } else {
      for (let i = 0; i < pads.length; i++) {
        const p = pads[i];
        if (p && p.connected) {
          currentPad = p;
          break;
        }
      }
    }

    if (!currentPad || !currentPad.connected) {
      if (this.snapshot.connected) {
        this.handleGamepadDisconnected({
          gamepad: currentPad,
        } as GamepadEvent);
      }
      return;
    }

    const pad = currentPad;
    const axes: [number, number, number, number] = [
      pad.axes[0] ?? 0,
      pad.axes[1] ?? 0,
      pad.axes[2] ?? 0,
      pad.axes[3] ?? 0,
    ];

    const buttons = pad.buttons.map((b) => b.pressed || b.value > 0.5);

    // 1. Processamento Analógico com Deadzone Radial (Axes 0 e 1)
    const rawX = axes[0];
    const rawY = axes[1];
    const mag = Math.hypot(rawX, rawY);
    let normX = 0;
    let normY = 0;

    if (mag > this.config.deadzone) {
      const scaledMag = Math.min(
        1,
        (mag - this.config.deadzone) / (1 - this.config.deadzone),
      );
      normX = (rawX / mag) * scaledMag;
      normY = (rawY / mag) * scaledMag;
    }

    // 2. D-Pad (Standard Buttons: 12=Up, 13=Down, 14=Left, 15=Right)
    let dpadX = 0;
    let dpadY = 0;
    if (buttons[14]) dpadX -= 1;
    if (buttons[15]) dpadX += 1;
    if (buttons[12]) dpadY -= 1;
    if (buttons[13]) dpadY += 1;

    let finalDx = normX;
    let finalDy = normY;

    if (dpadX !== 0 || dpadY !== 0) {
      const dpadMag = Math.hypot(dpadX, dpadY) || 1;
      finalDx = dpadX / dpadMag;
      finalDy = dpadY / dpadMag;
    }

    // Notificar atividade caso haja entrada
    const hasInputActivity =
      Math.hypot(finalDx, finalDy) > 0.05 ||
      buttons.some((b) => b);

    if (hasInputActivity) {
      this.onActivityCallback?.();
    }

    // 3. Atualizar Movimentação de Teclas ('w', 'a', 's', 'd')
    this.updateMovementKeys(finalDx, finalDy);

    // 4. Mapeamento de Botões de Ação (Edge-trigger: de falso para verdadeiro)
    this.processActionButtons(buttons);

    this.prevButtonStates = [...buttons];

    // Atualiza snapshot
    this.snapshot = {
      connected: true,
      id: pad.id || 'Controle',
      index: pad.index,
      timestamp: Date.now(),
      axes,
      buttons,
      moveVector: { x: finalDx, y: finalDy },
    };
  }

  private updateMovementKeys(dx: number, dy: number) {
    const nextKeys = new Set<string>();
    const threshold = this.config.moveThreshold;

    if (dy < -threshold) nextKeys.add('w');
    if (dy > threshold) nextKeys.add('s');
    if (dx < -threshold) nextKeys.add('a');
    if (dx > threshold) nextKeys.add('d');

    // Despachar keyup para teclas soltas
    for (const key of this.activeKeys) {
      if (!nextKeys.has(key)) {
        window.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
      }
    }

    // Despachar keydown para novas teclas
    for (const key of nextKeys) {
      if (!this.activeKeys.has(key)) {
        window.dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true }),
        );
      }
    }

    this.activeKeys = nextKeys;
  }

  private stopAllKeys() {
    for (const key of this.activeKeys) {
      window.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
    }
    this.activeKeys.clear();
  }

  private processActionButtons(buttons: boolean[]) {
    // Helper para detectar clique (subida de borda)
    const isJustPressed = (btnIndex: number) => {
      const current = Boolean(buttons[btnIndex]);
      const prev = Boolean(this.prevButtonStates[btnIndex]);
      return current && !prev;
    };

    // Botão 0 (A / X): Interação Primária ou Ataque
    if (isJustPressed(0)) {
      const nearby = gameBridge.getNearbyInteraction();
      if (nearby && gameBridge.interact) {
        gameBridge.interact();
      } else {
        this.dispatchKeyStroke(' ');
      }
    }

    // Botão 1 (B / Círculo): Cancelar / Esquiva / Fechar Janela
    if (isJustPressed(1)) {
      this.dispatchKeyStroke('Escape');
    }

    // Botão 2 (X / Quadrado): Habilidade 1
    if (isJustPressed(2)) {
      this.dispatchKeyStroke('1');
    }

    // Botão 3 (Y / Triângulo): Habilidade 2
    if (isJustPressed(3)) {
      this.dispatchKeyStroke('2');
    }

    // Botão 4 (LB / L1): Ciclar Alvo (Tab)
    if (isJustPressed(4)) {
      this.dispatchKeyStroke('Tab');
    }

    // Botão 5 (RB / R1): Habilidade 3
    if (isJustPressed(5)) {
      this.dispatchKeyStroke('3');
    }

    // Botão 6 (LT / L2): Habilidade 4
    if (isJustPressed(6)) {
      this.dispatchKeyStroke('4');
    }

    // Botão 7 (RT / R2): Habilidade 5
    if (isJustPressed(7)) {
      this.dispatchKeyStroke('5');
    }

    // Botão 8 (Back / Select / Share): Mapa / Missões
    if (isJustPressed(8)) {
      this.dispatchKeyStroke('j');
    }

    // Botão 9 (Start / Options): Inventário / Mochila
    if (isJustPressed(9)) {
      this.dispatchKeyStroke('b');
    }
  }

  private dispatchKeyStroke(key: string) {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
  }

  private notify() {
    this.listeners.forEach((cb) => cb());
  }
}

export const gamepadController = new GamepadController();
