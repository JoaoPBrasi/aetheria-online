import Phaser from 'phaser';
import {
  rogueActionPriority,
  rogueMaterial,
  ROGUE_WEAPONS,
  type RogueAbilityEvent,
  type RogueAnimation,
  type WeaponId,
} from '@aetheria/shared';
import { rogueFrame, type RogueSequences } from './RogueAnimations';
import type { Facing } from './animation';
export class RoguePlayer {
  readonly sprite: Phaser.GameObjects.Sprite;
  private weapon: Phaser.GameObjects.Sprite;
  private particles: Phaser.GameObjects.Particles.ParticleEmitter;
  private trail: Phaser.GameObjects.Graphics;
  private sequences: RogueSequences;
  private action?: {
    id: string;
    animation: RogueAnimation;
    started: number;
    duration: number;
    facing?: Facing;
  };
  private movedUntil = 0;
  private wasStealth = false;
  private lastTime = 0;
  private lastEffect = '';
  private dustAt = 0;
  private weaponId?: WeaponId;
  private previousHealth = 100;
  private tween?: Phaser.Tweens.Tween;
  state: RogueAnimation = 'idle';
  stealthUntil = 0;
  poisonUntil = 0;
  health = 100;
  speed = 160;
  constructor(
    private scene: Phaser.Scene,
    private parent: Phaser.GameObjects.Container,
  ) {
    this.sequences = scene.cache.json.get('rogue-atlas-data')
      .animations as RogueSequences;
    scene.textures
      .get('rogue-art')
      .setFilter(Phaser.Textures.FilterMode.NEAREST);
    for (const [name, sequence] of Object.entries(this.sequences)) {
      const key = `rogue_${name}`;
      if (!scene.anims.exists(key))
        scene.anims.create({
          key,
          frames: sequence.frames.map((frame) => ({ key: 'rogue-art', frame })),
          frameRate: sequence.frameRate,
          repeat: sequence.repeat,
        });
    }
    this.sprite = scene.add
      .sprite(0, 0, 'rogue-art', 'rogue-idle-down-0')
      .setScale(2)
      .setOrigin(0.5, 0.75);
    for (const material of ['wood', 'bone'] as const) {
      const texture = scene.textures.get(`rogue-${material}-sheet`);
      if (!texture.has('dagger')) texture.add('dagger', 0, 32, 16, 16, 32);
      texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    this.weapon = scene.add
      .sprite(0, 0, 'rogue-wood-sheet', 'dagger')
      .setScale(1)
      .setOrigin(0.5, 0.75)
      .setVisible(false);
    this.trail = scene.add.graphics();
    if (!scene.textures.exists('rogue-dust')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xffffff).fillRect(0, 0, 2, 2);
      g.generateTexture('rogue-dust', 2, 2);
      g.destroy();
    }
    this.particles = scene.add.particles(0, 0, 'rogue-dust', {
      emitting: false,
      lifespan: 280,
      speed: { min: 8, max: 30 },
      angle: { min: 190, max: 350 },
      alpha: { start: 0.65, end: 0 },
      scale: { start: 1, end: 0 },
      maxParticles: 32,
    });
    parent.add([this.weapon, this.sprite, this.trail, this.particles]);
    this.sprite.on(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (
        this.action &&
        scene.time.now >= this.action.started + this.action.duration - 20
      )
        this.action = undefined;
    });
    parent.once(Phaser.GameObjects.Events.DESTROY, () => this.destroy());
  }
  setWeapon(item?: WeaponId) {
    this.weaponId = item;
  }
  hideWeapon() {
    this.weapon.setVisible(false);
  }

  gesture(
    animation: RogueAnimation,
    time: number,
    duration?: number,
    facing?: Facing,
    id = '',
  ) {
    const sequence = this.sequences[`${animation}-${facing ?? 'down'}`];
    if (!sequence || (this.health <= 0 && animation !== 'respawn')) return;
    if (
      this.action &&
      time < this.action.started + this.action.duration &&
      rogueActionPriority(animation) <
        rogueActionPriority(this.action.animation)
    )
      return;
    this.action = {
      id,
      animation,
      started: time,
      duration:
        duration ??
        (sequence.repeat === -1
          ? Number.MAX_SAFE_INTEGER
          : sequence.durationMs),
      facing,
    };
  }
  event(event: RogueAbilityEvent, time: number) {
    if (event.phase === 'start')
      this.gesture(
        event.animation,
        time,
        event.durationMs,
        event.direction as Facing,
        event.actionId,
      );
    else if (event.phase === 'cancel' && this.action?.id === event.actionId)
      this.action = undefined;
  }
  update(time: number, distance: number, facing: Facing) {
    if (distance > 0.02 && distance < 80) {
      this.movedUntil = time + 120;
      if (
        this.action &&
        [
          'collect',
          'watering',
          'fishing',
          'interact',
          'gather',
          'open_chest',
        ].includes(this.action.animation)
      )
        this.action = undefined;
    }
    if (this.health < this.previousHealth && this.health > 0) {
      this.gesture('hit', time);
      this.sprite.setTintFill(0xffe3d0);
      this.tween?.stop();
      this.tween = this.scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration: 110,
        onComplete: () => this.sprite.clearTint(),
      });
    }
    if (this.health > 0 && this.previousHealth <= 0) {
      this.sprite.clearTint();
      this.gesture('respawn', time);
    }
    if (this.health <= 0 && this.previousHealth > 0) this.action = undefined;
    this.previousHealth = this.health;
    const stealth = this.stealthUntil > Date.now();
    if (stealth !== this.wasStealth && !this.action && this.health > 0)
      this.gesture(stealth ? 'stealth_enter' : 'stealth_exit', time);
    this.wasStealth = stealth;
    if (this.action && time >= this.action.started + this.action.duration) {
      this.sprite.emit(
        Phaser.Animations.Events.ANIMATION_COMPLETE,
        this.sprite.anims.currentAnim,
        this.sprite.anims.currentFrame,
        this.sprite,
      );
      this.action = undefined;
    }
    const moving = time < this.movedUntil;
    const state: RogueAnimation =
      this.health <= 0
        ? 'death'
        : (this.action?.animation ??
          (moving
            ? stealth
              ? 'stealth_walk'
              : this.speed >= 145
                ? 'run'
                : 'walk'
            : stealth
              ? 'stealth_idle'
              : 'idle'));
    if (state !== this.state) {
      this.state = state;
      this.lastTime = time;
    }
    const direction = this.action?.facing ?? facing;
    const elapsed = time - (this.action?.started ?? this.lastTime);
    const sequence = this.sequences[`${state}-${direction}`]!;
    const pose = rogueFrame(
      this.sequences,
      state,
      direction,
      elapsed,
      sequence.repeat === -1 ? undefined : this.action?.duration,
    );
    const key = `rogue_${state}-${direction}`;
    if (this.sprite.anims.currentAnim?.key !== key) this.sprite.play(key);
    // Avanço conforme o prazo do servidor, incluindo clientes remotos.
    this.sprite.anims.pause();
    this.sprite
      .setFrame(pose.key)
      .setAlpha(
        this.health <= 0
          ? 1 - Math.min(0.6, elapsed / 2000)
          : stealth
            ? 0.45
            : 1,
      );
    const material = rogueMaterial(this.weaponId),
      grip = sequence.grips?.[pose.frame];
    this.weapon.setVisible(
      !!this.weaponId && !!grip?.visible && this.health > 0,
    );
    if (grip) {
      this.weapon
        .setTexture(
          material ? ROGUE_WEAPONS[material].texture : 'rogue-bone-sheet',
          'dagger',
        )
        .setPosition(
          Math.round((grip.x - 32) * 2),
          Math.round((grip.y - 48) * 2),
        )
        .setAngle(grip.angle)
        .setFlipX(direction === 'left')
        .setAlpha(stealth ? 0.45 : 1);
      if (grip.behind) this.parent.moveBelow(this.weapon, this.sprite);
      else this.parent.moveAbove(this.weapon, this.sprite);
    }
    this.trail.clear();
    const attack =
      state.startsWith('attack') ||
      ['slice', 'pierce', 'crush', 'backstab', 'shadow_strike'].includes(state);
    const effectKey = `${state}-${this.action?.started ?? this.lastTime}-${pose.frame}`;
    if (attack && grip && pose.frame === (sequence.contactFrame ?? 3)) {
      this.trail
        .lineStyle(2, material ? ROGUE_WEAPONS[material].color : 0xcce0dd, 0.65)
        .beginPath()
        .arc(this.weapon.x, this.weapon.y, 17, -1.8, 1.2)
        .strokePath();
      if (this.lastEffect !== effectKey) {
        this.particles.setParticleTint(
          material ? ROGUE_WEAPONS[material].color : 0xd9e3e2,
        );
        this.particles.explode(6, this.weapon.x, this.weapon.y);
        this.lastEffect = effectKey;
      }
    }
    if (
      (state === 'run' || state === 'dodge' || state === 'shadow_step') &&
      time > this.dustAt
    ) {
      this.particles.setParticleTint(0x9d9478);
      this.particles.explode(2, 0, -1);
      this.dustAt = time + 160;
    }
    if (this.poisonUntil > Date.now()) this.weapon.setTint(0x91c95c);
    else this.weapon.clearTint();
    return { ...pose, facing: direction };
  }
  destroy() {
    this.tween?.stop();
    this.sprite.removeAllListeners();
    this.particles.destroy();
    this.trail.destroy();
    this.weapon.destroy();
  }
}
