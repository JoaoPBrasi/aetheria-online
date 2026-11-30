import {
  ARENA,
  ArenaInputSchema,
  arenaAngleDistance,
  arenaArcHits,
  moveArenaBody,
  type ArenaInput,
  type ArenaSnapshot,
  type ArenaEvent,
} from '@aetheria/shared';

/** Simulação descartável: não acessa personagens, inventário, XP nem banco de dados. */
export class ArenaCombatService {
  state!: ArenaSnapshot;
  private input: ArenaInput = { seq: -1, moveX: 0, moveY: 0, aim: 0 };
  private inputAt = -1000;
  private bufferedUntil = -1;
  private comboUntil = -1;
  private nextCombo = 0;
  private strikeDone = false;
  private enemyStrikeDone = false;
  private dodgeAim = 0;
  private eventId = 0;
  private guardHeld = false;
  private guardPressedAt = -1000;

  constructor() {
    this.restart();
  }

  restart() {
    const time = this.state?.time ?? 0;
    const ack = this.state?.ack ?? -1;
    this.state = {
      time,
      ack,
      player: {
        x: 400,
        y: 320,
        hp: 100,
        maxHp: 100,
        aim: 0,
        phase: 'idle',
        combo: 0,
        actionStarted: time,
        actionUntil: time,
        actionAim: 0,
        dodgeReadyAt: time,
        guardStarted: -1000,
      },
      enemy: {
        x: 560,
        y: 320,
        hp: 180,
        maxHp: 180,
        phase: 'chase',
        aim: Math.PI,
        actionStarted: time,
        actionUntil: time,
      },
      events: [],
    };
    this.input = { seq: ack, moveX: 0, moveY: 0, aim: 0 };
    this.inputAt = -1000;
    this.bufferedUntil = -1;
    this.comboUntil = -1;
    this.nextCombo = 0;
    this.strikeDone = false;
    this.enemyStrikeDone = false;
    this.guardHeld = false;
    this.guardPressedAt = -1000;
  }

  receive(raw: unknown) {
    const parsed = ArenaInputSchema.safeParse(raw);
    if (!parsed.success || parsed.data.seq <= this.state.ack) return false;
    const incoming = parsed.data;
    const p = this.state.player;
    this.state.ack = incoming.seq;
    this.inputAt = this.state.time;
    this.input = incoming;
    if (incoming.guard && !this.guardHeld)
      this.guardPressedAt = this.state.time;
    this.guardHeld = incoming.guard ?? false;
    if (p.hp <= 0) return true;
    p.aim = incoming.aim;
    if (
      incoming.dodge &&
      this.state.time >= p.dodgeReadyAt &&
      !['windup', 'active', 'dodge'].includes(p.phase)
    ) {
      this.dodgeAim =
        Math.hypot(incoming.moveX, incoming.moveY) > 0.01
          ? Math.atan2(incoming.moveY, incoming.moveX)
          : incoming.aim;
      p.phase = 'dodge';
      p.actionStarted = this.state.time;
      p.actionUntil = this.state.time + ARENA.dodgeDuration;
      p.actionAim = this.dodgeAim;
      p.dodgeReadyAt = this.state.time + ARENA.dodgeCooldown;
      this.bufferedUntil = -1;
    } else if (incoming.attack && p.phase !== 'dodge')
      this.bufferedUntil = this.state.time + ARENA.bufferMs;
    return true;
  }

  tick(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    // O relógio da sala fornece passos fixos; o limite também protege chamadas acidentais.
    dt = Math.min(dt, 50);
    this.state.time += dt;
    const now = this.state.time;
    const p = this.state.player;
    const e = this.state.enemy;
    if (now - this.inputAt > 300) {
      this.input = { seq: this.state.ack, moveX: 0, moveY: 0, aim: p.aim };
      this.guardHeld = false;
      this.bufferedUntil = -1;
    }
    if (p.hp <= 0) {
      p.phase = 'dead';
      return;
    }
    if (p.phase === 'dodge' && now >= p.actionUntil) p.phase = 'idle';
    if (['windup', 'active', 'recovery'].includes(p.phase)) {
      const move = ARENA.combo[p.combo]!;
      const elapsed = now - p.actionStarted;
      if (
        elapsed >= move.windup &&
        elapsed < move.windup + move.active &&
        !this.strikeDone
      ) {
        if (e.hp > 0 && arenaArcHits(p, e, p.actionAim, move.range, move.arc)) {
          this.strikeDone = true;
          e.hp = Math.max(0, e.hp - move.damage);
          this.event(e.hp ? 'hit' : 'kill', e.x, e.y, move.damage);
          if (!e.hp) e.phase = 'dead';
          else if (p.combo === 2) {
            e.phase = 'stunned';
            e.actionStarted = now;
            e.actionUntil = now + 350;
          }
          Object.assign(
            e,
            moveArenaBody(
              e.x,
              e.y,
              Math.cos(p.actionAim) * 12,
              Math.sin(p.actionAim) * 12,
            ),
          );
        }
      }
      p.phase =
        elapsed < move.windup
          ? 'windup'
          : elapsed < move.windup + move.active
            ? 'active'
            : 'recovery';
      if (now >= p.actionUntil) {
        p.phase = 'idle';
        this.nextCombo = (p.combo + 1) % 3;
        this.comboUntil = now + 450;
      }
    }
    if (
      (p.phase === 'idle' || p.phase === 'guard') &&
      this.bufferedUntil >= now &&
      !this.guardHeld
    ) {
      p.combo = now <= this.comboUntil ? this.nextCombo : 0;
      const move = ARENA.combo[p.combo]!;
      p.phase = 'windup';
      p.actionStarted = now;
      p.actionUntil = now + move.windup + move.active + move.recovery;
      p.actionAim = p.aim;
      this.strikeDone = false;
      this.bufferedUntil = -1;
    }
    if (p.phase === 'idle' || p.phase === 'guard') {
      p.phase = this.guardHeld ? 'guard' : 'idle';
      p.guardStarted = this.guardPressedAt;
    }
    const length = Math.max(1, Math.hypot(this.input.moveX, this.input.moveY));
    const speed =
      p.phase === 'dodge'
        ? ARENA.dodgeSpeed
        : ARENA.speed *
          (p.phase === 'guard'
            ? 0.5
            : ['windup', 'active', 'recovery'].includes(p.phase)
              ? 0.65
              : 1);
    const dx =
      p.phase === 'dodge' ? Math.cos(this.dodgeAim) : this.input.moveX / length;
    const dy =
      p.phase === 'dodge' ? Math.sin(this.dodgeAim) : this.input.moveY / length;
    Object.assign(
      p,
      moveArenaBody(
        p.x,
        p.y,
        (dx * speed * dt) / 1000,
        (dy * speed * dt) / 1000,
      ),
    );
    this.tickEnemy(dt);
  }

  private tickEnemy(dt: number) {
    const { player: p, enemy: e, time: now } = this.state;
    if (e.hp <= 0) return;
    const distance = Math.hypot(p.x - e.x, p.y - e.y);
    if (
      (e.phase === 'recovery' || e.phase === 'stunned') &&
      now >= e.actionUntil
    )
      e.phase = 'chase';
    if (e.phase === 'chase') {
      e.aim = Math.atan2(p.y - e.y, p.x - e.x);
      if (
        distance <= ARENA.enemyRange - 8 &&
        arenaArcHits(e, p, e.aim, ARENA.enemyRange, ARENA.enemyArc)
      ) {
        e.phase = 'windup';
        e.actionStarted = now;
        e.actionUntil =
          now + ARENA.enemyWindup + ARENA.enemyActive + ARENA.enemyRecovery;
        this.enemyStrikeDone = false;
      } else
        Object.assign(
          e,
          moveArenaBody(
            e.x,
            e.y,
            (Math.cos(e.aim) * 125 * dt) / 1000,
            (Math.sin(e.aim) * 125 * dt) / 1000,
          ),
        );
    } else if (e.phase === 'windup' || e.phase === 'active') {
      const elapsed = now - e.actionStarted;
      if (elapsed >= ARENA.enemyWindup && !this.enemyStrikeDone) {
        this.enemyStrikeDone = true;
        if (arenaArcHits(e, p, e.aim, ARENA.enemyRange, ARENA.enemyArc)) {
          const dodgeElapsed = now - p.actionStarted;
          if (p.phase === 'dodge' && dodgeElapsed >= 20 && dodgeElapsed <= 180)
            this.event('dodge', p.x, p.y, 0);
          else if (
            p.phase === 'guard' &&
            arenaAngleDistance(p.aim, Math.atan2(e.y - p.y, e.x - p.x)) <=
              Math.PI / 3
          ) {
            const parry = now - p.guardStarted <= 150;
            if (parry) {
              e.phase = 'stunned';
              e.actionStarted = now;
              e.actionUntil = now + 700;
            } else p.hp = Math.max(0, p.hp - 4);
            this.event(parry ? 'parry' : 'block', p.x, p.y, parry ? 0 : 4);
          } else {
            p.hp = Math.max(0, p.hp - 18);
            this.event('enemy-hit', p.x, p.y, 18);
            if (p.hp <= 0) p.phase = 'dead';
          }
        }
      }
      if (e.phase !== 'stunned')
        e.phase =
          elapsed < ARENA.enemyWindup
            ? 'windup'
            : elapsed < ARENA.enemyWindup + ARENA.enemyActive
              ? 'active'
              : 'recovery';
    }
  }

  private event(
    kind: ArenaEvent['kind'],
    x: number,
    y: number,
    amount: number,
  ) {
    this.state.events.push({ id: ++this.eventId, kind, x, y, amount });
    if (this.state.events.length > 16) this.state.events.shift();
  }
}
