import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({
      viewport: { width: 1100, height: 1000 },
    }),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(process.argv[2] ?? 'http://127.0.0.1:5174/rogue-lab.html');
  await page.locator('#status').filter({ hasText: 'Pronto' }).waitFor();
  await page.waitForFunction(async () => {
    const module = await import('/src/rogue-lab.ts');
    return module.game?.scene.getScenes(true).length > 0;
  });
  const result = await page.evaluate(async () => {
    const { game } = await import('/src/rogue-lab.ts');
    const scene = game.scene.getScenes(true)[0];
    scene.scene.pause();
    const actor = scene.actor;
    const sequences = scene.cache.json.get('rogue-atlas-data').animations;
    let time = 1000,
      checked = 0;
    const images = new Set();
    for (const [name, seq] of Object.entries(sequences)) {
      const direction = name.split('-').at(-1),
        action = name.slice(0, -direction.length - 1);
      for (const weapon of [undefined, 'wood_daggers', 'bone_daggers']) {
        actor.action = undefined;
        actor.health = 100;
        actor.previousHealth = 100;
        actor.setWeapon(weapon);
        actor.gesture(action, time, seq.durationMs, direction);
        if (action === 'death') actor.health = 0;
        for (let i = 0; i < seq.frames.length; i++) {
          actor.update(
            time + (i * seq.durationMs) / seq.frames.length,
            0,
            direction,
          );
          if (!scene.textures.get('rogue-art').has(actor.sprite.frame.name))
            throw Error('Quadro ausente ' + name);
          if (actor.weapon.visible && actor.weapon.frame.name === '__MISSING')
            throw Error('Arma ausente');
          checked++;
        }
        images.add(actor.sprite.frame.name);
        time += seq.durationMs + 10;
      }
    }
    actor.action = undefined;
    actor.health = 100;
    actor.previousHealth = 100;
    actor.setWeapon('bone_daggers');
    actor.gesture('slice', time, 1000, 'right');
    actor.update(time + 375, 0, 'right');
    scene.game.renderer.snapshot(() => {
      document.getElementById('status').textContent = 'QA concluído';
    });
    return {
      checked,
      sequences: Object.keys(sequences).length,
      registered: scene.anims.getAnimsFromTexture('rogue-art').length,
      unique: images.size,
    };
  });
  assert.equal(result.sequences, 156);
  assert.equal(result.registered, 156);
  assert.ok(result.checked > 3000);
  assert.deepEqual(errors, []);
  await page.screenshot({
    path: 'art/rogue-expansion-phaser.png',
    fullPage: true,
  });
  console.log(result);
} finally {
  await browser.close();
}
