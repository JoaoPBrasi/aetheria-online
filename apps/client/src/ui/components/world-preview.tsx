import { useEffect, useRef } from 'react';
import type { Cosmetics } from '@aetheria/shared';
export function WorldPreview({ look }: { look?: Cosmetics }) {
  const host = useRef<HTMLDivElement>(null);
  const selectedLook = useRef(look);
  useEffect(() => {
    selectedLook.current = look;
  }, [look]);
  useEffect(() => {
    let disposed = false;
    let destroy: (() => void) | undefined;
    void import('../../game/create-game').then(({ createGame }) => {
      if (disposed || !host.current) return;
      const game = createGame(host.current, () => selectedLook.current);
      const element = host.current;
      const resize = () => {
        if (game.isBooted && element.clientWidth && element.clientHeight)
          game.scale.resize(element.clientWidth, element.clientHeight);
      };
      game.events.once('ready', resize);
      const observer = new ResizeObserver(resize);
      observer.observe(element);
      window.addEventListener('resize', resize);
      window.addEventListener('orientationchange', resize);
      destroy = () => {
        window.removeEventListener('resize', resize);
        window.removeEventListener('orientationchange', resize);
        observer.disconnect();
        game.destroy(true);
      };
    });
    return () => {
      disposed = true;
      destroy?.();
    };
  }, []);
  return (
    <div
      ref={host}
      className="world-preview"
      aria-label="Mundo de Brumavale. Entre na vila e use WASD ou setas para andar."
    />
  );
}
