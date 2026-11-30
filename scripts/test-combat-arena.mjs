import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

// Teste real de transporte e controles; exige pnpm dev em execução.
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
await mkdir('work', { recursive: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('http://127.0.0.1:5175/combat-arena.html');
  const canvas = page.locator('canvas');
  await page.waitForFunction(
    () => document.querySelector('canvas')?.dataset.arena,
    { timeout: 20000 },
  );
  const state = () => canvas.evaluate((node) => JSON.parse(node.dataset.arena));
  assert.equal(await page.locator('#animation').inputValue(), 'sprite');
  const aim = async (x, y) => {
    const rect = await canvas.boundingBox();
    await page.mouse.move(
      rect.x + (x / 960) * rect.width,
      rect.y + (y / 640) * rect.height,
    );
  };
  const reset = async () => {
    await page.locator('#restart').click();
    await canvas.focus();
    await page.waitForTimeout(450);
  };
  for (const latency of ['0', '100', '180']) {
    await page.selectOption('#latency', latency);
    await reset();
    await page.waitForTimeout(1200);
    await aim(900, 320);
    await canvas.focus();
    const before = await state();
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(300);
    await page.keyboard.up('KeyA');
    await page.waitForTimeout(300);
    const moved = await state();
    assert(moved.x < before.x - 40, `Movimento local falhou em ${latency}ms`);
    assert(
      moved.serverX < before.serverX - 40,
      `Servidor não confirmou movimento em ${latency}ms`,
    );
    assert(
      Math.abs(moved.y - before.y) < 5,
      'Movimento horizontal alterou eixo Y',
    );
    assert(
      Math.abs(moved.x - moved.serverX) < 20,
      'Reconciliação distante após parar',
    );
    await page.keyboard.press('Space');
    await page.waitForTimeout(110);
    const dodging = await state();
    assert(
      dodging.phase === 'dodge' || dodging.serverPhase === 'dodge',
      `Esquiva falhou em ${latency}ms`,
    );
    await page.waitForTimeout(350);
    await reset();
    await aim(900, 320);
    const combos = new Set();
    for (let i = 0; i < 16; i++) {
      await page.mouse.click(
        (await canvas.boundingBox()).x +
          (800 / 960) * (await canvas.boundingBox()).width,
        (await canvas.boundingBox()).y +
          (320 / 640) * (await canvas.boundingBox()).height,
      );
      await page.waitForTimeout(110);
      const current = await state();
      if (['windup', 'active', 'recovery'].includes(current.serverPhase))
        combos.add(current.combo);
    }
    assert.deepEqual(
      [...combos].sort(),
      [0, 1, 2],
      `Combo incompleto em ${latency}ms`,
    );
    await reset();
    await aim(900, 320);
    await page.mouse.down({ button: 'right' });
    await page.waitForTimeout(350);
    assert.equal((await state()).serverPhase, 'guard');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.mouse.up({ button: 'right' });
    await page.waitForTimeout(400);
    assert.notEqual(
      (await state()).serverPhase,
      'guard',
      'Perda de foco deixou defesa presa',
    );
    console.log(
      `${latency}ms: movimento previsto/confirmado, parada, esquiva, combo3, defesa e perda de foco OK`,
    );
  }
  await page.selectOption('#latency', '0');
  await page.selectOption('#gender', 'female');
  await reset();
  await aim(900, 320);
  await page.mouse.down({ button: 'right' });
  await page.waitForTimeout(450);
  await page.screenshot({ path: 'work/combat-arena.png', fullPage: true });
  await page.mouse.up({ button: 'right' });
  for (const [mode, filename] of [
    ['rig', 'combat-arena-rig.png'],
    ['joints', 'combat-arena-joints.png'],
    ['sprite', 'combat-arena-sprite.png'],
  ]) {
    const before = (await state()).ack;
    await page.selectOption('#animation', mode);
    await page.waitForFunction((ack) => {
      const canvas = document.querySelector('canvas');
      return canvas?.dataset.arena && JSON.parse(canvas.dataset.arena).ack > ack;
    }, before);
    await page.screenshot({ path: 'work/' + filename, fullPage: true });
  }
  assert.deepEqual(errors, [], 'Erros JavaScript no navegador');
  console.log(
    'Arena: nenhuma exceção JavaScript. Captura em work/combat-arena.png',
  );
} finally {
  await browser.close();
}
