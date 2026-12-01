import Phaser from 'phaser';
import { Client, type Room } from '@colyseus/sdk';
import {
  ARENA,
  ARENA_WARRIOR_SKILLS,
  arenaEnemyAttack,
  type ArenaSkillId,
  type ArenaSnapshot,
  type ArenaEvent,
  moveArenaBody,
} from '@aetheria/shared';
import {
  warriorSequence,
  type WarriorSequences,
} from '../game/characters/WarriorAnimations';
import type { Facing } from '../game/characters/animation';
import { WARRIOR_RIG_TEXTURE, WarriorRig } from './warrior-rig';
import {
  drawBladeTrail,
  drawDanger,
  ENEMY_ATTACK_LABEL,
  strikeFrame,
} from './combat-presentation';
import { drawTendonSlow, drawWarriorSkill } from './warrior-skill-effects';
import { DamagePopups } from './damage-popups';
import { showMeleeImpact } from '../game/combat-effects';
import { playCombatSound, unlockCombatAudio } from '../game/combat-audio';
import {
  installPixelViewport,
  positionPixelArt,
  WARRIOR_PIXEL_SCALE,
} from './pixel-viewport';
import './style.css';

const element = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const status = element('status');
const feedback = element('feedback');
const restart = element<HTMLButtonElement>('restart');
const damagePreview = element<HTMLButtonElement>('damage-preview');
const latency = element<HTMLSelectElement>('latency');
const gender = element<HTMLSelectElement>('gender');
const animationMode = element<HTMLSelectElement>('animation');
const skillKeys: Partial<Record<string, ArenaSkillId>> = {
  KeyQ: 'step_cut',
  KeyE: 'shield_rebuff',
  KeyF: 'tendon_cut',
};
const skillSlots = (Object.keys(ARENA_WARRIOR_SKILLS) as ArenaSkillId[]).map(
  (id) => {
    const button = element<HTMLButtonElement>('skill-' + id);
    return { id, button, hint: button.querySelector('small')! };
  },
);
const phaseLabel: Record<string, string> = {
  idle: 'Pronto',
  windup: 'Preparação',
  active: 'Impacto',
  recovery: 'Recuperação',
  dodge: 'Esquiva',
  guard: 'Defesa',
  dead: 'Derrotado',
  chase: 'Aproximando',
  stunned: 'Atordoado',
};
const facing = (angle: number): Facing =>
  Math.abs(Math.cos(angle)) > Math.abs(Math.sin(angle))
    ? Math.cos(angle) > 0
      ? 'right'
      : 'left'
    : Math.sin(angle) > 0
      ? 'down'
      : 'up';

class ArenaScene extends Phaser.Scene {
  private room?: Room;
  private snapshot?: ArenaSnapshot;
  private receivedAt = 0;
  private seq = 0;
  private sentAt = 0;
  private seenEvent = 0;
  private rtt = 0;
  private connected = false;
  private ready = false;
  private paused = false;
  private epoch = 0;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private keys = new Set<string>();
  private guard = false;
  private aim = 0;
  private hasAim = false;
  private x = 320;
  private y = 320;
  private correction = { x: 0, y: 0 };
  private enemyPosition = { x: 640, y: 320 };
  private predicted?: {
    kind: 'attack' | 'dodge';
    start: number;
    aim: number;
    seq: number;
    combo: number;
    skill?: ArenaSkillId;
    moveAim?: number;
    confirmedStart?: number;
  };
  private lastAttack?: { combo: number; until: number };
  private effects!: Phaser.GameObjects.Graphics;
  private blade!: Phaser.GameObjects.Graphics;
  private damagePopups!: DamagePopups;
  private previewPopups!: DamagePopups;
  private player!: Phaser.GameObjects.Sprite;
  private rig!: WarriorRig;
  private enemy!: Phaser.GameObjects.Sprite;
  private ghosts: { sprite: Phaser.GameObjects.Sprite; at: number }[] = [];
  private nextGhostAt = 0;
  private ghostIndex = 0;
  private stride = 0;
  private enemyDeathAt = 0;
  private enemyTrailHp = 0;
  private enemyTrailUntil = 0;
  private sequences: WarriorSequences = {};
  private hitUntil = 0;
  private enemyHitUntil = 0;
  private visualPauseUntil = 0;
  private hudAt = 0;

  constructor() {
    super('CombatArena');
  }
  preload() {
    this.load.spritesheet('arena-slime', '/sprites/monster-slime.png', {
      frameWidth: 64,
      frameHeight: 64,
    });
    this.load.atlas(
      WARRIOR_RIG_TEXTURE,
      '/sprites/warrior/rig-parts-v1.png',
      '/sprites/warrior/rig-parts-v1.json',
    );
    this.load.atlas(
      'arena-male',
      '/sprites/warrior/young-male.png',
      '/sprites/warrior/young-atlas.json',
    );
    this.load.atlas(
      'arena-female',
      '/sprites/warrior/young-female.png',
      '/sprites/warrior/young-atlas.json',
    );
    this.load.json('arena-sequences', '/sprites/warrior/young-atlas.json');
  }
  create() {
    installPixelViewport(this);
    this.sequences = this.cache.json.get('arena-sequences')?.animations ?? {};
    const floor = this.add.graphics();
    floor.fillStyle(0x203539).fillRect(0, 0, ARENA.width, ARENA.height);
    floor.lineStyle(1, 0x30474a, 0.6);
    for (let x = 0; x <= ARENA.width; x += 40)
      floor.lineBetween(x, 0, x, ARENA.height);
    for (let y = 0; y <= ARENA.height; y += 40)
      floor.lineBetween(0, y, ARENA.width, y);
    floor
      .lineStyle(5, 0x7e8262)
      .strokeRect(10, 10, ARENA.width - 20, ARENA.height - 20);
    for (const wall of ARENA.obstacles) {
      floor
        .fillStyle(0x102126, 0.6)
        .fillRoundedRect(wall.x + 5, wall.y + 8, wall.width, wall.height, 5);
      floor
        .fillStyle(0x596760)
        .fillRoundedRect(wall.x, wall.y, wall.width, wall.height, 5);
      floor
        .lineStyle(2, 0x84917c)
        .strokeRoundedRect(wall.x, wall.y, wall.width, wall.height, 5);
    }
    this.effects = this.add.graphics();
    this.blade = this.add.graphics();
    this.damagePopups = new DamagePopups(this);
    this.previewPopups = new DamagePopups(this);
    this.player = this.add
      .sprite(this.x, this.y, 'arena-male', 'warrior-idle-down-0')
      .setOrigin(0.5, 0.75)
      .setScale(WARRIOR_PIXEL_SCALE);
    this.rig = new WarriorRig(this);
    this.enemy = this.add
      .sprite(640, 320, 'arena-slime', 0)
      .setOrigin(0.5, 0.63)
      .setScale(2.55);
    this.ghosts = Array.from({ length: 4 }, () => ({
      sprite: this.add
        .sprite(0, 0, 'arena-male', 'warrior-idle-down-0')
        .setOrigin(0.5, 0.75)
        .setScale(WARRIOR_PIXEL_SCALE)
        .setTint(0x8fdfd1)
        .setVisible(false),
      at: -1000,
    }));
    this.input.mouse?.disableContextMenu();
    const canvas = this.game.canvas;
    canvas.tabIndex = 0;
    canvas.setAttribute(
      'aria-label',
      'Arena: WASD move, clique ataca, botão direito defende, espaço esquiva.',
    );
    const keydown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.matches('select,button,a')) return;
      const skill = skillKeys[e.code];
      if (skill && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (!e.repeat) this.trySkill(skill);
        return;
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyR'].includes(e.code))
        e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat && e.code === 'Space') {
        unlockCombatAudio();
        this.send(false, true);
      }
      if (!e.repeat && e.code === 'KeyR') this.reset();
    };
    const keyup = (e: KeyboardEvent) => this.keys.delete(e.code);
    const blur = () => this.release();
    const visibility = () => {
      if (document.hidden) this.release();
    };
    const pointerup = (e: PointerEvent) => {
      if (e.button === 2) {
        this.guard = false;
        this.send();
      }
    };
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur);
    window.addEventListener('pointerup', pointerup);
    document.addEventListener('visibilitychange', visibility);
    canvas.addEventListener('pointerleave', blur);
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      this.hasAim = true;
      this.aim = Math.atan2(pointer.worldY - this.y, pointer.worldX - this.x);
    });
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      unlockCombatAudio();
      canvas.focus();
      this.hasAim = true;
      this.aim = Math.atan2(pointer.worldY - this.y, pointer.worldX - this.x);
      if (pointer.button === 0) this.send(true);
      if (pointer.button === 2) {
        this.guard = true;
        this.send();
      }
    });
    restart.onclick = () => this.reset();
    for (const { id, button } of skillSlots) {
      button.onclick = () => {
        canvas.focus();
        this.trySkill(id);
      };
    }
    damagePreview.disabled = false;
    damagePreview.onclick = () => {
      this.release();
      this.previewPopups.clear();
      const samples = [
        { amount: 18 },
        { amount: 54, critical: true },
        { amount: 137, critical: true },
        { amount: 36, finisher: true },
      ];
      samples.forEach((sample, index) => {
        const x = (ARENA.width * (index + 1)) / (samples.length + 1);
        this.previewPopups.show({ kind: 'hit', x, y: 208, ...sample }, true);
      });
    };
    latency.onchange = () => {
      this.release();
      feedback.textContent = `Latência adicional de ${latency.value} ms aplicada nos dois sentidos somados.`;
    };
    this.events.once('shutdown', () => {
      for (const { button } of skillSlots) {
        button.onclick = null;
        button.disabled = true;
      }
      damagePreview.onclick = null;
      damagePreview.disabled = true;
      this.epoch++;
      this.timers.forEach(clearTimeout);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
      window.removeEventListener('pointerup', pointerup);
      document.removeEventListener('visibilitychange', visibility);
      canvas.removeEventListener('pointerleave', blur);
      void this.room?.leave();
    });
    void this.connect();
  }

  private delay(fn: () => void) {
    const epoch = this.epoch;
    const ms = Number(latency.value) / 2;
    if (!ms) {
      fn();
      return;
    }
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (epoch === this.epoch) fn();
    }, ms);
    this.timers.add(timer);
  }
  private async connect() {
    try {
      const result = await fetch('/api/dev/combat-arena/seat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!result.ok)
        throw new Error(
          'Arena indisponível. Inicie o servidor de desenvolvimento e recarregue a página.',
        );
      const client = new Client(
        `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/socket`,
      );
      const room = await client.consumeSeatReservation(await result.json());
      if (!this.scene.isActive()) {
        void room.leave();
        return;
      }
      this.room = room;
      this.connected = true;
      room.onMessage('snapshot', (snapshot: ArenaSnapshot) =>
        this.delay(() => this.receive(snapshot)),
      );
      room.onMessage('pong', (stamp: number) =>
        this.delay(() => {
          this.rtt = performance.now() - stamp;
        }),
      );
      room.onLeave(() => {
        for (const { button } of skillSlots) button.disabled = true;
        this.connected = false;
        this.release();
        restart.disabled = true;
        status.textContent =
          'Conexão encerrada · recarregue para entrar novamente';
      });
      room.onError(() => {
        status.textContent = 'Falha na conexão com a arena';
      });
      this.time.addEvent({
        delay: 1000,
        loop: true,
        callback: () => {
          const stamp = performance.now();
          this.delay(() => {
            if (this.connected) room.send('ping', stamp);
          });
        },
      });
      status.textContent = 'Treino livre · prepare o escudo ao ver o ataque';
      restart.disabled = false;
    } catch (error) {
      status.textContent =
        error instanceof Error ? error.message : 'Falha ao conectar à arena.';
    }
  }
  private receive(snapshot: ArenaSnapshot) {
    if (this.snapshot && snapshot.time < this.snapshot.time && !this.paused)
      return;
    this.snapshot = snapshot;
    this.receivedAt = performance.now();
    if (!this.ready || this.paused) {
      this.x = snapshot.player.x;
      this.y = snapshot.player.y;
      this.enemyPosition = { x: snapshot.enemy.x, y: snapshot.enemy.y };
      this.ready = true;
      this.paused = false;
      this.correction = { x: 0, y: 0 };
    } else {
      const input = this.direction();
      const speed = this.speed(snapshot.player.phase);
      const lead = Math.min(this.rtt / 2000, 0.12);
      const dodgeLead = Math.min(
        lead,
        Math.max(0, snapshot.player.actionUntil - snapshot.time) / 1000,
      );
      const author = snapshot.player;
      const step = ARENA_WARRIOR_SKILLS.step_cut;
      const isStep = author.skill === 'step_cut' && author.phase === 'windup';
      const movement =
        author.phase === 'dodge'
          ? { aim: author.actionAim, distance: ARENA.dodgeSpeed * dodgeLead }
          : isStep
            ? {
                aim: author.skillMoveAim,
                distance:
                  step.stepSpeed *
                  Math.min(
                    lead,
                    Math.max(
                      0,
                      author.actionStarted + step.windup - snapshot.time,
                    ) / 1000,
                  ),
              }
            : undefined;
      const projected = moveArenaBody(
        author.x,
        author.y,
        movement
          ? Math.cos(movement.aim) * movement.distance
          : input.x * speed * lead,
        movement
          ? Math.sin(movement.aim) * movement.distance
          : input.y * speed * lead,
      );
      this.correction = { x: projected.x - this.x, y: projected.y - this.y };
      if (Math.hypot(this.correction.x, this.correction.y) > 160) {
        this.x = projected.x;
        this.y = projected.y;
        this.correction = { x: 0, y: 0 };
      }
    }
    const player = snapshot.player;
    const attacking = ['windup', 'active', 'recovery'].includes(player.phase);
    if (player.skill) this.lastAttack = undefined;
    else if (attacking)
      this.lastAttack = { combo: player.combo, until: player.actionUntil };
    if (this.predicted && snapshot.ack >= this.predicted.seq) {
      const expected =
        this.predicted.kind === 'attack'
          ? attacking && (player.skill ?? undefined) === this.predicted.skill
          : player.phase === 'dodge';
      const sameAction =
        this.predicted.confirmedStart === undefined ||
        this.predicted.confirmedStart === player.actionStarted;
      if (!expected || !sameAction || player.hp <= 0)
        this.predicted = undefined;
      else {
        // A confirmação conserva o relógio visual para não repetir a preparação sob latência.
        this.predicted.confirmedStart = player.actionStarted;
        this.predicted.combo = player.combo;
      }
    }
    for (const event of snapshot.events)
      if (event.id > this.seenEvent) {
        this.event(event);
        this.seenEvent = event.id;
      }
  }
  private direction() {
    const x = Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA'));
    const y = Number(this.keys.has('KeyS')) - Number(this.keys.has('KeyW'));
    const length = Math.hypot(x, y) || 1;
    return { x: x / length, y: y / length };
  }
  private release() {
    this.keys.clear();
    this.guard = false;
    this.send();
  }
  private skillState(
    id: ArenaSkillId,
    player: ArenaSnapshot['player'],
    time: number,
  ) {
    if (player.skill === id) return { state: 'active', label: 'Em execução' };
    const cooldown = player.skillCooldowns[id] - time;
    if (cooldown > 0)
      return {
        state: 'cooldown',
        label: `${(cooldown / 1000).toFixed(1).replace('.', ',')} s`,
      };
    if (id === 'shield_rebuff' && player.shieldUntil <= time)
      return { state: 'locked', label: 'Bloqueie um golpe' };
    if (id === 'tendon_cut' && player.tendonUntil <= time)
      return { state: 'locked', label: 'Acerte o segundo golpe' };
    const canQueue =
      id === 'tendon_cut' &&
      !player.skill &&
      player.combo === 1 &&
      (player.phase === 'active' || player.phase === 'recovery');
    if (
      player.hp <= 0 ||
      (!canQueue && player.phase !== 'idle' && player.phase !== 'guard')
    )
      return { state: 'locked', label: 'Aguarde a ação atual' };
    return { state: 'ready', label: 'Pronto' };
  }

  private trySkill(skill: ArenaSkillId) {
    if (!this.connected || !this.snapshot || !this.ready || this.paused) return;
    const { state, label } = this.skillState(
      skill,
      this.snapshot.player,
      this.serverTime(),
    );
    if (state !== 'ready') {
      feedback.textContent = `${ARENA_WARRIOR_SKILLS[skill].name} · ${label}`;
      return;
    }
    unlockCombatAudio();
    this.send(false, false, skill);
  }

  private send(attack = false, dodge = false, skill?: ArenaSkillId) {
    if (!this.connected || !this.ready || this.paused) return;
    const { x: moveX, y: moveY } = this.direction();
    const seq = ++this.seq;
    const input = {
      seq,
      moveX,
      moveY,
      aim: this.aim,
      attack,
      dodge,
      guard: this.guard,
      ...(skill ? { skill } : {}),
    };
    this.delay(() => {
      if (this.connected) this.room?.send('input', input);
    });
    const player = this.snapshot?.player;
    if (player && player.hp > 0 && !this.predicted) {
      const readyToCounter = this.serverTime() < player.riposteUntil;
      if (skill && (player.phase === 'idle' || player.phase === 'guard')) {
        this.predicted = {
          kind: 'attack',
          start: performance.now(),
          seq,
          aim: this.aim,
          combo: skill === 'tendon_cut' ? 2 : 0,
          skill,
          moveAim: moveX || moveY ? Math.atan2(moveY, moveX) : this.aim,
        };
      } else if (
        dodge &&
        this.serverTime() >= player.dodgeReadyAt &&
        !['active', 'windup'].includes(player.phase)
      ) {
        this.predicted = {
          kind: 'dodge',
          start: performance.now(),
          seq,
          aim: moveX || moveY ? Math.atan2(moveY, moveX) : this.aim,
          combo: player.combo,
        };
      } else if (
        attack &&
        (!this.guard || readyToCounter) &&
        ['idle', 'guard'].includes(player.phase)
      ) {
        const combo =
          !readyToCounter &&
          this.lastAttack &&
          this.serverTime() <= this.lastAttack.until + 450
            ? (this.lastAttack.combo + 1) % 3
            : 0;
        this.predicted = {
          kind: 'attack',
          start: performance.now(),
          seq,
          aim: this.aim,
          combo,
        };
      }
    }
    this.sentAt = performance.now();
  }
  private reset() {
    if (!this.connected) return;
    this.release();
    this.epoch++;
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.predicted = undefined;
    this.lastAttack = undefined;
    this.rig.reset();
    this.blade.clear();
    this.damagePopups.clear();
    this.previewPopups.clear();
    this.stride = 0;
    this.enemyDeathAt = 0;
    this.enemyTrailHp = this.enemyTrailUntil = 0;
    this.hitUntil = this.enemyHitUntil = this.visualPauseUntil = 0;
    this.nextGhostAt = 0;
    for (const ghost of this.ghosts) {
      ghost.at = -1000;
      ghost.sprite.setVisible(false);
    }
    this.paused = true;
    this.seenEvent = 0;
    this.room?.send('restart');
    feedback.textContent = 'Novo treino iniciado.';
  }
  private serverTime() {
    return (
      (this.snapshot?.time ?? 0) +
      Math.min(performance.now() - this.receivedAt, 150) +
      this.rtt / 2
    );
  }
  private speed(phase: string) {
    return phase === 'dead'
      ? 0
      : ARENA.speed *
          (phase === 'guard'
            ? 0.5
            : ['windup', 'active', 'recovery'].includes(phase)
              ? 0.65
              : 1);
  }
  private event(event: ArenaEvent) {
    const labels = {
      hit: event.riposte
        ? `Contra-ataque · ${event.amount} de dano`
        : `Dano causado · ${event.amount}`,
      block: `Bloqueio frontal · ${event.amount} de dano recebido`,
      parry: 'Aparo! Clique para contra-atacar.',
      dodge: 'Esquiva',
      'enemy-hit': `Dano recebido · ${event.amount}`,
      kill: `Vitória com ${event.amount} de dano no último golpe · R para repetir`,
    };
    feedback.textContent =
      event.skill && event.kind === 'hit'
        ? `${ARENA_WARRIOR_SKILLS[event.skill].name} · ${event.amount} de dano`
        : labels[event.kind];
    this.damagePopups.show(event);
    const hit = event.kind === 'hit' || event.kind === 'kill';
    const defended = event.kind === 'block' || event.kind === 'parry';
    const now = performance.now();
    if (event.kind === 'enemy-hit') {
      this.hitUntil = now + 140;
      playCombatSound('hurt');
    }
    if (hit) {
      this.enemyHitUntil = now + 110;
      this.enemyTrailUntil = now + 170;
      this.enemyTrailHp = Math.max(
        this.enemyTrailHp,
        (this.snapshot?.enemy.hp ?? 0) + event.amount,
      );
      const heavy =
        !!event.finisher || event.kind === 'kill' || !!event.riposte;
      this.visualPauseUntil = now + (heavy ? 56 : 32);
      showMeleeImpact(
        this,
        event.x,
        event.y,
        this.snapshot?.player.actionAim ?? this.aim,
        heavy,
        'iron_sword',
        false,
      );
      playCombatSound('strike');
      if (heavy) this.cameras.main.shake(80, 0.0016);
    }
    if (event.kind === 'kill') this.enemyDeathAt = now;
    if (defended) {
      showMeleeImpact(
        this,
        event.x,
        event.y,
        this.aim,
        event.kind === 'parry',
        null,
        true,
      );
      if (event.kind === 'parry') this.cameras.main.shake(65, 0.0014);
    }
  }
  private sector(
    x: number,
    y: number,
    angle: number,
    radius: number,
    arc: number,
    color: number,
    alpha: number,
  ) {
    const g = this.effects;
    g.fillStyle(color, alpha).beginPath().moveTo(x, y);
    g.arc(x, y, radius, angle - arc / 2, angle + arc / 2, false)
      .closePath()
      .fillPath();
    g.lineStyle(2, color, Math.min(1, alpha + 0.3)).beginPath();
    g.arc(x, y, radius, angle - arc / 2, angle + arc / 2, false).strokePath();
  }
  update(_time: number, delta: number) {
    if (!this.snapshot || !this.ready || !this.connected || this.paused) return;
    const now = performance.now();
    const stale = now - this.receivedAt > 1000;
    if (stale) {
      status.textContent = 'Aguardando servidor…';
      return;
    }
    const p = this.snapshot.player,
      e = this.snapshot.enemy;
    const dt = Math.min(delta, 40) / 1000;
    if (this.hasAim) {
      const pointer = this.input.activePointer;
      this.aim = Math.atan2(pointer.worldY - this.y, pointer.worldX - this.x);
    }
    if (now - this.sentAt >= 33) this.send();
    if (this.predicted && now - this.predicted.start > 1000)
      this.predicted = undefined;
    const combo = this.predicted?.combo ?? p.combo;
    const runningSkill = this.predicted ? this.predicted.skill : p.skill;
    const elapsed = Math.max(
      0,
      this.predicted
        ? now - this.predicted.start
        : this.serverTime() - p.actionStarted,
    );
    let phase =
      this.predicted?.kind === 'dodge'
        ? 'dodge'
        : this.predicted?.kind === 'attack'
          ? 'windup'
          : ['idle', 'guard'].includes(p.phase)
            ? this.guard
              ? 'guard'
              : 'idle'
            : p.phase;
    if (['windup', 'active', 'recovery'].includes(phase)) {
      const timing = runningSkill
        ? ARENA_WARRIOR_SKILLS[runningSkill]
        : ARENA.combo[combo]!;
      phase =
        elapsed < timing.windup
          ? 'windup'
          : elapsed < timing.windup + timing.active
            ? 'active'
            : 'recovery';
      if (elapsed >= timing.windup + timing.active + timing.recovery)
        phase = this.guard ? 'guard' : 'idle';
    }
    if (phase === 'dodge' && elapsed >= ARENA.dodgeDuration)
      phase = this.guard ? 'guard' : 'idle';
    const locked =
      phase === 'windup' ||
      phase === 'active' ||
      phase === 'recovery' ||
      phase === 'dodge';
    const angle = locked ? (this.predicted?.aim ?? p.actionAim) : this.aim;
    const action =
      phase === 'windup' || phase === 'active' || phase === 'recovery';
    const skill = action ? runningSkill : undefined;
    const move = this.direction();
    const stepping = phase === 'windup' && skill === 'step_cut';
    const stepAim = this.predicted?.moveAim ?? p.skillMoveAim;
    const moveAim = stepping ? stepAim : angle;
    const speed =
      phase === 'dodge'
        ? ARENA.dodgeSpeed
        : stepping
          ? ARENA_WARRIOR_SKILLS.step_cut.stepSpeed
          : this.speed(phase);
    const dx = phase === 'dodge' || stepping ? Math.cos(moveAim) : move.x;
    const dy = phase === 'dodge' || stepping ? Math.sin(moveAim) : move.y;
    const next = moveArenaBody(
      this.x,
      this.y,
      dx * speed * dt,
      dy * speed * dt,
    );
    const strideX = next.x - this.x;
    const strideY = next.y - this.y;
    const correctionFactor = 1 - Math.exp(-12 * dt);
    const corrected = moveArenaBody(
      next.x,
      next.y,
      this.correction.x * correctionFactor,
      this.correction.y * correctionFactor,
    );
    this.correction.x *= 1 - correctionFactor;
    this.correction.y *= 1 - correctionFactor;
    this.x = corrected.x;
    this.y = corrected.y;
    this.stride += Math.hypot(strideX, strideY);
    this.enemyPosition.x +=
      (e.x - this.enemyPosition.x) * (1 - Math.exp(-20 * dt));
    this.enemyPosition.y +=
      (e.y - this.enemyPosition.y) * (1 - Math.exp(-20 * dt));
    const arenaTime = this.serverTime();
    const enemyAttack = arenaEnemyAttack(e.attack, e.enraged);
    const enemyElapsed = arenaTime - e.actionStarted;
    const threat = e.phase === 'windup' || e.phase === 'active';
    const activeThreat = e.phase === 'active';
    const dangerProgress = Phaser.Math.Clamp(
      activeThreat
        ? (enemyElapsed - enemyAttack.windup) / enemyAttack.active
        : enemyElapsed / enemyAttack.windup,
      0,
      1,
    );
    const canRiposte = p.hp > 0 && arenaTime < p.riposteUntil;
    const deathFrame = Math.floor((now - this.enemyDeathAt) / 85);
    const enemyFrame =
      e.hp <= 0
        ? 16 + Phaser.Math.Clamp(deathFrame, 0, 7)
        : e.phase === 'active'
          ? 12
          : e.phase === 'chase'
            ? 8 + (Math.floor(now / 100) % 8)
            : Math.floor(now / 180) % 4;
    const enemyFlash = now < this.enemyHitUntil;
    const squash =
      e.phase === 'windup'
        ? dangerProgress *
          (enemyAttack.unblockable
            ? 0.42
            : e.attack === 'pounce'
              ? -0.24
              : 0.27)
        : e.phase === 'active'
          ? -0.14
          : 0;
    this.enemy
      .setFrame(enemyFrame)
      .setPosition(this.enemyPosition.x, this.enemyPosition.y)
      .setDepth(this.enemyPosition.y)
      .setVisible(e.hp > 0 || deathFrame < 8)
      .setScale(2.55 * (1 + squash * 0.6), 2.55 * (1 - squash));
    if (enemyFlash) this.enemy.setTintFill(0xffe8ab);
    else if (threat && enemyAttack.unblockable) this.enemy.setTint(0xff9969);
    else if (threat && e.attack === 'pounce') this.enemy.setTint(0xf5aadd);
    else if (e.enraged || e.phase === 'windup') this.enemy.setTint(0xffbf96);
    else this.enemy.clearTint();
    const spriteMode = animationMode.value === 'sprite';
    const alpha = p.hp <= 0 ? 0.4 : phase === 'dodge' ? 0.82 : 1;
    this.rig.view
      .setPosition(this.x, this.y)
      .setDepth(this.y)
      .setAlpha(alpha)
      .setVisible(!spriteMode);
    this.rig.render(
      {
        phase,
        elapsed,
        combo,
        skill,
        aim: angle,
        dx: strideX,
        dy: strideY,
        dt,
        now,
      },
      gender.value === 'female',
      {
        debug: animationMode.value === 'joints',
        hurt: now < this.hitUntil,
        freeze: now < this.visualPauseUntil && phase !== 'dead',
      },
    );
    positionPixelArt(this.player, this.x, this.y)
      .setVisible(spriteMode)
      .setDepth(this.y)
      .setAlpha(alpha);
    if (now < this.hitUntil) this.player.setTint(0xffaaaa);
    else this.player.clearTint();
    const animation =
      p.hp <= 0
        ? 'idle'
        : action
          ? skill === 'shield_rebuff'
            ? 'shield_bash'
            : combo === 2 && !skill
              ? 'crush'
              : 'slice'
          : phase === 'guard'
            ? 'bulwark'
            : Math.hypot(strideX, strideY) > 0.03 || phase === 'dodge'
              ? 'run'
              : 'idle';
    const sequence = warriorSequence(this.sequences, animation, facing(angle));
    if (spriteMode && sequence) {
      let frame =
        animation === 'run'
          ? Math.floor(this.stride / 12) % 8
          : Math.floor(now / 150) % 8;
      if (phase === 'guard') frame = 2 + (Math.floor(now / 100) % 4);
      if (phase === 'dodge') frame = Math.floor(elapsed / 32) % 8;
      if (action) {
        frame = strikeFrame(phase, elapsed, combo, skill);
        // Confirmações podem chegar entre quadros. Segura o contato em vez da pose anterior.
        if (now < this.visualPauseUntil) frame = 3;
      }
      this.player.setTexture(
        `arena-${gender.value}`,
        sequence.frames[frame] ?? sequence.frames[0],
      );
    }
    if (
      spriteMode &&
      phase === 'dodge' &&
      now >= this.nextGhostAt &&
      Math.hypot(strideX, strideY) > 0.03
    ) {
      const ghost = this.ghosts[this.ghostIndex]!;
      ghost.at = now;
      ghost.sprite
        .setTexture(this.player.texture.key, this.player.frame.name)
        .setDepth(this.y - 0.5);
      positionPixelArt(ghost.sprite, this.x, this.y);
      this.ghostIndex = (this.ghostIndex + 1) % this.ghosts.length;
      this.nextGhostAt = now + 31;
    }
    for (const ghost of this.ghosts) {
      const fade = Math.max(0, 1 - (now - ghost.at) / 112);
      ghost.sprite.setVisible(spriteMode && fade > 0).setAlpha(fade * 0.31);
    }
    const g = this.effects.clear();
    g.fillStyle(0x081419, 0.45).fillEllipse(this.x, this.y + 2, 32, 10);
    if (canRiposte) {
      g.lineStyle(2, 0x84f5f0, 0.65 + 0.24 * Math.sin(now / 56)).strokeEllipse(
        this.x,
        this.y + 1,
        35,
        15,
      );
    }
    const debug = animationMode.value === 'joints';
    const marker = debug ? 57 : 31;
    g.lineStyle(2, 0xd2e9d2, 0.75).lineBetween(
      this.x + Math.cos(angle) * (marker - 7),
      this.y + Math.sin(angle) * (marker - 7),
      this.x + Math.cos(angle) * marker,
      this.y + Math.sin(angle) * marker,
    );
    if (action && debug) {
      const attack = skill ? ARENA_WARRIOR_SKILLS[skill] : ARENA.combo[combo]!;
      this.sector(
        this.x,
        this.y,
        angle,
        attack.range,
        attack.arc,
        0xffdc8a,
        phase === 'active' ? 0.36 : 0.06,
      );
    }
    if (phase === 'guard') {
      g.lineStyle(2, 0x95d8d2, 0.65).beginPath();
      g.arc(
        this.x,
        this.y,
        24,
        angle - Math.PI / 3,
        angle + Math.PI / 3,
        false,
      ).strokePath();
    }
    if (phase === 'dodge' && !spriteMode) {
      g.lineStyle(4, 0xb6e9ec, 0.5).lineBetween(
        this.x - dx * 45,
        this.y - dy * 45,
        this.x - dx * 15,
        this.y - dy * 15,
      );
    }
    if (threat)
      drawDanger(
        g,
        e.x,
        e.y,
        e.aim,
        dangerProgress,
        activeThreat,
        enemyAttack,
        e.attack,
      );
    if (e.hp > 0) {
      if (e.slowUntil > arenaTime)
        drawTendonSlow(
          g,
          this.enemyPosition.x,
          this.enemyPosition.y,
          e.slowUntil - arenaTime,
        );
      const barX = Math.round(this.enemyPosition.x) - 24;
      const barY =
        Math.round(this.enemyPosition.y) -
        (e.phase === 'windup' && e.attack === 'pounce' ? 63 : 54);
      if (now > this.enemyTrailUntil) {
        this.enemyTrailHp =
          e.hp + Math.max(0, this.enemyTrailHp - e.hp) * Math.exp(-10 * dt);
      }
      const lost = Math.min(46, (46 * this.enemyTrailHp) / e.maxHp);
      g.fillStyle(0x091415).fillRect(barX, barY, 48, 6);
      g.fillStyle(0xffffb5).fillRect(barX + 1, barY + 1, Math.round(lost), 4);
      g.fillStyle(e.enraged ? 0xef6159 : 0xf29783).fillRect(
        barX + 1,
        barY + 1,
        Math.round((46 * e.hp) / e.maxHp),
        4,
      );
    }
    this.blade.clear().setDepth(this.y + 1);
    if (skill)
      drawWarriorSkill(
        this.blade,
        skill,
        this.x,
        this.y,
        angle,
        elapsed,
        stepAim,
      );
    else if (action)
      drawBladeTrail(
        this.blade,
        this.x,
        this.y,
        angle,
        elapsed,
        combo,
        p.riposte || (!!this.predicted && canRiposte),
      );
    if (now - this.hudAt > 100) {
      this.hudAt = now;
      element('health').textContent = `Vida ${p.hp} / ${p.maxHp}`;
      for (const { id, button, hint } of skillSlots) {
        const display = this.skillState(id, p, arenaTime);
        button.disabled = p.hp <= 0;
        button.dataset.state = display.state;
        if (hint.textContent !== display.label)
          hint.textContent = display.label;
      }
      element('combo').textContent = canRiposte
        ? `Contra-ataque · ${((p.riposteUntil - arenaTime) / 1000).toFixed(1)} s`
        : action
          ? `${skill ? ARENA_WARRIOR_SKILLS[skill].name : `Golpe ${combo + 1} / 3`} · ${phaseLabel[phase]}`
          : (phaseLabel[phase] ?? phase);
      element('chain').textContent =
        p.chain > 0 ? `Sequência ×${p.chain}` : 'Sequência —';
      element('dodge').textContent =
        `Esquiva ${p.dodgeReadyAt <= arenaTime ? 'pronta' : `${((p.dodgeReadyAt - arenaTime) / 1000).toFixed(1)}s`}`;
      const enemyLabel = e.enraged ? 'Slime em fúria' : 'Slime';
      element('enemy').textContent = threat
        ? `${enemyLabel} · ${ENEMY_ATTACK_LABEL[e.attack]}`
        : `${enemyLabel} · ${phaseLabel[e.phase] ?? e.phase}`;
      element('network').textContent =
        `${Math.round(this.game.loop.actualFps)} FPS · ${Math.round(this.rtt)} ms RTT`;
      status.textContent =
        p.hp <= 0
          ? 'Você caiu · pressione R para tentar novamente'
          : e.hp <= 0
            ? 'Treino concluído · pressione R para repetir'
            : canRiposte
              ? 'Contra-ataque disponível · clique esquerdo'
              : e.enraged
                ? 'O slime entrou em fúria'
                : 'Treino livre · observe a preparação do slime';
      // Diagnóstico observável para validar previsão e autoridade sem expor comandos do servidor.
      this.game.canvas.dataset.arena = JSON.stringify({
        x: this.x,
        y: this.y,
        serverX: p.x,
        serverY: p.y,
        hp: p.hp,
        enemyHp: e.hp,
        enemyX: e.x,
        enemyY: e.y,
        enemyPhase: e.phase,
        enemyAttack: e.attack,
        enemyImpactIn: enemyAttack.windup - enemyElapsed,
        enraged: e.enraged,
        phase,
        serverPhase: p.phase,
        combo: p.combo,
        chain: p.chain,
        skill: p.skill,
        skillCooldowns: p.skillCooldowns,
        shieldUntil: p.shieldUntil,
        tendonUntil: p.tendonUntil,
        slowUntil: e.slowUntil,
        riposte: p.riposte,
        riposteUntil: p.riposteUntil,
        serverTime: arenaTime,
        aim: this.aim,
        actionAim: p.actionAim,
        ack: this.snapshot.ack,
        rtt: this.rtt,
      });
    }
  }
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'arena',
  width: ARENA.width,
  height: ARENA.height,
  backgroundColor: '#203539',
  pixelArt: true,
  antialias: false,
  scale: { mode: Phaser.Scale.NONE, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: ArenaScene,
});
window.addEventListener('pagehide', () => game.destroy(true), { once: true });
