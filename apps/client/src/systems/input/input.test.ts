import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DeviceDetector } from './DeviceDetector';
import { GamepadController } from './GamepadController';
import { InputManager } from './InputManager';

class MockWindow {
  innerWidth = 1920;
  innerHeight = 1080;
  listeners = new Map<string, Set<EventListener>>();

  addEventListener(type: string, listener: EventListener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }

  removeEventListener(type: string, listener: EventListener) {
    this.listeners.get(type)?.delete(listener);
  }

  dispatchEvent(event: Event): boolean {
    const fns = this.listeners.get(event.type);
    if (fns) {
      for (const fn of Array.from(fns)) {
        fn(event);
      }
    }
    return true;
  }

  matchMedia(query: string) {
    return {
      matches: query.includes('fine'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
  }
}

class MockEvent {
  constructor(public type: string) {}
}

class MockKeyboardEvent extends MockEvent {
  key: string;
  constructor(type: string, init?: { key?: string }) {
    super(type);
    this.key = init?.key ?? '';
  }
}

class MockPointerEvent extends MockEvent {
  pointerType: string;
  constructor(type: string, init?: { pointerType?: string }) {
    super(type);
    this.pointerType = init?.pointerType ?? 'mouse';
  }
}

describe('DeviceDetector', () => {
  let detector: DeviceDetector;
  let mockWin: MockWindow;

  beforeEach(() => {
    mockWin = new MockWindow();
    vi.stubGlobal('window', mockWin);
    vi.stubGlobal('Event', MockEvent);
    vi.stubGlobal('KeyboardEvent', MockKeyboardEvent);
    vi.stubGlobal('PointerEvent', MockPointerEvent);
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      maxTouchPoints: 0,
      getGamepads: () => [],
    });
    detector = new DeviceDetector();
  });

  afterEach(() => {
    detector.destroy();
    vi.unstubAllGlobals();
  });

  it('deve fornecer um snapshot inicial com propriedades válidas', () => {
    const snap = detector.getSnapshot();
    expect(snap).toBeDefined();
    expect(['desktop', 'mobile', 'tablet']).toContain(snap.deviceType);
    expect(snap.deviceType).toBe('desktop');
    expect(typeof snap.hasTouch).toBe('boolean');
    expect(typeof snap.isCoarsePointer).toBe('boolean');
    expect(typeof snap.isFinePointer).toBe('boolean');
    expect(typeof snap.hasGamepad).toBe('boolean');
    expect(typeof snap.gamepadCount).toBe('number');
    expect(['portrait', 'landscape']).toContain(snap.orientation);
    expect(snap.screenWidth).toBe(1920);
    expect(snap.screenHeight).toBe(1080);
  });

  it('deve notificar subscribers ao invocar evaluate com mudanças de tela', () => {
    const callback = vi.fn();
    const unsubscribe = detector.subscribe(callback);

    mockWin.innerWidth = 500;
    mockWin.innerHeight = 800;
    detector.evaluate();

    expect(callback).toHaveBeenCalled();
    const snap = detector.getSnapshot();
    expect(snap.screenWidth).toBe(500);
    expect(snap.screenHeight).toBe(800);
    expect(snap.orientation).toBe('portrait');

    unsubscribe();
    callback.mockClear();
    detector.evaluate();
    expect(callback).not.toHaveBeenCalled();
  });
});

describe('GamepadController', () => {
  let controller: GamepadController;
  let mockWin: MockWindow;

  beforeEach(() => {
    mockWin = new MockWindow();
    vi.stubGlobal('window', mockWin);
    vi.stubGlobal('Event', MockEvent);
    vi.stubGlobal('KeyboardEvent', MockKeyboardEvent);
    vi.stubGlobal('PointerEvent', MockPointerEvent);
    vi.stubGlobal('navigator', {
      getGamepads: () => [],
    });
    controller = new GamepadController({ deadzone: 0.18, moveThreshold: 0.25 });
  });

  afterEach(() => {
    controller.destroy();
    vi.unstubAllGlobals();
  });

  it('deve iniciar com estado desconectado', () => {
    const snap = controller.getSnapshot();
    expect(snap.connected).toBe(false);
    expect(snap.id).toBe('');
    expect(snap.index).toBeNull();
    expect(snap.axes).toEqual([0, 0, 0, 0]);
    expect(snap.moveVector).toEqual({ x: 0, y: 0 });
  });

  it('deve permitir configurar deadzone analógica', () => {
    controller.setDeadzone(0.3);
    expect(controller.getSnapshot().moveVector).toEqual({ x: 0, y: 0 });
  });

  it('deve registrar conexão de controle via evento gamepadconnected', () => {
    const mockPad = {
      id: 'Xbox 360 Controller (STANDARD GAMEPAD)',
      index: 0,
      connected: true,
      timestamp: 1000,
      mapping: 'standard',
      axes: [0.0, 0.0, 0, 0] as [number, number, number, number],
      buttons: Array.from({ length: 17 }, () => ({
        pressed: false,
        touched: false,
        value: 0,
      })),
    };

    vi.stubGlobal('navigator', {
      getGamepads: () => [mockPad],
    });

    const connectedEvent = new MockEvent('gamepadconnected') as unknown as GamepadEvent;
    Object.defineProperty(connectedEvent, 'gamepad', { value: mockPad });
    mockWin.dispatchEvent(connectedEvent as unknown as Event);

    const snap = controller.getSnapshot();
    expect(snap.connected).toBe(true);
    expect(snap.id).toContain('Xbox 360 Controller');
    expect(snap.index).toBe(0);
  });
});

describe('InputManager', () => {
  let manager: InputManager;
  let mockWin: MockWindow;

  beforeEach(() => {
    mockWin = new MockWindow();
    vi.stubGlobal('window', mockWin);
    vi.stubGlobal('Event', MockEvent);
    vi.stubGlobal('KeyboardEvent', MockKeyboardEvent);
    vi.stubGlobal('PointerEvent', MockPointerEvent);
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      maxTouchPoints: 0,
      getGamepads: () => [],
    });
    manager = new InputManager();
  });

  afterEach(() => {
    manager.destroy();
    vi.unstubAllGlobals();
  });

  it('deve fornecer um snapshot consolidado inicial', () => {
    const snap = manager.getSnapshot();
    expect(snap).toBeDefined();
    expect(['keyboard-mouse', 'touch', 'gamepad']).toContain(
      snap.activeInputMethod,
    );
    expect(snap.device).toBeDefined();
    expect(snap.gamepad).toBeDefined();
  });

  it('deve alternar para keyboard-mouse ao receber evento de teclado', () => {
    manager.setActiveInputMethod('touch');
    expect(manager.getSnapshot().activeInputMethod).toBe('touch');

    mockWin.dispatchEvent(
      new MockKeyboardEvent('keydown', { key: 'w' }) as unknown as Event,
    );
    expect(manager.getSnapshot().activeInputMethod).toBe('keyboard-mouse');
  });

  it('deve alternar para touch ao receber evento touchstart', () => {
    manager.setActiveInputMethod('keyboard-mouse');
    expect(manager.getSnapshot().activeInputMethod).toBe('keyboard-mouse');

    mockWin.dispatchEvent(new MockEvent('touchstart') as unknown as Event);
    expect(manager.getSnapshot().activeInputMethod).toBe('touch');
  });

  it('deve permitir alterar manualmente o método de entrada e notificar subscribers', () => {
    const callback = vi.fn();
    const unsub = manager.subscribe(callback);

    manager.setActiveInputMethod('gamepad');
    expect(manager.getSnapshot().activeInputMethod).toBe('gamepad');
    expect(callback).toHaveBeenCalled();

    unsub();
  });
});
