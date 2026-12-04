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
const daggerKey = 'modular:adaga-madeira';
const manifestKey = 'modular:manifest';
const spriteScale = 2;
const directionRow = { down: 0, right: 1, up: 2, left: 3 };
const clips = {
  idle: { row: 0, count: 4, fps: 6 },
  walk: { row: 4, count: 6, fps: 10 },
  attack: { row: 8, count: 8, fps: 12 },
};
type Clip = keyof typeof clips;
type ModularManifest = {
  animations: Record<
    `${Clip}-${Facing}`,
    { grips: { x: number; y: number; angle: number }[] }
  >;
  equipment?: {
    'adaga-madeira': {
      sourceRect: { width: number; height: number };
      pivot: { x: number; y: number };
    };
  };
};

export function loadModularAvatar(scene: Phaser.Scene) {
  for (const sheet of sheets) {
    scene.load.spritesheet(
      `modular:${sheet}`,
      `${import.meta.env.BASE_URL}sprites/modular/${sheet}.png`,
      { frameWidth: 64, frameHeight: 64 },
    );
  }
  const base = `${import.meta.env.BASE_URL}sprites/modular/`;
  scene.load.image(daggerKey, `${base}adaga-madeira-recorte.png`);
  scene.load.json(manifestKey, `${base}manifest.json`);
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
        .setScale(spriteScale)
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
    const scene = this.parent.scene;
    const daggerEquipped =
      equipped === 'wood_daggers' || equipped === 'daggers';
    const manifest: ModularManifest | undefined = daggerEquipped
      ? scene.cache.json.get(manifestKey)
      : undefined;
    const dagger = manifest?.equipment?.['adaga-madeira'];
    const grip = manifest?.animations[`${clip}-${facing}`]?.grips[frame];
    const useDagger =
      dagger &&
      typeof grip?.angle === 'number' &&
      scene.textures.exists(daggerKey);
    const weapon = this.sprites[3]!;
    const hadDagger = weapon.texture.key === daggerKey;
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
      useDagger
        ? null
        : equipped?.endsWith('_staff')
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
      const available = Boolean(layer) && scene.textures.exists(key);
      sprite.setVisible(available);
      if (
        available &&
        (sprite.texture.key !== key ||
          String(sprite.frame.name) !== String(index))
      ) {
        sprite.setTexture(key, index);
      }
    }
    if (useDagger) {
      if (!hadDagger) weapon.setTexture(daggerKey);
      weapon
        .setVisible(true)
        .setOrigin(
          dagger.pivot.x / dagger.sourceRect.width,
          dagger.pivot.y / dagger.sourceRect.height,
        )
        .setPosition((grip.x - 32) * spriteScale, (grip.y - 48) * spriteScale)
        .setAngle(grip.angle)
        .setFlipX(facing === 'left');
      if (facing === 'up') this.parent.moveBelow(weapon, this.sprites[0]!);
      else this.parent.moveAbove(weapon, this.sprites[2]!);
    } else if (hadDagger) {
      weapon.setOrigin(0.5, 0.75).setPosition(0, 0).setAngle(0).setFlipX(false);
      this.parent.moveAbove(weapon, this.sprites[2]!);
      if (!weapon.visible) weapon.setTexture('modular:base-masculina');
    }
    return frame;
  }
}
