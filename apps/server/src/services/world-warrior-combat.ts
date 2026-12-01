import {
  ARENA,
  ARENA_WARRIOR_SKILLS,
  arenaAngleDistance,
  type ArenaSkillId,
  type WorldWarriorInput,
  type WorldWarriorMotion,
  type WorldWarriorStatus,
} from '@aetheria/shared';

export interface WarriorStrike {
  aim: number;
  range: number;
  arc: number;
  damage: number;
  skill?: ArenaSkillId;
  riposte: boolean;
  finisher: boolean;
}

type Swing = Omit<WorldWarriorMotion, 'sessionId'> & {
  attempted: boolean;
  hit: boolean;
  advancedMs: number;
};
const timing = (swing: Swing) =>
  swing.skill ? ARENA_WARRIOR_SKILLS[swing.skill] : ARENA.combo[swing.combo]!;

/** Conserva as janelas da arena. O mundo resolve movimento, colisões e acertos. */
export class WorldWarriorCombat {
  private action?: Swing;
  private lastSwing?: Swing;
  private buffer?: { input: WorldWarriorInput; until: number };
  private nextCombo = 0;
  private comboUntil = 0;
  private chainUntil = 0;
  private guardUntil = 0;
  private guardPressedAt = 0;
  private guardKey = false;
  private nextInputAt = 0;
  aim = Math.PI / 2;
  readonly status: WorldWarriorStatus = {
    chain: 0,
    shieldUntil: 0,
    tendonUntil: 0,
    riposteUntil: 0,
    dodgeReadyAt: 0,
    cooldowns: { step_cut: 0, shield_rebuff: 0, tendon_cut: 0 },
  };

  receive(input: WorldWarriorInput, now: number) {
    if (input.kind === 'guard') {
      this.aim = input.aim;
      if (input.held && !this.guardKey) this.guardPressedAt = now;
      this.guardKey = !!input.held;
      this.guardUntil = this.guardKey ? now + 300 : 0;
      return;
    }
    if (now < this.nextInputAt) return;
    this.nextInputAt = now + 30;
    this.aim = input.aim;
    const swing = this.action;
    if (input.kind === 'skill') {
      const skill = input.skill!;
      if (
        !this.available(skill, now) ||
        (swing &&
          (skill !== 'tendon_cut' ||
            swing.combo !== 1 ||
            !swing.hit ||
            swing.skill))
      )
        return;
      this.buffer = {
        input,
        until:
          skill === 'tendon_cut'
            ? this.status.tendonUntil
            : now + ARENA.bufferMs,
      };
      return;
    }
    if (
      input.kind === 'dodge' &&
      (now < this.status.dodgeReadyAt ||
        (swing &&
          (swing.dodge ||
            now <
              swing.startedAt + timing(swing).windup + timing(swing).active)))
    )
      return;
    if (input.kind === 'attack' && swing?.dodge) return;
    if (
      this.buffer?.input.kind === 'skill' &&
      this.buffer.until >= now &&
      input.kind === 'attack'
    )
      return;
    this.buffer = { input, until: now + ARENA.bufferMs };
  }

  tick(
    now: number,
    onStart: (motion: Omit<WorldWarriorMotion, 'sessionId'>) => void,
    strike: (attempt: WarriorStrike) => Promise<boolean> | undefined,
  ) {
    const status = this.status;
    if (now > this.chainUntil) status.chain = 0;
    if (now >= status.shieldUntil) status.shieldUntil = 0;
    if (now >= status.tendonUntil) status.tendonUntil = 0;
    if (now >= status.riposteUntil) status.riposteUntil = 0;
    if (this.buffer && now > this.buffer.until) this.buffer = undefined;
    const active = this.action;
    if (active && !active.dodge) {
      const move = timing(active);
      const elapsed = now - active.startedAt;
      if (
        !active.attempted &&
        elapsed >= move.windup &&
        elapsed < move.windup + move.active
      ) {
        const hit = strike({
          aim: active.aim,
          range: move.range,
          arc: move.arc,
          damage: move.damage,
          skill: active.skill,
          riposte: !!active.riposte,
          finisher: !active.skill && active.combo === 2,
        });
        if (hit) {
          active.attempted = true;
          void hit
            .then((landed) => {
              if (!landed || this.lastSwing !== active) return;
              active.hit = true;
              status.chain++;
              this.chainUntil = now + ARENA.chainWindow;
              if (!active.skill && active.combo === 1)
                status.tendonUntil =
                  active.startedAt + active.duration + ARENA.tendonWindow;
            })
            .catch(() => undefined);
        }
      }
      if (elapsed >= move.windup + move.active && !active.hit) status.chain = 0;
    }
    if (active && now >= active.startedAt + active.duration) {
      this.action = undefined;
      if (!active.dodge) {
        this.nextCombo = active.skill ? 0 : (active.combo + 1) % 3;
        this.comboUntil = active.skill ? 0 : now + 450;
      }
    }
    const input = this.buffer?.input;
    if (!input || (this.action && input.kind !== 'dodge')) return;
    this.buffer = undefined;
    const skill = input.skill;
    const dodge = input.kind === 'dodge';
    const riposte = input.kind === 'attack' && status.riposteUntil > now;
    if (skill && !this.available(skill, now)) return;
    if (input.kind === 'attack' && this.guarding(now) && !riposte) return;
    const combo = skill
      ? skill === 'tendon_cut'
        ? 2
        : 0
      : riposte || now > this.comboUntil
        ? 0
        : this.nextCombo;
    const move = skill ? ARENA_WARRIOR_SKILLS[skill] : ARENA.combo[combo]!;
    const moveAim =
      input.dx || input.dy
        ? Math.atan2(input.dy ?? 0, input.dx ?? 0)
        : input.aim;
    if (dodge) status.dodgeReadyAt = now + ARENA.dodgeCooldown;
    if (skill)
      status.cooldowns[skill] = now + ARENA_WARRIOR_SKILLS[skill].cooldownMs;
    if (skill === 'shield_rebuff') status.shieldUntil = 0;
    if (!dodge) status.riposteUntil = 0;
    status.tendonUntil = 0;
    const motion = {
      aim: input.aim,
      moveAim,
      startedAt: now,
      duration: dodge
        ? ARENA.dodgeDuration
        : move.windup + move.active + move.recovery,
      combo,
      skill,
      dodge,
      riposte,
    };
    this.action = { ...motion, hit: false, attempted: false, advancedMs: 0 };
    this.lastSwing = this.action;
    onStart(motion);
  }

  movement(now: number) {
    const action = this.action ?? this.lastSwing;
    const forced = action?.dodge
      ? { duration: ARENA.dodgeDuration, speed: ARENA.dodgeSpeed }
      : action?.skill === 'step_cut'
        ? {
            duration: ARENA_WARRIOR_SKILLS.step_cut.windup,
            speed: ARENA_WARRIOR_SKILLS.step_cut.stepSpeed,
          }
        : undefined;
    const elapsed =
      forced && action
        ? Math.max(0, Math.min(now - action.startedAt, forced.duration))
        : 0;
    const seconds = action
      ? Math.max(0, elapsed - action.advancedMs) / 1000
      : 0;
    if (forced && action) action.advancedMs = elapsed;
    if (forced && action && (seconds > 0 || now === action.startedAt))
      return {
        multiplier: 0,
        advance: { aim: action.moveAim, speed: forced.speed, seconds },
      };
    return { multiplier: this.action ? 0.65 : this.guarding(now) ? 0.5 : 1 };
  }

  get busy() {
    return !!this.action || !!this.buffer;
  }
  guarding(now: number) {
    return !this.action && this.guardUntil > now;
  }
  defend(heading: number, unblockable: boolean, now: number) {
    const elapsed = this.action ? now - this.action.startedAt : 0;
    if (this.action?.dodge && elapsed >= 20 && elapsed <= 180) return 'dodge';
    if (
      unblockable ||
      !this.guarding(now) ||
      arenaAngleDistance(this.aim, heading) > Math.PI / 3
    )
      return;
    if (now - this.guardPressedAt <= ARENA.parryWindow) {
      this.status.riposteUntil = now + ARENA.riposteWindow;
      this.buffer = undefined;
      return 'parry';
    }
    this.status.shieldUntil = now + ARENA.shieldWindow;
    return 'block';
  }

  hurt() {
    this.status.chain =
      this.status.shieldUntil =
      this.status.tendonUntil =
      this.status.riposteUntil =
        0;
    this.lastSwing = undefined;
  }
  cancel() {
    this.hurt();
    this.buffer = this.action = undefined;
    this.comboUntil = 0;
    this.guardUntil = 0;
    this.guardKey = false;
  }
  private available(skill: ArenaSkillId, now: number) {
    return (
      now >= this.status.cooldowns[skill] &&
      (skill === 'step_cut' ||
        (skill === 'shield_rebuff'
          ? this.status.shieldUntil
          : this.status.tendonUntil) > now)
    );
  }
}
