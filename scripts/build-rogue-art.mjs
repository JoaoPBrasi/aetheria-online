import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../art/sprites/', import.meta.url);
const output = new URL('rogue/', root);
const definitions = {
  idle: ['character/Idle', 'Sheet'],
  walk: ['character/Walk', 'Sheet'],
  run: ['rogue/source/Run', 'Sheet'],
  slash: ['character/Slice', 'Body'],
  pierce: ['character/Pierce', 'Body'],
  collect: ['character/Collect', 'Sheet'],
  hit: ['character/Hit', 'Sheet'],
  death: ['rogue/source/Death', 'Sheet'],
};
const range = (length) => Array.from({ length }, (_, i) => i);
const moves = [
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
  await writeFile(
    new URL('ladino-atlas.png', output),
    Buffer.from(result.url.split(',')[1], 'base64'),
  );
  await writeFile(
    new URL('ladino-atlas.json', output),
    JSON.stringify(result.metadata),
  );
  const preview = await readFile(
    new URL('./character-art/rogue-preview.html', import.meta.url),
    'utf8',
  );
  await writeFile(
    new URL('ladino-previa.html', output),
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
