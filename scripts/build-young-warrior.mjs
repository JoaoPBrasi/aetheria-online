import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const output = new URL('apps/client/public/sprites/warrior/', root);
const clips = [
  ['idle', 'idle', 6, true], ['run', 'run', 14, true],
  ['slice', 'attack', 12, false], ['crush', 'heavy-strike', 10, false],
  ['shield_bash', 'shield-bash', 12, false], ['bulwark', 'bulwark', 10, false],
  ['taunt', 'taunt', 10, false],
];
const sources = await Promise.all(clips.map(async ([, file]) =>
  'data:image/png;base64,' + (await readFile(new URL(`art/sprites/warrior/young-v1/warrior-${file}-16x9.png`, root))).toString('base64'),
));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
try {
  const page = await browser.newPage();
  const result = await page.evaluate(async ({ sources, clips }) => {
    const make = (w, h) => {
      const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingEnabled = false;
      return ctx;
    };
    const atlases = [make(512, 1792), make(512, 1792)];
    const frames = {}, animations = {};
    const directions = ['down', 'right', 'up', 'left'];
    for (const [group, [name, , fps, loop]] of clips.entries()) {
      const image = new Image(); image.src = sources[group]; await image.decode();
      const src = make(image.width, image.height); src.drawImage(image, 0, 0);
      const pixels = src.getImageData(0, 0, image.width, image.height);
      // A exportação raster inclui resíduos quase transparentes ao redor da figura.
      for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = pixels.data[i] >= 192 ? 255 : 0;
      src.putImageData(pixels, 0, 0);
      const runs = [];
      let start = -1, last = -1;
      for (let y = 0; y < image.height; y++) {
        let count = 0;
        for (let x = 0; x < image.width / 8; x++) if (pixels.data[(y * image.width + x) * 4 + 3]) count++;
        if (count > 3) { if (start < 0) start = y; last = y; }
        else if (start >= 0 && y - last > 4) { runs.push([start, last]); start = -1; }
      }
      if (start >= 0) runs.push([start, last]);
      if (runs.length !== 8) throw new Error(`Esperadas oito direções em ${name}, encontradas ${runs.length}`);
      const boundaries = [0, ...runs.slice(1).map((run, index) => Math.round((runs[index][1] + run[0]) / 2)), image.height];
      for (let column = 0; column < 8; column++) {
        const left = Math.round(column * image.width / 8);
        const right = Math.round((column + 1) * image.width / 8);
        for (let row = 0; row < 8; row++) {
          // Seleciona a figura conectada para excluir fragmentos de quadros vizinhos.
          const crop = src.getImageData(left, boundaries[row], right - left, boundaries[row + 1] - boundaries[row]);
          const visited = new Uint8Array(crop.width * crop.height);
          let main = [];
          for (let seed = 0; seed < visited.length; seed++) {
            if (visited[seed] || !crop.data[seed * 4 + 3]) continue;
            const component = [seed]; visited[seed] = 1;
            for (let cursor = 0; cursor < component.length; cursor++) {
              const current = component[cursor], cx = current % crop.width, cy = Math.floor(current / crop.width);
              for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const nx = cx + dx, ny = cy + dy, next = ny * crop.width + nx;
                if (nx < 0 || nx >= crop.width || ny < 0 || ny >= crop.height || visited[next] || !crop.data[next * 4 + 3]) continue;
                visited[next] = 1; component.push(next);
              }
            }
            if (component.length > main.length) main = component;
          }
          const keep = new Set(main);
          for (let index = 0; index < visited.length; index++) if (!keep.has(index)) crop.data[index * 4 + 3] = 0;
          const clean = make(image.width, image.height);
          clean.putImageData(crop, left, boundaries[row]);
          let x0 = right, x1 = left, y0 = boundaries[row + 1], y1 = boundaries[row];
          for (let y = boundaries[row]; y < boundaries[row + 1]; y++)
            for (let x = left; x < right; x++) if (crop.data[((y - boundaries[row]) * crop.width + x - left) * 4 + 3]) {
              x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
            }
          if (x1 < x0 || y1 < y0) throw new Error(`Quadro vazio ${name}/${row}/${column}`);
          const width = x1 - x0 + 1, height = y1 - y0 + 1;
          const scale = Math.min(40 / (runs[row][1] - runs[row][0] + 1), 58 / width, 46 / height);
          const w = Math.round(width * scale), h = Math.round(height * scale);
          const gender = Math.floor(row / 4), direction = directions[row % 4];
          const x = column * 64, y = (group * 4 + row % 4) * 64;
          atlases[gender].drawImage(clean.canvas, x0, y0, width, height, x + Math.round(32 - w / 2), y + 48 - h, w, h);
          const key = `warrior-${name}-${direction}-${column}`;
          frames[key] = { frame: { x, y, w: 64, h: 64 }, rotated: false, trimmed: false,
            spriteSourceSize: { x: 0, y: 0, w: 64, h: 64 }, sourceSize: { w: 64, h: 64 }, pivot: { x: 0.5, y: 0.75 } };
        }
      }
      for (const direction of directions) {
        const keys = Array.from({length: 8}, (_, i) => `warrior-${name}-${direction}-${i}`);
        animations[`${name}-${direction}`] = { name, direction, frames: keys, frameCount: 8,
          durationMs: Math.round(8000 / fps), frameRate: fps, loop, repeat: loop ? -1 : 0,
          ...(name === 'bulwark' ? { channelLoop: { start: 2, end: 5 } } : {}) };
        if (name === 'run') animations[`walk-${direction}`] = { ...animations[`${name}-${direction}`], name: 'walk', frameRate: 9, durationMs: 889 };
      }
    }
    return { pngs: atlases.map(ctx => ctx.canvas.toDataURL()), atlas: { frames, animations, meta: { size: { w: 512, h: 1792 }, scale: '1' } } };
  }, { sources, clips });
  await mkdir(output, { recursive: true });
  for (const [index, gender] of ['male', 'female'].entries())
    await writeFile(new URL(`young-${gender}.png`, output), Buffer.from(result.pngs[index].split(',')[1], 'base64'));
  await writeFile(new URL('young-atlas.json', output), JSON.stringify(result.atlas) + '\n');
  console.log(`${Object.keys(result.atlas.frames).length} quadros por variante exportados.`);
} finally { await browser.close(); }
