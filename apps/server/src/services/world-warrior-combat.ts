import {
  ARENA,
  DEFAULT_WARRIOR_BUILD,
  WORLD_WARRIOR_SKILLS,
  warriorBuildBonuses,
  warriorSkillAppliesSlow,
  warriorSkillProfile,
  arenaAngleDistance,
  type ArenaSkillId,
  type WarriorBuild,
  type WarriorBuildBonuses,
  type WorldWarriorSkillId,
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
  buildSkill?: WorldWarriorSkillId;
  maxTargets?: number;
  push?: number;
  stunMs?: number;
  interrupts?: boolean;
  vulnerableMs?: number;
  vulnerableMultiplier?: number;
  slowing?: boolean;
  slowMultiplier?: number;
  slowDurationMs?: number;
  riposte: boolean;
  finisher: boolean;
  chain: number;
  bonuses: WarriorBuildBonuses;
}

export interface WarriorUtilityEffect {
  skill: WorldWarriorSkillId;
  tauntRadius?: number;
  tauntDurationMs?: number;
  shieldHealthRatio?: number;
  shieldDurationMs?: number;
}

type Swing = Omit<WorldWarriorMotion, 'sessionId'> & {
  buildSkill?: WorldWarriorSkillId;
  attempted: boolean;
  hit: boolean;
  advancedMs: number;
};

/** Conserva as janelas da arena. O mundo resolve movimento, colisões e acertos. */
export class WorldWarriorCombat {
  build: WarriorBuild = DEFAULT_WARRIOR_BUILD;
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
  private shield?: { remaining: number; until: number };
  private lastStandHealAt?: number;
  aim = Math.PI / 2;
  readonly status: WorldWarriorStatus = {
    chain: 0,
    shieldUntil: 0,
    tendonUntil: 0,
    riposteUntil: 0,
    dodgeReadyAt: 0,
    shieldAbsorb: 0,
    cooldowns: {},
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
      const { family } = WORLD_WARRIOR_SKILLS[skill];
      if (
        !this.available(skill, now) ||
        (swing &&
          (family !== 'tendon_cut' ||
            swing.combo !== 1 ||
            !swing.hit ||
            swing.skill))
      )
        return;
      this.buffer = {
        input,
        until:
          family === 'tendon_cut'
            ? this.status.tendonUntil
            : now + ARENA.bufferMs,
      };
      return;
    }
    const move = swing ? this.timing(swing) : undefined;
    if (
      input.kind === 'dodge' &&
      (now < this.status.dodgeReadyAt ||
        (swing &&
          (swing.dodge || now < swing.startedAt + move!.windup + move!.active)))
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
    onUtility?: (effect: WarriorUtilityEffect) => void,
  ) {
    const status = this.status;
    const bonuses = warriorBuildBonuses(this.build);
    if (now > this.chainUntil) status.chain = 0;
    if (now >= status.shieldUntil) status.shieldUntil = 0;
    if (now >= status.tendonUntil) status.tendonUntil = 0;
    if (now >= status.riposteUntil) status.riposteUntil = 0;
    if (this.shield && (now >= this.shield.until || this.shield.remaining <= 0)) {
      this.shield = undefined;
    }
    status.shieldAbsorb = this.shield?.remaining ?? 0;

    if (this.buffer && now > this.buffer.until) this.buffer = undefined;
    const active = this.action;
    if (active && !active.dodge) {
      const move = this.timing(active);
      const skillProfile = active.buildSkill
        ? warriorSkillProfile(active.buildSkill, this.build)
        : undefined;
      const elapsed = now - active.startedAt;
      if (
        !active.attempted &&
        elapsed >= move.windup &&
        elapsed < move.windup + move.active
      ) {
        if (move.damage > 0) {
          const hit = strike({
            aim: active.aim,
            range: move.range,
            arc: move.arc,
            damage: move.damage,
            skill: active.skill,
            buildSkill: active.buildSkill,
            maxTargets: skillProfile?.maxTargets,
            push: skillProfile?.push,
            stunMs: skillProfile?.stunMs,
            interrupts: skillProfile?.interrupts,
            vulnerableMs: skillProfile?.vulnerableMs,
            vulnerableMultiplier: skillProfile?.vulnerableMultiplier,
            slowing:
              !!active.buildSkill &&
              warriorSkillAppliesSlow(active.buildSkill, this.build),
            slowMultiplier: bonuses.slowMultiplier,
            slowDurationMs: bonuses.slowDurationMs,
            riposte: !!active.riposte,
            finisher: !active.skill && active.combo === 2,
            chain: status.chain,
            bonuses,
          });
          if (hit) {
            active.attempted = true;
            void hit
              .then((landed) => {
                if (!landed || this.lastSwing !== active) return;
                active.hit = true;
                status.chain++;
                this.chainUntil = now + ARENA.chainWindow;
                if (
                  (!active.skill && active.combo === 1) ||
                  skillProfile?.opensFinisher
                ) {
                  status.tendonUntil =
                    active.startedAt + active.duration + ARENA.tendonWindow;
                }
                if (active.buildSkill && bonuses.hitCooldownReductionMs > 0) {
                  this.reduceCooldowns(
                    bonuses.hitCooldownReductionMs,
                    active.buildSkill,
                  );
                }
              })
              .catch(() => undefined);
          }
        } else if (
          active.buildSkill &&
          skillProfile &&
          (skillProfile.tauntRadius || skillProfile.shieldHealthRatio)
        ) {
          active.attempted = true;
          onUtility?.({
            skill: active.buildSkill,
            tauntRadius: skillProfile.tauntRadius,
            tauntDurationMs: skillProfile.tauntDurationMs,
            shieldHealthRatio: skillProfile.shieldHealthRatio,
            shieldDurationMs: skillProfile.shieldDurationMs,
          });
        }
      }
      if (elapsed >= move.windup + move.active && move.damage > 0 && !active.hit) {
        status.chain = 0;
      }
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
    const buildSkill = input.skill;
    const profile = buildSkill
      ? warriorSkillProfile(buildSkill, this.build)
      : undefined;
    const skill = profile?.family;
    const dodge = input.kind === 'dodge';
    const riposte = input.kind === 'attack' && status.riposteUntil > now;
    if (buildSkill && !this.available(buildSkill, now)) return;
    if (input.kind === 'attack' && this.guarding(now) && !riposte) return;
    const combo = skill
      ? skill === 'tendon_cut'
        ? 2
        : 0
      : riposte || now > this.comboUntil
        ? 0
        : this.nextCombo;
    const move = profile ?? ARENA.combo[combo]!;
    const moveAim =
      input.dx || input.dy
        ? Math.atan2(input.dy ?? 0, input.dx ?? 0)
        : input.aim;
    if (dodge) {
      status.dodgeReadyAt =
        now + Math.max(300, ARENA.dodgeCooldown - bonuses.dodgeCooldownReductionMs);
    }
    if (buildSkill && profile) {
      status.cooldowns[buildSkill] = now + profile.cooldownMs;
    }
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
    this.action = {
      ...motion,
      buildSkill,
      hit: false,
      attempted: false,
      advancedMs: 0,
    };
    this.lastSwing = this.action;
    onStart(motion);
  }

  movement(now: number) {
    const bonuses = warriorBuildBonuses(this.build);
    const action = this.action ?? this.lastSwing;
    const skill = action?.buildSkill
      ? warriorSkillProfile(action.buildSkill, this.build)
      : undefined;
    const move = skill?.movement;
    const forced = action?.dodge
      ? {
          offset: 0,
          duration: ARENA.dodgeDuration,
          speed: ARENA.dodgeSpeed,
          aim: action.moveAim,
        }
      : action && skill && move
        ? {
            offset: move.backward ? skill.windup + skill.active : 0,
            duration: move.backward ? 100 : skill.windup,
            speed: move.speed,
            aim: move.backward ? action.aim + Math.PI : action.moveAim,
          }
        : undefined;
    const elapsed =
      forced && action
        ? Math.max(
            0,
            Math.min(now - action.startedAt - forced.offset, forced.duration),
          )
        : 0;
    const seconds = action
      ? Math.max(0, elapsed - action.advancedMs) / 1000
      : 0;
    if (forced && action) action.advancedMs = elapsed;
    if (forced && action && (seconds > 0 || now === action.startedAt))
      return {
        multiplier: 0,
        advance: { aim: forced.aim, speed: forced.speed, seconds },
      };
    const guardMult = Math.min(0.85, 0.5 * (1 + bonuses.actionSpeedBonus));
    const actionMult = Math.min(0.95, 0.65 * (1 + bonuses.actionSpeedBonus));
    return {
      multiplier: this.guarding(now) ? guardMult : this.action ? actionMult : 1,
    };
  }

  get busy() {
    return !!this.action || !!this.buffer;
  }
  setBuild(build: WarriorBuild) {
    this.build = build;
    this.cancel();
  }
  private timing(swing: Swing) {
    return swing.buildSkill
      ? warriorSkillProfile(swing.buildSkill, this.build)
      : ARENA.combo[swing.combo]!;
  }
  private wall(now: number) {
    const action = this.action;
    if (!action?.buildSkill) return undefined;
    const profile = warriorSkillProfile(action.buildSkill, this.build);
    if (!profile.guard) return undefined;
    const start = profile.guardAfterActiveMs
      ? action.startedAt + profile.windup + profile.active
      : action.startedAt + profile.windup;
    const span = profile.guardAfterActiveMs ?? profile.active;
    if (now >= start && now < start + span) {
      return {
        arc: profile.guard,
        damageMultiplier:
          profile.guardDamageMultiplier ??
          warriorBuildBonuses(this.build).guardDamageMultiplier,
      };
    }
  }
  blockDamageMultiplier(now: number) {
    return (
      this.wall(now)?.damageMultiplier ??
      warriorBuildBonuses(this.build).guardDamageMultiplier
    );
  }
  guarding(now: number) {
    return !!this.wall(now) || (!this.action && this.guardUntil > now);
  }
  guardianAuraReduction(now: number) {
    if (!this.guarding(now)) return 0;
    return warriorBuildBonuses(this.build).guardianAuraReduction;
  }
  activateShield(amount: number, durationMs: number, now: number) {
    const next = Math.max(0, Math.round(amount));
    this.shield = next > 0 ? { remaining: next, until: now + durationMs } : undefined;
    this.status.shieldAbsorb = this.shield?.remaining ?? 0;
    return next;
  }
  absorbShield(damage: number, now: number) {
    if (!this.shield || now >= this.shield.until || this.shield.remaining <= 0) {
      this.shield = undefined;
      this.status.shieldAbsorb = 0;
      return { damage, absorbed: 0 };
    }
    const absorbed = Math.min(damage, this.shield.remaining);
    this.shield.remaining -= absorbed;
    if (this.shield.remaining <= 0) this.shield = undefined;
    this.status.shieldAbsorb = this.shield?.remaining ?? 0;
    return { damage: damage - absorbed, absorbed };
  }
  lastStandReduction(health: number, maxHealth: number) {
    const { lastStandDamageReduction } = warriorBuildBonuses(this.build);
    if (lastStandDamageReduction <= 0 || maxHealth <= 0) return 1;
    return health <= maxHealth * 0.4 ? Math.max(0.5, 1 - lastStandDamageReduction) : 1;
  }
  consumeLastStandBlockHeal(health: number, maxHealth: number, now: number) {
    const { lastStandBlockHeal } = warriorBuildBonuses(this.build);
    if (lastStandBlockHeal <= 0 || health <= 0 || health >= maxHealth) return 0;
    if (this.lastStandHealAt !== undefined && now - this.lastStandHealAt < 2000) return 0;
    this.lastStandHealAt = now;
    return Math.min(lastStandBlockHeal, maxHealth - health);
  }
  defend(heading: number, unblockable: boolean, now: number) {
    const elapsed = this.action ? now - this.action.startedAt : 0;
    if (this.action?.dodge && elapsed >= 20 && elapsed <= 180) return 'dodge';
    const wall = this.wall(now);
    if (
      unblockable ||
      !this.guarding(now) ||
      arenaAngleDistance(this.aim, heading) > (wall?.arc ?? Math.PI / 3)
    )
      return;
    const bonuses = warriorBuildBonuses(this.build);
    if (bonuses.blockCooldownReductionMs > 0) {
      this.reduceCooldowns(bonuses.blockCooldownReductionMs);
    }
    if (wall) return 'block';
    if (now - this.guardPressedAt <= ARENA.parryWindow + bonuses.parryWindowBonusMs) {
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
    this.shield = undefined;
    this.status.shieldAbsorb = 0;
  }
  private reduceCooldowns(ms: number, exclude?: WorldWarriorSkillId) {
    for (const [key, until] of Object.entries(this.status.cooldowns)) {
      if (!until || key === exclude) continue;
      this.status.cooldowns[key as WorldWarriorSkillId] = Math.max(0, until - ms);
    }
  }
  private available(skill: WorldWarriorSkillId, now: number) {
    const family = WORLD_WARRIOR_SKILLS[skill].family;
    return (
      this.build.skills.includes(skill) &&
      now >= (this.status.cooldowns[skill] ?? 0) &&
      (family === 'step_cut' ||
        (family === 'shield_rebuff'
          ? this.status.shieldUntil
          : this.status.tendonUntil) > now)
    );
  }
}
