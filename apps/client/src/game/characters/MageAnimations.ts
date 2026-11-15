import type { Facing } from './animation';

export type MageAnimation =
  | 'idle'
  | 'walk'
  | 'run'
  | 'cast'
  | 'attack_01'
  | 'magic_dart'
  | 'fireball'
  | 'hit'
  | 'death';

export interface MageSequence {
  name: string;
  direction: string;
  frameCount: number;
  durationMs: number;
  loop: boolean;
  frameRate: number;
  repeat: number;
  frames: string[];
}

export type MageSequences = Record<string, MageSequence>;

export function mageFrame(
  sequences: MageSequences,
  animation: MageAnimation,
  direction: Facing,
  elapsed: number,
  duration?: number,
) {
  const sequence =
    sequences[`${animation}-${direction}`] ??
    sequences[`idle-${direction}`] ??
    sequences['idle-down'];

  if (!sequence || !sequence.frames.length) {
    return { key: 'mage-idle-down-0', frame: 0, flip: false };
  }

  const length = sequence.frames.length;
  const step = Math.max(
    0,
    Math.floor(
      duration
        ? (elapsed / duration) * length
        : (elapsed * sequence.frameRate) / 1000,
    ),
  );

  const frameIndex =
    sequence.repeat === -1 ? step % length : Math.min(length - 1, step);

  return {
    key: sequence.frames[frameIndex] ?? sequence.frames[0]!,
    frame: frameIndex,
    flip: false,
  };
}
