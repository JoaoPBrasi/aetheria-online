export type DeviceType = 'desktop' | 'mobile' | 'tablet';

export interface DeviceSnapshot {
  deviceType: DeviceType;
  hasTouch: boolean;
  isCoarsePointer: boolean;
  isFinePointer: boolean;
  hasGamepad: boolean;
  gamepadCount: number;
  orientation: 'portrait' | 'landscape';
  screenWidth: number;
  screenHeight: number;
}

export class DeviceDetector {
  private snapshot: DeviceSnapshot;
  private listeners = new Set<() => void>();
  private mediaQueryCoarse?: MediaQueryList;
  private mediaQueryFine?: MediaQueryList;
  private coarseListener?: (e: MediaQueryListEvent) => void;
  private fineListener?: (e: MediaQueryListEvent) => void;
  private resizeListener?: () => void;
  private gamepadConnectListener?: (e: GamepadEvent) => void;
  private gamepadDisconnectListener?: (e: GamepadEvent) => void;
  private initialized = false;

  constructor() {
    this.snapshot = this.computeSnapshot();
    this.init();
  }

  public getSnapshot = (): DeviceSnapshot => {
    return this.snapshot;
  };

  public subscribe = (callback: () => void): (() => void) => {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  };

  public init() {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    // Resize e orientação
    this.resizeListener = () => {
      this.evaluate();
    };
    window.addEventListener('resize', this.resizeListener, { passive: true });
    window.addEventListener('orientationchange', this.resizeListener, {
      passive: true,
    });

    // Ponteiros CSS Media Queries
    if (typeof window.matchMedia === 'function') {
      try {
        this.mediaQueryCoarse = window.matchMedia('(pointer: coarse)');
        this.coarseListener = () => this.evaluate();
        this.mediaQueryCoarse.addEventListener?.('change', this.coarseListener);

        this.mediaQueryFine = window.matchMedia('(pointer: fine)');
        this.fineListener = () => this.evaluate();
        this.mediaQueryFine.addEventListener?.('change', this.fineListener);
      } catch {
        // Ambientes com matchMedia simulado
      }
    }

    // Gamepads
    this.gamepadConnectListener = () => this.evaluate();
    this.gamepadDisconnectListener = () => this.evaluate();
    window.addEventListener('gamepadconnected', this.gamepadConnectListener);
    window.addEventListener(
      'gamepaddisconnected',
      this.gamepadDisconnectListener,
    );

    // Avaliação inicial
    this.evaluate();
  }

  public destroy() {
    if (typeof window === 'undefined') return;
    if (this.resizeListener) {
      window.removeEventListener('resize', this.resizeListener);
      window.removeEventListener('orientationchange', this.resizeListener);
    }
    if (this.mediaQueryCoarse && this.coarseListener) {
      this.mediaQueryCoarse.removeEventListener?.('change', this.coarseListener);
    }
    if (this.mediaQueryFine && this.fineListener) {
      this.mediaQueryFine.removeEventListener?.('change', this.fineListener);
    }
    if (this.gamepadConnectListener) {
      window.removeEventListener(
        'gamepadconnected',
        this.gamepadConnectListener,
      );
    }
    if (this.gamepadDisconnectListener) {
      window.removeEventListener(
        'gamepaddisconnected',
        this.gamepadDisconnectListener,
      );
    }
    this.listeners.clear();
    this.initialized = false;
  }

  private computeSnapshot(): DeviceSnapshot {
    if (typeof window === 'undefined') {
      return {
        deviceType: 'desktop',
        hasTouch: false,
        isCoarsePointer: false,
        isFinePointer: true,
        hasGamepad: false,
        gamepadCount: 0,
        orientation: 'landscape',
        screenWidth: 1920,
        screenHeight: 1080,
      };
    }

    const screenWidth = window.innerWidth || 1024;
    const screenHeight = window.innerHeight || 768;
    const orientation: 'portrait' | 'landscape' =
      screenWidth >= screenHeight ? 'landscape' : 'portrait';

    const hasTouch =
      'ontouchstart' in window ||
      (typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0);

    let isCoarsePointer = false;
    let isFinePointer = true;

    if (typeof window.matchMedia === 'function') {
      try {
        isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
        isFinePointer = window.matchMedia('(pointer: fine)').matches;
      } catch {
        isCoarsePointer = hasTouch;
        isFinePointer = !hasTouch;
      }
    } else {
      isCoarsePointer = hasTouch;
      isFinePointer = !hasTouch;
    }

    let gamepadCount = 0;
    let hasGamepad = false;

    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      try {
        const pads = navigator.getGamepads();
        for (let i = 0; i < pads.length; i++) {
          if (pads[i]) gamepadCount++;
        }
        hasGamepad = gamepadCount > 0;
      } catch {
        hasGamepad = false;
        gamepadCount = 0;
      }
    }

    const userAgent =
      typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    const isTabletUA =
      /ipad|tablet|(android(?!.*mobile))/i.test(userAgent) ||
      (userAgent.includes('Macintosh') && hasTouch && navigator.maxTouchPoints > 1);
    const isMobileUA =
      /mobile|iphone|ipod|android/i.test(userAgent) && !isTabletUA;

    let deviceType: DeviceType = 'desktop';

    if (isTabletUA) {
      deviceType = 'tablet';
    } else if (isMobileUA) {
      deviceType = 'mobile';
    } else if (screenWidth < 768 && (hasTouch || isCoarsePointer)) {
      deviceType = 'mobile';
    } else if (
      screenWidth >= 768 &&
      screenWidth <= 1024 &&
      (hasTouch || isCoarsePointer)
    ) {
      deviceType = 'tablet';
    } else {
      deviceType = 'desktop';
    }

    return {
      deviceType,
      hasTouch,
      isCoarsePointer,
      isFinePointer,
      hasGamepad,
      gamepadCount,
      orientation,
      screenWidth,
      screenHeight,
    };
  }

  public evaluate = () => {
    const next = this.computeSnapshot();
    const prev = this.snapshot;

    const changed =
      prev.deviceType !== next.deviceType ||
      prev.hasTouch !== next.hasTouch ||
      prev.isCoarsePointer !== next.isCoarsePointer ||
      prev.isFinePointer !== next.isFinePointer ||
      prev.hasGamepad !== next.hasGamepad ||
      prev.gamepadCount !== next.gamepadCount ||
      prev.orientation !== next.orientation ||
      prev.screenWidth !== next.screenWidth ||
      prev.screenHeight !== next.screenHeight;

    if (changed) {
      this.snapshot = next;
      this.listeners.forEach((cb) => cb());
    }
  };
}

export const deviceDetector = new DeviceDetector();
