import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { renderWarriorAnimationPack } from './character-art/warrior-animation-pack.js';

const [source, destination = 'work/warrior-animation-pack'] =
  process.argv.slice(2);
if (!source)
  throw new Error('Informe o ZIP das quatro direções como primeiro argumento.');
const zip = resolve(source);
const output = resolve(destination);
const directions = ['south', 'east', 'north', 'west'];
const entries = Object.fromEntries(
  directions.map((direction) => {
    const member = (name) =>
      execFileSync('tar', ['-xOf', zip, name]).toString('base64');
    return [
      direction,
      {
        idle: member(`Idle/rotations/${direction}.png`),
        run: Array.from({ length: 8 }, (_, i) =>
          member(
            `Idle/animations/Running/${direction}/frame_${String(i).padStart(3, '0')}.png`,
          ),
        ),
      },
    ];
  }),
);

const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ??
    (process.platform === 'win32'
      ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
      : undefined),
});
try {
  const page = await browser.newPage();
  const { sheets, manifest } = await page.evaluate(
    renderWarriorAnimationPack,
    entries,
  );
  const html = await readFile(
    new URL('./character-art/warrior-animation-pack.html', import.meta.url),
    'utf8',
  );
  const guide = await readFile(
    new URL('./character-art/warrior-animation-pack.md', import.meta.url),
    'utf8',
  );
  const embedded = Object.fromEntries(
    Object.entries(sheets).filter(([key]) => key !== 'contato'),
  );
  await mkdir(output, { recursive: true });
  await Promise.all([
    ...Object.entries(sheets).map(([name, url]) =>
      writeFile(
        resolve(output, `${name}.png`),
        Buffer.from(url.split(',')[1], 'base64'),
      ),
    ),
    writeFile(
      resolve(output, 'animacoes.json'),
      JSON.stringify(manifest, null, 2) + '\n',
    ),
    writeFile(resolve(output, 'leia-me.md'), guide),
    writeFile(
      resolve(output, 'laboratorio.html'),
      html.replace('/* DADOS DO PACOTE */ null', () =>
        JSON.stringify({ manifest, images: embedded }),
      ),
    ),
  ]);
  console.log(
    `${manifest.frames.length} quadros por camada exportados para ${output}.`,
  );
} finally {
  await browser.close();
}
