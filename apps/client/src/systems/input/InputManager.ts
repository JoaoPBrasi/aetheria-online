import {
  deviceDetector,
  type DeviceSnapshot,
} from './DeviceDetector';
import {
  gamepadController,
  type GamepadSnapshot,
} from './GamepadController';

export type ActiveInputMethod = 'keyboard-mouse' | 'touch' | 'gamepad';

export interface InputManagerSnapshot {
  activeInputMethod: ActiveInputMethod;
  device: DeviceSnapshot;
  gamepad: GamepadSnapshot;
}

export class InputManager {
  private activeInputMethod: ActiveInputMethod;
  private snapshot: InputManagerSnapshot;
  private listeners = new Set<() => void>();
  private unsubscribeDevice?: () => void;
  private unsubscribeGamepad?: () => void;
  private initialized = false;

  constructor() {
    const initialDevice = deviceDetector.getSnapshot();
    // Define método inicial padrão com base no hardware detectado
    this.activeInputMethod =
      initialDevice.deviceType === 'desktop'
        ? 'keyboard-mouse'
        : initialDevice.hasTouch
          ? 'touch'
          : 'keyboard-mouse';

    this.snapshot = {
      activeInputMethod: this.activeInputMethod,
      device: initialDevice,
      gamepad: gamepadController.getSnapshot(),
    };

    this.init();
  }

  public getSnapshot = (): InputManagerSnapshot => {
    return this.snapshot;
  };

  public subscribe = (callback: () => void): (() => void) => {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  };

  public setActiveInputMethod(method: ActiveInputMethod) {
    if (this.activeInputMethod === method) return;
    this.activeInputMethod = method;
    this.updateSnapshot();
  }

  public init() {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    // Subscrever DeviceDetector
    this.unsubscribeDevice = deviceDetector.subscribe(() => {
      this.updateSnapshot();
    });

    // Subscrever GamepadController
    this.unsubscribeGamepad = gamepadController.subscribe(() => {
      this.updateSnapshot();
    });

    // Conectar callback de atividade do Gamepad
    gamepadController.setOnActivity(() => {
      this.setActiveInputMethod('gamepad');
    });

    // Ouvintes de Teclado e Mouse
    window.addEventListener('keydown', this.handleKeyboardEvent, {
      passive: true,
      capture: true,
    });
    window.addEventListener('mousedown', this.handleMouseEvent, {
      passive: true,
    });
    window.addEventListener('mousemove', this.handleMouseMoveEvent, {
      passive: true,
    });
    window.addEventListener('wheel', this.handleMouseEvent, {
      passive: true,
    });

    // Ouvintes de Toque
    window.addEventListener('touchstart', this.handleTouchEvent, {
      passive: true,
    });
    window.addEventListener('touchmove', this.handleTouchEvent, {
      passive: true,
    });
    window.addEventListener('pointerdown', this.handlePointerEvent, {
      passive: true,
    });
  }

  public destroy() {
    if (typeof window === 'undefined') return;
    this.unsubscribeDevice?.();
    this.unsubscribeGamepad?.();
    gamepadController.setOnActivity(undefined);

    window.removeEventListener('keydown', this.handleKeyboardEvent, {
      capture: true,
    });
    window.removeEventListener('mousedown', this.handleMouseEvent);
    window.removeEventListener('mousemove', this.handleMouseMoveEvent);
    window.removeEventListener('wheel', this.handleMouseEvent);
    window.removeEventListener('touchstart', this.handleTouchEvent);
    window.removeEventListener('touchmove', this.handleTouchEvent);
    window.removeEventListener('pointerdown', this.handlePointerEvent);

    this.listeners.clear();
    this.initialized = false;
  }

  private handleKeyboardEvent = () => {
    this.setActiveInputMethod('keyboard-mouse');
  };

  private handleMouseEvent = () => {
    this.setActiveInputMethod('keyboard-mouse');
  };

  private handleMouseMoveEvent = (e: MouseEvent) => {
    // Apenas se houver movimento real (ignora eventos sintéticos)
    if (e.movementX !== 0 || e.movementY !== 0) {
      this.setActiveInputMethod('keyboard-mouse');
    }
  };

  private handleTouchEvent = () => {
    this.setActiveInputMethod('touch');
  };

  private handlePointerEvent = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      this.setActiveInputMethod('touch');
    } else if (e.pointerType === 'mouse') {
      this.setActiveInputMethod('keyboard-mouse');
    }
  };

  private updateSnapshot() {
    const nextDevice = deviceDetector.getSnapshot();
    const nextGamepad = gamepadController.getSnapshot();

    const changed =
      this.snapshot.activeInputMethod !== this.activeInputMethod ||
      this.snapshot.device !== nextDevice ||
      this.snapshot.gamepad !== nextGamepad;

    if (changed) {
      this.snapshot = {
        activeInputMethod: this.activeInputMethod,
        device: nextDevice,
        gamepad: nextGamepad,
      };
      this.listeners.forEach((cb) => cb());
    }
  }
}

export const inputManager = new InputManager();
