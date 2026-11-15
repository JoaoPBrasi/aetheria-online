import Phaser from 'phaser';
import { warriorFrame, type WarriorAnimation, type WarriorSequences } from './WarriorAnimations';
import type { Facing } from './animation';

export class WarriorPlayer {
  readonly sprite: Phaser.GameObjects.Sprite;
  private aura: Phaser.GameObjects.Graphics;
  private sequences: WarriorSequences;
  private action?: {
    id: string;
    animation: WarriorAnimation;
    started: number;
    duration: number;
    facing?: Facing;
  };
  private movedUntil = 0;
  private lastTime = 0;
  state: WarriorAnimation = 'idle';
  health = 120;
  speed = 160;

  constructor(scene: Phaser.Scene, parent: Phaser.GameObjects.Container) {
    const atlasData = scene.cache.json.get('warrior-atlas-data');
    this.sequences = atlasData?.animations ?? {};
    this.sprite = scene.add
      .sprite(0, 0, 'warrior-art', 'warrior-idle-down-0')
      .setScale(2)
      .setOrigin(0.5, 0.75);
    this.aura = scene.add.graphics();
    parent.add([this.sprite, this.aura]);
  }

  gesture(
    animation: WarriorAnimation,
    time: number,
    duration?: number,
    facing?: Facing,
    id = '',
  ) {
    const resolved = animation === 'attack_01' ? 'slice' : animation;
    const sequence = this.sequences[`${resolved}-${facing ?? 'down'}`];
    this.action = {
      id,
      animation,
      started: time,
      duration: duration ?? sequence?.durationMs ?? (resolved === 'crush' ? 700 : 500),
      facing,
    };
  }

  update(time: number, distance: number, facing: Facing) {
    if (distance > 0.02 && distance < 80) {
      this.movedUntil = time + 120;
    }

    if (this.action && time >= this.action.started + this.action.duration) {
      this.action = undefined;
    }

    const moving = time < this.movedUntil;
    const state: WarriorAnimation =
      this.health <= 0
        ? 'death'
        : this.action?.animation ??
          (moving ? (this.speed >= 145 ? 'run' : 'walk') : 'idle');

    if (state !== this.state) {
      this.state = state;
      this.lastTime = time;
    }

    const activeFacing = this.action?.facing ?? facing;
    const pose = warriorFrame(
      this.sequences,
      state,
      activeFacing,
      time - (this.action?.started ?? this.lastTime),
      this.action?.duration,
    );

    this.sprite.setFrame(pose.key);

    // Efeito de vigor/impacto nos pés do guerreiro durante ataques pesados
    this.aura.clear();
    if (this.action && (this.action.animation === 'crush' || this.action.animation === 'slice' || this.action.animation === 'attack_01')) {
      const pulse = 0.5 + Math.sin(time / 60) * 0.4;
      this.aura.fillStyle(0xd97706, pulse * 0.4);
      this.aura.fillEllipse(0, -2, 26, 10);
      this.aura.lineStyle(1.5, 0xfbbf24, pulse * 0.8);
      this.aura.strokeEllipse(0, -2, 26, 10);
    }

    return pose;
  }
}
