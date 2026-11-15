import Phaser from 'phaser';
import type { RogueAbilityEvent, RogueAnimation } from '@aetheria/shared';
import { rogueFrame, type RogueSequences } from './RogueAnimations';
import type { Facing } from './animation';

/** Apresentação: posição, buffs, dano e recarga vêm do servidor. */
export class RoguePlayer {
  readonly sprite: Phaser.GameObjects.Sprite;
  private blades: Phaser.GameObjects.Graphics;
  private sequences: RogueSequences;
  private action?: { id: string; animation: RogueAnimation; started: number; duration: number; facing?: Facing };
  private movedUntil = 0;
  private wasStealth = false;
  private lastTime = 0;
  state: RogueAnimation = 'idle';
  stealthUntil = 0; poisonUntil = 0; health = 100; speed = 160;
  constructor(scene: Phaser.Scene, parent: Phaser.GameObjects.Container) {
    this.sequences = scene.cache.json.get('rogue-atlas-data').animations;
    this.sprite = scene.add.sprite(0, 0, 'rogue-art', 'rogue-idle-down-0').setScale(2).setOrigin(0.5, 0.75);
    this.blades = scene.add.graphics(); parent.add([this.sprite, this.blades]);
  }
  gesture(animation: RogueAnimation, time: number, duration?: number, facing?: Facing, id = '') {
    const sequence = this.sequences[`${animation}-${facing ?? 'down'}`];
    if (sequence) this.action = { id, animation, started: time, duration: duration ?? sequence.durationMs, facing };
  }
  event(event: RogueAbilityEvent, time: number) {
    if (event.phase === 'start') this.gesture(event.animation, time, event.durationMs, event.direction as Facing, event.actionId);
    else if (event.phase === 'cancel' && this.action?.id === event.actionId) this.action = undefined;
  }
  update(time: number, distance: number, facing: Facing) {
    if (distance > 0.02 && distance < 80) this.movedUntil = time + 120;
    const stealth = this.stealthUntil > Date.now();
    if (stealth !== this.wasStealth && !this.action && this.health > 0) this.gesture(stealth ? 'stealth_enter' : 'stealth_exit', time);
    this.wasStealth = stealth;
    if (this.action && time >= this.action.started + this.action.duration) this.action = undefined;
    const moving = time < this.movedUntil;
    const state: RogueAnimation = this.health <= 0 ? 'death' : this.action?.animation ?? (moving ? stealth ? 'stealth_walk' : this.speed >= 145 ? 'run' : 'walk' : stealth ? 'stealth_idle' : 'idle');
    if (state !== this.state) { this.state = state; this.lastTime = time; }
    const pose = rogueFrame(this.sequences, state, this.action?.facing ?? facing, time - (this.action?.started ?? this.lastTime), this.action?.duration);
    this.sprite.setFrame(pose.key).setAlpha(stealth ? 0.45 : 1);
    this.blades.clear();
    if (this.poisonUntil > Date.now() && this.health > 0) {
      const shift = Math.floor(time / 130) % 3;
      this.blades.fillStyle(0x91c95c, stealth ? 0.3 : 0.8);
      for (const side of [-1, 1]) { this.blades.fillRect(side * 14 - 2, -14, 4, 8); this.blades.fillRect(side * 14, -20 - shift * 2, 2, 2); }
    }
    return pose;
  }
}
