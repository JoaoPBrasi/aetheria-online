import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../art/sprites/', import.meta.url);
const output = new URL('rogue/', root);
const range = (length) => Array.from({ length }, (_, i) => i);
// Contratos de ação preservados; os pixels vêm exclusivamente do NPC Rogue.
const move = (id, source, frames, fps = 12, loop = false, contact) => ({
  id,
  source,
  frames,
  fps,
  loop,
  contact,
  weapon: true,
});
const moves = [
  move('idle', 'idle', range(4), 6, true),
  move('walk', 'walk', range(6), 10, true),
  move('run', 'run', range(6), 12, true),
  move('dodge', 'death', [0, 1, 2, 3, 2, 1, 0], 18),
  move('attack_01', 'slash', [0, 1, 3, 4, 6, 7], 18, false, 2),
  move('attack_02', 'slash', [7, 6, 4, 3, 1, 0], 18, false, 2),
  move('attack_03', 'pierce', range(8), 20, false, 3),
  move(
    'attack_combo',
    'slash',
    [0, 1, 3, 4, 6, 7, 6, 4, 3, 1, 0, 1, 3, 4, 6, 7],
    24,
    false,
    3,
  ),
  move('backstab', 'pierce', [0, 1, 2, 3, 3, 4, 6, 7], 16, false, 3),
  move('hit', 'hit', range(4), 12),
  move('death', 'death', range(8), 8),
  move('respawn', 'death', [7, 6, 5, 4, 3, 2, 1, 0], 16),
  move('stealth_enter', 'hit', [0, 1, 2, 3, 2, 1], 12),
  move('stealth_idle', 'idle', range(4), 5, true),
  move('stealth_walk', 'walk', range(6), 8, true),
  move('stealth_exit', 'hit', [1, 2, 3, 2, 1, 0], 12),
  move('shadow_strike', 'pierce', range(8), 14, false, 3),
  move('shadow_step', 'run', [0, 1, 2, 3, 4, 5, 0, 1], 19),
  move('poisoned_blades', 'collect', range(8), 14, false, 4),
  move('smoke_bomb', 'collect', range(8), 14, false, 3),
  move('equip', 'collect', [0, 1, 2, 3, 2, 0]),
  move('draw', 'collect', [3, 2, 1, 0, 1, 0]),
  move('sheath', 'collect', [0, 1, 2, 3, 4, 5]),
  move('heal', 'collect', [0, 1, 2, 3, 4, 5]),
  move('potion', 'collect', [0, 1, 2, 3, 2, 0]),
  move('interact', 'collect', [0, 1, 2, 3, 4, 5]),
  move('gather', 'collect', range(8)),
  move('open_chest', 'collect', [0, 1, 2, 3, 4, 6, 7, 0]),
  move('victory', 'slash', [0, 1, 2, 1, 2, 1, 0, 7], 10),
  move('stunned', 'hit', [1, 2, 1, 2], 6, true),
];

const pack =
  process.env.ROGUE_ASSET_ROOT ??
  'C:/Users/paulo/Pictures/Pixel Crawler - Free Pack 2.11/Pixel Crawler - Free Pack';
for (const [id, count, loop] of [
  ['carry_idle', 4, true],
  ['carry_walk', 6, true],
  ['carry_run', 6, true],
  ['collect', 8, false],
  ['crush', 8, false],
  ['fishing', 8, true],
  ['watering', 8, false],
  ['slice', 8, false],
  ['pierce', 8, false],
])
  moves.push(
    move(
      id,
      id === 'slice' ? 'slash' : id,
      range(count),
      10,
      loop,
      ['crush', 'slice', 'pierce'].includes(id) ? 3 : undefined,
    ),
  );
for (const m of moves) m.weapon = false;

const sources = {};
await mkdir(new URL('original/', output), { recursive: true });
const publicOriginal = new URL(
  '../apps/client/public/sprites/rogue/original/',
  import.meta.url,
);
await mkdir(publicOriginal, { recursive: true });
for (const name of ['Idle', 'Run', 'Death']) {
  const data = await readFile(
    path.join(pack, "Entities/Npc's/Rogue", name, name + '-Sheet.png'),
  );
  await writeFile(
    new URL(name + '-Sheet.png', new URL('original/', output)),
    data,
  );
  await writeFile(new URL(name + '-Sheet.png', publicOriginal), data);
  sources['native-' + name.toLowerCase()] =
    'data:image/png;base64,' + data.toString('base64');
}
const executablePath =
  process.env.CHROMIUM_PATH ??
  (process.platform === 'win32'
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    : undefined);
const browser = await chromium.launch({ headless: true, executablePath });
try {
  const page = await browser.newPage();
  await page.addScriptTag({
    path: fileURLToPath(new URL('./character-art/rogue.js', import.meta.url)),
  });
  const result = await page.evaluate(
    ({ sources, moves }) => window.buildRogueAtlas(sources, moves),
    { sources, moves },
  );
  const publicDir = new URL(
    '../apps/client/public/sprites/rogue/',
    import.meta.url,
  );
  await mkdir(publicDir, { recursive: true });
  for (const folder of [output, publicDir]) {
    await writeFile(
      new URL('rogue-atlas-v2.png', folder),
      Buffer.from(result.url.split(',')[1], 'base64'),
    );
    await writeFile(
      new URL('rogue-atlas-v2.json', folder),
      JSON.stringify(result.metadata),
    );
    await writeFile(
      new URL('manifest.json', folder),
      JSON.stringify(
        {
          frameSize: [64, 64],
          footPivot: [32, 48],
          directions: ['down', 'right', 'up', 'left'],
          artSource: 'original-npc-rogue',
          nativeLayouts: result.metadata.meta.nativeLayouts,
          animations: result.metadata.animations,
        },
        null,
        2,
      ),
    );
  }
  await writeFile(
    new URL('rogue-atlas-v2.png', output),
    Buffer.from(result.url.split(',')[1], 'base64'),
  );
  await writeFile(
    new URL('rogue-atlas-v2.json', output),
    JSON.stringify(result.metadata),
  );
  const preview = await readFile(
    new URL('./character-art/rogue-preview.html', import.meta.url),
    'utf8',
  );
  await writeFile(
    new URL('ladino-previa-v2.html', output),
    preview
      .replace(
        '<body>',
        '<body><p style="text-align:center;color:#dfc890">Arte original do NPC Rogue. As ações sem folha própria reutilizam quadros nativos. Frente e costas usam a vista lateral disponível.</p>',
      )
      .replace('/*ATLAS*/ null', () => JSON.stringify(result.metadata))
      .replace('/*IMAGE*/', () => result.url),
  );
  console.info(
    `${Object.keys(result.metadata.frames).length} quadros em ${Object.keys(result.metadata.animations).length} animações direcionais.`,
  );
} finally {
  await browser.close();
}
