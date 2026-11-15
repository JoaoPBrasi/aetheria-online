import type Phaser from 'phaser';
import { ROGUE_CONFIG, type RogueAbilityEvent } from '@aetheria/shared';
export function showRogueEffects(scene: Phaser.Scene, event: RogueAbilityEvent) {
  if (event.phase !== 'start') return;
  const { origin, destination } = event;
  if (event.animation === 'shadow_step') {
    const ghost = scene.add.image(origin.x, origin.y, 'rogue-art', `rogue-idle-${event.direction}-0`).setScale(2).setOrigin(0.5, 0.75).setTint(0x625168).setAlpha(0.55).setDepth(origin.y);
    scene.tweens.add({ targets: ghost, alpha: 0, duration: 500, onComplete: () => ghost.destroy() });
  }
  const smoke = event.skillId === 'smoke_bomb', poison = event.skillId === 'poisoned_blades';
  const duration = smoke ? ROGUE_CONFIG.smokeDurationMs : event.durationMs;
  const art = scene.add.graphics().setDepth(origin.y + 1);
  const pixel = (value: number) => Math.round(value / 2) * 2;
  scene.tweens.addCounter({ from: 0, to: 1, duration, onUpdate: (tween) => {
    const t = tween.getValue() ?? 0; art.clear();
    if (smoke) {
      const radius = ROGUE_CONFIG.smokeRadius * Math.min(1, t * 7), alpha = Math.min(0.55, (1 - t) * 1.5);
      for (let i = 0; i < 28; i++) {
        const angle = i * 2.39996 + t * 0.4, d = Math.sqrt((i + 1) / 28) * radius;
        const x = pixel(origin.x + Math.cos(angle) * d), y = pixel(origin.y + Math.sin(angle) * d - 10);
        art.fillStyle(i % 3 ? 0x555365 : 0x8a8493, alpha).fillRect(x - 10, y - 6, 20, 12).fillRect(x - 6, y - 10, 12, 20);
      }
      for (let i = 0; i < 32; i++) art.fillStyle(0xb0a7ba, alpha).fillRect(pixel(origin.x + Math.cos(i * Math.PI / 16) * ROGUE_CONFIG.smokeRadius), pixel(origin.y + Math.sin(i * Math.PI / 16) * ROGUE_CONFIG.smokeRadius), 2, 2);
      if (t < 0.13) art.fillStyle(0x40323e).fillRect(origin.x - 3, origin.y - 24 + t * 180, 6, 6);
    } else for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      art.fillStyle(poison ? 0x91c95c : i % 2 ? 0x73617c : 0xc3b9c8, 1 - t).fillRect(pixel(origin.x + (destination.x - origin.x) * t + Math.cos(angle) * t * 22), pixel(origin.y + (destination.y - origin.y) * t - 20 + Math.sin(angle) * t * 12), 2, 2);
    }
  }, onComplete: () => art.destroy() });
}
