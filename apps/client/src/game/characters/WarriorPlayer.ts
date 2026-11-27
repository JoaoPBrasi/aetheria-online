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
  private restartKnightAnimation = false;
  state: WarriorAnimation = 'idle';
  health = 120;
  speed = 160;
  useKnightSkin = true;

  constructor(scene: Phaser.Scene, parent: Phaser.GameObjects.Container) {
    const atlasData = scene.cache.json.get('warrior-atlas-data');
    this.sequences = atlasData?.animations ?? {};
    this.sprite = scene.add
      .sprite(0, 0, 'warrior-art', 'warrior-idle-down-0')
      .setScale(1.5)
      .setOrigin(54 / 112, 83 / 96);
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
    this.restartKnightAnimation = true;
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

    if (this.useKnightSkin) {
      let targetAnim: string;
      let originX = 54 / 112;
      let originY = 83 / 96;
      let flipX = activeFacing === 'left';

      if (state === 'run' || state === 'walk') {
        if (activeFacing === 'up' && this.sprite.scene.anims.exists('knight-run-north')) {
          targetAnim = 'knight-run-north';
          originX = 0.5;
          originY = 0.82;
          flipX = false;
        } else if (activeFacing === 'down' && this.sprite.scene.anims.exists('knight-run-south')) {
          targetAnim = 'knight-run-south';
          originX = 0.5;
          originY = 0.82;
          flipX = false;
        } else {
          targetAnim = state === 'walk' ? 'knight-walk' : 'knight-run';
        }
      } else {
        const knightAnimMap: Record<WarriorAnimation, string> = {
          idle: 'knight-idle',
          walk: 'knight-walk',
          run: 'knight-run',
          slice: 'knight-attack1',
          crush: 'knight-attack3',
          attack_01: 'knight-attack1',
          hit: 'knight-hurt',
          death: 'knight-death',
        };
        targetAnim = knightAnimMap[state] ?? 'knight-idle';
      }

      if (this.sprite.scene.anims.exists(targetAnim)) {
        if (this.restartKnightAnimation || this.sprite.anims.currentAnim?.key !== targetAnim) {
          this.sprite.play(targetAnim);
        }
        this.restartKnightAnimation = false;
        this.sprite.setFlipX(flipX);
        this.sprite.setOrigin(originX, originY);
        this.sprite.setScale(1.5);
      } else {
        this.sprite.setFrame(pose.key);
        this.sprite.setOrigin(0.5, 0.75);
        this.sprite.setScale(2);
      }
    } else {
      this.sprite.setFrame(pose.key);
      this.sprite.setOrigin(0.5, 0.75);
      this.sprite.setScale(2);
    }

    // Efeito de vigor/impacto nos pés do guerreiro durante ataques pesados
    this.aura.clear();
    if (this.action && (this.action.animation === 'crush' || this.action.animation === 'slice' || this.action.animation === 'attack_01')) {
      const pulse = 0.5 + Math.sin(time / 60) * 0.4;
      this.aura.fillStyle(0xd97706, pulse * 0.4);
      this.aura.fillEllipse(0, -2, 26, 10);
      this.aura.lineStyle(1.5, 0xfbbf24, pulse * 0.8);
      this.aura.strokeEllipse(0, -2, 26, 10);
    }

    return { ...pose, facing: activeFacing };
  }
}
