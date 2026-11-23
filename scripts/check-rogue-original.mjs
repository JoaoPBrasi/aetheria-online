import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const pack =
  process.env.ROGUE_ASSET_ROOT ??
  'C:/Users/paulo/Pictures/Pixel Crawler - Free Pack 2.11/Pixel Crawler - Free Pack';
const originals = {};
for (const name of ['Idle', 'Run', 'Death']) {
  const file = await readFile(`art/sprites/rogue/original/${name}-Sheet.png`);
  const native = await readFile(
    `${pack}/Entities/Npc's/Rogue/${name}/${name}-Sheet.png`,
  );
  assert.equal(
    createHash('sha256').update(file).digest('hex'),
    createHash('sha256').update(native).digest('hex'),
    `${name}: cópia deve ser idêntica ao pacote`,
  );
  originals[name.toLowerCase()] =
    'data:image/png;base64,' + file.toString('base64');
}
const metadata = JSON.parse(
  await readFile(
    'apps/client/public/sprites/rogue/rogue-atlas-v2.json',
    'utf8',
  ),
);
const atlas =
  'data:image/png;base64,' +
  (
    await readFile('apps/client/public/sprites/rogue/rogue-atlas-v2.png')
  ).toString('base64');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  const result = await page.evaluate(
    async ({ originals, metadata, atlas }) => {
      const load = async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
      };
      const images = {};
      for (const [name, url] of Object.entries(originals))
        images[name] = await load(url);
      const image = await load(atlas),
        canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      const expected = document.createElement('canvas');
      expected.width = expected.height = 64;
      const e = expected.getContext('2d', { willReadFrequently: true });
      e.imageSmoothingEnabled = false;
      let checked = 0;
      for (const sequence of Object.values(metadata.animations))
        for (let n = 0; n < sequence.frames.length; n++) {
          const source = sequence.provenance[n],
            rect = source.sourceRect,
            offset = source.offset;
          e.clearRect(0, 0, 64, 64);
          e.save();
          if (source.mirror) {
            e.translate(64, 0);
            e.scale(-1, 1);
          }
          e.drawImage(
            images[source.source],
            rect.x,
            rect.y,
            rect.w,
            rect.h,
            offset.x,
            offset.y,
            rect.w,
            rect.h,
          );
          e.restore();
          const frame = metadata.frames[sequence.frames[n]].frame;
          const actual = ctx.getImageData(frame.x, frame.y, 64, 64).data,
            wanted = e.getImageData(0, 0, 64, 64).data;
          for (let i = 0; i < actual.length; i++)
            if (actual[i] !== wanted[i])
              throw Error(
                'Pixel diferente do original em ' + sequence.frames[n],
              );
          checked++;
        }
      const comparison = document.createElement('canvas');
      comparison.width = 720;
      comparison.height = 256;
      const c = comparison.getContext('2d');
      c.imageSmoothingEnabled = false;
      c.fillStyle = '#25352a';
      c.fillRect(0, 0, 720, 256);
      c.fillStyle = '#f0dfb5';
      c.font = '16px system-ui';
      for (const [i, name] of ['idle', 'run', 'death'].entries()) {
        c.fillText(
          name.toUpperCase() + ' · original / atlas',
          i * 240 + 10,
          28,
        );
        const sequence = metadata.animations[name + '-right'],
          s = sequence.provenance[0],
          f = metadata.frames[sequence.frames[0]].frame;
        c.drawImage(
          images[name],
          s.sourceRect.x,
          0,
          s.sourceRect.w,
          s.sourceRect.h,
          i * 240 + 5 + s.offset.x * 2,
          65 + s.offset.y * 2,
          s.sourceRect.w * 2,
          s.sourceRect.h * 2,
        );
        c.drawImage(image, f.x, f.y, 64, 64, i * 240 + 116, 65, 128, 128);
      }
      return { checked, comparison: comparison.toDataURL('image/png') };
    },
    { originals, metadata, atlas },
  );
  assert.equal(result.checked, 1076);
  await writeFile(
    'art/rogue-original-comparison.png',
    Buffer.from(result.comparison.split(',')[1], 'base64'),
  );
  console.log(
    `${result.checked} quadros comparados pixel a pixel com as folhas originais. Cópias SHA-256 idênticas ao pacote.`,
  );
} finally {
  await browser.close();
}
