import type { Facing } from './animation';

export type MageAnimation =
  | 'idle'
  | 'walk'
  | 'run'
  | 'cast'
  | 'attack_01'
  | 'magic_dart'
  | 'fireball'
  | 'arcane_barrier'
  | 'heal_pillar'
  | 'hit'
  | 'death';

export const MAGE_ATLAS_PATH = '/sprites/mage/apprentice-sheets-atlas.json';
export const MAGE_FOOT_Y = 57;

export function mageAppearance(gender?: string) {
  return gender === 'female' ? 'female' : 'male';
}

export function mageSheetPath(variant: ReturnType<typeof mageAppearance>) {
  return `/sprites/mage/mage_${variant}.png`;
}

export interface MageSequence {
  name: string;
  direction: string;
  frameCount: number;
  durationMs: number;
  loop: boolean;
  frameRate: number;
  repeat: number;
  frames: string[];
  channelLoop?: { start: number; end: number };
}

export type MageSequences = Record<string, MageSequence>;

const sourceAnimation: Partial<Record<MageAnimation, MageAnimation>> = {
  magic_dart: 'attack_01',
  fireball: 'attack_01',
  arcane_barrier: 'cast',
  heal_pillar: 'cast',
};

export function mageSequence(
  sequences: MageSequences,
  animation: MageAnimation,
  direction: Facing,
) {
  const name = sourceAnimation[animation] ?? animation;
  return sequences[`${name}-${direction}`] ?? sequences[`idle-${direction}`] ?? sequences['idle-down'];
}

export function mageFrame(
  sequences: MageSequences,
  animation: MageAnimation,
  direction: Facing,
  elapsed: number,
  duration?: number,
) {
  const sequence = mageSequence(sequences, animation, direction);

  if (!sequence || !sequence.frames.length) {
    return { key: 'mage-idle-down-0', frame: 0, flip: false };
  }

  const length = sequence.frames.length;
  const step = Math.floor(Math.max(0, elapsed) * sequence.frameRate / 1000);
  let frameIndex: number;
  if (sequence.channelLoop) {
    const { start, end } = sequence.channelLoop;
    const releaseAt = Math.max(
      start,
      Math.round((duration ?? sequence.durationMs) * sequence.frameRate / 1000) - (length - end - 1),
    );
    if (step < start) frameIndex = step;
    else if (step < releaseAt) frameIndex = start + (step - start) % (end - start + 1);
    else frameIndex = Math.min(length - 1, end + 1 + step - releaseAt);
  } else {
    const actionStep = duration
      ? Math.floor(Math.max(0, elapsed) * length / duration)
      : step;
    frameIndex = sequence.repeat === -1 ? actionStep % length : Math.min(length - 1, actionStep);
  }

  return {
    key: sequence.frames[frameIndex] ?? sequence.frames[0]!,
    frame: frameIndex,
    flip: false,
  };
}
