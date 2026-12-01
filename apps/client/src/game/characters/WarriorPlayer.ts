import Phaser from 'phaser';
import { ARENA, ARENA_WARRIOR_SKILLS, type WorldWarriorMotion } from '@aetheria/shared';
import { strikeFrame } from '../../combat-arena/combat-presentation';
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
  guarding = false;
  motion?: WorldWarriorMotion;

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
    const guarding = this.guarding || (this.guardUntil > Date.now() && !moving);
    const elapsed = this.motion ? Math.max(0, Date.now() - this.motion.startedAt) : 0;
    const motion = this.health > 0 && this.motion && elapsed < this.motion.duration ? this.motion : undefined;
    const motionAnimation = motion?.dodge ? 'run' : motion?.skill === 'shield_rebuff'
      ? 'shield_bash' : motion?.combo === 2 && !motion.skill ? 'crush' : 'slice';
    const state: WarriorAnimation = this.health <= 0 ? 'death' : motion ? motionAnimation : this.action?.animation ??
      (guarding ? 'bulwark' : moving ? (this.speed >= 145 ? 'run' : 'walk') : 'idle');
    if (state !== this.state) { this.state = state; this.started = time; }
    const angle = motion?.dodge ? motion.moveAim : motion?.aim;
    const direction = angle === undefined ? this.action?.facing ?? facing :
      Math.abs(Math.cos(angle)) > Math.abs(Math.sin(angle)) ? Math.cos(angle) < 0 ? 'left' : 'right' : Math.sin(angle) < 0 ? 'up' : 'down';
    let pose = warriorFrame(this.sequences, state, direction,
      time - (this.action?.started ?? this.started),
      this.action?.duration ?? (this.guarding ? time - this.started + 1000 : guarding ? time - this.started + this.guardUntil - Date.now() : undefined));
    if (motion && !motion.dodge) {
      const timing = motion.skill ? ARENA_WARRIOR_SKILLS[motion.skill] : ARENA.combo[motion.combo]!;
      const phase = elapsed < timing.windup ? 'windup' : elapsed < timing.windup + timing.active ? 'active' : 'recovery';
      const frame = strikeFrame(phase, elapsed, motion.combo, motion.skill);
      const key = warriorSequence(this.sequences, state, direction)?.frames[frame];
      if (key) pose = { key, frame, flip: false };
    } else if (motion?.dodge) {
      pose = warriorFrame(this.sequences, state, direction, elapsed, motion.duration);
    }
    const texture = gender === 'female' ? 'warrior-female' : 'warrior-male';
    this.sprite.setTexture(texture, pose.key).setVisible(true);
    this.sprite.setAlpha(this.health <= 0 ? 0.45 : motion?.dodge ? 0.75 : 1);
    this.sprite.setAngle(this.health <= 0 ? 75 : 0);
    if (state === 'hit') this.sprite.setTint(0xffaaaa);
    else this.sprite.clearTint();
    return { ...pose, facing: direction };
  }
}
