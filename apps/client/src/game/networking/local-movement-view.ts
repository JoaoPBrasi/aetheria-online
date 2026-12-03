import { canStand, moveInWorld, TILE_SIZE } from '@aetheria/shared';

export const MOVEMENT_STEP_MS = 50;
type Point = { x: number; y: number };

/** Aproxima o desenho do passo previsto sem alterar a posição enviada ao mundo. */
export function presentLocalMovement(
  previous: Point | undefined,
  predicted: Point,
  frameMs: number,
  speed: number,
): Point {
  if (!previous) return predicted;
  const dx = predicted.x - previous.x;
  const dy = predicted.y - previous.y;
  const distance = Math.hypot(dx, dy);
  if (
    distance <= 0.02 ||
    distance > TILE_SIZE * 3 ||
    !canStand(previous.x, previous.y)
  )
    return predicted;
  const seconds = Math.min(Math.max(frameMs, 0), MOVEMENT_STEP_MS) / 1000;
  if (!seconds) return previous;
  const catchUpSpeed = distance * (1000 / MOVEMENT_STEP_MS);
  const stepSpeed = Math.min(Math.max(speed, catchUpSpeed), distance / seconds);
  const next = moveInWorld(previous.x, previous.y, dx, dy, seconds, stepSpeed);
  // Uma correção oficial pode trocar o lado de uma quina que o desenho ainda não contornou.
  return next.x === previous.x &&
    next.y === previous.y &&
    canStand(predicted.x, predicted.y)
    ? predicted
    : next;
}
