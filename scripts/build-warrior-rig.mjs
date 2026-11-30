import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const source = new URL('art/sprites/warrior/warrior-rig-parts-v1.png', root);
const target = new URL('apps/client/public/sprites/warrior/', root);
const sheet = (await readFile(source)).toString('base64');
// Dimensões máximas de cada peça em pixels do atlas de jogo.
const parts = [
  ['male-front', 24, 24],
  ['male-side', 24, 24],
  ['male-back', 24, 24],
  ['pauldron', 12, 10],
  ['female-front', 27, 25],
  ['female-side', 29, 25],
  ['female-back', 27, 25],
  ['boot', 12, 10],
  ['torso-front', 23, 25],
  ['torso-side', 19, 25],
  ['torso-back', 23, 25],
  ['shield', 23, 24],
  ['upper-arm', 9, 16],
  ['forearm', 9, 17],
  ['leg', 10, 19],
  ['sword', 16, 39],
];
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH ??
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
});
try {
  const page = await browser.newPage();
  const { png, frames } = await page.evaluate(
    async ({ sheet, parts }) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + sheet;
      await image.decode();
      const src = document.createElement('canvas');
      src.width = image.width;
      src.height = image.height;
      const original = src.getContext('2d', { willReadFrequently: true });
      original.drawImage(image, 0, 0);
      const pixels = original.getImageData(0, 0, src.width, src.height);
      for (let i = 3; i < pixels.data.length; i += 4) {
        pixels.data[i] = pixels.data[i] >= 192 ? 255 : 0;
      }
      original.putImageData(pixels, 0, 0);

      const atlas = document.createElement('canvas');
      const cell = 48;
      atlas.width = atlas.height = cell * 4;
      const context = atlas.getContext('2d');
      context.imageSmoothingEnabled = false;
      // Limites nos espaços transparentes entre as peças da folha original.
      const columns = [0, 0.257, 0.499, 0.725, 1];
      const rows = [0, 0.25, 0.484, 0.723, 1];
      const frames = {};
      for (const [i, [name, maxW, maxH]] of parts.entries()) {
        const column = i % 4,
          row = Math.floor(i / 4);
        const left = Math.round(columns[column] * src.width);
        const right = Math.round(columns[column + 1] * src.width);
        const top = Math.round(rows[row] * src.height);
        const bottom = Math.round(rows[row + 1] * src.height);
        let minX = right,
          minY = bottom,
          maxX = -1,
          maxY = -1,
          count = 0;
        for (let y = top; y < bottom; y++) {
          for (let x = left; x < right; x++) {
            if (!pixels.data[(y * src.width + x) * 4 + 3]) continue;
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
            count++;
          }
        }
        if (
          count < 100 ||
          minX <= left ||
          minY <= top ||
          maxX >= right - 1 ||
          maxY >= bottom - 1
        ) {
          throw new Error('Peça vazia ou encostando na divisão: ' + name);
        }
        const width = maxX - minX + 1,
          height = maxY - minY + 1;
        const scale = Math.min(maxW / width, maxH / height);
        const w = Math.round(width * scale),
          h = Math.round(height * scale);
        const x = column * cell + 3,
          y = row * cell + 3;
        context.drawImage(src, minX, minY, width, height, x, y, w, h);
        frames[name] = { frame: { x, y, w, h } };
      }
      return { png: atlas.toDataURL().split(',')[1], frames };
    },
    { sheet, parts },
  );
  await writeFile(
    new URL('rig-parts-v1.png', target),
    Buffer.from(png, 'base64'),
  );
  await writeFile(
    new URL('rig-parts-v1.json', target),
    JSON.stringify(
      {
        frames,
        meta: { size: { w: 192, h: 192 }, scale: '1' },
      },
      null,
      2,
    ) + '\n',
  );
  console.log(Object.keys(frames).length + ' peças exportadas.');
} finally {
  await browser.close();
}
