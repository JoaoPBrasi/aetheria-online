import { useEffect, useRef, useState } from 'react';
import type { Cosmetics } from '@aetheria/shared';
import {
  poseAt,
  PLAYER_ANIMATIONS,
  type Facing,
} from '../../game/characters/animation';
import {
  loadPortraitArt,
  portraitFrames,
  loadRogueWeaponPreview,
} from '../../game/characters/portrait-art';

// Cache para imagens das camadas modulares
const modularImageCache = new Map<string, Promise<HTMLImageElement>>();
function loadModularLayerImage(key: string): Promise<HTMLImageElement> {
  if (!modularImageCache.has(key)) {
    const p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => {
        const fallback = new Image();
        fallback.onload = () => resolve(fallback);
        fallback.onerror = () =>
          reject(new Error(`Falha ao carregar camada modular: ${key}`));
        fallback.src = `sprites/modular/${key}.png`;
      };
      img.src = `/sprites/modular/${key}.png`;
    });
    modularImageCache.set(key, p);
  }
  return modularImageCache.get(key)!;
}

const MODULAR_DIRECTION_ROWS: Record<Facing, number> = {
  down: 0,
  right: 1,
  up: 2,
  left: 3,
};

export function CharacterPortrait({
  look,
  direction = 'down',
  walking = false,
  animated = true,
  characterClass,
  weapon,
}: {
  look: Cosmetics;
  direction?: Facing;
  walking?: boolean;
  animated?: boolean;
  characterClass?: string;
  weapon?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let disposed = false;
    let request = 0;
    const target = canvas.current!;
    target.dataset.ready = 'false';

    // Determina se deve usar o renderizador de camadas modulares 64x64
    const isModular = Boolean(
      look.gender || look.outfit || look.weapon || !characterClass,
    );

    if (isModular) {
      const baseKey =
        look.gender === 'female' ? 'base-feminina' : 'base-masculina';
      const outfitKey =
        look.outfit && look.outfit !== 'none'
          ? look.outfit
          : look.outfit === 'none'
            ? null
            : 'roupa-viajante';
      const hairKey =
        look.hairStyle === 'none'
          ? null
          : look.hairStyle === 'short'
            ? 'cabelo-curto'
            : 'rabo-de-cavalo';
      const activeWeapon = look.weapon ?? weapon ?? 'espada';
      const weaponKey =
        activeWeapon && activeWeapon !== 'none' ? activeWeapon : null;

      const layerPromises: [
        Promise<HTMLImageElement>,
        Promise<HTMLImageElement | null>,
        Promise<HTMLImageElement | null>,
        Promise<HTMLImageElement | null>,
      ] = [
        loadModularLayerImage(baseKey),
        outfitKey
          ? loadModularLayerImage(outfitKey).catch(() => null)
          : Promise.resolve(null),
        hairKey
          ? loadModularLayerImage(hairKey).catch(() => null)
          : Promise.resolve(null),
        weaponKey
          ? loadModularLayerImage(weaponKey).catch(() => null)
          : Promise.resolve(null),
      ];

      Promise.all(layerPromises)
        .then(([baseImg, outfitImg, hairImg, weaponImg]) => {
          if (disposed) return;
          setError(false);
          const ctx = target.getContext('2d')!;
          ctx.imageSmoothingEnabled = false;

          const startRow = walking ? 4 : 0;
          const frameCount = walking ? 6 : 4;
          const fps = walking ? 10 : 6;
          const row = startRow + MODULAR_DIRECTION_ROWS[direction];

          const start = performance.now();
          const reduced =
            !animated ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          let previousFrame = -1;

          // Parâmetros de escala e solo
          // Sprite nativo 64x64, pé em (32, 48)
          const scale = 2.4;
          const dw = 64 * scale;
          const dh = 64 * scale;
          const dx = (128 - dw) / 2;
          const dy = 168 - 48 * scale;

          const draw = (time: number) => {
            if (disposed) return;
            const elapsed = reduced ? 0 : time - start;
            const currentFrame = animated
              ? Math.floor((elapsed * fps) / 1000) % frameCount
              : 0;

            if (currentFrame !== previousFrame) {
              ctx.clearRect(0, 0, 128, 176);

              // Sombra sob os pés
              ctx.fillStyle = '#10251e80';
              ctx.beginPath();
              ctx.ellipse(64, 168, 22, 6, 0, 0, Math.PI * 2);
              ctx.fill();

              // Desenho das 4 camadas modulares ordenadas
              const layers = [baseImg, outfitImg, hairImg, weaponImg];
              for (const layer of layers) {
                if (layer) {
                  ctx.drawImage(
                    layer,
                    currentFrame * 64,
                    row * 64,
                    64,
                    64,
                    dx,
                    dy,
                    dw,
                    dh,
                  );
                }
              }

              target.dataset.frame = String(currentFrame);
              target.dataset.ready = 'true';
              previousFrame = currentFrame;
            }

            if (!reduced) {
              request = requestAnimationFrame(draw);
            }
          };

          draw(start);
        })
        .catch(() => {
          if (!disposed) {
            // Em caso de erro no modular, executa fallback legado
            renderLegacy();
          }
        });

      return () => {
        disposed = true;
        cancelAnimationFrame(request);
      };
    }

    // Fluxo legado para classes com atlas direto específico
    renderLegacy();

    function renderLegacy() {
      const isDirectAtlas =
        characterClass === 'rogue' ||
        characterClass === 'mage' ||
        characterClass === 'warrior';
      const prefix =
        characterClass === 'mage'
          ? 'mage'
          : characterClass === 'warrior'
            ? 'warrior'
            : 'rogue';
      void Promise.all([
        loadPortraitArt(characterClass),
        characterClass === 'rogue'
          ? loadRogueWeaponPreview(weapon)
          : Promise.resolve(undefined),
      ])
        .then(([{ image, frames }, weaponArt]) => {
          if (disposed) return;
          setError(false);
          const state = walking ? 'walk' : 'idle';
          const count = animated
            ? isDirectAtlas
              ? walking
                ? 6
                : 4
              : PLAYER_ANIMATIONS[state].frames
            : 1;
          const keys = Array.from({ length: count }, (_, i) =>
            isDirectAtlas
              ? `${prefix}-${state}-${direction}-${i}`
              : poseAt(
                  state,
                  direction,
                  (i * 1000) / PLAYER_ANIMATIONS[state].fps + 1,
                ).key,
          );
          const sheet = portraitFrames(
            image,
            frames,
            look,
            keys,
            characterClass,
          );
          const ctx = target.getContext('2d')!;
          ctx.imageSmoothingEnabled = false;
          const start = performance.now();
          const reduced =
            !animated ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          let previous = -1;
          const draw = (time: number) => {
            if (disposed) return;
            const pose = poseAt(state, direction, reduced ? 0 : time - start);
            if (pose.frame !== previous) {
              ctx.clearRect(0, 0, 128, 176);
              ctx.fillStyle = '#10251e80';
              ctx.beginPath();
              ctx.ellipse(64, 171, 19, 5, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.save();
              if (pose.flip && characterClass !== 'rogue') {
                ctx.translate(128, 0);
                ctx.scale(-1, 1);
              }
              ctx.drawImage(
                sheet,
                pose.frame * 64 + 16,
                4,
                32,
                44,
                0,
                0,
                128,
                176,
              );
              if (weaponArt) {
                const grip =
                  weaponArt.sequences[`${state}-${direction}`]?.grips?.[
                    pose.frame
                  ];
                if (grip?.visible) {
                  ctx.save();
                  ctx.globalCompositeOperation = grip.behind
                    ? 'destination-over'
                    : 'source-over';
                  ctx.translate((grip.x - 16) * 4, (grip.y - 4) * 4);
                  ctx.rotate((grip.angle * Math.PI) / 180);
                  if (direction === 'left') ctx.scale(-1, 1);
                  ctx.drawImage(
                    weaponArt.image,
                    32,
                    16,
                    16,
                    32,
                    -16,
                    -48,
                    32,
                    64,
                  );
                  ctx.restore();
                }
              }
              ctx.restore();
              target.dataset.frame = String(pose.frame);
              target.dataset.ready = 'true';
              previous = pose.frame;
            }
            if (!reduced) request = requestAnimationFrame(draw);
          };
          draw(start);
        })
        .catch(() => {
          if (!disposed) setError(true);
        });
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(request);
    };
  }, [look, direction, walking, animated, characterClass, weapon]);

  return (
    <>
      <canvas
        ref={canvas}
        width={128}
        height={176}
        className="character-portrait"
        hidden={error}
        role="img"
        aria-label="Prévia animada do personagem"
        data-testid="character-portrait"
        data-direction={direction}
        data-motion={walking ? 'walk' : 'idle'}
      />
      {error && (
        <span role="alert">
          Não foi possível carregar a prévia do personagem.
        </span>
      )}
    </>
  );
}
