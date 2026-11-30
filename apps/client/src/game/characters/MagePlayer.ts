import Phaser from 'phaser';
import {
  MAGE_FOOT_Y,
  mageAppearance,
  mageFrame,
  mageSequence,
  type MageAnimation,
  type MageSequences,
} from './MageAnimations';
import type { Facing } from './animation';

export class MagePlayer {
  readonly sprite: Phaser.GameObjects.Sprite;
  private aura: Phaser.GameObjects.Graphics;
  private sequences: MageSequences;
  private action?: {
    id: string;
    animation: MageAnimation;
    started: number;
    duration: number;
    facing?: Facing;
  };
  private movedUntil = 0;
  private lastTime = 0;
  state: MageAnimation = 'idle';
  health = 100;
  speed = 160;

  constructor(scene: Phaser.Scene, parent: Phaser.GameObjects.Container) {
    const atlasData = scene.cache.json.get('mage-atlas-data');
    this.sequences = atlasData?.animations ?? {};
    this.sprite = scene.add
      .sprite(0, 0, 'mage-male', 'mage-idle-down-0')
      .setScale(2)
      .setOrigin(0.5, MAGE_FOOT_Y / 64);
    this.aura = scene.add.graphics();
    parent.add([this.sprite, this.aura]);
  }

  gesture(
    animation: MageAnimation,
    time: number,
    duration?: number,
    facing?: Facing,
    id = '',
  ) {
    const sequence = mageSequence(this.sequences, animation, facing ?? 'down');
    this.action = {
      id,
      animation,
      started: time,
      duration: duration ?? sequence?.durationMs ?? 600,
      facing,
    };
  }

  cancelGesture() {
    this.action = undefined;
  }

  update(time: number, distance: number, facing: Facing, gender?: string) {
    if (distance > 0.02 && distance < 80) {
      this.movedUntil = time + 120;
    }

    if (this.action && time >= this.action.started + this.action.duration) {
      this.action = undefined;
    }

    const moving = time < this.movedUntil;
    const state: MageAnimation =
      this.health <= 0
        ? 'death'
        : this.action?.animation ??
          (moving ? (this.speed >= 145 ? 'run' : 'walk') : 'idle');

    if (state !== this.state) {
      this.state = state;
      this.lastTime = time;
    }

    const activeFacing = this.action?.facing ?? facing;
    const pose = mageFrame(
      this.sequences,
      state,
      activeFacing,
      time - (this.action?.started ?? this.lastTime),
      this.action?.duration,
    );

    const texture = `mage-${mageAppearance(gender)}`;
    if (this.sprite.texture.key !== texture && this.sprite.scene.textures.exists(texture))
      this.sprite.setTexture(texture, pose.key);
    else this.sprite.setFrame(pose.key);

    // Efeito de brilho de mana nos pés durante a conjuração
    this.aura.clear();
    if (this.action && (this.action.animation === 'cast' || this.action.animation === 'fireball' || this.action.animation === 'magic_dart')) {
      const pulse = 0.5 + Math.sin(time / 80) * 0.3;
      this.aura.fillStyle(0x7694e8, pulse * 0.4);
      this.aura.fillEllipse(0, -2, 28, 12);
      this.aura.lineStyle(1, 0xb8d2ff, pulse * 0.7);
      this.aura.strokeEllipse(0, -2, 28, 12);
    }

    return { ...pose, facing: activeFacing };
  }
}
