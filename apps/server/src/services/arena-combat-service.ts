import {
  ARENA,
  ARENA_ENEMY_ATTACKS,
  ARENA_WARRIOR_SKILLS,
  ArenaInputSchema,
  arenaAngleDistance,
  arenaArcHits,
  arenaEnemyAttack,
  moveArenaBody,
  type ArenaInput,
  type ArenaSnapshot,
  type ArenaEvent,
  type ArenaEnemyAttack,
  type ArenaSkillId,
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
  private chainUntil = 0;
  private plannedAttack?: ArenaEnemyAttack;
  private attackRepetitions = 0;
  private bufferedSkill?: {
    id: ArenaSkillId;
    until: number;
    aim: number;
    moveAim: number;
  };

  constructor(private readonly random: () => number = Math.random) {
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
        riposteUntil: 0,
        riposte: false,
        chain: 0,
        skill: null,
        skillCooldowns: { step_cut: 0, shield_rebuff: 0, tendon_cut: 0 },
        skillMoveAim: 0,
        shieldUntil: 0,
        tendonUntil: 0,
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
        attack: 'sweep',
        enraged: false,
        slowUntil: 0,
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
    this.chainUntil = 0;
    this.plannedAttack = undefined;
    this.attackRepetitions = 0;
    this.bufferedSkill = undefined;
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
      if (p.phase === 'recovery' && !this.strikeDone) p.chain = 0;
      p.riposte = false;
      p.skill = null;
      p.tendonUntil = 0;
      this.bufferedSkill = undefined;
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
    } else if (incoming.skill) {
      const id = incoming.skill;
      const idle = p.phase === 'idle' || p.phase === 'guard';
      const secondHit =
        !p.skill &&
        p.combo === 1 &&
        this.strikeDone &&
        ['active', 'recovery'].includes(p.phase);
      if (
        this.skillAvailable(id) &&
        (idle || (id === 'tendon_cut' && secondHit))
      ) {
        this.bufferedSkill = {
          id,
          until:
            id === 'tendon_cut'
              ? p.tendonUntil
              : this.state.time + ARENA.bufferMs,
          aim: incoming.aim,
          moveAim:
            Math.hypot(incoming.moveX, incoming.moveY) > 0.01
              ? Math.atan2(incoming.moveY, incoming.moveX)
              : incoming.aim,
        };
      }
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
    if (now > this.chainUntil) p.chain = 0;
    if (now > p.riposteUntil) p.riposteUntil = 0;
    if (now > p.shieldUntil) p.shieldUntil = 0;
    if (now > p.tendonUntil) p.tendonUntil = 0;
    if (now > e.slowUntil) e.slowUntil = 0;
    if (this.bufferedSkill && now > this.bufferedSkill.until)
      this.bufferedSkill = undefined;
    if (now - this.inputAt > 300) {
      this.input = { seq: this.state.ack, moveX: 0, moveY: 0, aim: p.aim };
      this.guardHeld = false;
      this.bufferedUntil = -1;
      this.bufferedSkill = undefined;
    }
    if (p.hp <= 0) {
      p.phase = 'dead';
      return;
    }
    if (p.phase === 'dodge' && now >= p.actionUntil) p.phase = 'idle';
    if (['windup', 'active', 'recovery'].includes(p.phase)) {
      const move = p.skill
        ? ARENA_WARRIOR_SKILLS[p.skill]
        : ARENA.combo[p.combo]!;
      const elapsed = now - p.actionStarted;
      if (
        elapsed >= move.windup &&
        elapsed < move.windup + move.active &&
        !this.strikeDone
      ) {
        if (e.hp > 0 && arenaArcHits(p, e, p.actionAim, move.range, move.arc)) {
          this.strikeDone = true;
          const damage = Math.min(
            e.hp,
            Math.round(move.damage * (p.riposte ? ARENA.riposteMultiplier : 1)),
          );
          e.hp -= damage;
          p.chain++;
          this.chainUntil = now + ARENA.chainWindow;
          if (!p.skill && p.combo === 1)
            p.tendonUntil = p.actionUntil + ARENA.tendonWindow;
          if (p.skill === 'tendon_cut')
            e.slowUntil = now + ARENA_WARRIOR_SKILLS.tendon_cut.slowDuration;
          this.event(e.hp ? 'hit' : 'kill', e.x, e.y, damage, {
            riposte: p.riposte,
            finisher: !p.skill && p.combo === 2,
            skill: p.skill ?? undefined,
          });
          if (!e.hp) e.phase = 'dead';
          else if (!p.skill && p.combo === 2) {
            e.phase = 'stunned';
            e.actionStarted = now;
            e.actionUntil = now + 350;
          }
          Object.assign(
            e,
            moveArenaBody(
              e.x,
              e.y,
              Math.cos(p.actionAim) *
                (p.skill === 'shield_rebuff'
                  ? ARENA_WARRIOR_SKILLS.shield_rebuff.push
                  : 12),
              Math.sin(p.actionAim) *
                (p.skill === 'shield_rebuff'
                  ? ARENA_WARRIOR_SKILLS.shield_rebuff.push
                  : 12),
            ),
          );
        }
      }
      if (elapsed >= move.windup + move.active && !this.strikeDone) p.chain = 0;
      p.phase =
        elapsed < move.windup
          ? 'windup'
          : elapsed < move.windup + move.active
            ? 'active'
            : 'recovery';
      if (now >= p.actionUntil) {
        p.phase = 'idle';
        p.riposte = false;
        this.nextCombo = p.skill ? 0 : (p.combo + 1) % 3;
        this.comboUntil = p.skill ? -1 : now + 450;
        p.skill = null;
      }
    }
    if (
      (p.phase === 'idle' || p.phase === 'guard') &&
      this.bufferedSkill &&
      this.skillAvailable(this.bufferedSkill.id)
    ) {
      const { id, aim, moveAim } = this.bufferedSkill;
      const skill = ARENA_WARRIOR_SKILLS[id];
      p.skill = id;
      p.combo = id === 'tendon_cut' ? 2 : 0;
      p.riposte = false;
      p.riposteUntil = 0;
      p.tendonUntil = 0;
      if (id === 'shield_rebuff') p.shieldUntil = 0;
      p.skillCooldowns[id] = now + skill.cooldownMs;
      p.phase = 'windup';
      p.actionStarted = now;
      p.actionUntil = now + skill.windup + skill.active + skill.recovery;
      p.actionAim = aim;
      p.skillMoveAim = moveAim;
      this.strikeDone = false;
      this.bufferedUntil = -1;
      this.bufferedSkill = undefined;
    }
    if (
      (p.phase === 'idle' || p.phase === 'guard') &&
      this.bufferedUntil >= now &&
      (!this.guardHeld || p.riposteUntil > now)
    ) {
      p.riposte = p.riposteUntil > now;
      p.riposteUntil = 0;
      p.combo = p.riposte ? 0 : now <= this.comboUntil ? this.nextCombo : 0;
      p.skill = null;
      p.tendonUntil = 0;
      this.bufferedSkill = undefined;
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
    // O avanço usa apenas a parte deste tick contida nos 100ms de preparação.
    const step =
      p.skill === 'step_cut' ? ARENA_WARRIOR_SKILLS.step_cut : undefined;
    const stepMs = step
      ? Math.max(
          0,
          Math.min(now, p.actionStarted + step.windup) -
            Math.max(now - dt, p.actionStarted),
        )
      : 0;
    if (step && stepMs)
      Object.assign(
        p,
        moveArenaBody(
          p.x,
          p.y,
          (Math.cos(p.skillMoveAim) * step.stepSpeed * stepMs) / 1000,
          (Math.sin(p.skillMoveAim) * step.stepSpeed * stepMs) / 1000,
        ),
      );
    const movementMs = step
      ? Math.min(dt, Math.max(0, now - p.actionStarted - step.windup))
      : dt;
    Object.assign(
      p,
      moveArenaBody(
        p.x,
        p.y,
        (dx * speed * movementMs) / 1000,
        (dy * speed * movementMs) / 1000,
      ),
    );
    this.tickEnemy(dt);
  }

  private skillAvailable(id: ArenaSkillId) {
    const { player: p, time: now } = this.state;
    return (
      p.hp > 0 &&
      now >= p.skillCooldowns[id] &&
      (id === 'step_cut' ||
        (id === 'shield_rebuff' && p.shieldUntil > now) ||
        (id === 'tendon_cut' && p.tendonUntil > now))
    );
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
      e.enraged = e.hp < e.maxHp / 2;
      e.aim = Math.atan2(p.y - e.y, p.x - e.x);
      const engagementRange = ARENA_ENEMY_ATTACKS.slam.range;
      if (distance > engagementRange + 38) this.plannedAttack = undefined;
      if (
        !this.plannedAttack &&
        distance <= engagementRange &&
        arenaArcHits(e, p, e.aim, engagementRange, Math.PI * 2)
      ) {
        this.plannedAttack = this.chooseEnemyAttack(distance);
      }
      const nextAttack = this.plannedAttack;
      const attack = nextAttack && arenaEnemyAttack(nextAttack, e.enraged);
      if (
        nextAttack &&
        attack &&
        distance <= attack.range - 8 &&
        arenaArcHits(e, p, e.aim, attack.range, attack.arc)
      ) {
        this.attackRepetitions =
          e.attack === nextAttack ? this.attackRepetitions + 1 : 1;
        e.attack = nextAttack;
        this.plannedAttack = undefined;
        e.phase = 'windup';
        e.actionStarted = now;
        e.actionUntil = now + attack.windup + attack.active + attack.recovery;
        this.enemyStrikeDone = false;
      } else
        Object.assign(
          e,
          moveArenaBody(
            e.x,
            e.y,
            (Math.cos(e.aim) *
              (e.enraged ? ARENA.enemyEnragedSpeed : ARENA.enemySpeed) *
              (e.slowUntil > now
                ? ARENA_WARRIOR_SKILLS.tendon_cut.slowMultiplier
                : 1) *
              dt) /
              1000,
            (Math.sin(e.aim) *
              (e.enraged ? ARENA.enemyEnragedSpeed : ARENA.enemySpeed) *
              (e.slowUntil > now
                ? ARENA_WARRIOR_SKILLS.tendon_cut.slowMultiplier
                : 1) *
              dt) /
              1000,
          ),
        );
    } else if (e.phase === 'windup' || e.phase === 'active') {
      const elapsed = now - e.actionStarted;
      const attack = arenaEnemyAttack(e.attack, e.enraged);
      if (elapsed >= attack.windup && !this.enemyStrikeDone) {
        this.enemyStrikeDone = true;
        if (arenaArcHits(e, p, e.aim, attack.range, attack.arc)) {
          const dodgeElapsed = now - p.actionStarted;
          if (p.phase === 'dodge' && dodgeElapsed >= 20 && dodgeElapsed <= 180)
            this.event('dodge', p.x, p.y, 0);
          else if (
            !attack.unblockable &&
            p.phase === 'guard' &&
            arenaAngleDistance(p.aim, Math.atan2(e.y - p.y, e.x - p.x)) <=
              Math.PI / 3
          ) {
            const parry = now - p.guardStarted <= ARENA.parryWindow;
            if (parry) {
              p.riposteUntil = now + ARENA.riposteWindow;
              this.bufferedUntil = -1;
              e.phase = 'stunned';
              e.actionStarted = now;
              e.actionUntil = now + 700;
            } else p.shieldUntil = now + ARENA.shieldWindow;
            const damage = parry ? 0 : Math.min(p.hp, 4);
            p.hp -= damage;
            this.event(parry ? 'parry' : 'block', p.x, p.y, damage);
          } else {
            const damage = Math.min(p.hp, attack.damage);
            p.hp -= damage;
            p.chain = 0;
            this.chainUntil = 0;
            p.riposteUntil = 0;
            p.shieldUntil = 0;
            p.tendonUntil = 0;
            this.bufferedSkill = undefined;
            this.event('enemy-hit', p.x, p.y, damage);
            if (p.hp <= 0) {
              p.phase = 'dead';
              p.riposte = false;
              p.skill = null;
            }
          }
        }
      }
      if (e.phase !== 'stunned')
        e.phase =
          elapsed < attack.windup
            ? 'windup'
            : elapsed < attack.windup + attack.active
              ? 'active'
              : 'recovery';
    }
  }

  private chooseEnemyAttack(distance: number): ArenaEnemyAttack {
    const enemy = this.state.enemy;
    const close = distance <= ARENA_ENEMY_ATTACKS.sweep.range + 8;
    const weights: Record<ArenaEnemyAttack, number> = {
      sweep: close ? 5 : 3,
      slam: close ? 2 : 4,
      pounce: enemy.enraged ? 6 : 3,
    };
    // Uma repetição ainda é possível. A terceira consecutiva cede lugar a outro golpe.
    if (this.attackRepetitions >= 2) weights[enemy.attack] = 0;
    const candidates = (Object.keys(weights) as ArenaEnemyAttack[]).filter(
      (name) => weights[name] > 0,
    );
    const total = candidates.reduce((sum, name) => sum + weights[name], 0);
    let roll = this.random() * total;
    for (const name of candidates) {
      roll -= weights[name];
      if (roll < 0) return name;
    }
    return candidates.at(-1)!;
  }

  private event(
    kind: ArenaEvent['kind'],
    x: number,
    y: number,
    amount: number,
    {
      riposte = false,
      finisher = false,
      skill,
    }: Pick<ArenaEvent, 'riposte' | 'finisher' | 'skill'> = {},
  ) {
    this.state.events.push({
      id: ++this.eventId,
      kind,
      x,
      y,
      amount,
      ...(riposte ? { riposte: true } : {}),
      ...(finisher ? { finisher: true } : {}),
      ...(skill ? { skill } : {}),
    });
    if (this.state.events.length > 16) this.state.events.shift();
  }
}
