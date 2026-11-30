import type Phaser from 'phaser';
import { ARENA, type ArenaPlayerPhase } from '@aetheria/shared';

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/** O quadro de contato só entra quando começa a janela ativa. */
export function strikeFrame(
  phase: ArenaPlayerPhase,
  elapsed: number,
  combo: number,
) {
  const timing = ARENA.combo[combo]!;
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
) {
  const { windup, active, arc, range } = ARENA.combo[combo]!;
  const motion = (elapsed - windup) / active;
  if (motion < 0 || motion >= 1.44) return;
  const end = clamp01(motion * 1.2 + 0.12);
  const start = Math.max(0, end - 0.66);
  const opacity = 1 - clamp01((motion - 0.73) / 0.71);
  const direction = combo === 1 ? -1 : 1;
  const radius = range * 0.77;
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
  g.fillStyle(combo === 2 ? 0xd58345 : 0x6fabad, opacity * 0.64).fillPoints(
    points(combo === 2 ? 17 : 11, 4),
    true,
  );
  g.fillStyle(combo === 2 ? 0xffe2aa : 0xe1ffed, opacity * 0.96).fillPoints(
    points(3.5, 1.2),
    true,
  );
}

/** Setor de perigo no chão. O contorno inteiro marca o alcance desde o início. */
export function drawDanger(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  aim: number,
  progress: number,
  active: boolean,
) {
  const from = aim - ARENA.enemyArc / 2;
  const to = aim + ARENA.enemyArc / 2;
  const radius = ARENA.enemyRange;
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
