import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const map = JSON.parse(
  await readFile(
    'apps/client/public/maps/brumavale-study/brumavale.tmj',
    'utf8',
  ),
);
const resolve = (gid) =>
  map.tilesets.some((s) => gid >= s.firstgid && gid < s.firstgid + s.tilecount);
let tiles = 0;
for (const layer of map.layers) {
  for (const value of layer.data ?? []) {
    const gid = (value >>> 0) & 0x1fffffff;
    if (gid) {
      assert.ok(resolve(gid), `GID ${gid} em ${layer.name}`);
      tiles++;
    }
  }
  for (const object of layer.objects ?? [])
    if (object.gid) assert.ok(resolve((object.gid >>> 0) & 0x1fffffff));
}
for (const sequence of Object.values(map.study.animations))
  for (const frame of sequence) {
    assert.ok(resolve(frame.gid));
    assert.ok(frame.duration > 0);
  }
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({
      viewport: { width: 1280, height: 900 },
    }),
    errors = [],
    failed = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) failed.push(r.url());
  });
  await page.goto(
    process.argv[2] ?? 'http://127.0.0.1:5174/brumavale-study.html',
  );
  await page
    .locator('#status')
    .filter({ hasText: /Pronto|Brumavale ·/ })
    .waitFor();
  const initial = await page.evaluate(() => {
    const s = document.getElementById('game').studyScene;
    return {
      x: s.hero.x,
      y: s.hero.y,
      tiles: s.map.layers[0].tilemapLayer.culledTiles.length,
      layers: s.map.layers.length,
      objects: s.map.objects.length,
      animations: s.animated.size,
    };
  });
  // Aguarda uma renderização antes de verificar o descarte de tiles fora da câmera.
  await page.waitForTimeout(100);
  assert.ok(
    await page.evaluate(
      () =>
        document.getElementById('game').studyScene.map.layers[0].tilemapLayer
          .culledTiles.length > 0,
    ),
  );
  assert.equal(initial.layers, 28);
  assert.equal(initial.objects, 2);
  assert.equal(initial.animations, 7);
  await page.locator('canvas').click({ position: { x: 640, y: 400 } });
  const before = await page.evaluate(
    () => document.getElementById('game').studyScene.hero.x,
  );
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(650);
  await page.keyboard.up('ArrowRight');
  assert.ok(
    (await page.evaluate(
      () => document.getElementById('game').studyScene.hero.x,
    )) >
      before + 25,
  );
  await page.keyboard.press('r', { delay: 160 });
  await page.waitForTimeout(100);
  assert.deepEqual(
    await page.evaluate(() => {
      const h = document.getElementById('game').studyScene.hero;
      return { x: h.x, y: h.y };
    }),
    map.study.spawn,
  );
  const animationIndex = await page.evaluate(() =>
    [...document.getElementById('game').studyScene.animated.values()].map(
      (t) => t.current,
    ),
  );
  await page.waitForTimeout(500);
  assert.notDeepEqual(
    await page.evaluate(() =>
      [...document.getElementById('game').studyScene.animated.values()].map(
        (t) => t.current,
      ),
    ),
    animationIndex,
  );
  await page.click('#clouds');
  assert.equal(
    await page.locator('#clouds').getAttribute('aria-pressed'),
    'false',
  );
  await page.click('#clouds');
  await page.click('#zoom');
  assert.equal(await page.locator('#zoom').textContent(), 'Zoom 3×');
  await page.click('#zoom');
  await page.screenshot({
    path: 'art/brumavale-study-detail.png',
    fullPage: true,
  });
  await page.click('#overview');
  await page.waitForTimeout(150);
  await page.screenshot({
    path: 'art/brumavale-study-overview.png',
    fullPage: true,
  });
  const zoom = await page.evaluate(
    () => document.getElementById('game').studyScene.cameras.main.zoom,
  );
  assert.ok(zoom < 1);
  await page.locator('canvas').click({ position: { x: 640, y: 400 } });
  assert.equal(
    await page.evaluate(
      () => document.getElementById('game').studyScene.cameras.main.zoom,
    ),
    2,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(failed, []);
  console.log({
    tiles,
    layers: initial.layers,
    objects: initial.objects,
    activeAnimations: initial.animations,
    movement: 'ok',
    overview: 'ok',
    assets: 'ok',
  });
} finally {
  await browser.close();
}
