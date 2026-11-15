import type { RogueAnimation } from '@aetheria/shared';
import type { Facing } from './animation';
export interface RogueSequence { frames: string[]; frameRate: number; repeat: number; durationMs: number; }
export type RogueSequences = Record<string, RogueSequence>;
export function rogueFrame(sequences: RogueSequences, animation: RogueAnimation, direction: Facing, elapsed: number, duration?: number) {
  const sequence = sequences[`${animation}-${direction}`]!;
  const length = sequence.frames.length;
  const step = Math.max(0, Math.floor(duration ? elapsed / duration * length : elapsed * sequence.frameRate / 1000));
  const frame = sequence.repeat === -1 ? step % length : Math.min(length - 1, step);
  return { key: sequence.frames[frame]!, frame, flip: false };
}
