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
    let disposed = false,
      request = 0;
    const target = canvas.current!;
    target.dataset.ready = 'false';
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
        const state = walking ? 'walk' : 'idle',
          count = animated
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
        const sheet = portraitFrames(image, frames, look, keys, characterClass);
        const ctx = target.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        const start = performance.now(),
          reduced =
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
