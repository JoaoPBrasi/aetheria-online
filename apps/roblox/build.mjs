import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { zstdCompressSync, zstdDecompressSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';

const publicDir = new URL('../client/public/', import.meta.url);
const shared = new URL('src/shared/', import.meta.url);
const json = async (path) =>
  JSON.parse(await readFile(new URL(`maps/${path}`, publicDir), 'utf8'));
const png = async (name) =>
  'data:image/png;base64,' +
  (await readFile(new URL(`sprites/${name}.png`, publicDir))).toString(
    'base64',
  );

const [tiled, artwork, propAtlas, playerAtlas, ground, props, player, fire] =
  await Promise.all([
    json('brumavale.tmj'),
    json('brumavale-art.json'),
    json('brumavale-props.json'),
    json('player-atlas.json'),
    png('brumavale-ground'),
    png('brumavale-props'),
    png('player-atlas'),
    png('bonfire-idle'),
  ]);
const origin = { x: 576, y: 576 };
const size = 960;
const tile = tiled.tilewidth;
const obstacles = tiled.layers.find((layer) => layer.name === 'Obstacles');
const spawn = tiled.layers.find((layer) => layer.name === 'SpawnPoints')
  .objects[0];
const blocked = Array.from({ length: size / tile }, (_, row) =>
  Array.from({ length: size / tile }, (_, col) =>
    obstacles.data[
      (origin.y / tile + row) * tiled.width + origin.x / tile + col
    ]
      ? '1'
      : '0',
  ).join(''),
);
const objects = artwork.props.flatMap((object) => {
  const { x, y, w, h } = propAtlas.frames[object.frame].frame;
  if (
    object.x >= origin.x + size ||
    object.x + w <= origin.x ||
    object.y >= origin.y + size ||
    object.y + h <= origin.y
  )
    return [];
  return [
    {
      id: object.id,
      frame: object.frame,
      x: object.x - origin.x,
      y: object.y - origin.y,
      depth: object.depth - origin.y,
      crop: { x, y, w, h },
    },
  ];
});
const treeFrame = propAtlas.frames['tree:oak'].frame;
const tree = { x: 544, y: 548 };
const map = {
  width: size,
  height: size,
  tile,
  blocked,
  tree,
  spawn: { x: spawn.x - origin.x, y: spawn.y - origin.y },
  revision: artwork.revision,
};

const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_PATH || process.platform === 'win32'
    ? {
        executablePath:
          process.env.CHROMIUM_PATH ||
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      }
    : {}),
});
let art;
try {
  const page = await browser.newPage();
  art = await page.evaluate(
    async ({ images, origin, size, objects, treeFrame, frames, map }) => {
      const decode = async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
      };
      const [ground, props, player, fire] = await Promise.all(
        images.map(decode),
      );
      const canvas = (w, h) => {
        const image = document.createElement('canvas');
        image.width = w;
        image.height = h;
        return image;
      };
      const terrain = canvas(size, size);
      terrain
        .getContext('2d')
        .drawImage(ground, origin.x, origin.y, size, size, 0, 0, size, size);
      const textures = { Ground: terrain };

      // Props share a page. Each keeps its own depth for player occlusion.
      const atlas = canvas(1024, 1024),
        context = atlas.getContext('2d');
      textures.Props = atlas;
      const rects = new Map();
      let nextX = 0,
        nextY = 0,
        rowHeight = 0;
      function pack(key, source, crop) {
        if (rects.has(key)) return rects.get(key);
        if (nextX + crop.w > atlas.width) {
          nextX = 0;
          nextY += rowHeight;
          rowHeight = 0;
        }
        if (nextY + crop.h > atlas.height)
          throw new Error('O atlas de cenário precisa de outra página.');
        const rect = {
          texture: 'Props',
          u: nextX,
          v: nextY,
          w: crop.w,
          h: crop.h,
        };
        context.drawImage(
          source,
          crop.x,
          crop.y,
          crop.w,
          crop.h,
          rect.u,
          rect.v,
          rect.w,
          rect.h,
        );
        nextX += crop.w + 2;
        rowHeight = Math.max(rowHeight, crop.h + 2);
        rects.set(key, rect);
        return rect;
      }
      const scenery = objects.map(({ crop, frame, ...object }) => ({
        ...object,
        ...pack(frame, props, crop),
      }));
      const resource = pack('tree:oak', props, treeFrame);
      const bonfire = Array.from({ length: 4 }, (_, i) =>
        pack(`fire${i}`, fire, { x: i * 32, y: 0, w: 32, h: 32 }),
      );
      const avatar = {};
      const layers = [
        'backHair',
        'base',
        'skin',
        'clothes',
        'short',
        'long',
        'bun',
      ];
      let index = 0;
      for (const [state, count] of [
        ['idle', 4],
        ['walk', 6],
        ['chop', 8],
      ]) {
        for (const direction of ['down', 'up', 'left', 'right']) {
          for (let frame = 0; frame < count; frame++) {
            const key = `${state}-${direction}-${frame}`;
            const sourceDirection = ['left', 'right'].includes(direction)
              ? 'side'
              : direction;
            avatar[key] = {};
            for (const layer of layers) {
              const source =
                frames[`${state}-${sourceDirection}-${frame}:${layer}`]?.frame;
              if (!source || source.w !== 64 || source.h !== 64)
                throw new Error(`Quadro ausente: ${key}:${layer}`);
              const texture = `Player${Math.floor(index / 256) + 1}`;
              const target = (textures[texture] ??= canvas(1024, 1024));
              const ctx = target.getContext('2d');
              const u = (index % 16) * 64,
                v = (Math.floor(index / 16) % 16) * 64;
              ctx.save();
              if (direction === 'left') {
                ctx.translate(u + 64, v);
                ctx.scale(-1, 1);
              }
              ctx.drawImage(
                player,
                source.x,
                source.y,
                64,
                64,
                direction === 'left' ? 0 : u,
                direction === 'left' ? 0 : v,
                64,
                64,
              );
              ctx.restore();
              avatar[key][layer] = { texture, u, v, w: 64, h: 64 };
              index++;
            }
          }
        }
      }
      function bytes(image) {
        const pixels = image
          .getContext('2d')
          .getImageData(0, 0, image.width, image.height).data;
        let value = '';
        for (let offset = 0; offset < pixels.length; offset += 0x8000)
          value += String.fromCharCode(
            ...pixels.subarray(offset, offset + 0x8000),
          );
        return { width: image.width, height: image.height, data: btoa(value) };
      }
      const preview = canvas(size, size);
      const previewContext = preview.getContext('2d');
      previewContext.imageSmoothingEnabled = false;
      previewContext.drawImage(terrain, 0, 0);
      const paint = (rect, x, y) =>
        previewContext.drawImage(
          textures[rect.texture],
          rect.u,
          rect.v,
          rect.w,
          rect.h,
          x,
          y,
          rect.w,
          rect.h,
        );
      const actors = [
        ...scenery.map((object) => ({
          depth: object.depth,
          draw: () => paint(object, object.x, object.y),
        })),
        {
          depth: map.tree.y,
          draw: () =>
            paint(
              resource,
              map.tree.x - resource.w / 2,
              map.tree.y - resource.h,
            ),
        },
        {
          depth: map.spawn.y + 8,
          draw: () => paint(bonfire[0], map.spawn.x - 65, map.spawn.y - 24),
        },
        {
          depth: map.spawn.y,
          draw: () => {
            const pose = avatar['idle-down-0'];
            for (const [layer, tint] of [
              ['base', null],
              ['skin', '#e1b68c'],
              ['clothes', '#c4d597'],
              ['short', '#59422f'],
            ]) {
              const rect = pose[layer];
              const part = canvas(64, 64),
                ctx = part.getContext('2d');
              ctx.drawImage(
                textures[rect.texture],
                rect.u,
                rect.v,
                64,
                64,
                0,
                0,
                64,
                64,
              );
              if (tint) {
                const pixels = ctx.getImageData(0, 0, 64, 64);
                const rgb = [1, 3, 5].map((offset) =>
                  parseInt(tint.slice(offset, offset + 2), 16),
                );
                for (let i = 0; i < pixels.data.length; i += 4)
                  for (let channel = 0; channel < 3; channel++)
                    pixels.data[i + channel] *= rgb[channel] / 255;
                ctx.putImageData(pixels, 0, 0);
              }
              previewContext.drawImage(
                part,
                map.spawn.x - 64,
                map.spawn.y - 96,
                128,
                128,
              );
            }
          },
        },
      ];
      for (const actor of actors.sort((a, b) => a.depth - b.depth))
        actor.draw();
      return {
        scenery,
        resource,
        bonfire,
        avatar,
        preview: preview.toDataURL(),
        textures: Object.fromEntries(
          Object.entries(textures).map(([key, value]) => [key, bytes(value)]),
        ),
      };
    },
    {
      images: [ground, props, player, fire],
      origin,
      size,
      objects,
      treeFrame,
      frames: playerAtlas.frames,
      map,
    },
  );
} finally {
  await browser.close();
}

function luau(value) {
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  if (Array.isArray(value)) return `{${value.map(luau).join(',')}}`;
  return `{${Object.entries(value)
    .map(([key, item]) => `[${luau(key)}]=${luau(item)}`)
    .join(',')}}`;
}
const generated = (value) =>
  '-- Gerado por build.mjs a partir do mapa e dos sprites do Aetheria.\nreturn ' +
  luau(value) +
  '\n';
const textures = {};
for (const [name, { width, height, data }] of Object.entries(art.textures)) {
  const rgba = Buffer.from(data, 'base64');
  const compressed = zstdCompressSync(rgba);
  if (
    rgba.length !== width * height * 4 ||
    !zstdDecompressSync(compressed).equals(rgba)
  )
    throw new Error(`Pixels inválidos: ${name}`);
  const parts = compressed.toString('base64').match(/.{1,30000}/g);
  const dir = new URL(`Pixels/${name}/`, shared);
  await mkdir(dir, { recursive: true });
  for (const [index, part] of parts.entries())
    await writeFile(new URL(`${index + 1}.luau`, dir), generated(part));
  textures[name] = { width, height, parts: parts.length };
}
await writeFile(new URL('MapData.luau', shared), generated(map));
await writeFile(
  new URL('ArtData.luau', shared),
  generated({
    textures,
    scenery: art.scenery,
    tree: art.resource,
    fire: art.bonfire,
    avatar: art.avatar,
  }),
);

const output = new URL('work/roblox/', new URL('../../', import.meta.url));
await mkdir(output, { recursive: true });
const project = fileURLToPath(new URL('default.project.json', import.meta.url));
const target = fileURLToPath(new URL('Aetheria-Brumavale.rbxl', output));
execFileSync(
  process.env.ROJO_PATH || 'rojo',
  ['build', project, '--output', target],
  { stdio: 'inherit' },
);
await writeFile(
  new URL('brumavale-preview.png', output),
  Buffer.from(art.preview.split(',')[1], 'base64'),
);
console.log(
  `${art.scenery.length} objetos de Brumavale e ${Object.keys(art.avatar).length} poses exportados.`,
);
