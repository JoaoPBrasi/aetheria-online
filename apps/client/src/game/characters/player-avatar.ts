import Phaser from 'phaser';
import { RoguePlayer } from './RoguePlayer';
import { MagePlayer } from './MagePlayer';
import { WarriorPlayer } from './WarriorPlayer';
import type { RogueAbilityEvent } from '@aetheria/shared';
import { makeNameplate } from '../ui/nameplate';
import { makeSpeechBubble } from '../ui/speech-bubble';
import type { Cosmetics, WeaponId } from '@aetheria/shared';
import { weaponGrip } from './weapon-pose';
import { ModularAvatar } from './modular-avatar';
import {
  appearanceLayers,
  PLAYER_LAYERS,
  PLAYER_ANIMATIONS,
  CLEAVE_DURATION_MS,
  THRUST_DURATION_MS,
  poseAt,
  type Facing,
  type PlayerAnimation,
} from './animation';

function getOrRecolorPlayerAtlas(
  scene: Phaser.Scene,
  atlasKey: 'player-art' | 'player-combat-art',
  eyeColor?: string,
): string {
  if (!eyeColor || eyeColor.toLowerCase() === '#4cb528') {
    return atlasKey;
  }
  const cleanColor = eyeColor.replace('#', '').toLowerCase();
  const dynamicKey = `${atlasKey}:eye:${cleanColor}`;
  if (scene.textures.exists(dynamicKey)) {
    return dynamicKey;
  }

  const baseTexture = scene.textures.get(atlasKey);
  if (!baseTexture) return atlasKey;
  const sourceImage = baseTexture.getSourceImage() as
    HTMLImageElement | HTMLCanvasElement;
  if (!sourceImage || !sourceImage.width) {
    return atlasKey;
  }

  const canvas = document.createElement('canvas');
  canvas.width = sourceImage.width;
  canvas.height = sourceImage.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return atlasKey;

  ctx.drawImage(sourceImage, 0, 0);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imgData.data;
  const eyeRgb = [1, 3, 5].map((offset) =>
    parseInt(eyeColor.slice(offset, offset + 2), 16),
  );

  let recolored = false;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] === 76 && data[i + 1] === 181 && data[i + 2] === 40) {
      data[i] = eyeRgb[0]!;
      data[i + 1] = eyeRgb[1]!;
      data[i + 2] = eyeRgb[2]!;
      recolored = true;
    }
  }

  if (!recolored) return atlasKey;

  ctx.putImageData(imgData, 0, 0);

  const jsonKey =
    atlasKey === 'player-combat-art'
      ? 'player-combat-atlas-data'
      : 'player-atlas-data';
  const atlasJson = scene.cache.json.get(jsonKey);
  if (atlasJson) {
    scene.textures.addAtlas(
      dynamicKey,
      canvas as unknown as HTMLImageElement,
      atlasJson,
    );
    return dynamicKey;
  }

  return atlasKey;
}

/** All layers use the original 64px frame and the same foot pivot, including actions. */
export class PlayerAvatar extends Phaser.GameObjects.Container {
  rogue?: RoguePlayer;
  mage?: MagePlayer;
  warrior?: WarriorPlayer;
  setWarriorPresence(enabled: boolean, health = 120, speed = 160) {
    if (!enabled) {
      if (this.warrior) {
        this.warrior.sprite.setVisible(false);
      }
      return;
    }
    if (!this.warrior) {
      this.modular?.hide();
      this.modularActive = false;
      this.warrior = new WarriorPlayer(this.scene, this);
      for (const sprite of this.layers.values()) sprite.setVisible(false);
      this.weapon.setVisible(false);
      this.trail.setVisible(false);
    }
    this.warrior.sprite.setVisible(true);
    Object.assign(this.warrior, { health, speed });
  }
  setMagePresence(enabled: boolean, health = 100, speed = 160) {
    if (!enabled) {
      if (this.mage) {
        this.mage.sprite.setVisible(false);
      }
      return;
    }
    if (!this.mage) {
      this.modular?.hide();
      this.modularActive = false;
      this.mage = new MagePlayer(this.scene, this);
      for (const sprite of this.layers.values()) sprite.setVisible(false);
      this.weapon.setVisible(false);
      this.trail.setVisible(false);
    }
    this.mage.sprite.setVisible(true);
    Object.assign(this.mage, { health, speed });
  }
  setRoguePresence(
    enabled: boolean,
    stealthUntil = 0,
    poisonUntil = 0,
    health = 100,
    speed = 160,
  ) {
    if (!enabled) return;
    if (!this.rogue) {
      this.rogue = new RoguePlayer(this.scene, this);
      for (const sprite of this.layers.values()) sprite.setVisible(false);
      this.weapon.setVisible(false);
      this.trail.setVisible(false);
    }
    Object.assign(this.rogue, { stealthUntil, poisonUntil, health, speed });
  }
  playRogueEvent(event: RogueAbilityEvent, time: number) {
    this.rogue?.event(event, time);
  }
  private layers = new Map<string, Phaser.GameObjects.Sprite>();
  private modular?: ModularAvatar;
  private modularActive = false;
  private weapon: Phaser.GameObjects.Sprite;
  private trail: Phaser.GameObjects.Sprite;
  private lookKey = '';
  private frameKey = '';
  private startedAt = 0;
  private movingUntil = 0;
  private currentSpeechBubble?: Phaser.GameObjects.Container;
  private action?: {
    state: PlayerAnimation;
    until: number;
    facing?: Facing;
    durationMs?: number;
    weapon?: WeaponId | null;
  };
  state: PlayerAnimation = 'idle';
  facing: Facing = 'down';
  constructor(scene: Phaser.Scene, name?: string) {
    super(scene, 1040, 1040);
    this.add(scene.add.ellipse(0, 0, 25, 9, 0x10251e, 0.35));
    this.weapon = scene.add
      .sprite(0, 0, 'player-art', 'weapon:sword')
      .setScale(2)
      .setOrigin(0.5, 0.75)
      .setVisible(false);
    this.add(this.weapon);
    if (!scene.textures.exists('oak-staff-art')) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#332821';
      ctx.fillRect(29, 18, 5, 31);
      ctx.fillStyle = '#79502f';
      ctx.fillRect(30, 20, 3, 28);
      ctx.fillStyle = '#b68a4a';
      ctx.fillRect(30, 22, 1, 24);
      ctx.fillStyle = '#485653';
      ctx.fillRect(27, 15, 9, 9);
      ctx.fillStyle = '#79b6a8';
      ctx.fillRect(29, 16, 5, 6);
      ctx.fillStyle = '#c1d8bf';
      ctx.fillRect(29, 16, 2, 3);
      scene.textures.addCanvas('oak-staff-art', canvas);
    }
    for (const layer of PLAYER_LAYERS) {
      const sprite = scene.add
        .sprite(0, 0, 'player-art', `idle-down-0:${layer}`)
        .setScale(2)
        .setOrigin(0.5, 0.75);
      this.add(sprite);
      this.layers.set(layer, sprite);
    }
    this.trail = scene.add
      .sprite(0, 0, 'player-art', 'chop-side-3:trail-iron_sword')
      .setScale(2)
      .setOrigin(0.5, 0.75)
      .setVisible(false);
    this.add(this.trail);
    if (name) this.add(makeNameplate(scene, name, 'player', 0, -72));
    scene.add.existing(this);
  }
  playGesture(
    state: PlayerAnimation,
    time: number,
    facing?: Facing,
    durationMs?: number,
    weapon?: WeaponId | null,
  ) {
    this.modular?.restart();
    if (
      state === 'hit' &&
      (this.action?.state === 'cleave' ||
        this.action?.state === 'iron_thrust') &&
      time < this.action.until
    )
      return;
    if (this.rogue) {
      const mapped =
        state === 'hit'
          ? 'hit'
          : state === 'attack' || state === 'cleave' || state === 'iron_thrust'
            ? 'attack_01'
            : state === 'chop'
              ? 'slice'
              : state === 'mine'
                ? 'crush'
                : state === 'water'
                  ? 'watering'
                  : state === 'collect'
                    ? 'collect'
                    : 'interact';
      this.rogue.gesture(mapped, time, durationMs, facing);
      return;
    }
    if (this.mage) {
      if (state === 'idle') {
        this.mage.cancelGesture();
        return;
      }
      const mapped =
        state === 'hit'
          ? 'hit'
          : state === 'attack' || state === 'cleave' || state === 'iron_thrust'
            ? 'attack_01'
            : 'idle';
      this.mage.gesture(mapped, time, durationMs, facing);
      return;
    }
    if (this.warrior) {
      const mapped =
        state === 'hit'
          ? 'hit'
          : state === 'cleave'
            ? 'crush'
            : state === 'attack' || state === 'iron_thrust'
              ? 'slice'
              : 'idle';
      this.warrior.gesture(mapped, time, durationMs, facing);
      return;
    }
    const animation = PLAYER_ANIMATIONS[state];
    const dur =
      state === 'cleave'
        ? CLEAVE_DURATION_MS
        : state === 'iron_thrust'
          ? THRUST_DURATION_MS
          : (durationMs ?? (animation.frames * 1000) / animation.fps);
    this.action = {
      state,
      until: time + dur,
      facing,
      durationMs: dur,
      weapon,
    };
    this.startedAt = time;
    this.state = state;
    this.frameKey = '';
  }
  private updateClassAppearance(
    driver: RoguePlayer | WarriorPlayer,
    time: number,
    facing: Facing,
    look: Cosmetics,
    equipped?: WeaponId,
  ) {
    const state = driver.state;
    const clip = this.state === 'walk' && state !== 'stealth_walk' ? 'walk'
      : state === 'idle' ? 'idle'
      : ['attack_01', 'slice', 'crush'].includes(state) ? 'attack' : undefined;
    if (!clip || !this.scene.textures.exists('modular:base-masculina') ||
      !this.scene.textures.exists('modular:base-feminina')) {
      this.modular?.hide();
      driver.sprite.setVisible(true);
      return undefined;
    }
    this.modular ??= new ModularAvatar(this);
    driver.sprite.setVisible(false);
    if (driver instanceof RoguePlayer) driver.hideWeapon();
    return this.modular.update(clip, time, facing, look, equipped);
  }
  showSpeechBubble(message: string, durationMs = 5000) {
    if (this.currentSpeechBubble) {
      this.currentSpeechBubble.destroy();
      this.currentSpeechBubble = undefined;
    }
    const bubble = makeSpeechBubble(this.scene, message, durationMs, () => {
      if (this.currentSpeechBubble === bubble) {
        this.currentSpeechBubble = undefined;
      }
    });
    this.add(bubble);
    this.currentSpeechBubble = bubble;
  }
  updatePose(
    time: number,
    x: number,
    y: number,
    facing: Facing,
    look: Cosmetics,
    equipped?: WeaponId,
  ) {
    const distance = Math.hypot(x - this.x, y - this.y);
    if (this.rogue) {
      this.setPosition(x, y).setDepth(y);
      this.facing = facing;
      this.rogue.setWeapon(equipped);
      const pose = this.rogue.update(time, distance, facing);
      this.state = ['walk', 'run', 'stealth_walk'].includes(this.rogue.state)
        ? 'walk'
        : 'idle';
      return { ...pose, frame: this.updateClassAppearance(this.rogue, time, pose.facing, look, equipped) ?? pose.frame };
    }
    if (this.mage) {
      this.setPosition(x, y).setDepth(y);
      this.facing = facing;
      const pose = this.mage.update(time, distance, facing, look.gender);
      this.state = ['walk', 'run'].includes(this.mage.state) ? 'walk' : 'idle';
      return pose;
    }
    if (this.warrior) {
      this.setPosition(x, y).setDepth(y);
      this.facing = facing;
      const pose = this.warrior.update(time, distance, facing, look.gender);
      this.state = ['walk', 'run'].includes(this.warrior.state)
        ? 'walk'
        : 'idle';
      return pose;
    }
    if (distance > 0.02 && distance < 80) {
      this.movingUntil = time + 120;
      if (
        this.action?.state !== 'cleave' &&
        this.action?.state !== 'iron_thrust'
      )
        this.action = undefined;
    }
    this.setPosition(x, y).setDepth(y);
    const action =
      this.action && time < this.action.until ? this.action : undefined;
    if (!action) this.action = undefined;
    const state = action
      ? action.state
      : time < this.movingUntil
        ? 'walk'
        : 'idle';
    if (action) facing = action.facing ?? facing;
    if (state !== this.state || facing !== this.facing) {
      if (!action) this.startedAt = time;
      this.state = state;
      this.facing = facing;
    }
    const modularClip = state === 'idle' || state === 'walk' ? state
      : ['attack', 'cleave', 'iron_thrust'].includes(state) ? 'attack' : undefined;
    if (
      modularClip &&
      this.scene.textures.exists('modular:base-masculina') &&
      this.scene.textures.exists('modular:base-feminina')
    ) {
      this.modular ??= new ModularAvatar(this);
      if (!this.modularActive) {
        for (const sprite of this.layers.values()) sprite.setVisible(false);
        this.weapon.setVisible(false);
        this.trail.setVisible(false);
        this.lookKey = '';
        this.frameKey = '';
      }
      this.modularActive = true;
      const weapon = action?.weapon !== undefined ? action.weapon ?? undefined : equipped;
      const frame = this.modular.update(modularClip, time, facing, look, weapon);
      return { ...poseAt(state, facing, time - this.startedAt, action?.durationMs), frame };
    }
    if (this.modularActive) {
      this.modular?.hide();
      this.modularActive = false;
    }
    const key = [
      look.clothingColor,
      look.hairColor,
      look.skinColor,
      look.eyeColor,
      look.hairStyle,
    ].join('|');
    if (key !== this.lookKey) {
      this.lookKey = key;
      for (const sprite of this.layers.values()) sprite.setVisible(false);
      for (const { layer, color } of appearanceLayers(look)) {
        const sprite = this.layers.get(layer)!;
        sprite.setVisible(true);
        if (color) sprite.setTint(parseInt(color.slice(1), 16));
        else sprite.clearTint();
      }
    }
    const pose = poseAt(
        state,
        facing,
        time - this.startedAt,
        action?.durationMs,
      ),
      melee =
        state === 'cleave' || state === 'attack' || state === 'iron_thrust',
      weapon = melee && action?.weapon !== undefined ? action.weapon : equipped,
      frameKey = `${state}:${pose.key}:${facing}:${weapon ?? ''}:${look.eyeColor ?? ''}`;
    if (frameKey !== this.frameKey) {
      const baseAtlas = melee ? 'player-combat-art' : 'player-art';
      const recoloredBaseAtlas = getOrRecolorPlayerAtlas(
        this.scene,
        baseAtlas,
        look.eyeColor,
      );
      for (const [layer, sprite] of this.layers) {
        sprite
          .setTexture(
            layer === 'base' ? recoloredBaseAtlas : baseAtlas,
            `${pose.key}:${layer}`,
          )
          .setFlipX(pose.flip);
      }
      const grip = weapon && weaponGrip(state, facing, pose.frame);
      this.weapon.setVisible(!!grip);
      if (grip && weapon) {
        this.weapon
          .setTexture(
            weapon.endsWith('_staff') ? 'oak-staff-art' : 'player-art',
            weapon.endsWith('_staff') ? undefined : `weapon:${weapon}`,
          )
          .setFlipX(grip.flip)
          .setPosition(grip.x, grip.y)
          .setAngle(grip.angle);
        this.moveTo(this.weapon, grip.behind ? 1 : this.layers.size + 2);
      }
      const trail =
        !!weapon &&
        !weapon.endsWith('_staff') &&
        (state === 'attack' || state === 'cleave') &&
        (pose.frame === 3 || (state === 'cleave' && pose.frame === 4));
      this.trail.setVisible(trail);
      if (trail)
        this.trail.setFrame(`${pose.key}:trail-${weapon}`).setFlipX(pose.flip);
      this.frameKey = frameKey;
    }
    return pose;
  }
}
