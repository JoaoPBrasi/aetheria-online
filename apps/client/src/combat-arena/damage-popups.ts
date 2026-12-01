import type Phaser from 'phaser';
import type { ArenaEvent } from '@aetheria/shared';
import { damageText, type DamageInk } from './damage-font';

type DamagePopup = Omit<ArenaEvent, 'id'> & { critical?: boolean };

function caption(event: DamagePopup): {
  number: string;
  ink: DamageInk;
  label?: string;
} {
  switch (event.kind) {
    case 'parry':
      return { number: 'APARO', ink: 'defense' };
    case 'dodge':
      return { number: 'ESQUIVA', ink: 'defense' };
    case 'block':
      return {
        number: String(event.amount),
        ink: 'defense',
        label: 'BLOQUEIO',
      };
    case 'enemy-hit':
      return { number: '−' + event.amount, ink: 'received' };
    default:
      if (event.critical)
        return {
          number: String(event.amount),
          ink: 'critical',
          label: 'CRÍTICO',
        };
      if (event.riposte)
        return {
          number: String(event.amount),
          ink: 'counter',
          label: 'CONTRA-ATAQUE',
        };
      if (event.finisher)
        return {
          number: String(event.amount),
          ink: 'finisher',
          label: 'FINALIZADOR',
        };
      return {
        number: String(event.amount),
        ink: 'neutral',
      };
  }
}

/** Números em espaço de mundo, com espaço entre confirmações próximas. */
export class DamagePopups {
  private readonly active: {
    box: Phaser.GameObjects.Container;
    tween: Phaser.Tweens.Tween;
    x: number;
    y: number;
  }[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  show(event: DamagePopup, preview = false) {
    if (this.active.length >= 8) this.remove(this.active[0]!);
    const appearance = caption(event);
    const monster = event.kind === 'hit' || event.kind === 'kill';
    const numeric = event.amount > 0;
    const pixelScale = event.critical
      ? 5
      : numeric
        ? event.riposte || event.finisher
          ? 4
          : 3
        : 2;
    const near = this.active.filter(
      (item) => Math.hypot(item.x - event.x, item.y - event.y) < 110,
    ).length;
    const lane = near === 0 ? 0 : near % 2 === 0 ? -22 : 22;
    const number = damageText(
      this.scene,
      appearance.number,
      appearance.ink,
      pixelScale,
    );
    number.setPosition(
      -Math.floor(number.width / 2),
      -Math.floor(number.height / 2),
    );
    const labelText = appearance.label ?? (preview ? 'COMUM' : undefined);
    const label = labelText
      ? damageText(this.scene, labelText, appearance.ink, 2)
      : undefined;
    label?.setPosition(
      -Math.floor(label.width / 2),
      number.y - label.height - 2,
    );
    const view = this.scene.cameras.main.worldView;
    const margin =
      Math.ceil(Math.max(number.width, label?.width ?? 0) / 2) + 10;
    const fromX = Math.round(
      view.width <= margin * 2 ? view.centerX : Math.max(view.left + margin, Math.min(view.right - margin, event.x + lane)),
    );
    const fromY = Math.round(
      Math.max(view.top + 62, event.y - (monster ? 68 : 91) - Math.min(near, 2) * 16),
    );
    const box = this.scene.add
      .container(fromX, fromY, [number])
      .setDepth(5200 + near);
    if (label) box.add(label);
    const entry = {
      box,
      x: event.x,
      y: event.y,
      tween: this.scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration: preview ? 2300 : 790,
        onUpdate: (tween) => {
          const t = tween.getValue() ?? 0;
          box.setPosition(
            Math.round(fromX + t * Math.sign(lane) * 9),
            Math.round(fromY - 30 * (1 - (1 - t) ** 3)),
          );
          box.setAlpha(t < 0.59 ? 1 : (1 - t) / 0.41);
        },
        onComplete: () => {
          const i = this.active.indexOf(entry);
          if (i >= 0) this.active.splice(i, 1);
          box.destroy();
        },
      }),
    };
    this.active.push(entry);
  }

  clear() {
    for (const entry of [...this.active]) this.remove(entry);
  }

  private remove(entry: DamagePopups['active'][number]) {
    entry.tween.remove();
    entry.box.destroy();
    const index = this.active.indexOf(entry);
    if (index >= 0) this.active.splice(index, 1);
  }
}
