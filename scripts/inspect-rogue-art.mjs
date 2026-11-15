import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const atlas = JSON.parse(await readFile(new URL('art/sprites/rogue/rogue-atlas-v2.json', root), 'utf8'));
const source = 'data:image/png;base64,' + (await readFile(new URL('art/sprites/rogue/rogue-atlas-v2.png', root))).toString('base64');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage();
  const result = await page.evaluate(async ({ atlas, source }) => {
    const image = new Image(); image.src = source; await image.decode();
    const raw = document.createElement('canvas'); raw.width = image.width; raw.height = image.height;
    const ctx = raw.getContext('2d', { willReadFrequently: true }); ctx.drawImage(image, 0, 0);
    let empty = 0, clipped = 0, partialAlpha = 0; const clippedKeys = [];
    for (const [key, { frame: f }] of Object.entries(atlas.frames)) {
      const pixels = ctx.getImageData(f.x, f.y, f.w, f.h).data; let filled = 0;
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
        const alpha = pixels[(y * f.w + x) * 4 + 3];
        if (alpha) { filled++; if (!x || !y || x === 63 || y === 63) { clipped++; if (!clippedKeys.includes(key)) clippedKeys.push(key); } if (alpha !== 255) partialAlpha++; }
      }
      if (!filled) empty++;
    }
    const rows = ['idle-down', 'idle-up', 'walk-left', 'run-right', 'attack_01-down', 'attack_02-right', 'attack_03-up', 'shadow_strike-left', 'poisoned_blades-down', 'smoke_bomb-right', 'death-down', 'death-right'];
    const canvas = document.createElement('canvas'); canvas.width = 8 * 128 + 170; canvas.height = rows.length * 128;
    const out = canvas.getContext('2d'); out.imageSmoothingEnabled = false; out.fillStyle = '#343a32'; out.fillRect(0, 0, canvas.width, canvas.height);
    rows.forEach((row, i) => {
      out.fillStyle = '#eee0ba'; out.font = '13px monospace'; out.fillText(row, 8, i * 128 + 64);
      atlas.animations[row].frames.forEach((name, j) => { const f = atlas.frames[name].frame; out.drawImage(image, f.x, f.y, 64, 64, 170 + j * 128, i * 128, 128, 128); });
    });
    return { png: canvas.toDataURL(), report: { frames: Object.keys(atlas.frames).length, sequences: Object.keys(atlas.animations).length, empty, clipped, clippedKeys, partialAlpha } };
  }, { atlas, source });
  await mkdir(new URL('work/', root), { recursive: true });
  await writeFile(new URL('work/rogue-contact-sheet.png', root), Buffer.from(result.png.split(',')[1], 'base64'));
  await writeFile(new URL('work/rogue-art-validation.json', root), JSON.stringify(result.report, null, 2));
  console.info(JSON.stringify(result.report));
  if (result.report.empty || result.report.clipped) process.exitCode = 1;
} finally { await browser.close(); }
