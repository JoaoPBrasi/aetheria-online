import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ROGUE_BASE_ACTIONS } from '@aetheria/shared';
import { rogueFrame, type RogueSequences } from './RogueAnimations';
const atlas = JSON.parse(
  readFileSync(
    new URL(
      '../../../public/sprites/rogue/rogue-atlas-v2.json',
      import.meta.url,
    ),
    'utf8',
  ),
) as {
  animations: RogueSequences;
  frames: Record<
    string,
    { frame: { w: number; h: number }; pivot: { x: number; y: number } }
  >;
};
it('todas as 39 ações têm quatro direções, quadros válidos e pivô constante', () => {
  expect(Object.keys(atlas.animations)).toHaveLength(156);
  for (const [key, sequence] of Object.entries(atlas.animations)) {
    expect(sequence.frames.length).toBeGreaterThanOrEqual(4);
    expect(key).toMatch(/-(down|right|up|left)$/);
    for (const name of sequence.frames) {
      expect(atlas.frames[name]?.frame.w).toBe(64);
      expect(atlas.frames[name]?.frame.h).toBe(64);
      expect(atlas.frames[name]?.pivot).toEqual({ x: 0.5, y: 0.75 });
    }
  }
});
it('repete locomoção e mantém o último quadro de morte sem reiniciar', () => {
  expect(rogueFrame(atlas.animations, 'idle', 'up', 10_000).frame).toBeLessThan(
    4,
  );
  expect(rogueFrame(atlas.animations, 'death', 'left', 10_000).frame).toBe(7);
  expect(
    rogueFrame(atlas.animations, 'shadow_strike', 'down', 300, 600).frame,
  ).toBe(4);
});

it('inclui todas as ações Body_A com offsets por quadro', () => {
  for (const action of ROGUE_BASE_ACTIONS)
    for (const direction of ['down', 'right', 'up', 'left']) {
      const sequence = atlas.animations[action + '-' + direction]!;
      expect(sequence).toBeDefined();
      expect(sequence.grips).toHaveLength(sequence.frames.length);
    }
});

it('usa exclusivamente quadros do NPC original e declara as adaptações', () => {
  for (const [key, sequence] of Object.entries(atlas.animations)) {
    expect(['idle', 'run', 'death']).toContain(sequence.nativeAction);
    expect(sequence.provenance).toHaveLength(sequence.frames.length);
    expect(sequence.directionalFallback).toBe(
      key.endsWith('-up') || key.endsWith('-down'),
    );
    for (const source of sequence.provenance ?? []) {
      expect(['idle', 'run', 'death']).toContain(source.source);
      expect(source.sourceFrame).toBeGreaterThanOrEqual(0);
      expect(source.sourceFrame).toBeLessThan(source.source === 'idle' ? 4 : 6);
      expect(source.mirror).toBe(key.endsWith('-left'));
    }
  }
  for (const action of ['idle', 'run', 'death'])
    expect(atlas.animations[action + '-right']?.adapted).toBe(false);
  expect(
    new Set(
      atlas.animations['death-right']?.provenance?.map(
        (source) => source.sourceFrame,
      ),
    ).size,
  ).toBe(6);
});
