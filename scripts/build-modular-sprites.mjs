import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const input = new URL('../art/sprites/character/', import.meta.url);
const output = new URL(
  '../apps/client/public/sprites/modular/',
  import.meta.url,
);
const states = {
  idle: ['Idle', 'Sheet', 4, 6, true],
  walk: ['Walk', 'Sheet', 6, 10, true],
  attack: ['Slice', 'Body', 8, 12, false],
};
const directions = { down: 'Down', right: 'Side', up: 'Up', left: 'Side' };
const sources = {};
const wood =
  'data:image/png;base64,' +
  (
    await readFile(new URL('../art/sprites/wood-weapons.png', import.meta.url))
  ).toString('base64');
for (const [state, [action, suffix]] of Object.entries(states)) {
  sources[state] = {};
  for (const direction of new Set(Object.values(directions))) {
    const file = new URL(`${action}_${direction}-${suffix}.png`, input);
    sources[state][direction] =
      'data:image/png;base64,' + (await readFile(file)).toString('base64');
  }
}
const executablePath =
  process.env.CHROMIUM_PATH ??
  (process.platform === 'win32'
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    : undefined);
const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage();
  await page.addScriptTag({
    path: fileURLToPath(new URL('character-art/modular.js', import.meta.url)),
  });
  const { pngs, manifest } = await page.evaluate(
    (options) => window.buildModularSprites(options),
    { sources, states, directions, wood },
  );
  assert.equal(manifest.frames.total, 72);
  await mkdir(output, { recursive: true });
  for (const [name, url] of Object.entries(pngs)) {
    await writeFile(
      new URL(`${name}.png`, output),
      Buffer.from(url.split(',')[1], 'base64'),
    );
  }
  await writeFile(
    new URL('manifest.json', output),
    JSON.stringify(manifest, null, 2) + '\n',
  );
  console.log(
    `Exportadas ${Object.keys(pngs).length} imagens. ${manifest.frames.total} quadros por camada.`,
  );
} finally {
  await browser.close();
}
