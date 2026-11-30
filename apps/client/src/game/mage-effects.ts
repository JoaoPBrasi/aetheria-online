import type Phaser from 'phaser';

export function registerMageEffects(scene: Phaser.Scene) {
  for (const [texture, fps, repeat] of [
    ['arcane-orb', 18, -1],
    ['fireball-explosion', 22, 0],
    ['hex-shield', 24, 0],
    ['heal-pillar', 19, 0],
  ] as const) {
    if (!scene.textures.exists(texture) || scene.anims.exists(`mage-vfx:${texture}`)) continue;
    const names = scene.textures.get(texture).getFrameNames().sort((a, b) => Number(a) - Number(b));
    if (names.length > 0) scene.anims.create({
      key: `mage-vfx:${texture}`,
      frames: names.map((frame) => ({ key: texture, frame })),
      frameRate: fps,
      repeat,
    });
  }
}

function effect(scene: Phaser.Scene, texture: string, x: number, y: number) {
  const key = `mage-vfx:${texture}`;
  if (!scene.anims.exists(key)) return;
  return scene.add.sprite(x, y, texture, '0').setDepth(5002).play(key);
}

export function showMageWard(scene: Phaser.Scene, texture: 'hex-shield' | 'heal-pillar', x: number, y: number) {
  const vfx = effect(scene, texture, x, y);
  if (!vfx) return;
  vfx.setOrigin(0.5, texture === 'heal-pillar' ? 0.84 : 0.67).setScale(1.25);
  vfx.once('animationcomplete', () => vfx.destroy());
}

export function showMageProjectile(
  scene: Phaser.Scene,
  skill: 'magic_dart' | 'fireball',
  origin: { x: number; y: number },
  target: { x: number; y: number },
) {
  const fire = skill === 'fireball';
  const bolt = fire
    ? scene.add.circle(origin.x, origin.y - 34, 7, 0xff8944).setStrokeStyle(3, 0xffca70).setDepth(5002)
    : effect(scene, 'arcane-orb', origin.x, origin.y - 34)?.setScale(0.75);
  if (!bolt) return;
  scene.tweens.add({
    targets: bolt, x: target.x, y: target.y - 18,
    duration: Math.max(160, Math.hypot(target.x - origin.x, target.y - origin.y) * 1.6),
    onComplete: () => {
      bolt.destroy();
      const burst = fire
        ? effect(scene, 'fireball-explosion', target.x, target.y - 22)
        : scene.anims.exists('vfx-arcane-impact-hit')
          ? scene.add.sprite(target.x, target.y - 18, 'vfx-arcane-impact', 0).setDepth(5002).play('vfx-arcane-impact-hit')
          : undefined;
      burst?.once('animationcomplete', () => burst.destroy());
    },
  });
}
