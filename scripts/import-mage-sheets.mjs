import { readFile, writeFile } from 'node:fs/promises';

const [malePath, femalePath] = process.argv.slice(2);
if (!malePath || !femalePath) {
  throw new Error('Uso: node scripts/import-mage-sheets.mjs <mage_male.png> <mage_female.png>');
}

const output = new URL('../apps/client/public/sprites/mage/', import.meta.url);
const size = 64;
const width = 8 * size;
const height = 16 * size;
const directions = ['down', 'right', 'up', 'left'];
const groups = [
  { name: 'idle', count: 4, fps: 6, loop: true },
  { name: 'run', count: 8, fps: 14, loop: true },
  { name: 'attack_01', count: 6, fps: 12, loop: false },
  { name: 'cast', count: 8, fps: 10, loop: false },
];
const sources = await Promise.all([readFile(malePath), readFile(femalePath)]);
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
for (const [index, image] of sources.entries()) {
  if (
    image.length < 33 ||
    !image.subarray(0, 8).equals(signature) ||
    image.toString('ascii', 12, 16) !== 'IHDR' ||
    image.readUInt32BE(16) !== width ||
    image.readUInt32BE(20) !== height ||
    image[25] !== 6
  ) {
    throw new Error(`Esperado PNG RGBA de ${width}×${height}: ${[malePath, femalePath][index]}`);
  }
}

const frames = {};
const animations = {};
for (const [group, { name, count, fps, loop }] of groups.entries()) {
  for (const [row, direction] of directions.entries()) {
    const keys = Array.from({ length: count }, (_, column) => {
      const key = `mage-${name}-${direction}-${column}`;
      frames[key] = {
        frame: { x: column * size, y: (group * 4 + row) * size, w: size, h: size },
        rotated: false,
        trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w: size, h: size },
        sourceSize: { w: size, h: size },
        pivot: { x: 0.5, y: 57 / size },
      };
      return key;
    });

    const sequence = {
      name,
      direction,
      frameCount: count,
      durationMs: Math.round((count * 1000) / fps),
      loop,
      frameRate: fps,
      repeat: loop ? -1 : 0,
      frames: keys,
    };
    if (name === 'cast') {
      // Repete o trecho central uma vez antes dos dois quadros de saída.
      sequence.channelLoop = { start: 2, end: 5 };
      sequence.durationMs = ((count + 4) * 1000) / fps;
    }
    animations[`${name}-${direction}`] = sequence;
    if (name === 'run') {
      const walkFps = 9;
      animations[`walk-${direction}`] = {
        ...sequence,
        name: 'walk',
        frameRate: walkFps,
        durationMs: Math.round((count * 1000) / walkFps),
      };
    }
  }
}

await Promise.all([
  writeFile(new URL('mage_male.png', output), sources[0]),
  writeFile(new URL('mage_female.png', output), sources[1]),
  writeFile(
    new URL('apprentice-sheets-atlas.json', output),
    JSON.stringify({ frames, animations, meta: { size: { w: width, h: height }, scale: '1' } }) + '\n',
  ),
]);
console.log(`${Object.keys(frames).length} quadros por versão do Mago importados.`);
