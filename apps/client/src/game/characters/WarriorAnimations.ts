import type { Facing } from './animation';

export type WarriorAnimation =
  | 'idle'
  | 'walk'
  | 'run'
  | 'slice'
  | 'crush'
  | 'attack_01'
  | 'hit'
  | 'death';

export interface WarriorSequence {
  name: string;
  direction: string;
  frameCount: number;
  durationMs: number;
  loop: boolean;
  frameRate: number;
  repeat: number;
  frames: string[];
}

export type WarriorSequences = Record<string, WarriorSequence>;

// Helper para obter o frame direto do guerreiro no atlas
export function warriorFrame(
  sequences: WarriorSequences,
  animation: WarriorAnimation,
  direction: Facing,
  elapsed: number,
  duration?: number,
) {
  // Mapear attack_01 para slice
  const resolvedAction = animation === 'attack_01' ? 'slice' : animation;

  const sequence =
    sequences[`${resolvedAction}-${direction}`] ??
    sequences[`idle-${direction}`] ??
    sequences['idle-down'];

  if (!sequence || !sequence.frames.length) {
    // Fallback calculado se o atlas JSON não tiver o bloco de sequências pré-calculado
    const frameCounts: Record<string, number> = {
      idle: 4,
      walk: 6,
      run: 6,
      slice: 8,
      crush: 8,
      hit: 4,
      death: 8,
    };
    const count = frameCounts[resolvedAction] ?? 4;
    const fps = resolvedAction === 'death' ? 8 : resolvedAction === 'slice' || resolvedAction === 'crush' ? 12 : 8;
    const step = Math.floor((elapsed * fps) / 1000);
    const frameIdx = resolvedAction === 'death' ? Math.min(count - 1, step) : step % count;
    return {
      key: `warrior-${resolvedAction}-${direction}-${frameIdx}`,
      frame: frameIdx,
      flip: false,
    };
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
