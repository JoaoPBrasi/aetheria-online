import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { rogueFrame, type RogueSequences } from './RogueAnimations';
const atlas = JSON.parse(readFileSync(new URL('../../../public/sprites/rogue/rogue-atlas-v2.json', import.meta.url), 'utf8')) as { animations: RogueSequences; frames: Record<string, { frame: { w: number; h: number }; pivot: { x: number; y: number } }> };
it('todas as 30 ações têm quatro direções, quadros válidos e pivô constante', () => {
  expect(Object.keys(atlas.animations)).toHaveLength(120);
  for (const [key, sequence] of Object.entries(atlas.animations)) {
    expect(sequence.frames.length).toBeGreaterThanOrEqual(4);
    expect(key).toMatch(/-(down|right|up|left)$/);
    for (const name of sequence.frames) {
      expect(atlas.frames[name]?.frame.w).toBe(64); expect(atlas.frames[name]?.frame.h).toBe(64);
      expect(atlas.frames[name]?.pivot).toEqual({ x: 0.5, y: 0.75 });
    }
  }
});
it('repete locomoção e mantém o último quadro de morte sem reiniciar', () => {
  expect(rogueFrame(atlas.animations, 'idle', 'up', 10_000).frame).toBeLessThan(4);
  expect(rogueFrame(atlas.animations, 'death', 'left', 10_000).frame).toBe(7);
  expect(rogueFrame(atlas.animations, 'shadow_strike', 'down', 300, 600).frame).toBe(4);
});
