import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../art/sprites/', import.meta.url);
const output = new URL('rogue/', root);
const definitions = {
  idle: ['rogue/body/Idle', 'Sheet'],
  walk: ['rogue/body/Walk', 'Sheet'],
  run: ['rogue/body/Run', 'Sheet'],
  slash: ['rogue/body/Slice', 'Body'],
  pierce: ['rogue/body/Pierce', 'Body'],
  collect: ['rogue/body/Collect', 'Sheet'],
  hit: ['rogue/body/Hit', 'Sheet'],
  death: ['rogue/body/Death', 'Sheet'],
  carry_idle: ['rogue/body/Carry_Idle', 'Sheet'],
  carry_walk: ['rogue/body/Carry_Walk', 'Sheet'],
  carry_run: ['rogue/body/Carry_Run', 'Sheet'],
  crush: ['rogue/body/Crush', 'Sheet'],
  fishing: ['rogue/body/Fishing', 'Sheet'],
  watering: ['rogue/body/Watering', 'Sheet'],
};
const range = (length) => Array.from({ length }, (_, i) => i);
const prototypeMoves = [
  {
    id: 'idle',
    source: 'idle',
    frames: range(4),
    fps: 5,
    loop: true,
    weapon: true,
  },
  {
    id: 'walk',
    source: 'walk',
    frames: range(6),
    fps: 10,
    loop: true,
    weapon: true,
  },
  { id: 'run', source: 'run', frames: range(6), fps: 14, loop: true },
  {
    id: 'attack',
    source: 'slash',
    frames: [0, 2, 3, 4, 6],
    fps: 18,
    contact: 2,
    weapon: true,
  },
  {
    id: 'quick_slash',
    source: 'slash',
    frames: [1, 2, 3, 4, 5, 6],
    fps: 20,
    contact: 2,
    weapon: true,
  },
  {
    id: 'precise_thrust',
    source: 'pierce',
    frames: range(8),
    fps: 24,
    contact: 3,
    weapon: true,
  },
  {
    id: 'sidestep',
    source: 'run',
    frames: [0, 1, 2, 4, 5, 0],
    fps: 24,
    contact: 1,
  },
  {
    id: 'smoke_bomb',
    source: 'collect',
    frames: range(8),
    fps: 16,
    contact: 3,
  },
  { id: 'hit', source: 'hit', frames: range(4), fps: 14, weapon: true },
  { id: 'death', source: 'death', frames: range(8), fps: 12 },
  {
    id: 'respawn',
    source: 'idle',
    frames: [0, 1, 2, 3, 2, 0],
    fps: 12,
    weapon: true,
  },
];

// As poses usam a mesma base corporal dos habitantes de Brumavale.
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
void prototypeMoves;
const baseNames = {
  idle: 'Idle',
  walk: 'Walk',
  run: 'Run',
  slash: 'Slice',
  pierce: 'Pierce',
  collect: 'Collect',
  hit: 'Hit',
  death: 'Death',
  carry_idle: 'Carry_Idle',
  carry_walk: 'Carry_Walk',
  carry_run: 'Carry_Run',
  crush: 'Crush',
  fishing: 'Fishing',
  watering: 'Watering',
};
const pack =
  process.env.ROGUE_ASSET_ROOT ??
  'C:/Users/paulo/Pictures/Pixel Crawler - Free Pack 2.11/Pixel Crawler - Free Pack';
await mkdir(new URL('rogue/body/', root), { recursive: true });
for (const [id, name] of Object.entries(baseNames))
  for (const direction of ['Down', 'Side', 'Up']) {
    const folder = name.startsWith('Carry') ? name : name + '_Base';
    const sourceDirection =
      id === 'pierce' && direction === 'Up' ? 'Top' : direction;
    const suffix = ['slash', 'pierce'].includes(id) ? 'Body' : 'Sheet';
    await writeFile(
      new URL(
        'rogue/body/' + name + '_' + direction + '-' + suffix + '.png',
        root,
      ),
      await readFile(
        path.join(
          pack,
          'Entities/Characters/Body_A/Animations',
          folder,
          name + '_' + sourceDirection + '-Sheet.png',
        ),
      ),
    );
  }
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
for (const [id, [prefix, suffix]] of Object.entries(definitions)) {
  for (const direction of ['Down', 'Side', 'Up']) {
    const uri = new URL(`${prefix}_${direction}-${suffix}.png`, root);
    sources[`${id}-${direction.toLowerCase()}`] =
      'data:image/png;base64,' + (await readFile(uri)).toString('base64');
  }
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
          palette: [
            '#211e27',
            '#243a32',
            '#42604b',
            '#38313a',
            '#652c46',
            '#af7d53',
            '#d3eaeb',
          ],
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
      .replace('/*ATLAS*/ null', () => JSON.stringify(result.metadata))
      .replace('/*IMAGE*/', () => result.url),
  );
  console.info(
    `${Object.keys(result.metadata.frames).length} quadros em ${Object.keys(result.metadata.animations).length} animações direcionais.`,
  );
} finally {
  await browser.close();
}
