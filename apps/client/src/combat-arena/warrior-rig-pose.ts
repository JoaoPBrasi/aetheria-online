import {
  ARENA,
  ARENA_WARRIOR_SKILLS,
  type ArenaPlayerPhase,
  type ArenaSkillId,
} from '@aetheria/shared';

export interface Joint {
  x: number;
  y: number;
  height: number;
}

export interface RigInput {
  phase: ArenaPlayerPhase;
  elapsed: number;
  combo: number;
  aim: number;
  dx: number;
  dy: number;
  dt: number;
  now: number;
  skill?: ArenaSkillId | null;
}

export interface Limb {
  side: number;
  root: Joint;
  bend: Joint;
  end: Joint;
}

const STRIDE = 50;
const MAX_TWIST = Math.PI / 3;
const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const eased = (t: number) => t * t * (3 - 2 * t);
const angleDelta = (a: number, b: number) =>
  Math.atan2(Math.sin(a - b), Math.cos(a - b));

function offset(
  parent: Joint,
  yaw: number,
  forward: number,
  side: number,
  height: number,
): Joint {
  return {
    x: parent.x + Math.cos(yaw) * forward - Math.sin(yaw) * side,
    y: parent.y + Math.sin(yaw) * forward + Math.cos(yaw) * side,
    height: parent.height + height,
  };
}

const ground: Joint = { x: 0, y: 0, height: 0 };

// A fase de apoio percorre a mesma distância que a raiz avança.
// No retorno, o pé acelera e levanta para preparar o próximo apoio.
function stepAt(phase: number) {
  if (phase < 0.5) return { forward: STRIDE * (0.25 - phase), lift: 0 };
  const swing = (phase - 0.5) * 2;
  return {
    forward: STRIDE * (eased(swing) * 0.5 - 0.25),
    lift: Math.sin(Math.PI * swing) * 8,
  };
}

function strikePose(input: RigInput) {
  const { windup, active, recovery, arc } = input.skill
    ? ARENA_WARRIOR_SKILLS[input.skill]
    : ARENA.combo[input.combo]!;
  const from = ((!input.skill && input.combo === 1 ? 1 : -1) * arc) / 2;
  const to = -from;
  const t = input.elapsed;
  if (input.phase === 'windup') {
    const progress = eased(clamp(t / windup, 0, 1));
    return {
      sweep: mix(-0.37, from, progress),
      lift: progress,
      reach: progress * 0.25,
    };
  }
  if (input.phase === 'active') {
    const progress = eased(clamp((t - windup) / active, 0, 1));
    return {
      sweep: mix(from, to, progress),
      lift: 1 - progress,
      reach: 0.25 + Math.sin(progress * Math.PI) * 0.75,
    };
  }
  const progress = eased(clamp((t - windup - active) / recovery, 0, 1));
  return {
    sweep: mix(to, -0.37, progress),
    lift: 0,
    reach: mix(0.25, 0, progress),
  };
}

/** Pose em unidades de mundo. A altura só é usada na projeção visual. */
export class WarriorRigMotion {
  private travel = 0;
  private strideWeight = 0;
  private guardWeight = 0;
  private moveYaw = 0;
  private hipsYaw?: number;

  reset() {
    this.travel = 0;
    this.strideWeight = 0;
    this.guardWeight = 0;
    this.moveYaw = 0;
    this.hipsYaw = undefined;
  }

  sample(input: RigInput) {
    const { aim, dx, dy, dt, phase, now } = input;
    const dodge = phase === 'dodge';
    const dead = phase === 'dead';
    const attacking =
      phase === 'windup' || phase === 'active' || phase === 'recovery';
    const shieldAttack = attacking && input.skill === 'shield_rebuff';
    const tendonAttack = attacking && input.skill === 'tendon_cut';
    const guarding = phase === 'guard' || shieldAttack;
    const distance = Math.hypot(dx, dy);
    const moving = distance > 0.03 && !dead && !dodge;
    if (moving) {
      this.travel = (this.travel + distance) % STRIDE;
      this.moveYaw = Math.atan2(dy, dx);
    }
    this.strideWeight = mix(
      this.strideWeight,
      moving ? 1 : 0,
      1 - Math.exp(-20 * dt),
    );
    this.guardWeight = mix(
      this.guardWeight,
      guarding ? 1 : 0,
      1 - Math.exp(-34 * dt),
    );
    const guard = this.guardWeight;

    // Aceita marcha para trás e passada lateral. Em ambos os casos a torção
    // entre cintura e tronco fica limitada, com o tronco voltado para a mira.
    const reverse = Math.abs(angleDelta(this.moveYaw, aim)) > Math.PI / 2;
    const heading = this.moveYaw + (reverse ? Math.PI : 0);
    const hipsTarget =
      aim +
      clamp(angleDelta(heading, aim), -MAX_TWIST, MAX_TWIST) *
        this.strideWeight;
    const currentHips = this.hipsYaw ?? aim;
    const hips =
      currentHips +
      angleDelta(hipsTarget, currentHips) * (1 - Math.exp(-22 * dt));
    this.hipsYaw = aim + clamp(angleDelta(hips, aim), -MAX_TWIST, MAX_TWIST);
    const lowerYaw = this.hipsYaw;

    const dodgeProgress = clamp(input.elapsed / ARENA.dodgeDuration, 0, 1);
    const skillTiming = input.skill
      ? ARENA_WARRIOR_SKILLS[input.skill]
      : undefined;
    const skillWeight =
      attacking && skillTiming
        ? Math.sin(
            Math.PI *
              clamp(
                input.elapsed /
                  (skillTiming.windup +
                    skillTiming.active +
                    skillTiming.recovery),
                0,
                1,
              ),
          )
        : 0;
    const crouch = dodge
      ? Math.sin(Math.PI * dodgeProgress)
      : guard * 0.23 + (tendonAttack ? skillWeight * 0.38 : 0);
    const stepPhase = this.travel / STRIDE;
    const bob = Math.sin(stepPhase * Math.PI * 4) * this.strideWeight;
    const strike = attacking
      ? strikePose(input)
      : { sweep: -0.37, lift: 0, reach: 0 };
    const turn =
      attacking && !shieldAttack
        ? strike.sweep * (input.combo === 2 ? 0.15 : 0.22)
        : 0;
    const upperYaw =
      lowerYaw + clamp(angleDelta(aim + turn, lowerYaw), -MAX_TWIST, MAX_TWIST);
    const pelvis = offset(
      ground,
      aim,
      crouch * 4 + (dead ? 15 : 0),
      0,
      dead ? 7 : 21 + bob - crouch * 8,
    );
    const chest = offset(
      pelvis,
      aim,
      crouch * 9 + strike.reach * 3 + (dead ? 11 : 0),
      0,
      dead ? 5 : 19 - crouch * 6 + Math.sin(now / 300),
    );
    const head = offset(
      chest,
      aim,
      crouch * 3 + (dead ? 9 : 0),
      0,
      dead ? 1 : 12,
    );

    const legs = [-1, 1].map((side): Limb => {
      const step = stepAt((stepPhase + (side === 1 ? 0.5 : 0)) % 1);
      const base = offset(ground, lowerYaw, 0, side * (5 + crouch * 2), 2);
      const foot = dodge
        ? offset(base, aim, side * 9 * crouch, 0, side === 1 ? 5 * crouch : 0)
        : offset(
            base,
            this.moveYaw,
            step.forward * this.strideWeight,
            0,
            step.lift * this.strideWeight,
          );
      const hip = offset(pelvis, lowerYaw, 0, side * 5, 0);
      const mid = {
        x: (hip.x + foot.x) / 2,
        y: (hip.y + foot.y) / 2,
        height: (hip.height + foot.height) / 2,
      };
      return {
        side,
        root: hip,
        bend: offset(mid, lowerYaw, 4 + crouch * 3, 0, 0),
        end: foot,
      };
    });

    const swordYaw = shieldAttack ? upperYaw - 0.37 : aim + strike.sweep;
    const swordAttacking = attacking && !shieldAttack;
    const gripAngle = swordAttacking ? swordYaw : upperYaw;
    const swordReach = swordAttacking ? 9 + strike.reach * 13 : 9 - guard * 3;
    const arms = [-1, 1].map((side): Limb => {
      const shoulder = offset(chest, upperYaw, 0, side * 10, -2);
      const elbow =
        side === -1
          ? offset(
              shoulder,
              gripAngle,
              swordReach * 0.55,
              side * 2,
              -8 +
                (swordAttacking ? strike.lift * 5 : 0) -
                (tendonAttack ? skillWeight * 8 : 0),
            )
          : offset(shoulder, upperYaw, 2 + guard * 4, 3, -9 + crouch * 5);
      const hand =
        side === -1
          ? offset(
              shoulder,
              gripAngle,
              swordReach,
              side * 2,
              -15 +
                (swordAttacking && !tendonAttack
                  ? strike.lift * (!input.skill && input.combo === 2 ? 23 : 15)
                  : 0) +
                crouch * 8 -
                (tendonAttack ? skillWeight * 12 : 0),
            )
          : offset(
              shoulder,
              aim,
              5 + guard * 11 + (shieldAttack ? strike.reach * 17 : 0),
              2,
              -16 + guard * 11 + crouch * 8,
            );
      return { side, root: shoulder, bend: elbow, end: hand };
    });
    const sword = arms[0]!.end;
    const shield = arms[1]!.end;
    return {
      pelvis,
      chest,
      head,
      legs,
      arms,
      upperYaw,
      lowerYaw,
      aim,
      crouch,
      sword,
      swordTip: offset(
        sword,
        swordYaw,
        28,
        0,
        swordAttacking
          ? tendonAttack
            ? -8
            : -5 + strike.lift * (!input.skill && input.combo === 2 ? 27 : 15)
          : 15 - crouch * 12,
      ),
      shield: offset(shield, aim, 3, 0, 1),
    };
  }
}
