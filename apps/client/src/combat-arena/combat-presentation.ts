import type Phaser from 'phaser';
import {
  ARENA,
  ARENA_WARRIOR_SKILLS,
  type ArenaSkillId,
  type ArenaPlayerPhase,
  type ArenaEnemyAttack,
} from '@aetheria/shared';

export const ENEMY_ATTACK_LABEL: Record<ArenaEnemyAttack, string> = {
  sweep: 'Varrida',
  slam: 'Impacto circular',
  pounce: 'Bote',
};

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/** O quadro de contato só entra quando começa a janela ativa. */
export function strikeFrame(
  phase: ArenaPlayerPhase,
  elapsed: number,
  combo: number,
  skill?: ArenaSkillId | null,
) {
  const timing = skill ? ARENA_WARRIOR_SKILLS[skill] : ARENA.combo[combo]!;
  if (phase === 'windup')
    return Math.min(2, Math.floor((3 * elapsed) / timing.windup));
  if (phase === 'active')
    return elapsed - timing.windup < timing.active * 0.64 ? 3 : 4;
  const progress = clamp01(
    (elapsed - timing.windup - timing.active) / timing.recovery,
  );
  return Math.min(7, 5 + Math.floor(progress * 3));
}

/** Faixa afilada em duas cores. O segundo golpe percorre o arco no sentido oposto. */
export function drawBladeTrail(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  angle: number,
  elapsed: number,
  combo: number,
  riposte: boolean,
) {
  const { windup, active, arc, range } = ARENA.combo[combo]!;
  const motion = (elapsed - windup) / active;
  if (motion < 0 || motion >= 1.44) return;
  const end = clamp01(motion * 1.2 + 0.12);
  const start = Math.max(0, end - 0.66);
  const opacity = 1 - clamp01((motion - 0.73) / 0.71);
  const direction = combo === 1 ? -1 : 1;
  const radius = range * 0.7;
  const height = combo === 2 ? 24 : 19;
  const points = (inner: number, outer: number) => {
    const back: { x: number; y: number }[] = [];
    const front: { x: number; y: number }[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const yaw = angle + direction * (start + (end - start) * t - 0.5) * arc;
      const thickness = Math.sin(t * Math.PI) ** 0.72;
      const point = (r: number) => ({
        x: Math.round(x + Math.cos(yaw) * r),
        y: Math.round(y - height + Math.sin(yaw) * r * 0.8),
      });
      back.push(point(radius - inner * thickness));
      front.push(point(radius + outer * thickness));
    }
    return back.concat(front.reverse());
  };
  const edge = riposte ? 0x57cdda : combo === 2 ? 0xf0a353 : 0x6fabad;
  const core = riposte ? 0xc9fbff : combo === 2 ? 0xffe2aa : 0xe1ffed;
  g.fillStyle(edge, opacity * 0.74).fillPoints(
    points(combo === 2 ? 17 : 11, 4),
    true,
  );
  g.fillStyle(core, opacity * 0.96).fillPoints(points(3.5, 1.2), true);
}

/** Setor de perigo no chão. O contorno inteiro marca o alcance desde o início. */
export function drawDanger(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  aim: number,
  progress: number,
  active: boolean,
  attack: { range: number; arc: number; unblockable: boolean },
  kind: ArenaEnemyAttack,
) {
  const radius = attack.range;
  if (attack.unblockable) {
    drawSlam(g, x, y, radius, progress, active);
    return;
  }
  const from = aim - attack.arc / 2;
  const to = aim + attack.arc / 2;
  if (kind === 'pounce') {
    const point = (r: number, yaw: number) => ({
      x: x + Math.cos(yaw) * r,
      y: y + Math.sin(yaw) * r,
    });
    const count = 3;
    g.fillStyle(0xe96ba0, active ? 0.31 : 0.14)
      .beginPath()
      .moveTo(x, y);
    g.arc(x, y, radius, from, to, false).closePath().fillPath();
    g.lineStyle(2, 0xffadc3, 0.82).beginPath().moveTo(x, y);
    g.arc(x, y, radius, from, to, false).closePath().strokePath();
    for (let i = 0; i < count; i++) {
      const r = active ? radius * (0.44 + i * 0.2) : radius * (0.28 + i * 0.22);
      const t = active
        ? 1 - progress
        : Math.min(1, 0.28 + progress * (count - i));
      const left = point(r - 11, aim - 0.24),
        right = point(r - 11, aim + 0.24);
      const tip = point(r + 7, aim);
      g.lineStyle(active ? 4 : 2, active ? 0xffe4e9 : 0xff95b7, t);
      g.beginPath()
        .moveTo(left.x, left.y)
        .lineTo(tip.x, tip.y)
        .lineTo(right.x, right.y)
        .strokePath();
    }
    return;
  }
  g.fillStyle(0xef7759, active ? 0.18 : 0.09)
    .beginPath()
    .moveTo(x, y);
  g.arc(x, y, radius, from, to, false).closePath().fillPath();
  if (!active) {
    g.fillStyle(0xe17358, 0.18).beginPath().moveTo(x, y);
    g.arc(x, y, radius * clamp01(progress), from, to, false)
      .closePath()
      .fillPath();
  }
  g.lineStyle(1, 0xfa9e75, 0.57).beginPath().moveTo(x, y);
  g.arc(x, y, radius, from, to, false).closePath().strokePath();
  g.lineStyle(active ? 4 : 2, 0xffbc92, active ? 0.9 : 0.65);
  for (let i = 0; i < 10; i++) {
    const start = from + ((to - from) * i) / 10;
    g.beginPath()
      .arc(x, y, radius, start, start + ((to - from) * 0.63) / 10, false)
      .strokePath();
  }
}

function drawSlam(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  radius: number,
  progress: number,
  active: boolean,
) {
  const t = clamp01(progress);
  g.fillStyle(0xd75d42, active ? 0.17 : 0.13).fillCircle(x, y, radius);
  g.lineStyle(2, 0xffbc69, 0.83).strokeCircle(x, y, radius);
  if (active) {
    const wave = radius * (0.22 + t * 0.78);
    g.lineStyle(7, 0xb74c33, 0.72 * (1 - t)).strokeCircle(x, y, wave);
    g.lineStyle(2, 0xffecb4, 1 - t).strokeCircle(x, y, wave);
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6;
      const length = wave * (0.78 + (i % 3) * 0.08);
      g.fillStyle(i % 2 === 0 ? 0xffd994 : 0xc98363, 1 - t).fillRect(
        Math.round(x + Math.cos(angle) * length),
        Math.round(y + Math.sin(angle) * length - 22 * t * (1 - t)),
        4,
        3,
      );
    }
    return;
  }
  g.fillStyle(0xff9a58, 0.17).fillCircle(x, y, t * radius);
  g.lineStyle(1, 0xffd598, 0.7).strokeCircle(x, y, radius - 5);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    g.lineStyle(3, 0xffbb70, 0.85).lineBetween(
      x + Math.cos(a) * (radius - 13),
      y + Math.sin(a) * (radius - 13),
      x + Math.cos(a) * (radius - 4),
      y + Math.sin(a) * (radius - 4),
    );
  }
}
