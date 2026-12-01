import type Phaser from 'phaser';
import { ARENA_WARRIOR_SKILLS, type ArenaSkillId } from '@aetheria/shared';

type Graphics = Phaser.GameObjects.Graphics;
type Point = { x: number; y: number };
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

function point(
  x: number,
  y: number,
  angle: number,
  forward: number,
  side = 0,
): Point {
  return {
    x: Math.round(x + Math.cos(angle) * forward - Math.sin(angle) * side),
    y: Math.round(y + Math.sin(angle) * forward + Math.cos(angle) * side),
  };
}

function line(g: Graphics, a: Point, b: Point) {
  g.lineBetween(a.x, a.y, b.x, b.y);
}

/** VFX acompanha a janela autoritativa; a antecipação não desenha um golpe já concluído. */
export function drawWarriorSkill(
  g: Graphics,
  skill: ArenaSkillId,
  x: number,
  y: number,
  aim: number,
  elapsed: number,
  moveAim = aim,
) {
  const timing = ARENA_WARRIOR_SKILLS[skill];
  if (elapsed < 0 || elapsed >= timing.windup + timing.active + timing.recovery)
    return;
  const preparing = elapsed < timing.windup;
  const progress = clamp01((elapsed - timing.windup) / timing.active);
  const fade =
    1 -
    clamp01(
      (elapsed - timing.windup - timing.active) /
        Math.min(130, timing.recovery),
    );
  if (fade <= 0) return;

  if (skill === 'shield_rebuff') {
    const reach = preparing ? 22 : 29 + Math.sin((progress * Math.PI) / 2) * 16;
    const cy = y - 24;
    const rim = [-1, 1].map((side) => point(x, cy, aim, reach - 5, side * 19));
    const top = point(x, cy, aim, reach + 2, -12);
    const tip = point(x, cy, aim, reach + 10, 0);
    const bottom = point(x, cy, aim, reach + 2, 12);
    const outline = [rim[0]!, top, tip, bottom, rim[1]!];
    g.fillStyle(0x3684bb, (preparing ? 0.13 : 0.34) * fade).fillPoints(
      outline,
      true,
    );
    g.lineStyle(2, 0xb4ecff, (preparing ? 0.42 : 0.95) * fade).strokePoints(
      outline,
      false,
    );
    // Barras frontais e fragmentos quadrados distinguem o empurrão de um corte.
    if (!preparing) {
      g.lineStyle(3, 0x76cfff, fade);
      for (const side of [-1, 0, 1]) {
        line(
          g,
          point(x, cy, aim, reach + 13, side * 15),
          point(x, cy, aim, reach + 20 + progress * 10, side * 19),
        );
        const p = point(x, cy, aim, reach + 25 + progress * 11, side * 23);
        g.fillStyle(0xd9f6ff, fade).fillRect(p.x, p.y, 3, 3);
      }
    }
    return;
  }

  const tendon = skill === 'tendon_cut';
  const color = tendon ? 0xf2a149 : 0x6bb9a4;
  const core = tendon ? 0xffe39a : 0xd9ffed;
  const height = tendon ? 5 : 23;
  if (preparing) {
    const p = point(x, y - height, aim - timing.arc * 0.38, 22);
    g.fillStyle(color, 0.6).fillRect(p.x, p.y, 3, 3);
    return;
  }

  const end = clamp01(progress * 1.35 + 0.12);
  const start = Math.max(0, end - 0.64);
  const radius = timing.range * (tendon ? 0.78 : 0.7);
  const outer: Point[] = [];
  const inner: Point[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const yaw = aim + (start + (end - start) * t - 0.5) * timing.arc;
    const thickness = Math.sin(t * Math.PI) * (tendon ? 10 : 8);
    outer.push(point(x, y - height, yaw, radius + 2));
    inner.push(point(x, y - height, yaw, radius - thickness));
  }
  g.fillStyle(color, fade * 0.86).fillPoints(
    outer.concat(inner.reverse()),
    true,
  );
  g.lineStyle(2, core, fade).strokePoints(outer, false);
  if (!tendon) {
    // O rastro fica atrás dos pés, curto o suficiente para não sugerir teleporte.
    g.lineStyle(2, color, fade * 0.62);
    for (const side of [-11, 0, 11])
      line(
        g,
        point(x, y - 5, moveAim, -17, side),
        point(x, y - 5, moveAim, -39 - progress * 8, side),
      );
  } else {
    for (let i = 0; i < 3; i++) {
      const p = point(
        x,
        y - 3,
        aim + (i - 1) * 0.35,
        radius * (0.7 + progress * 0.3),
      );
      g.fillStyle(core, fade).fillRect(p.x, p.y - (i % 2) * 4, 3, 2);
    }
  }
}

/** Marcas interrompidas junto aos pés comunicam lentidão sem ocultar o aviso de ataque. */
export function drawTendonSlow(
  g: Graphics,
  x: number,
  y: number,
  remainingMs: number,
) {
  if (remainingMs <= 0) return;
  const fade = clamp01(remainingMs / 220);
  const kick = Math.floor(remainingMs / 110) % 3;
  g.lineStyle(2, 0xf5bb61, fade * 0.85);
  for (const side of [-1, 1]) {
    const px = Math.round(x + side * (25 + kick * 2));
    const py = Math.round(y + 3 - kick);
    g.beginPath()
      .moveTo(px - side * 5, py - 5)
      .lineTo(px, py)
      .lineTo(px - side * 6, py + 4)
      .strokePath();
    g.fillStyle(0xffdf96, fade * 0.8).fillRect(px + side * 4, py - 3, 2, 2);
  }
  g.lineStyle(2, 0xd99945, fade * 0.6);
  line(
    g,
    { x: Math.round(x - 12), y: Math.round(y + 9) },
    { x: Math.round(x - 3), y: Math.round(y + 9) },
  );
  line(
    g,
    { x: Math.round(x + 4), y: Math.round(y + 9) },
    { x: Math.round(x + 13), y: Math.round(y + 9) },
  );
}
