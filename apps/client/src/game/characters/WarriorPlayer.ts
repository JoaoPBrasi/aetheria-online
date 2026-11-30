import Phaser from 'phaser';
import { warriorFrame, warriorSequence, type WarriorAnimation, type WarriorSequences } from './WarriorAnimations';
import type { Facing } from './animation';

export class WarriorPlayer {
  readonly sprite: Phaser.GameObjects.Sprite;
  private sequences: WarriorSequences;
  private action?: { animation: WarriorAnimation; started: number; duration: number; facing?: Facing };
  private movedUntil = 0;
  private started = 0;
  state: WarriorAnimation = 'idle';
  health = 120;
  speed = 160;
  guardUntil = 0;

  constructor(scene: Phaser.Scene, parent: Phaser.GameObjects.Container) {
    this.sequences = scene.cache.json.get('warrior-young-atlas')?.animations ?? {};
    this.sprite = scene.add.sprite(0, 0, 'warrior-male', 'warrior-idle-down-0')
      .setScale(2).setOrigin(0.5, 0.75);
    parent.add(this.sprite);
  }

  gesture(animation: WarriorAnimation, time: number, duration?: number, facing?: Facing) {
    this.action = { animation, started: time, duration: duration ?? warriorSequence(this.sequences, animation, facing ?? 'down')?.durationMs ?? 600, facing };
  }

  update(time: number, distance: number, facing: Facing, gender?: string) {
    if (distance > 0.02 && distance < 80) this.movedUntil = time + 120;
    if (this.action && time >= this.action.started + this.action.duration) this.action = undefined;
    const moving = time < this.movedUntil;
    const guarding = this.guardUntil > Date.now() && !moving;
    const state: WarriorAnimation = this.health <= 0 ? 'death' : this.action?.animation ??
      (moving ? (this.speed >= 145 ? 'run' : 'walk') : guarding ? 'bulwark' : 'idle');
    if (state !== this.state) { this.state = state; this.started = time; }
    const direction = this.action?.facing ?? facing;
    const pose = warriorFrame(this.sequences, state, direction,
      time - (this.action?.started ?? this.started),
      this.action?.duration ?? (guarding ? time - this.started + this.guardUntil - Date.now() : undefined));
    const texture = gender === 'female' ? 'warrior-female' : 'warrior-male';
    this.sprite.setTexture(texture, pose.key).setVisible(true);
    this.sprite.setAlpha(this.health <= 0 ? 0.45 : 1);
    this.sprite.setAngle(this.health <= 0 ? 75 : 0);
    if (state === 'hit') this.sprite.setTint(0xffaaaa);
    else this.sprite.clearTint();
    return { ...pose, facing: direction };
  }
}
