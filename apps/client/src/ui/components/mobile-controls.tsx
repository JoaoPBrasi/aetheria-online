import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import { gameBridge } from '../../game/managers/game-bridge';
import { inputManager } from '../../systems/input';

interface MobileControlsProps {
  onGuard?: (held: boolean) => void;
  onDodge?: () => void;
  onInteract?: () => void;
  onAttack?: () => void;
  onCycleTarget?: () => void;
  onToggleMenu?: () => void;
  menuOpen?: boolean;
}

function formatGamepadName(rawName: string): string {
  if (!rawName) return 'Controle Padrão';
  let clean = rawName.replace(/\s*\([^)]*\)/g, '').trim();
  if (!clean || clean.length < 3) clean = rawName;
  if (clean.length > 26) {
    clean = clean.slice(0, 24) + '...';
  }
  return clean;
}

export function MobileControls({
  onGuard,
  onDodge,
  onInteract,
  onAttack,
  onCycleTarget,
  onToggleMenu,
  menuOpen = false,
}: MobileControlsProps) {
  const inputSnapshot = useSyncExternalStore(
    inputManager.subscribe,
    inputManager.getSnapshot,
  );
  const { device, gamepad } = inputSnapshot;

  const [stickPos, setStickPos] = useState({ x: 0, y: 0 });
  const [activeDirection, setActiveDirection] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const padRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const activeKeysRef = useRef(new Set<string>());

  const isTouchOrCoarse =
    device.hasTouch ||
    device.isCoarsePointer ||
    device.deviceType === 'mobile' ||
    device.deviceType === 'tablet';

  const vibrate = (ms = 15) => {
    try {
      if ('vibrate' in navigator) navigator.vibrate(ms);
    } catch {
      // Ignora se não for suportado pelo SO
    }
  };

  const toggleFullscreen = async () => {
    vibrate(20);
    try {
      type FullscreenDoc = Document & {
        webkitFullscreenElement?: Element;
        webkitExitFullscreen?: () => Promise<void>;
      };
      type FullscreenElem = HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      const doc = document as FullscreenDoc;
      const docElem = document.documentElement as FullscreenElem;

      if (docElem.requestFullscreen) {
        if (!doc.fullscreenElement) {
          await docElem.requestFullscreen();
          setIsFullscreen(true);
        } else {
          await doc.exitFullscreen?.();
          setIsFullscreen(false);
        }
      } else if (docElem.webkitRequestFullscreen) {
        if (!doc.webkitFullscreenElement) {
          await docElem.webkitRequestFullscreen();
          setIsFullscreen(true);
        } else {
          await doc.webkitExitFullscreen?.();
          setIsFullscreen(false);
        }
      } else {
        gameBridge.update({
          feedback:
            'No iPhone: Compartilhar ⎋ > "Adicionar à Tela de Início" para tela cheia nativa!',
          feedbackAt: Date.now(),
        });
      }
    } catch {
      gameBridge.update({
        feedback: 'Adicione à Tela de Início para jogar em tela cheia total!',
        feedbackAt: Date.now(),
      });
    }
  };

  const updateKeys = (dx: number, dy: number) => {
    const nextKeys = new Set<string>();
    const threshold = 0.28;

    if (dy < -threshold) nextKeys.add('w');
    if (dy > threshold) nextKeys.add('s');
    if (dx < -threshold) nextKeys.add('a');
    if (dx > threshold) nextKeys.add('d');

    if (nextKeys.size === 0) {
      setActiveDirection(null);
    } else {
      const parts = [];
      if (nextKeys.has('w')) parts.push('N');
      if (nextKeys.has('s')) parts.push('S');
      if (nextKeys.has('d')) parts.push('L');
      if (nextKeys.has('a')) parts.push('O');
      setActiveDirection(parts.join(''));
    }

    for (const key of activeKeysRef.current) {
      if (!nextKeys.has(key)) {
        window.dispatchEvent(new KeyboardEvent('keyup', { key }));
      }
    }
    for (const key of nextKeys) {
      if (!activeKeysRef.current.has(key)) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key }));
      }
    }
    activeKeysRef.current = nextKeys;
  };

  const stopAllKeys = () => {
    for (const key of activeKeysRef.current) {
      window.dispatchEvent(new KeyboardEvent('keyup', { key }));
    }
    activeKeysRef.current.clear();
    setActiveDirection(null);
  };

  useEffect(() => {
    const handleFsChange = () => {
      type FullscreenDoc = Document & { webkitFullscreenElement?: Element };
      const doc = document as FullscreenDoc;
      setIsFullscreen(
        Boolean(document.fullscreenElement || doc.webkitFullscreenElement),
      );
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
      stopAllKeys();
    };
  }, []);

  // Se não estiver em dispositivo de toque ou ponteiro coarse
  if (!isTouchOrCoarse) {
    // Se o Gamepad estiver conectado, exibir indicador elegante no HUD desktop
    if (gamepad.connected) {
      return (
        <div className="mobile-controls-layer">
          <div className="gamepad-indicator" role="status" aria-live="polite">
            <span className="gamepad-indicator-icon">🎮</span>
            <span className="gamepad-indicator-text">
              Controle Conectado: <strong>{formatGamepadName(gamepad.id)}</strong>
            </span>
            <span className="gamepad-indicator-badge">Ativo</span>
          </div>
        </div>
      );
    }
    // Desktop normal sem gamepad: não exibe controles na tela
    return null;
  }

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    isDraggingRef.current = true;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    vibrate(10);
    handlePointerMove(e);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || !padRef.current) return;
    const rect = padRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const rawDx = e.clientX - centerX;
    const rawDy = e.clientY - centerY;
    const maxRadius = rect.width / 2 - 8;

    const dist = Math.hypot(rawDx, rawDy);
    const clampedDist = Math.min(dist, maxRadius);
    const angle = Math.atan2(rawDy, rawDx);

    const visualX = Math.cos(angle) * clampedDist;
    const visualY = Math.sin(angle) * clampedDist;
    setStickPos({ x: visualX, y: visualY });

    const normDx = visualX / maxRadius;
    const normDy = visualY / maxRadius;
    updateKeys(normDx, normDy);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    setStickPos({ x: 0, y: 0 });
    stopAllKeys();
  };

  const handleAttack = () => {
    vibrate(20);
    if (onAttack) {
      onAttack();
    } else {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    }
  };

  const handleInteract = () => {
    vibrate(15);
    if (onInteract) {
      onInteract();
    } else {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }));
    }
  };

  const handleCycleTarget = () => {
    vibrate(10);
    if (onCycleTarget) {
      onCycleTarget();
    } else {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'tab' }));
    }
  };

  return (
    <div className={`mobile-controls-layer ${isVisible ? 'visible' : 'minimized'}`}>
      {/* Indicador de Gamepad Conectado */}
      {gamepad.connected && (
        <div className="gamepad-indicator" role="status" aria-live="polite">
          <span className="gamepad-indicator-icon">🎮</span>
          <span className="gamepad-indicator-text">
            Controle Conectado: <strong>{formatGamepadName(gamepad.id)}</strong>
          </span>
          <span className="gamepad-indicator-badge">Ativo</span>
        </div>
      )}

      {/* Barra de Ferramentas Superior Mobile (Tela Cheia, Controles e Menu) */}
      <div className="mobile-top-bar" aria-label="Utilitários Mobile">
        <button
          type="button"
          className="mobile-utility-btn"
          title={isFullscreen ? 'Sair da Tela Cheia' : 'Modo Tela Cheia Real'}
          aria-label="Alternar Tela Cheia"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void toggleFullscreen();
          }}
          onClick={(e) => {
            e.preventDefault();
            void toggleFullscreen();
          }}
        >
          {isFullscreen ? '⤡' : '⛶'}
        </button>

        <button
          type="button"
          className={`mobile-utility-btn ${isVisible ? 'active' : ''}`}
          title={isVisible ? 'Ocultar Controles Touch' : 'Exibir Controles Touch'}
          aria-label="Alternar Controles de Toque"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (isVisible) stopAllKeys();
            setIsVisible((v) => !v);
          }}
          onClick={(e) => {
            e.preventDefault();
            if (isVisible) stopAllKeys();
            setIsVisible((v) => !v);
          }}
        >
          {isVisible ? '🎮' : '🕹️'}
        </button>

        {onToggleMenu && (
          <button
            type="button"
            className={`mobile-utility-btn ${menuOpen ? 'active' : ''}`}
            title="Menu Rápido (Mochila, Herói, Missões)"
            aria-label="Abrir Menu do Jogo"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              vibrate(10);
              onToggleMenu();
            }}
            onClick={(e) => {
              e.preventDefault();
              vibrate(10);
              onToggleMenu();
            }}
          >
            {menuOpen ? '✕' : '🎒'}
          </button>
        )}
      </div>

      {isVisible && (
        <>
          {/* D-Pad Virtual / Joystick Analógico (Canto Inferior Esquerdo) */}
          <div
            className="mobile-dpad-container"
            aria-label="Controle Direcional de Movimento"
          >
            <div
              ref={padRef}
              className={`mobile-dpad-base ${activeDirection ? 'active' : ''}`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              {/* Indicadores Cardeais em relevo */}
              <span
                className={`cardinal-dir dir-up ${activeDirection?.includes('N') ? 'lit' : ''}`}
              >
                ▲
              </span>
              <span
                className={`cardinal-dir dir-right ${activeDirection?.includes('L') ? 'lit' : ''}`}
              >
                ▶
              </span>
              <span
                className={`cardinal-dir dir-down ${activeDirection?.includes('S') ? 'lit' : ''}`}
              >
                ▼
              </span>
              <span
                className={`cardinal-dir dir-left ${activeDirection?.includes('O') ? 'lit' : ''}`}
              >
                ◀
              </span>

              {/* Botão Analógico Móvel (Knob) */}
              <div
                className="mobile-dpad-knob"
                style={{
                  transform: `translate(${stickPos.x}px, ${stickPos.y}px)`,
                }}
              >
                <div className="knob-core" />
              </div>
            </div>
          </div>

          {/* Botões de Ação Rápida Touch (Canto Inferior Direito) */}
          <div
            className="mobile-actions-container"
            aria-label="Ações Rápidas de Toque"
          >
            {onGuard && (
              <button type="button" className="mobile-action-btn" aria-label="Segurar defesa"
                onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); onGuard(true); }}
                onPointerUp={() => onGuard(false)} onLostPointerCapture={() => onGuard(false)}
                onPointerCancel={() => onGuard(false)}>
                <span className="btn-icon">🛡</span><span className="btn-label">Defesa</span>
              </button>
            )}
            {onDodge && (
              <button type="button" className="mobile-action-btn" onClick={onDodge}>
                <span className="btn-icon">↗</span><span className="btn-label">Esquiva</span>
              </button>
            )}
            {/* Botão de Trocar de Alvo (Tab) */}
            <button
              type="button"
              className="mobile-action-btn btn-target"
              title="Trocar Alvo (Tab)"
              aria-label="Selecionar próximo monstro"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleCycleTarget();
              }}
              onClick={(e) => {
                e.preventDefault();
                handleCycleTarget();
              }}
            >
              <span className="btn-icon">🎯</span>
              <span className="btn-label">Alvo</span>
            </button>

            {/* Botão de Interação (E) */}
            <button
              type="button"
              className="mobile-action-btn btn-interact"
              title="Interagir / Ação (E)"
              aria-label="Interagir com objeto ou recurso"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleInteract();
              }}
              onClick={(e) => {
                e.preventDefault();
                handleInteract();
              }}
            >
              <span className="btn-icon">✋</span>
              <span className="btn-label">Ação (E)</span>
            </button>

            {/* Botão de Ataque Principal (Espaço) */}
            <button
              type="button"
              className="mobile-action-btn btn-attack"
              title="Atacar / Batalhar (Espaço)"
              aria-label="Golpe de Combate"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleAttack();
              }}
              onClick={(e) => {
                e.preventDefault();
                handleAttack();
              }}
            >
              <span className="btn-icon">⚔️</span>
              <span className="btn-label">Atacar</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
