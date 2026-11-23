import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1380, height: 1000 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(process.argv[2] ?? 'http://127.0.0.1:5174/character-lab.html');
  await page.locator('#status').filter({ hasText: 'Prévia pronta' }).waitFor();
  const image = () => page.locator('#stage').evaluate(canvas => canvas.toDataURL());
  const original = await image();
  await page.waitForTimeout(350);
  assert.equal(await image(), original, 'Movimento reduzido deve iniciar pausado');
  await page.locator('#eyes').fill('#ee33aa');
  assert.notEqual(await image(), original, 'Cor dos olhos deve alterar o personagem');
  await page.locator('#armor').check();
  const armor = await image();
  await page.locator('#armor').uncheck();
  assert.notEqual(await image(), armor, 'Peitoral deve alterar a roupa');
  await page.locator('#helmet').check();
  const helmet = await image();
  await page.locator('#hair').selectOption('none');
  assert.equal(await image(), helmet, 'Capacete deve ocultar o cabelo');
  await page.locator('#reset').click();
  assert.equal(await image(), original, 'Restaurar deve recuperar a aparência');
  const hairImages = new Set();
  for (const hair of ['short','spiky','mohawk','bob','long','ponytail','braid','bun','curly','swept']) {
    await page.locator('#hair').selectOption(hair);
    hairImages.add(await image());
  }
  assert.equal(hairImages.size,10,'Os dez cabelos devem ter aparências distintas');
  for(const outfit of ['tunic','leather','robe']) {
    await page.locator('#outfit').selectOption(outfit);
    for(const weapon of ['bow','greatsword','dagger','staff','book']) {
      await page.locator('#weapon').selectOption(weapon);
      for(const direction of ['Down','Side','Up','Left']) {
        await page.locator('#direction').selectOption(direction);
        for(const action of ['Idle','Walk','Strike']) {
          await page.locator('#action').selectOption(action);
          for(let frame=0;frame<(action==='Idle'?4:6);frame++)await page.locator('#step').click();
        }
      }
    }
  }
  await page.locator('#reset').click();
  await page.locator('#action').selectOption('Idle');
  await page.locator('#direction').selectOption('Down');
  for (const state of ['Idle', 'Walk', 'Strike']) {
    await page.locator('#action').selectOption(state);
    for (const direction of ['Down', 'Side', 'Left', 'Up']) {
      await page.locator('#direction').selectOption(direction);
      const first = await image();
      await page.locator('#step').click();
      assert.notEqual(await image(), first, `${state}/${direction} precisa animar`);
      for (let frame = 1; frame < (state === 'Idle' ? 4 : 6); frame++) await page.locator('#step').click();
    }
  }
  const download = page.waitForEvent('download');
  await page.locator('#export').click();
  assert.equal((await download).suggestedFilename(), 'aetheria-personagem-previa.png');
  await page.locator('#action').selectOption('Idle');
  await page.locator('#direction').selectOption('Down');
  await page.screenshot({ path: 'art/character-lab-preview.png', fullPage: true });
  await page.locator('#outfit').selectOption('robe');
  await page.locator('#hair').selectOption('long');
  await page.locator('#weapon').selectOption('staff');
  await page.screenshot({path:'art/character-lab-mage.png',fullPage:true});
  await page.locator('#armor').check();
  await page.locator('#helmet').check();
  await page.locator('#action').selectOption('Strike');
  await page.locator('#step').click();
  await page.screenshot({ path: 'art/character-lab-armor.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Sem rolagem horizontal em tela pequena');
  await page.screenshot({ path: 'art/character-lab-mobile.png', fullPage: true });
  assert.deepEqual(errors, []);
  console.log('Prévia validada: 12 combinações de animação/direção, cores, equipamentos, restauração, exportação, movimento reduzido e janela pequena.');
} finally {
  await browser.close();
}
