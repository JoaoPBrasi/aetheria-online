import type Phaser from 'phaser';
import type { Cosmetics, WeaponId } from '@aetheria/shared';
import type { Facing } from './animation';

const sheets = [
  'base-masculina',
  'base-feminina',
  'roupa-viajante',
  'armadura-couro',
  'cabelo-curto',
  'rabo-de-cavalo',
  'espada',
  'machado',
  'cajado',
];
const directionRow = { down: 0, right: 1, up: 2, left: 3 };
const clips = {
  idle: { row: 0, count: 4, fps: 6 },
  walk: { row: 4, count: 6, fps: 10 },
  attack: { row: 8, count: 8, fps: 12 },
};
type Clip = keyof typeof clips;

export function loadModularAvatar(scene: Phaser.Scene) {
  for (const sheet of sheets) {
    scene.load.spritesheet(
      `modular:${sheet}`,
      `${import.meta.env.BASE_URL}sprites/modular/${sheet}.png`,
      { frameWidth: 64, frameHeight: 64 },
    );
  }
}

export class ModularAvatar {
  private sprites: Phaser.GameObjects.Sprite[];
  private clip?: Clip;
  private started = 0;

  constructor(private parent: Phaser.GameObjects.Container) {
    const scene = parent.scene;
    this.sprites = Array.from({ length: 4 }, () =>
      scene.add
        .sprite(0, 0, 'modular:base-masculina')
        .setOrigin(0.5, 0.75)
        .setScale(2)
        .setVisible(false),
    );
    parent.addAt(this.sprites, 1);
  }

  restart() {
    this.clip = undefined;
  }

  hide() {
    this.restart();
    for (const sprite of this.sprites) sprite.setVisible(false);
  }

  update(
    clip: Clip,
    time: number,
    facing: Facing,
    look: Cosmetics,
    equipped?: WeaponId,
  ) {
    if (clip !== this.clip) {
      this.clip = clip;
      this.started = time;
    }
    const { row, count, fps } = clips[clip];
    const elapsedFrame = Math.floor(((time - this.started) * fps) / 1000);
    const frame =
      clip === 'attack'
        ? Math.min(count - 1, elapsedFrame)
        : elapsedFrame % count;
    const index = (row + directionRow[facing]) * 8 + frame;
    const layers = [
      look.gender === 'female' ? 'base-feminina' : 'base-masculina',
      look.outfit === 'none'
        ? null
        : look.outfit === 'armadura-couro'
          ? 'armadura-couro'
          : 'roupa-viajante',
      look.hairStyle === 'none'
        ? null
        : look.hairStyle === 'short'
          ? 'cabelo-curto'
          : 'rabo-de-cavalo',
      equipped?.endsWith('_staff')
        ? 'cajado'
        : equipped?.includes('axe')
          ? 'machado'
          : equipped
            ? 'espada'
            : null,
    ];
    for (const [i, sprite] of this.sprites.entries()) {
      const layer = layers[i];
      const key = `modular:${layer}`;
      const available =
        Boolean(layer) && this.parent.scene.textures.exists(key);
      sprite.setVisible(available);
      if (
        available &&
        (sprite.texture.key !== key || String(sprite.frame.name) !== String(index))
      ) {
        sprite.setTexture(key, index);
      }
    }
    return frame;
  }
}
