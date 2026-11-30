import { expect, it } from 'vitest';
import { MAGE_SKILL_IDS } from '@aetheria/shared';
import atlas from '../../../public/sprites/mage/apprentice-sheets-atlas.json';
import { MAGE_FOOT_Y, mageFrame, mageSequence } from './MageAnimations';
import type { Facing } from './animation';

const directions: Facing[] = ['down', 'right', 'up', 'left'];

it('usa as 104 células das folhas e mantém o pivô nos pés', () => {
  expect(atlas.meta.size).toEqual({ w: 512, h: 1024 });
  expect(Object.keys(atlas.frames)).toHaveLength(104);

  const groups = [['idle', 4], ['run', 8], ['attack_01', 6], ['cast', 8]] as const;
  for (const [row, direction] of directions.entries()) {
    for (const [group, [state, count]] of groups.entries()) {
      const sequence = atlas.animations[`${state}-${direction}`];
      expect(sequence.frames).toHaveLength(count);
      for (const [column, key] of sequence.frames.entries()) {
        expect(atlas.frames[key as keyof typeof atlas.frames]).toMatchObject({
          frame: { x: column * 64, y: (group * 4 + row) * 64, w: 64, h: 64 },
          pivot: { x: 0.5, y: MAGE_FOOT_Y / 64 },
        });
      }
    }
  }
});

it('usa ataque ou canalização para os quatro feitiços em todas as direções', () => {
  for (const skill of MAGE_SKILL_IDS) {
    for (const direction of directions) {
      const animation = skill === 'magic_dart' || skill === 'fireball' ? 'attack_01' : 'cast';
      const sequence = mageSequence(atlas.animations, skill, direction);
      if (!sequence) throw new Error(`Sequência ausente para ${skill} em ${direction}`);
      const first = mageFrame(atlas.animations, skill, direction, 0);
      const final = mageFrame(atlas.animations, skill, direction, sequence.durationMs);
      expect(first.key).toBe(`mage-${animation}-${direction}-0`);
      expect(final.key).toBe(sequence.frames.at(-1));
    }
  }
});

it('repete apenas os quadros 3 a 6 durante a canalização e usa a saída uma vez', () => {
  for (const direction of directions) {
    const frames = Array.from({ length: 12 }, (_, step) =>
      mageFrame(atlas.animations, 'cast', direction, step * 100).frame,
    );
    expect(frames).toEqual([0, 1, 2, 3, 4, 5, 2, 3, 4, 5, 6, 7]);
    expect(mageFrame(atlas.animations, 'cast', direction, 1500, 2000).frame).toBe(3);
    expect(mageFrame(atlas.animations, 'cast', direction, 1900, 2000).frame).toBe(7);
  }
});
