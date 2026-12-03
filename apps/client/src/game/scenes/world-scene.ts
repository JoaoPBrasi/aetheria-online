import Phaser from 'phaser';
import {
  MAP_SIZE,
  TILE_SIZE,
  WORLD_ART_REVISION,
  CAMPFIRE,
  PLAZA_CAMPFIRE,
  TREASURE_CHESTS,
  RESOURCES,
  treeStage,
  FARM_PLOTS,
  CRAFTING_STATIONS,
  cropStatus,
  equippedWeapon,
  MONSTERS,
  ARENA_ENEMY_ATTACKS,
  NPCS,
  SIGNPOSTS,
  type WorldArtwork,
  type ResourceStates,
  type ResourceDefinition,
  type ForageNode,
  type CombatFeedback,
  type WorldWarriorAction,
  type WorldWarriorMotion,
} from '@aetheria/shared';
import { paintFarmPlot } from '../farm-plot-art';
import { WorldAmbience } from '../world-ambience';
import { gameBridge } from '../managers/game-bridge';
import { movement } from '../networking/movement';
import { MOVEMENT_STEP_MS, presentLocalMovement } from '../networking/local-movement-view';
import { PlayerAvatar } from '../characters/player-avatar';
import { MAGE_ATLAS_PATH, mageSheetPath } from '../characters/MageAnimations';
import { WARRIOR_ATLAS_PATH, warriorSheetPath } from '../characters/WarriorAnimations';
import { loadModularAvatar } from '../characters/modular-avatar';
import { showRogueEffects } from '../RogueEffects';
import { makeNameplate } from '../ui/nameplate';
import type { Cosmetics } from '@aetheria/shared';
import {
  CLEAVE_CONTACT_MS,
  THRUST_CONTACT_MS,
  facingForCleave,
  isIronThrust,
} from '../characters/animation';
import { playCombatSound, unlockCombatAudio } from '../combat-audio';
import { drawBladeTrail, drawDanger } from '../../combat-arena/combat-presentation';
import { drawTendonSlow, drawWarriorSkill } from '../../combat-arena/warrior-skill-effects';
import { DamagePopups } from '../../combat-arena/damage-popups';
import { registerMageEffects, showMageWard } from '../mage-effects';
import {
  showCombatEffect,
  showMeleeImpact,
  showToolEffect,
  type ToolEffectKind,
} from '../combat-effects';
import { audioManager } from '../audio/audio-manager';

export class WorldScene extends Phaser.Scene {
  private avatar!: PlayerAvatar;
  private pressed = new Set<string>();
  private worldGuard = false;
  private guardUsesTarget = false;
  private mouseAim = false;
  private guardSentAt = 0;
  private warriorMotions = new Map<string, WorldWarriorMotion>();
  private warriorEffects!: Phaser.GameObjects.Graphics;
  private warriorNumbers!: DamagePopups;
  private active = false;
  private focusRing!: Phaser.GameObjects.Graphics;
  private focusKey?: string;
  private walking = false;
  private lastFootstepTime = 0;
  private dangerRing!: Phaser.GameObjects.Graphics;
  private targetRing!: Phaser.GameObjects.Graphics;
  private plots = new Map<
    string,
    {
      shape: Phaser.GameObjects.Rectangle;
      art: Phaser.GameObjects.Graphics;
      appearance: string;
    }
  >();
  private accumulator = 0;
  private hadMovementInput = false;
  private renderedPosition?: { x: number; y: number };
  private lastToolAction?: Record<string, unknown>;
  private lastToolAnimTime = 0;
  private pendingMeleeImpacts: { at: number; play: (time: number) => void }[] =
    [];
  private remoteSprites = new Map<string, PlayerAvatar>();
  private coverCells = new Map<string, Set<Phaser.GameObjects.Image>>();
  private fadingCover = new Set<Phaser.GameObjects.Image>();
  private groveSprites = new Map<
    string,
    Record<ReturnType<typeof treeStage>, Phaser.GameObjects.Image>
  >();
  private gatherSprites = new Map<
    string,
    {
      image: Phaser.GameObjects.Image;
      label: Phaser.GameObjects.Container;
      shadow: Phaser.GameObjects.Ellipse;
    }
  >();
  private forage?: ForageNode[];
  private monsterSprites = new Map<
    string,
    {
      container: Phaser.GameObjects.Container;
      figure: Phaser.GameObjects.Container;
      body: Phaser.GameObjects.Ellipse | Phaser.GameObjects.Sprite;
      label: Phaser.GameObjects.Container;
      hpBg: Phaser.GameObjects.Rectangle;
      hpFill: Phaser.GameObjects.Rectangle;
      barWidth: number;
      hurtUntil: number;
      meleeRecoil?: { x: number; y: number };
      holdUntil?: number;
      dying?: boolean;
    }
  >();
  private chestSprites = new Map<
    string,
    {
      sprite: Phaser.GameObjects.Sprite;
      nameplate: Phaser.GameObjects.Container;
      opened: boolean;
    }
  >();
  private ambientParticles?: {
    embers: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      maxLife: number;
      shape: Phaser.GameObjects.Arc;
    }[];
    leaves: {
      x: number;
      y: number;
      vy: number;
      seed: number;
      shape: Phaser.GameObjects.Arc;
    }[];
    ripples: {
      x: number;
      y: number;
      progress: number;
      shape: Phaser.GameObjects.Ellipse;
    }[];
  };
  private ambience?: WorldAmbience;
  private lightHalos: {
    halo: Phaser.GameObjects.Ellipse;
    baseX: number;
    baseY: number;
    seed: number;
  }[] = [];
  constructor(private readonly selectedLook?: () => Cosmetics | undefined) {
    super('world');
  }
  preload() {
    loadModularAvatar(this);
    this.load.image('rogue-wood-sheet', '/sprites/rogue/wood-weapons.png');
    this.load.image('rogue-bone-sheet', '/sprites/rogue/bone-weapons.png');
    this.load.atlas(
      'rogue-art',
      '/sprites/rogue/rogue-atlas-v2.png',
      '/sprites/rogue/rogue-atlas-v2.json',
    );
    this.load.json('rogue-atlas-data', '/sprites/rogue/rogue-atlas-v2.json');
    for (const variant of ['male', 'female'] as const)
      this.load.atlas(`mage-${variant}`, mageSheetPath(variant), MAGE_ATLAS_PATH);
    this.load.json('mage-atlas-data', MAGE_ATLAS_PATH);
    for (const gender of ['male', 'female'])
      this.load.atlas(`warrior-${gender}`, warriorSheetPath(gender), WARRIOR_ATLAS_PATH);
    this.load.json('warrior-young-atlas', WARRIOR_ATLAS_PATH);
    this.load.atlas(
      'warrior-art',
      '/sprites/warrior/warrior-atlas.png',
      '/sprites/warrior/warrior-atlas.json',
    );
    this.load.json('warrior-atlas-data', '/sprites/warrior/warrior-atlas.json');
    this.load.spritesheet(
      'warrior-spritecook-idle',
      '/sprites/warrior/warrior-idle-sheet.png',
      {
        frameWidth: 36,
        frameHeight: 36,
      },
    );
    const knightSheets = [
      { key: 'knight-idle', path: '/sprites/warrior/knight/idle.png' },
      { key: 'knight-walk', path: '/sprites/warrior/knight/walk.png' },
      { key: 'knight-run', path: '/sprites/warrior/knight/run.png' },
      { key: 'knight-attack1', path: '/sprites/warrior/knight/attack1.png' },
      { key: 'knight-attack2', path: '/sprites/warrior/knight/attack2.png' },
      { key: 'knight-attack3', path: '/sprites/warrior/knight/attack3.png' },
      { key: 'knight-block', path: '/sprites/warrior/knight/block.png' },
      { key: 'knight-hurt', path: '/sprites/warrior/knight/hurt.png' },
      { key: 'knight-death', path: '/sprites/warrior/knight/death.png' },
    ];
    for (const { key, path } of knightSheets) {
      this.load.spritesheet(key, path, { frameWidth: 112, frameHeight: 96 });
    }
    this.load.spritesheet('knight-run-north', '/sprites/warrior/knight/run-north.png', {
      frameWidth: 64,
      frameHeight: 64,
    });
    this.load.spritesheet('knight-run-south', '/sprites/warrior/knight/run-south.png', {
      frameWidth: 64,
      frameHeight: 64,
    });
    this.load.atlas(
      'arcane-orb',
      '/sprites/skills/arcane-orb.png',
      '/sprites/skills/arcane-orb.json',
    );
    this.load.atlas(
      'fireball-explosion',
      '/sprites/skills/fireball-explosion.png',
      '/sprites/skills/fireball-explosion.json',
    );
    this.load.atlas(
      'hex-shield',
      '/sprites/skills/hex-shield.png',
      '/sprites/skills/hex-shield.json',
    );
    this.load.atlas(
      'heal-pillar',
      '/sprites/skills/heal-pillar.png',
      '/sprites/skills/heal-pillar.json',
    );
    this.load.atlas(
      'impact-burst',
      '/sprites/skills/impact-burst.png',
      '/sprites/skills/impact-burst.json',
    );
    this.load.atlas(
      'player-art',
      '/sprites/player-atlas.png',
      '/maps/player-atlas.json',
    );
    this.load.json('player-atlas-data', '/maps/player-atlas.json');
    this.load.atlas(
      'player-combat-art',
      '/sprites/player-combat-atlas.png',
      '/maps/player-combat-atlas.json',
    );
    this.load.json(
      'player-combat-atlas-data',
      '/maps/player-combat-atlas.json',
    );
    this.load.image('world-ground', '/sprites/brumavale-ground.png');
    this.load.atlas(
      'world-props',
      '/sprites/brumavale-props.png',
      '/maps/brumavale-props.json',
    );
    this.load.json('world-art', '/maps/brumavale-art.json');
    this.load.spritesheet('npc-wizard', '/sprites/npc-wizard-idle.png', {
      frameWidth: 32,
      frameHeight: 32,
    });
    this.load.spritesheet('npc-merchant', '/sprites/npc-merchant-idle.png', {
      frameWidth: 64,
      frameHeight: 64,
    });
    this.load.spritesheet('bonfire', '/sprites/bonfire-burn.png', {
      frameWidth: 32,
      frameHeight: 48,
    });
    this.load.image('station-workbench', '/sprites/station-workbench.png');
    this.load.image('station-anvil', '/sprites/station-anvil.png');
    this.load.image('furnace-stone', '/sprites/furnace-stone.png');
    this.load.image('signpost', '/sprites/signpost.png');
    this.load.spritesheet('chest', '/sprites/chest.png', {
      frameWidth: 32,
      frameHeight: 32,
    });
    this.load.image('resource-rock', '/sprites/resource-rock.png');
    this.load.image('resource-bush', '/sprites/resource-bush.png');
    this.load.image('tree-young', '/sprites/tree-medium.png');
    this.load.image('farm-plot-tilled', '/sprites/farm-plot-tilled.png');
    this.load.spritesheet('monster-slime', '/sprites/monster-slime.png', {
      frameWidth: 64,
      frameHeight: 64,
    });
    this.load.spritesheet('vfx-magic-dart', '/sprites/vfx-magic-dart.png', {
      frameWidth: 48,
      frameHeight: 48,
    });
    this.load.spritesheet(
      'vfx-arcane-impact',
      '/sprites/vfx-arcane-impact.png',
      {
        frameWidth: 64,
        frameHeight: 64,
      },
    );
  }
  create() {
    this.focusRing = this.add.graphics().setDepth(5001);
    this.dangerRing = this.add.graphics().setDepth(2);
    this.targetRing = this.add.graphics().setDepth(20);
    this.warriorEffects = this.add.graphics().setDepth(4999);
    this.warriorNumbers = new DamagePopups(this);
    this.input.mouse?.disableContextMenu();
    gameBridge.warriorCommand = (action, useTarget) => this.commandWarrior(action, useTarget);
    gameBridge.warriorMotion = (motion, local) => this.warriorMotions.set(local ? '' : motion.sessionId, motion);
    this.input.on('pointermove', () => { this.mouseAim = true; });

    this.input.on(
      'pointerdown',
      (
        pointer: Phaser.Input.Pointer,
        currentlyOver: Phaser.GameObjects.GameObject[],
      ) => {
        if (this.active && gameBridge.getSnapshot().gameplay?.class === 'warrior') {
          this.mouseAim = true;
          if (pointer.button === 2) {
            this.commandWarrior({ kind: 'guard', held: true });
            return;
          }
          if (pointer.button === 0 && currentlyOver.every(item => item.getData('warriorEnemy'))) {
            this.commandWarrior({ kind: 'attack' });
            return;
          }
        }
        if (currentlyOver.length === 0 && pointer.button === 0) {
          gameBridge.selectTarget(null);
        }
      },
    );

    const artwork = this.cache.json.get('world-art') as WorldArtwork;
    if (
      artwork.revision !== WORLD_ART_REVISION ||
      artwork.width !== MAP_SIZE * TILE_SIZE ||
      artwork.height !== MAP_SIZE * TILE_SIZE
    )
      throw new Error('O mapa visual precisa ser gerado novamente.');
    this.game.canvas.dataset.worldWidth = String(artwork.width);
    this.game.canvas.dataset.worldHeight = String(artwork.height);
    this.add.image(0, 0, 'world-ground').setOrigin(0).setDepth(-1);
    this.ambience = new WorldAmbience(this);
    registerMageEffects(this);
    for (const p of artwork.props) {
      const prop = this.add
        .image(p.x, p.y, 'world-props', p.frame)
        .setOrigin(0)
        .setDepth(p.depth);
      if (p.frame.startsWith('tree:') || p.frame.startsWith('house:'))
        this.registerCover(prop);
      if (p.frame.startsWith('tree:')) this.ambience.addTree(prop);
    }
    for (const kind of ['orc', 'skeleton'])
      if (!this.anims.exists(`${kind}-idle`))
        this.anims.create({
          key: `${kind}-idle`,
          frames: Array.from({ length: 4 }, (_, i) => ({
            key: 'world-props',
            frame: `${kind}-idle-${i}`,
          })),
          frameRate: 5,
          repeat: -1,
        });

    if (!this.anims.exists('slime-idle')) {
      this.anims.create({
        key: 'slime-idle',
        frames: this.anims.generateFrameNumbers('monster-slime', {
          start: 0,
          end: 3,
        }),
        frameRate: 5,
        repeat: -1,
      });
    }
    if (!this.anims.exists('slime-hop')) {
      this.anims.create({
        key: 'slime-hop',
        frames: this.anims.generateFrameNumbers('monster-slime', {
          start: 8,
          end: 15,
        }),
        frameRate: 8,
        repeat: -1,
      });
    }
    if (!this.anims.exists('slime-death')) {
      this.anims.create({
        key: 'slime-death',
        frames: this.anims.generateFrameNumbers('monster-slime', {
          start: 16,
          end: 23,
        }),
        frameRate: 10,
        repeat: 0,
      });
    }

    if (!this.anims.exists('warrior-spritecook-idle')) {
      this.anims.create({
        key: 'warrior-spritecook-idle',
        frames: this.anims.generateFrameNumbers('warrior-spritecook-idle', {
          start: 0,
          end: 7,
        }),
        frameRate: 8,
        repeat: -1,
      });
    }

    const knightAnims = [
      { key: 'knight-idle', sheet: 'knight-idle', start: 0, end: 13, fps: 10, repeat: -1 },
      { key: 'knight-walk', sheet: 'knight-walk', start: 0, end: 7, fps: 10, repeat: -1 },
      { key: 'knight-run', sheet: 'knight-run', start: 0, end: 7, fps: 12, repeat: -1 },
      { key: 'knight-attack1', sheet: 'knight-attack1', start: 0, end: 7, fps: 14, repeat: 0 },
      { key: 'knight-attack2', sheet: 'knight-attack2', start: 0, end: 8, fps: 14, repeat: 0 },
      { key: 'knight-attack3', sheet: 'knight-attack3', start: 0, end: 10, fps: 14, repeat: 0 },
      { key: 'knight-block', sheet: 'knight-block', start: 0, end: 5, fps: 8, repeat: 0 },
      { key: 'knight-hurt', sheet: 'knight-hurt', start: 0, end: 7, fps: 10, repeat: 0 },
      { key: 'knight-death', sheet: 'knight-death', start: 0, end: 14, fps: 10, repeat: 0 },
      { key: 'knight-run-north', sheet: 'knight-run-north', start: 0, end: 7, fps: 12, repeat: -1 },
      { key: 'knight-run-south', sheet: 'knight-run-south', start: 0, end: 7, fps: 12, repeat: -1 },
    ];
    for (const def of knightAnims) {
      if (this.anims.exists(def.key) || !this.textures.exists(def.sheet)) continue;
      const frames = this.anims.generateFrameNumbers(def.sheet, {
        start: def.start,
        end: def.end,
      });
      if (frames.length === 0) continue;
      this.anims.create({
        key: def.key,
        frames,
        frameRate: def.fps,
        repeat: def.repeat,
      });
    }

    if (!this.anims.exists('vfx-magic-dart-fly')) {
      this.anims.create({
        key: 'vfx-magic-dart-fly',
        frames: this.anims.generateFrameNumbers('vfx-magic-dart', {
          start: 0,
          end: 7,
        }),
        frameRate: 16,
        repeat: -1,
      });
    }
    if (!this.anims.exists('vfx-arcane-impact-hit')) {
      this.anims.create({
        key: 'vfx-arcane-impact-hit',
        frames: this.anims.generateFrameNumbers('vfx-arcane-impact', {
          start: 0,
          end: 4,
        }),
        frameRate: 16,
        repeat: 0,
      });
    }

    if (!this.anims.exists('npc-wizard-idle')) {
      this.anims.create({
        key: 'npc-wizard-idle',
        frames: this.anims.generateFrameNumbers('npc-wizard', {
          start: 0,
          end: 3,
        }),
        frameRate: 4,
        repeat: -1,
      });
    }
    if (!this.anims.exists('npc-merchant-idle')) {
      this.anims.create({
        key: 'npc-merchant-idle',
        frames: this.anims.generateFrameNumbers('npc-merchant', {
          start: 0,
          end: 3,
        }),
        frameRate: 4,
        repeat: -1,
      });
    }
    if (!this.anims.exists('bonfire-burn')) {
      this.anims.create({
        key: 'bonfire-burn',
        frames: this.anims.generateFrameNumbers('bonfire', {
          start: 0,
          end: 3,
        }),
        frameRate: 6,
        repeat: -1,
      });
    }

    for (const fire of CRAFTING_STATIONS.filter(
      (station) => station.type === 'campfire',
    )) {
      const { x, y } = fire;
      const central = fire.id === 'campfire-plaza';
      const shadowY = y + (central ? 16 : 14);
      this.add
        .ellipse(
          x,
          shadowY,
          central ? 52 : 44,
          central ? 22 : 18,
          0x132b24,
          0.45,
        )
        .setDepth(y - 1);

      const glow = this.add
        .ellipse(
          x,
          shadowY,
          central ? 60 : 50,
          central ? 28 : 22,
          0xffaa33,
          0.15,
        )
        .setDepth(y - 2);

      this.tweens.add({
        targets: glow,
        alpha: { from: 0.1, to: 0.22 },
        scaleX: { from: 1, to: 1.06 },
        scaleY: { from: 1, to: 1.06 },
        duration: 750,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });

      this.add
        .sprite(x, shadowY, 'bonfire')
        .setOrigin(0.5, 47 / 48)
        .setScale(central ? 2.05 : 1.75)
        .setDepth(y)
        .play('bonfire-burn')
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', (pointer: Phaser.Input.Pointer) => { if (pointer.button === 0) gameBridge.interact?.(fire.id); });
    }

    for (const plot of FARM_PLOTS) {
      const px = plot.tileX * 32 + 16;
      const py = plot.tileY * 32 + 16;
      this.add.image(px, py, 'farm-plot-tilled').setDepth(0.5);
      const art = this.add.graphics({ x: px, y: py }).setDepth(0.6);
      paintFarmPlot(art, 'empty', null);
      const shape = this.add
        .rectangle(px, py, 28, 28)
        .setStrokeStyle(2, 0xc2ad79)
        .setDepth(1);
      this.plots.set(plot.id, { shape, art, appearance: 'empty:null' });
      shape
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', (pointer: Phaser.Input.Pointer) => { if (pointer.button === 0) gameBridge.interact?.(plot.id); });
    }
    const minPlotX = Math.min(...FARM_PLOTS.map((p) => p.tileX * 32 + 16));
    const maxPlotX = Math.max(...FARM_PLOTS.map((p) => p.tileX * 32 + 16));
    const minPlotY = Math.min(...FARM_PLOTS.map((p) => p.tileY * 32 + 16));
    const maxPlotY = Math.max(...FARM_PLOTS.map((p) => p.tileY * 32 + 16));
    for (let fx = minPlotX - 16; fx <= maxPlotX + 16; fx += 32) {
      if (fx < minPlotX + 48 || fx > minPlotX + 112)
        this.add
          .image(fx, minPlotY - 36, 'world-props', 'fence:white')
          .setDepth(minPlotY - 36);
      this.add
        .image(fx, maxPlotY + 36, 'world-props', 'fence:white')
        .setDepth(maxPlotY + 36);
    }
    this.createResources();
    for (const [x, y] of [
      [49.5, 44.5],
      [55.5, 44.5],
      [51.5, 40.5],
      [54.5, 45.5],
    ] as const)
      this.add
        .image(x * TILE_SIZE, y * TILE_SIZE, 'resource-flower')
        .setDepth(y * TILE_SIZE);
    for (const station of CRAFTING_STATIONS) {
      if (station.type === 'campfire') continue;
      const isFurnace = station.type === 'furnace';
      const textureKey = {
        forge: 'station-anvil',
        furnace: 'furnace-stone',
        workbench: 'station-workbench',
      }[station.type];
      this.add
        .ellipse(
          station.x,
          station.y + 16,
          isFurnace ? 46 : 60,
          20,
          0x132b24,
          0.38,
        )
        .setDepth(station.y - 1);
      this.add
        .image(station.x, station.y - (isFurnace ? 8 : 0), textureKey)
        .setScale(1.55)
        .setDepth(station.y)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', (pointer: Phaser.Input.Pointer) => { if (pointer.button === 0) gameBridge.interact?.(station.id); });

      makeNameplate(
        this,
        station.name,
        'object',
        station.x,
        station.y - (isFurnace ? 70 : 44),
      ).setDepth(station.y + 1);
    }
    for (const npc of NPCS) {
      const spriteKey = npc.spriteKey ?? 'npc-wizard';
      const animKey = npc.animKey ?? 'npc-wizard-idle';
      const scale = npc.scale ?? 2.2;
      const originY = npc.originY ?? 1;
      const shadow = this.add.ellipse(0, 6, 36, 14, 0x132b24, 0.45);
      const sprite = this.add
        .sprite(0, 6, spriteKey)
        .setScale(scale)
        .setOrigin(0.5, originY);
      sprite.play(animKey);
      const label = makeNameplate(this, `✦ ${npc.name}`, 'npc', 0, -76);
      const title = this.add
        .text(0, -100, npc.title, {
          fontSize: '10px',
          color: '#a3bfab',
        })
        .setOrigin(0.5);

      const npcContainer = this.add.container(npc.x, npc.y, [
        shadow,
        sprite,
        label,
        title,
      ]);
      npcContainer.setSize(48, 76);
      npcContainer.setDepth(npc.y);
      npcContainer
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', (pointer: Phaser.Input.Pointer) => {
          if (pointer.button !== 0) return;
          gameBridge.selectTarget(npc.id);
          gameBridge.interact?.(npc.id);
        });
    }

    for (const post of SIGNPOSTS) {
      this.add
        .ellipse(post.x, post.y + 12, 28, 10, 0x132b24, 0.45)
        .setDepth(post.y - 1);

      this.add
        .image(post.x, post.y, 'signpost')
        .setScale(1.5)
        .setOrigin(0.5, 29 / 32)
        .setDepth(post.y)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', (pointer: Phaser.Input.Pointer) => { if (pointer.button === 0) gameBridge.interact?.(post.id); });

    }

    for (const chest of TREASURE_CHESTS) {
      this.add
        .ellipse(chest.x, chest.y + 10, 32, 12, 0x132b24, 0.45)
        .setDepth(chest.y - 1);

      const sprite = this.add
        .sprite(chest.x, chest.y, 'chest', 0)
        .setScale(1.25)
        .setOrigin(0.5, 26 / 32)
        .setDepth(chest.y)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', (pointer: Phaser.Input.Pointer) => { if (pointer.button === 0) gameBridge.interact?.(chest.id); });

      const nameplate = makeNameplate(
        this,
        `🎁 ${chest.name}`,
        'object',
        chest.x,
        chest.y - 36,
      );
      this.chestSprites.set(chest.id, { sprite, nameplate, opened: false });
    }

    // Cenografia: Bancos de madeira na Praça Central
    this.add
      .image(
        PLAZA_CAMPFIRE.x - 52,
        PLAZA_CAMPFIRE.y - 4,
        'world-props',
        'camp:bench',
      )
      .setDepth(PLAZA_CAMPFIRE.y - 4);
    this.add
      .image(
        PLAZA_CAMPFIRE.x + 52,
        PLAZA_CAMPFIRE.y - 4,
        'world-props',
        'camp:bench',
      )
      .setFlipX(true)
      .setDepth(PLAZA_CAMPFIRE.y - 4);

    // Cenografia: Píer rústico do pescador no Lago dos Juncos
    const pierPlanks = [
      { x: 1120, y: 288 },
      { x: 1144, y: 288 },
      { x: 1168, y: 288 },
      { x: 1192, y: 288 },
    ];
    for (const plank of pierPlanks) {
      this.add.rectangle(plank.x, plank.y, 22, 14, 0x5a361e).setDepth(plank.y);
      this.add
        .rectangle(plank.x, plank.y - 1, 20, 12, 0x8a5430)
        .setDepth(plank.y);
    }
    this.add.ellipse(1202, 290, 8, 4, 0x132b24, 0.5).setDepth(289);
    this.add.rectangle(1202, 280, 6, 20, 0x4a2a16).setDepth(291);

    // Iluminação: Postes rústicos com lanternas e halos de luz âmbar pulsantes
    const lampPosts = [
      { x: 1728, y: 1018 },
      { x: 1984, y: 1018 },
      { x: 928, y: 1030 },
      { x: 1152, y: 1030 },
    ];
    for (const [idx, lamp] of lampPosts.entries()) {
      this.add
        .ellipse(lamp.x, lamp.y + 12, 16, 6, 0x132b24, 0.45)
        .setDepth(lamp.y - 1);
      this.add.rectangle(lamp.x, lamp.y - 10, 6, 32, 0x3d2719).setDepth(lamp.y);
      this.add
        .rectangle(lamp.x + 4, lamp.y - 24, 10, 3, 0x222222)
        .setDepth(lamp.y + 1);
      this.add
        .rectangle(lamp.x + 8, lamp.y - 20, 6, 8, 0xffd166)
        .setDepth(lamp.y + 2);
      const halo = this.add
        .ellipse(lamp.x + 8, lamp.y - 18, 56, 38, 0xffbb44, 0.22)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(1);
      this.lightHalos.push({
        halo,
        baseX: lamp.x + 8,
        baseY: lamp.y - 18,
        seed: idx * 1.5,
      });
    }

    // Inicialização do Sistema de Partículas Ambientais
    const embers: NonNullable<typeof this.ambientParticles>['embers'] = [];
    for (let i = 0; i < 14; i++) {
      const source = i % 2 === 0 ? PLAZA_CAMPFIRE : CAMPFIRE;
      const arc = this.add
        .circle(source.x, source.y, 1.5, 0xffa500, 0.8)
        .setDepth(source.y + 50);
      embers.push({
        x: source.x + (Math.random() - 0.5) * 24,
        y: source.y - Math.random() * 20,
        vx: (Math.random() - 0.5) * 0.4,
        vy: -0.6 - Math.random() * 0.8,
        life: Math.random() * 1200,
        maxLife: 1200 + Math.random() * 600,
        shape: arc,
      });
    }

    const leaves: NonNullable<typeof this.ambientParticles>['leaves'] = [];
    for (let i = 0; i < 14; i++) {
      const color = i % 2 === 0 ? 0x769e40 : 0xb58b42;
      const shape = this.add
        .circle(
          120 + Math.random() * 560,
          100 + Math.random() * 700,
          2,
          color,
          0.7,
        )
        .setDepth(2000);
      leaves.push({
        x: shape.x,
        y: shape.y,
        vy: 0.4 + Math.random() * 0.5,
        seed: Math.random() * 10,
        shape,
      });
    }

    const ripples: NonNullable<typeof this.ambientParticles>['ripples'] = [];
    for (let i = 0; i < 5; i++) {
      const shape = this.add
        .ellipse(
          1460 + Math.random() * 280,
          220 + Math.random() * 160,
          10,
          5,
          0xa0d8ef,
          0.35,
        )
        .setDepth(0);
      ripples.push({
        x: shape.x,
        y: shape.y,
        progress: Math.random(),
        shape,
      });
    }

    this.ambientParticles = { embers, leaves, ripples };
    this.avatar = new PlayerAvatar(this);
    gameBridge.rogueFeedback = (event, local, sessionId) => {
      const actor = local
        ? this.avatar
        : sessionId
          ? this.remoteSprites.get(sessionId)
          : undefined;
      actor?.playRogueEvent(event, this.time.now);
      if (actor?.rogue) showRogueEffects(this, event);
      if (local && event.phase === 'start' && event.skillId)
        playCombatSound('strike');
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      gameBridge.rogueFeedback = undefined;
    });
    gameBridge.combatFeedback = (event, local, attackerSession) => {
      this.combat(event, local, attackerSession);
    };
    gameBridge.animateCharacter = (action) => {
      this.lastToolAction = action;
      this.lastToolAnimTime = this.time.now;
      this.animateToolAction(action, false, 420);
    };
    gameBridge.speechBubble = (msg) => {
      const snap = gameBridge.getSnapshot();
      if (msg.characterId === snap.gameplay?.characterId) {
        this.avatar.showSpeechBubble(msg.text);
      } else {
        const remote = this.remoteSprites.get(msg.sessionId);
        if (remote) {
          remote.showSpeechBubble(msg.text);
        }
      }
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      gameBridge.animateCharacter = undefined;
      gameBridge.combatFeedback = undefined;
      gameBridge.speechBubble = undefined;
      this.lastToolAction = undefined;
      this.pendingMeleeImpacts.length = 0;
    });
    this.avatar.setVisible(false);
    this.cameras.main.setBounds(
      0,
      0,
      MAP_SIZE * TILE_SIZE,
      MAP_SIZE * TILE_SIZE,
    );
    this.cameras.main.startFollow(this.avatar, true, 0.12, 0.12);
    this.cameras.main.setRoundPixels(true);
    const resize = (size: Phaser.Structs.Size) =>
      this.cameras.main.setViewport(0, 0, size.width, size.height);
    this.scale.on(Phaser.Scale.Events.RESIZE, resize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.scale.off(Phaser.Scale.Events.RESIZE, resize),
    );
    this.input.keyboard!.enabled = false;
    this.input.keyboard!.clearCaptures();
    const editable = (target: EventTarget | null) =>
      target instanceof HTMLElement &&
      !!target.closest('input,textarea,select,[contenteditable=true]');
    const keydown = (event: KeyboardEvent) => {
      if (!this.active || editable(event.target)) return;
      const key = event.key.toLowerCase().replace('arrow', '');
      if (
        ['w', 'a', 's', 'd', 'up', 'down', 'left', 'right', 'shift'].includes(
          key,
        )
      ) {
        this.pressed.add(key);
        if (event.key.startsWith('Arrow')) event.preventDefault();
      }
    };
    const keyup = (event: KeyboardEvent) =>
      this.pressed.delete(event.key.toLowerCase().replace('arrow', ''));
    const focus = (event: FocusEvent) => {
      if (editable(event.target)) this.pressed.clear();
    };
    const stopGuard = () => { if (this.worldGuard) this.commandWarrior({ kind: 'guard', held: false }); };
    const pointerup = (event: PointerEvent) => { if (event.button === 2) stopGuard(); };
    const blur = () => { this.pressed.clear(); stopGuard(); };
    window.addEventListener('keydown', keydown, true);
    window.addEventListener('keyup', keyup, true);
    window.addEventListener('focusin', focus);
    window.addEventListener('blur', blur);
    window.addEventListener('pointerup', pointerup);
    window.addEventListener('pointercancel', stopGuard);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('keydown', keydown, true);
      window.removeEventListener('keyup', keyup, true);
      window.removeEventListener('focusin', focus);
      window.removeEventListener('blur', blur);
      window.removeEventListener('pointerup', pointerup);
      window.removeEventListener('pointercancel', stopGuard);
      gameBridge.warriorCommand = undefined;
      gameBridge.warriorMotion = undefined;
      this.warriorMotions.clear();
    });
    const unsubscribe = gameBridge.subscribe(() => {
      const next = gameBridge.getSnapshot().status === 'connected';
      if (!next) {
        this.pendingMeleeImpacts.length = 0;
        this.worldGuard = false;
        this.warriorMotions.clear();
        this.renderedPosition = undefined;
        this.hadMovementInput = false;
      }
      if (next && !this.active) {
        this.avatar.setPosition(movement.position.x, movement.position.y);
        this.cameras.main.centerOn(movement.position.x, movement.position.y);
      }
      this.active = next;
      this.avatar.setVisible(next);
    });
    this.active = gameBridge.getSnapshot().status === 'connected';
    this.avatar.setVisible(this.active);
    const timer = this.time.addEvent({
      delay: 200,
      loop: true,
      callback: () => {
        gameBridge.update({
          fps: Math.round(this.game.loop.actualFps),
          worldTime: Date.now(),
          position: {
            x: Math.round(this.avatar.x),
            y: Math.round(this.avatar.y),
          },
          motion: this.walking ? 'walking' : 'idle',
          nearby: [...movement.remotes.values()].map((p) => ({
            name: p.name,
            x: p.samples[p.samples.length - 1]!.x,
            y: p.samples[p.samples.length - 1]!.y,
          })),
        });
      },
    });
    const clear = () => this.pressed.clear();
    this.game.events.on(Phaser.Core.Events.BLUR, clear);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubscribe();
      timer.remove();
      this.game.events.off(Phaser.Core.Events.BLUR, clear);
    });
  }
  private registerCover(prop: Phaser.GameObjects.Image) {
    const size = 128;
    const left = Math.floor(prop.x / size);
    const right = Math.floor((prop.x + prop.displayWidth) / size);
    const top = Math.floor(prop.y / size);
    const bottom = Math.floor((prop.y + prop.displayHeight) / size);
    for (let cy = top; cy <= bottom; cy++)
      for (let cx = left; cx <= right; cx++) {
        const key = `${cx}:${cy}`;
        let cell = this.coverCells.get(key);
        if (!cell) this.coverCells.set(key, (cell = new Set()));
        cell.add(prop);
      }
  }
  private createResources() {
    if (!this.textures.exists('resource-flower')) {
      const flower = this.make.graphics({ x: 0, y: 0 }, false);
      for (const [x, y, color] of [
        [5, 6, 0xffd477],
        [12, 2, 0xf3a6b8],
        [17, 9, 0xffe8bb],
      ] as const) {
        flower.fillStyle(0x466c32).fillRect(x + 2, y + 5, 2, 18 - y);
        flower.fillStyle(0x6c9845).fillRect(x, y + 8, 4, 2);
        flower
          .fillStyle(color)
          .fillRect(x, y + 2, 6, 2)
          .fillRect(x + 2, y, 2, 6);
        flower.fillStyle(0xc28035).fillRect(x + 2, y + 2, 2, 2);
      }
      flower.generateTexture('resource-flower', 24, 24);
      flower.destroy();
    }
    for (const node of RESOURCES) {
      if (node.kind === 'tree') {
        const adult = this.add
          .image(0, 0, 'world-props', 'tree:oak')
          .setOrigin(0);
        adult
          .setPosition(node.x - adult.width / 2, node.y - adult.height)
          .setDepth(node.y);
        this.registerCover(adult);
        this.ambience?.addTree(adult);
        const young = this.add
          .image(node.x, node.y, 'tree-young')
          .setOrigin(0.5, 1)
          .setScale(0.8)
          .setDepth(node.y)
          .setVisible(false);
        const seedling = this.add
          .image(node.x, node.y, 'tree-young')
          .setOrigin(0.5, 1)
          .setScale(0.28)
          .setDepth(node.y)
          .setVisible(false);
        for (const tree of [adult, young, seedling])
          tree
            .setInteractive({ useHandCursor: true })
            .on('pointerdown', (pointer: Phaser.Input.Pointer) => { if (pointer.button === 0) gameBridge.interact?.(node.id); });
        this.groveSprites.set(node.id, { adult, young, seedling });
        continue;
      }
      this.addCollectible(node);
    }
  }
  private addCollectible(node: ResourceDefinition) {
    if (node.kind === 'tree') return;
    const texture = {
      ore: 'resource-rock',
      rock: 'resource-rock',
      fiber: 'resource-bush',
      flower: 'resource-flower',
    }[node.kind];
    const shadow = this.add
      .ellipse(node.x, node.y + 8, 26, 8, 0x132b24, 0.32)
      .setDepth(node.y - 1);
    const frame = `mine:${node.id}`;
    const quarryNode = this.textures.get('world-props').has(frame);
    const image = this.add
      .image(node.x, node.y, quarryNode ? 'world-props' : texture, quarryNode ? frame : undefined)
      .setDepth(node.y)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', (pointer: Phaser.Input.Pointer) => { if (pointer.button === 0) gameBridge.interact?.(node.id); });
    if (quarryNode) image.setOrigin(0.5, 1 - TILE_SIZE / 2 / image.height);
    else if (node.kind === 'ore') image.setTint(0xd8a786);
    const label = makeNameplate(this, node.name, 'object', node.x, node.y - (quarryNode ? image.height - TILE_SIZE / 2 + 4 : 29))
      .setDepth(node.y + 1)
      .setVisible(false);
    this.gatherSprites.set(node.id, { image, label, shadow });
  }
  private syncForage(forage?: ForageNode[]) {
    if (forage === this.forage) return;
    const next = new Set(forage?.map((node) => node.id));
    for (const node of this.forage ?? []) {
      if (next.has(node.id)) continue;
      const sprite = this.gatherSprites.get(node.id);
      sprite?.image.destroy();
      sprite?.shadow.destroy();
      sprite?.label.destroy();
      this.gatherSprites.delete(node.id);
    }
    for (const node of forage ?? [])
      if (!this.gatherSprites.has(node.id)) this.addCollectible(node);
    this.forage = forage;
  }
  private updateResources(resources: ResourceStates, now: number) {
    for (const [id, trees] of this.groveSprites) {
      const stage = treeStage(resources[id], now);
      for (const key of ['adult', 'young', 'seedling'] as const)
        trees[key].setVisible(key === stage);
    }
    for (const [id, { image, label }] of this.gatherSprites) {
      image.setAlpha((resources[id]?.readyAt ?? 0) > now ? 0.35 : 1);
      label.setVisible(
        this.active &&
          Math.hypot(this.avatar.x - image.x, this.avatar.y - image.y) < 92,
      );
    }
  }
  private updateCover() {
    const covered = new Set<Phaser.GameObjects.Image>();
    const players = [
      ...(this.avatar.visible ? [this.avatar] : []),
      ...this.remoteSprites.values(),
    ];
    for (const player of players) {
      const { x, y } = player;
      const left = Math.floor((x - 14) / 128);
      const right = Math.floor((x + 14) / 128);
      const top = Math.floor((y - 68) / 128);
      const bottom = Math.floor((y - 5) / 128);
      for (let cy = top; cy <= bottom; cy++)
        for (let cx = left; cx <= right; cx++)
          for (const prop of this.coverCells.get(`${cx}:${cy}`) ?? [])
            if (
              prop.visible &&
              prop.depth > y &&
              prop.x < x + 14 &&
              prop.x + prop.displayWidth > x - 14 &&
              prop.y < y - 5 &&
              prop.y + prop.displayHeight > y - 68
            )
              covered.add(prop);
    }
    for (const prop of covered) this.fadingCover.add(prop);
    for (const prop of this.fadingCover) {
      const target = covered.has(prop)
        ? prop.frame.name.toString().startsWith('tree:')
          ? 0.25
          : 0.4
        : 1;
      const alpha = Phaser.Math.Linear(prop.alpha, target, 0.28);
      if (Math.abs(alpha - target) < 0.015) {
        prop.setAlpha(target);
        if (target === 1) this.fadingCover.delete(prop);
      } else prop.setAlpha(alpha);
    }
  }
  private commandWarrior(action: WorldWarriorAction, useTarget = false) {
    const state = gameBridge.getSnapshot();
    if (!this.active || state.gameplay?.class !== 'warrior') return;
    const release = action.kind === 'guard' && !action.held;
    if (!release && (state.inputBlocked || (state.health ?? 0) <= 0)) return;
    if (action.kind === 'guard') {
      this.worldGuard = !!action.held;
      this.guardUsesTarget = useTarget;
    }
    else if (gameBridge.getCast()?.status === 'channeling')
      gameBridge.cancelCast('Ação interrompida pelo combate.');
    const facing = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 };
    const { x, y } = movement.position;
    const target = useTarget ? state.monsters?.find(m => m.id === state.currentTargetId && m.health > 0) : undefined;
    const pointer = this.input.activePointer;
    const aimPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const aim = target ? Math.atan2(target.y - y, target.x - x) :
      this.mouseAim && !useTarget ? Math.atan2(aimPoint.y - y, aimPoint.x - x) : facing[movement.direction];
    const key = (...names: string[]) => Number(names.some(name => this.pressed.has(name)));
    if (action.kind !== 'guard' || !this.worldGuard) unlockCombatAudio();
    gameBridge.warriorSend?.({ ...action, aim, dx: key('d', 'right') - key('a', 'left'), dy: key('s', 'down') - key('w', 'up') });
  }

  private drawWarriorMotion(id: string, x: number, y: number, now: number) {
    const motion = this.warriorMotions.get(id);
    if (!motion) return;
    const elapsed = now - motion.startedAt;
    if (elapsed >= motion.duration) {
      this.warriorMotions.delete(id);
      return;
    }
    if (motion.dodge) {
      const dx = Math.cos(motion.moveAim), dy = Math.sin(motion.moveAim);
      this.warriorEffects.lineStyle(2, 0xaadfd0, 0.55).lineBetween(x - dx * 31, y - dy * 31, x - dx * 9, y - dy * 9);
    } else if (motion.skill) {
      drawWarriorSkill(this.warriorEffects, motion.skill, x, y, motion.aim, elapsed, motion.moveAim);
    } else drawBladeTrail(this.warriorEffects, x, y, motion.aim, elapsed, motion.combo, !!motion.riposte);
    return motion;
  }

  private combat(
    event: CombatFeedback,
    local: boolean,
    attackerSession?: string,
  ) {
    if (!this.active) return;
    if (event.kind === 'strike' && event.directional) {
      const target = this.monsterSprites.get(event.monsterId);
      if (target) target.hurtUntil = this.time.now + 135;
      if (local || this.cameras.main.worldView.contains(event.x, event.y)) {
        this.warriorNumbers.show({ ...event, kind: event.lethal ? 'kill' : 'hit', critical: event.isCrit });
        showMeleeImpact(this, event.x, event.y, Math.atan2(event.y - event.origin.y, event.x - event.origin.x),
          !!(event.isCrit || event.finisher || event.riposte), event.weapon, false);
      }
      if (local) { playCombatSound('strike'); audioManager.notifyCombatAction(); }
      return;
    }
    if (event.kind === 'parry' || event.kind === 'block' ||
      (local && gameBridge.getSnapshot().gameplay?.class === 'warrior' && (event.kind === 'hurt' || event.kind === 'dodge'))) {
      if (local || this.cameras.main.worldView.contains(event.x, event.y)) {
        this.warriorNumbers.show({ kind: event.kind === 'hurt' ? 'enemy-hit' : event.kind, amount: event.amount, x: event.x, y: event.y });
      }
      if (local) {
        if (event.kind === 'hurt' || event.kind === 'block') {
          playCombatSound('hurt');
          if (gameBridge.getCast()?.status === 'channeling') gameBridge.cancelCast('Sofreu dano!');
          if (event.kind === 'hurt') this.avatar.playGesture('hit', this.time.now);
        }
        audioManager.notifyCombatAction();
      }
      return;
    }
    if (event.kind === 'warrior') {
      const actor = local ? this.avatar : attackerSession ? this.remoteSprites.get(attackerSession) : undefined;
      if (event.skillId === 'taunt') actor?.warrior?.gesture('taunt', this.time.now);
      else if (actor?.warrior) actor.warrior.guardUntil = Date.now() + event.durationMs;
      return;
    }
    const cleave = event.kind === 'strike' && event.skillId === 'cleave';
    const thrust = isIronThrust(event);
    if (local) {
      if ((event.kind === 'strike' || event.kind === 'hurt' || event.kind === 'heal') && !cleave && !thrust)
        playCombatSound(event.kind);
      audioManager.notifyCombatAction();
    }
    if (event.kind === 'barrier' || (event.kind === 'heal' && event.skillId === 'heal_pillar')) {
      const actor = local ? this.avatar : attackerSession ? this.remoteSprites.get(attackerSession) : undefined;
      actor?.mage?.gesture(event.kind === 'barrier' ? 'arcane_barrier' : 'heal_pillar', this.time.now, undefined, actor.facing);
      if (local || this.cameras.main.worldView.contains(event.x, event.y))
        showMageWard(this, event.kind === 'barrier' ? 'hex-shield' : 'heal-pillar', event.x, event.y);
      if (event.kind === 'barrier') return;
    }
    if (event.kind === 'strike') {
      const actor = local
        ? this.avatar
        : attackerSession
          ? this.remoteSprites.get(attackerSession)
          : undefined;
      const dx = event.x - event.origin.x;
      const dy = event.y - event.origin.y;
      if (cleave || thrust) {
        actor?.playGesture(
          cleave ? 'cleave' : 'iron_thrust',
          this.time.now,
          facingForCleave(dx, dy, actor.facing),
          undefined,
          event.weapon,
        );
        const at =
          this.time.now + (cleave ? CLEAVE_CONTACT_MS : THRUST_CONTACT_MS);
        const target = this.monsterSprites.get(event.monsterId);
        if (event.lethal && target) target.holdUntil = at;
        this.pendingMeleeImpacts.push({
          at,
          play: (time) => {
            const target = this.monsterSprites.get(event.monsterId);
            if (target) {
              const length = Math.hypot(dx, dy) || 1;
              target.hurtUntil = time + 160;
              target.meleeRecoil = {
                x: (dx / length) * (cleave ? 6 : 4),
                y: (dy / length) * (cleave ? 4 : 3),
              };
            }
            if (local) playCombatSound('strike');
            if (local || this.cameras.main.worldView.contains(event.x, event.y))
              showCombatEffect(this, event, local);
          },
        });
        return;
      }
      if (actor && !event.periodic && !event.rogueAnimation) {
        const facing = facingForCleave(dx, dy, actor.facing);
        if (actor.warrior) {
          const animation = event.skillId === 'slam' ? 'crush' : event.skillId === 'shield_bash' ? 'shield_bash' : 'slice';
          actor.warrior.gesture(animation, this.time.now, undefined, facing);
        } else if (actor.mage && (event.skillId === 'magic_dart' || event.skillId === 'fireball'))
          actor.mage.gesture(event.skillId, this.time.now, undefined, facing);
        else actor.playGesture('attack', this.time.now, facing, event.skillId === 'charge' ? 210 : undefined, event.weapon);
      }
      const target = this.monsterSprites.get(event.monsterId);
      if (target) target.hurtUntil = this.time.now + 160;
    } else if (event.kind === 'heal' && event.skillId === 'battle_cry') {
      const actor = local ? this.avatar : attackerSession ? this.remoteSprites.get(attackerSession) : undefined;
      actor?.warrior?.gesture('taunt', this.time.now);
    } else if (event.kind === 'heal' && event.skillId === 'heal') {
      const actor = local
        ? this.avatar
        : attackerSession
          ? this.remoteSprites.get(attackerSession)
          : undefined;
      actor?.playGesture('collect', this.time.now);
    } else if (local && event.kind === 'hurt') {
      this.avatar.playGesture('hit', this.time.now);
      if (gameBridge.getCast()?.status === 'channeling') {
        gameBridge.cancelCast('Sofreu dano!');
        this.lastToolAction = undefined;
      }
    }
    const camera = this.cameras.main.worldView;
    if (local || camera.contains(event.x, event.y))
      showCombatEffect(this, event, local);
  }

  private animateToolAction(
    action: Record<string, unknown>,
    playSound = false,
    durationMs?: number,
  ) {
    const kind = action.kind as string;
    const resource = RESOURCES.find((r) => r.id === action.node);
    const isWood =
      resource?.item === 'wood' ||
      (typeof action.node === 'string' && action.node.includes('tree'));
    const isOre =
      resource?.tool === 'pickaxe' ||
      (typeof action.node === 'string' &&
        (action.node.includes('quarry') ||
          action.node.includes('iron') ||
          action.node.includes('stone')));
    const isSickle =
      resource?.tool === 'sickle' ||
      (typeof action.node === 'string' && action.node.includes('fiber'));

    let gesture:
      | 'idle'
      | 'walk'
      | 'collect'
      | 'chop'
      | 'mine'
      | 'water'
      | 'hit'
      | 'attack' = 'collect';
    let toolEffect: ToolEffectKind = 'collect';

    if (kind === 'farm') {
      const op = action.operation;
      if (op === 'prepare') {
        gesture = 'mine';
        toolEffect = 'hoe';
        if (playSound) audioManager.playSfx('gather');
      } else if (op === 'water') {
        gesture = 'water';
        toolEffect = 'water';
        if (playSound) audioManager.playSfx('gather');
      } else {
        gesture = 'collect';
        toolEffect = 'collect';
        if (playSound) audioManager.playSfx('gather');
      }
    } else if (kind === 'gather') {
      if (isWood) {
        gesture = 'chop';
        toolEffect = 'axe';
        if (playSound) audioManager.playSfx('chop');
      } else if (isOre) {
        gesture = 'mine';
        toolEffect = 'pickaxe';
        if (playSound) audioManager.playSfx('mine');
      } else if (isSickle) {
        gesture = 'chop';
        toolEffect = 'sickle';
        if (playSound) audioManager.playSfx('gather');
      } else {
        gesture = 'collect';
        toolEffect = 'collect';
        if (playSound) audioManager.playSfx('gather');
      }
    } else if (kind === 'craft') {
      gesture = 'mine';
      toolEffect = 'craft';
      if (playSound) audioManager.playSfx('craft');
    } else if (kind === 'attack') {
      gesture = 'attack';
      toolEffect = 'sword';
    }

    this.avatar.playGesture(gesture, this.time.now, undefined, durationMs);
    showToolEffect(
      this,
      this.avatar.x,
      this.avatar.y,
      toolEffect,
      this.avatar.facing,
    );
  }

  update(time: number, delta: number) {
    // Usa o mesmo relógio de updatePose para que o contato não atrase com FPS baixo.
    for (let i = 0; i < this.pendingMeleeImpacts.length;) {
      const impact = this.pendingMeleeImpacts[i]!;
      if (impact.at > time) {
        i++;
        continue;
      }
      this.pendingMeleeImpacts.splice(i, 1);
      impact.play(time);
    }
    const farmState = gameBridge.getSnapshot();
    const target =
      farmState.status === 'connected' && !farmState.inputBlocked
        ? gameBridge.getNearbyInteraction()
        : undefined;
    const focusKey =
      target && `${target.id}:${target.x}:${target.y}:${target.enabled}`;
    if (focusKey !== this.focusKey) {
      this.focusKey = focusKey;
      this.focusRing.clear();
      if (target) {
        this.focusRing.lineStyle(2, target.enabled ? 0xf0d783 : 0x9caa94, 0.9);
        if (target.plot)
          this.focusRing.strokeRect(target.x - 16, target.y - 16, 32, 32);
        else this.focusRing.strokeEllipse(target.x, target.y, 44, 26);
      }
    }
    for (const plot of farmState.plots ?? []) {
      const status = cropStatus(plot, Date.now());
      const display = this.plots.get(plot.id);
      const appearance = `${status}:${plot.cropId}`;
      if (!display) continue;
      if (display.appearance !== appearance) {
        paintFarmPlot(display.art, status, plot.cropId);
        display.appearance = appearance;
      }
      display.shape.setStrokeStyle(
        2,
        plot.ownerId === farmState.gameplay?.characterId ? 0xf2e0a3 : 0xa59670,
      );
    }
    if (!this.avatar) return;
    const focused = document.activeElement;
    const typing =
      focused instanceof HTMLSelectElement ||
      focused instanceof HTMLInputElement ||
      focused instanceof HTMLTextAreaElement ||
      (focused instanceof HTMLElement && focused.isContentEditable);
    if (this.worldGuard) {
      if (!this.active || typing || farmState.inputBlocked || (farmState.health ?? 0) <= 0) {
        this.worldGuard = false;
        this.commandWarrior({ kind: 'guard', held: false });
      } else if (time - this.guardSentAt >= 85) {
        this.guardSentAt = time;
        this.commandWarrior({ kind: 'guard', held: true }, this.guardUsesTarget);
      }
    }
    const down = (key: string) => (this.pressed.has(key.toLowerCase()) ? 1 : 0);
    const dx =
      this.active && !typing
        ? down('D') + down('RIGHT') - down('A') - down('LEFT')
        : 0;
    const dy =
      this.active && !typing
        ? down('S') + down('DOWN') - down('W') - down('UP')
        : 0;

    const isMoving = dx !== 0 || dy !== 0;
    if (isMoving && gameBridge.getCast()?.status === 'channeling') {
      gameBridge.cancelCast('Movimento cancelou a ação!');
      this.avatar.playGesture('idle', this.time.now);
      this.lastToolAction = undefined;
    }

    const activeCast = gameBridge.getCast();
    if (activeCast && activeCast.status === 'channeling') {
      const strikeInterval = Math.max(
        300,
        Math.min(500, Math.floor(activeCast.durationMs / 3.4)),
      );
      if (
        this.lastToolAction &&
        time - this.lastToolAnimTime >= strikeInterval
      ) {
        this.lastToolAnimTime = time;
        this.animateToolAction(this.lastToolAction, true, strikeInterval);
      }
    } else if (this.lastToolAction) {
      this.lastToolAction = undefined;
    }

    const walk = this.pressed.has('shift');
    if (this.active) {
      this.accumulator += Math.min(delta, 2 * MOVEMENT_STEP_MS);
      if (isMoving && !this.hadMovementInput && movement.pending.length === 0)
        this.accumulator = Math.max(this.accumulator, MOVEMENT_STEP_MS);
      while (this.accumulator >= MOVEMENT_STEP_MS) {
        movement.input(dx, dy, walk);
        this.accumulator -= MOVEMENT_STEP_MS;
      }
    } else this.accumulator = 0;
    this.hadMovementInput = isMoving;
    const localSpeed = movement.speed * (walk ? 0.6 : 1);
    this.renderedPosition = this.active
      ? presentLocalMovement(this.renderedPosition, movement.position, delta, localSpeed)
      : undefined;
    const next = this.renderedPosition ?? movement.position;
    this.warriorEffects.clear();
    const combatNow = Date.now();
    this.avatar.setRoguePresence(
      farmState.gameplay?.class === 'rogue',
      farmState.stealthUntil,
      farmState.poisonUntil,
      farmState.health,
      localSpeed,
    );
    this.avatar.setMagePresence(
      farmState.gameplay?.class === 'mage',
      farmState.health,
      localSpeed,
    );
    this.avatar.setWarriorPresence(
      farmState.gameplay?.class === 'warrior',
      farmState.health,
      localSpeed,
    );
    if (this.avatar.warrior) {
      this.avatar.warrior.guardUntil = movement.bulwarkUntil;
      this.avatar.warrior.guarding = movement.warriorGuarding;
      this.avatar.warrior.motion = this.drawWarriorMotion('', next.x, next.y, combatNow);
    }
    const pose = this.avatar.updatePose(
      time,
      next.x,
      next.y,
      movement.direction,
      { ...movement.cosmetics, ...this.selectedLook?.() },
      equippedWeapon(farmState.gameplay?.equipment ?? []),
    );
    this.walking = this.avatar.state === 'walk';
    if (this.walking && farmState.farmTarget)
      gameBridge.update({ farmTarget: undefined });
    if (this.walking && time - this.lastFootstepTime > 340) {
      this.lastFootstepTime = time;
      audioManager.playSfx('footstep');
    }
    this.game.canvas.dataset.playerPose = `${this.avatar.state}:${this.avatar.facing}:${pose.frame}`;
    for (const [id, remote] of movement.remotes) {
      let sprite = this.remoteSprites.get(id);
      if (!sprite) {
        sprite = new PlayerAvatar(this, remote.name);
        this.remoteSprites.set(id, sprite);
      }
      const point = movement.interpolate(remote.samples, performance.now());
      sprite.setRoguePresence(
        remote.class === 'rogue',
        remote.stealthUntil,
        remote.poisonUntil,
        remote.health,
        remote.speed,
      );
      sprite.setMagePresence(
        remote.class === 'mage',
        remote.health,
        remote.speed,
      );
      sprite.setWarriorPresence(
        remote.class === 'warrior',
        remote.health,
        remote.speed,
      );
      if (sprite.warrior) {
        sprite.warrior.guardUntil = remote.bulwarkUntil ?? 0;
        sprite.warrior.guarding = !!remote.warriorGuarding;
        sprite.warrior.motion = this.drawWarriorMotion(id, point.x, point.y, combatNow);
      }
      sprite.updatePose(
        time,
        point.x,
        point.y,
        remote.direction,
        {
          ...remote,
          hairStyle: remote.hairStyle as Cosmetics['hairStyle'],
        },
        remote.weapon,
      );
      sprite.setAlpha(remote.connected ? 1 : 0.4);
    }
    for (const [id, sprite] of this.remoteSprites)
      if (!movement.remotes.has(id)) {
        sprite.destroy();
        this.remoteSprites.delete(id);
        this.warriorMotions.delete(id);
      }
    this.syncForage(farmState.forage);
    this.updateResources(farmState.resources ?? {}, Date.now());
    this.ambience?.update(time, this.cameras.main.worldView);
    this.updateCover();

    if (farmState.health !== undefined && farmState.health <= 0) {
      audioManager.exitCombat();
    } else {
      const localCharId = farmState.gameplay?.characterId;
      const isUnderThreat =
        !!localCharId &&
        (farmState.monsters ?? []).some(
          (m) =>
            m.health > 0 &&
            m.state !== 'dead' &&
            m.targetId === localCharId &&
            (m.state === 'chase' ||
              m.state === 'windup' ||
              m.state === 'attack'),
        );
      if (isUnderThreat) {
        audioManager.notifyCombatAction();
      }
    }

    const liveMonsters = new Set<string>();
    this.dangerRing.clear();
    for (const m of farmState.monsters ?? []) {
      liveMonsters.add(m.id);
      let entry = this.monsterSprites.get(m.id);
      if (!entry) {
        const def = MONSTERS.find((d) => d.id === m.id);
        const name = def?.name ?? 'Monstro';
        const isSlime = !def || def.kind === 'slime';
        const hostile = !isSlime;
        const barWidth = hostile ? 36 : 28;
        const shadow = this.add.ellipse(0, 0, 26, 10, 0x132b24, 0.4);
        const body = isSlime
          ? this.add
              .sprite(0, 0, 'monster-slime', 0)
              .setOrigin(0.5, 41 / 64)
              .setScale(1.25)
              .play('slime-idle')
          : this.add
              .sprite(0, 4, 'world-props', `${def.kind}-idle-0`)
              .setOrigin(0.5, 1)
              .play(`${def.kind}-idle`);
        const label = makeNameplate(
          this,
          name,
          hostile ? 'enemy' : 'object',
          0,
          hostile ? -70 : -37,
        );
        const hpBg = this.add.rectangle(
          0,
          hostile ? -54 : -24,
          barWidth,
          4,
          0x222222,
        );
        const hpFill = this.add
          .rectangle(-barWidth / 2, hostile ? -54 : -24, barWidth, 4, 0x33cc33)
          .setOrigin(0, 0.5);

        const figure = this.add.container(0, 0, [body]);
        const container = this.add.container(m.x, m.y, [
          shadow,
          figure,
          label,
          hpBg,
          hpFill,
        ]);
        container.setSize(hostile ? 48 : 32, hostile ? 64 : 32);
        container
          .setData('warriorEnemy', true)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', (pointer: Phaser.Input.Pointer) => {
            if (pointer.button === 2) return;
            gameBridge.selectTarget(m.id);
            if (gameBridge.getSnapshot().gameplay?.class !== 'warrior') gameBridge.interact?.(m.id);
          });

        entry = {
          container,
          figure,
          body,
          label,
          hpBg,
          hpFill,
          barWidth,
          hurtUntil: 0,
        };
        this.monsterSprites.set(m.id, entry);
      }

      if (m.state === 'dead' || m.health <= 0) {
        if (entry.holdUntil && time < entry.holdUntil) continue;
        if (!entry.dying) {
          entry.dying = true;
          entry.hpBg.setVisible(false);
          entry.hpFill.setVisible(false);
          entry.label.setVisible(false);
          const def = MONSTERS.find((d) => d.id === m.id);
          const isSlime = !def || def.kind === 'slime';
          if (isSlime && entry.body instanceof Phaser.GameObjects.Sprite) {
            entry.body.clearTint();
            entry.body.play('slime-death');
            this.time.delayedCall(700, () => {
              this.tweens.add({
                targets: entry.container,
                alpha: 0,
                duration: 400,
                onComplete: () => {
                  entry.container.setVisible(false);
                },
              });
            });
          } else {
            if (entry.body instanceof Phaser.GameObjects.Sprite) {
              entry.body.setTint(0xff5555);
            }
            this.tweens.add({
              targets: entry.container,
              alpha: 0,
              y: entry.container.y + 12,
              duration: 500,
              ease: 'Sine.easeOut',
              onComplete: () => {
                entry.container.setVisible(false);
              },
            });
          }
        }
        entry.holdUntil = undefined;
      } else {
        if (entry.dying) {
          entry.dying = false;
          entry.container.setAlpha(1);
          entry.label.setVisible(true);
        }
        entry.container.setVisible(true);
        const movingLeft = m.x < entry.container.x - 0.2;
        const movingRight = m.x > entry.container.x + 0.2;
        entry.container.setPosition(m.x, m.y).setDepth(m.y);
        const charging = m.state === 'windup';
        const hurt = entry.hurtUntil > time;
        if (entry.meleeRecoil) {
          const recoil = entry.meleeRecoil;
          const remaining = Math.max(0, (entry.hurtUntil - time) / 160);
          entry.figure.setPosition(
            Math.round(recoil.x * remaining),
            Math.round(recoil.y * remaining),
          );
          if (!remaining) entry.meleeRecoil = undefined;
        }

        const def = MONSTERS.find((d) => d.id === m.id);
        const isSlime = !def || def.kind === 'slime';
        if (entry.body instanceof Phaser.GameObjects.Sprite) {
          if (isSlime) {
            const isMoving = m.state === 'chase' || m.state === 'return';
            const targetAnim = isMoving ? 'slime-hop' : 'slime-idle';
            if (entry.body.anims.currentAnim?.key !== targetAnim) {
              entry.body.play(targetAnim, true);
            }
          }
          if (movingLeft) {
            entry.body.setFlipX(true);
          } else if (movingRight) {
            entry.body.setFlipX(false);
          }
          if (hurt) {
            entry.body.setTint(0xff8888);
          } else if (charging) {
            entry.body.setTint(0xff5533);
          } else {
            entry.body.clearTint();
          }
        }
        if (m.telegraph && (m.state === 'windup' || m.state === 'attack')) {
          const { attack, aim, range, startedAt, windup } = m.telegraph;
          const profile = ARENA_ENEMY_ATTACKS[attack];
          const elapsed = combatNow - startedAt;
          const active = m.state === 'attack';
          const progress = Phaser.Math.Clamp(active ? (elapsed - windup) / profile.active : elapsed / windup, 0, 1);
          drawDanger(this.dangerRing, m.x, m.y, aim, progress, active, { ...profile, range }, attack);
        } else if (charging) {
          this.dangerRing
            .fillStyle(0xf6513d, 0.25)
            .fillCircle(m.x, m.y, m.attackRange);
          this.dangerRing
            .lineStyle(2, 0xff5533, 0.95)
            .strokeCircle(m.x, m.y, m.attackRange);
        }
        if (m.slowUntil && m.slowUntil > combatNow) drawTendonSlow(this.dangerRing, m.x, m.y, m.slowUntil - combatNow);

        const isSelected = farmState.currentTargetId === m.id;
        const showHp =
          isSelected ||
          m.health < m.maxHealth ||
          m.state === 'chase' ||
          m.state === 'windup' ||
          m.state === 'attack';
        entry.hpBg.setVisible(showHp);
        entry.hpFill.setVisible(showHp);
        if (isSelected) {
          entry.hpBg.setStrokeStyle(1.5, 0xffd166, 0.95);
        } else {
          entry.hpBg.setStrokeStyle(1, 0x111111, 0.7);
        }

        const pct = Math.max(0, Math.min(1, m.health / m.maxHealth));
        entry.hpFill.width = entry.barWidth * pct;
        entry.hpFill.setFillStyle(
          pct > 0.5 ? 0x2ec4b6 : pct > 0.25 ? 0xffb703 : 0xe63946,
        );
      }
    }

    for (const [id, entry] of this.monsterSprites) {
      if (!liveMonsters.has(id)) {
        entry.container.destroy();
        this.monsterSprites.delete(id);
      }
    }

    // Renderização do anel elíptico de mira (Target Ring) sob os pés do alvo selecionado
    this.targetRing.clear();
    const currentTargetId = farmState.currentTargetId;
    if (currentTargetId) {
      let targetX: number | undefined;
      let targetY: number | undefined;
      let isHostile = true;
      let radius = 22;

      const monsterEntry = this.monsterSprites.get(currentTargetId);
      if (
        monsterEntry &&
        monsterEntry.container.visible &&
        !monsterEntry.dying
      ) {
        targetX = monsterEntry.container.x;
        targetY = monsterEntry.container.y;
        radius =
          currentTargetId.includes('orc') ||
          currentTargetId.includes('skeleton')
            ? 28
            : 20;
        isHostile = true;
      } else {
        const npc = NPCS.find((n) => n.id === currentTargetId);
        if (npc) {
          targetX = npc.x;
          targetY = npc.y;
          radius = 24;
          isHostile = false;
        }
      }

      if (targetX !== undefined && targetY !== undefined) {
        const pulse = 0.75 + Math.sin(time / 140) * 0.2;
        const color = isHostile ? 0xff4d4d : 0x4ddb82;
        const strokeColor = isHostile ? 0xff8585 : 0x85ffb0;

        const rx = radius * 1.15;
        const ry = radius * 0.58;
        const groundY = targetY + 2;

        this.targetRing.lineStyle(2, strokeColor, pulse);
        this.targetRing.strokeEllipse(targetX, groundY, rx * 2, ry * 2);

        this.targetRing.fillStyle(color, pulse * 0.2);
        this.targetRing.fillEllipse(targetX, groundY, rx * 2, ry * 2);

        const tickLen = 6;
        this.targetRing.lineStyle(2.5, strokeColor, Math.min(1, pulse + 0.25));
        this.targetRing.lineBetween(
          targetX - rx - 2,
          groundY,
          targetX - rx + tickLen,
          groundY,
        );
        this.targetRing.lineBetween(
          targetX + rx + 2,
          groundY,
          targetX + rx - tickLen,
          groundY,
        );
        this.targetRing.lineBetween(
          targetX,
          groundY - ry - 2,
          targetX,
          groundY - ry + tickLen,
        );
        this.targetRing.lineBetween(
          targetX,
          groundY + ry + 2,
          targetX,
          groundY + ry - tickLen,
        );
      } else {
        gameBridge.selectTarget(null);
      }
    }

    // 1. Atualização dos Baús de Tesouro com base nas quests do jogador
    const currentQuests = farmState.quests ?? [];
    for (const [chestId, entry] of this.chestSprites) {
      const isOpened = currentQuests.some(
        (q) => q.questId === `chest:${chestId}` && q.status === 'completed',
      );
      if (isOpened && !entry.opened) {
        entry.opened = true;
        entry.sprite.setFrame(1);
        entry.sprite.disableInteractive();
        entry.nameplate.setVisible(false);

        // Efeito comemorativo de partículas douradas subindo do baú
        for (let k = 0; k < 12; k++) {
          const spark = this.add
            .circle(entry.sprite.x, entry.sprite.y - 8, 2.5, 0xffd700, 1)
            .setDepth(entry.sprite.y + 20);
          const angle = Math.random() * Math.PI * 2;
          const dist = 14 + Math.random() * 20;
          this.tweens.add({
            targets: spark,
            x: entry.sprite.x + Math.cos(angle) * dist,
            y: entry.sprite.y - 8 + Math.sin(angle) * dist - 18,
            alpha: 0,
            scale: 0.4,
            duration: 650 + Math.random() * 300,
            onComplete: () => spark.destroy(),
          });
        }
      } else if (!isOpened && entry.opened) {
        entry.opened = false;
        entry.sprite.setFrame(0);
        entry.sprite.setInteractive({ useHandCursor: true });
        entry.nameplate.setVisible(true);
      }
    }

    // 2. Halos de lanternas pulsantes
    for (const item of this.lightHalos) {
      item.halo.setAlpha(0.18 + Math.sin(time / 500 + item.seed) * 0.05);
    }

    // 3. Partículas Ambientais (Brasas, Névoa, Folhas e Ondulações)
    if (this.ambientParticles) {
      const dt = delta / 16.66;
      for (const e of this.ambientParticles.embers) {
        e.life += delta;
        if (e.life >= e.maxLife) {
          e.life = 0;
          const source = Math.random() > 0.5 ? PLAZA_CAMPFIRE : CAMPFIRE;
          e.x = source.x + (Math.random() - 0.5) * 20;
          e.y = source.y - 6;
          e.vx = (Math.random() - 0.5) * 0.4;
          e.vy = -0.6 - Math.random() * 0.8;
        }
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        const progress = e.life / e.maxLife;
        e.shape.setPosition(e.x, e.y);
        e.shape.setAlpha((1 - progress) * 0.85);
        e.shape.setScale(1 - progress * 0.5);
      }

      for (const l of this.ambientParticles.leaves) {
        l.y += l.vy * dt;
        if (l.y > 800) {
          l.y = 80;
          l.x = 100 + Math.random() * 600;
        }
        const sway = Math.sin(time / 600 + l.seed) * 0.8;
        l.shape.setPosition(l.x + sway * 12, l.y);
      }

      for (const r of this.ambientParticles.ripples) {
        r.progress += delta / 2600;
        if (r.progress >= 1) {
          r.progress = 0;
          r.x = 1460 + Math.random() * 280;
          r.y = 220 + Math.random() * 160;
        }
        r.shape.setPosition(r.x, r.y);
        r.shape.setSize(10 + r.progress * 24, 5 + r.progress * 12);
        r.shape.setAlpha((1 - r.progress) * 0.35);
      }
    }
  }
}
