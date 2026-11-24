import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from '@playwright/test';

const input = path.resolve(
  process.argv[2] ?? 'C:/Users/paulo/Documents/mapas/Brumavale.tmx',
);
const output = new URL(
  '../apps/client/public/maps/brumavale-study/',
  import.meta.url,
);
const xml = await readFile(input, 'utf8');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
let map;
try {
  const page = await browser.newPage();
  map = await page.evaluate((xml) => {
    const document = new DOMParser().parseFromString(xml, 'application/xml');
    if (document.querySelector('parsererror')) throw Error('TMX inválido');
    const numbers = new Set([
      'width',
      'height',
      'tilewidth',
      'tileheight',
      'tilecount',
      'columns',
      'firstgid',
      'gid',
      'id',
      'x',
      'y',
      'offsetx',
      'offsety',
      'rotation',
      'opacity',
      'parallaxx',
      'parallaxy',
      'nextlayerid',
      'nextobjectid',
      'margin',
      'spacing',
      'duration',
      'tileid',
    ]);
    const attributes = (node) =>
      Object.fromEntries(
        [...node.attributes].map((a) => [
          a.name,
          numbers.has(a.name)
            ? Number(a.value)
            : ['visible', 'infinite', 'locked'].includes(a.name)
              ? a.value !== '0'
              : a.value,
        ]),
      );
    function parse(node) {
      const value = attributes(node);
      for (const child of node.children) {
        if (child.tagName === 'data') {
          if (
            child.getAttribute('encoding') !== 'csv' ||
            child.hasAttribute('compression')
          )
            throw Error('A importação aceita camadas CSV sem compressão.');
          value.data = child.textContent
            .split(',')
            .map((v) => Number(v.trim()));
        } else if (child.tagName === 'properties')
          value.properties = [...child.children].map((p) => ({
            ...attributes(p),
            value: p.getAttribute('value') ?? p.textContent,
          }));
        else if (child.tagName === 'image')
          Object.assign(value, {
            image: child.getAttribute('source'),
            imagewidth: Number(child.getAttribute('width')),
            imageheight: Number(child.getAttribute('height')),
          });
        else if (['layer', 'objectgroup', 'group'].includes(child.tagName))
          (value.layers ??= []).push({
            ...parse(child),
            type: child.tagName === 'layer' ? 'tilelayer' : child.tagName,
          });
        else if (child.tagName === 'tileset')
          (value.tilesets ??= []).push(parse(child));
        else if (child.tagName === 'tile')
          (value.tiles ??= []).push(parse(child));
        else if (child.tagName === 'object')
          (value.objects ??= []).push(parse(child));
        else if (child.tagName === 'animation')
          value.animation = [...child.children].map(attributes);
        else if (child.tagName === 'polygon' || child.tagName === 'polyline')
          value[child.tagName] = child
            .getAttribute('points')
            .split(' ')
            .map((p) => {
              const [x, y] = p.split(',').map(Number);
              return { x, y };
            });
        else if (child.tagName === 'ellipse' || child.tagName === 'point')
          value[child.tagName] = true;
      }
      return value;
    }
    return parse(document.documentElement);
  }, xml);
} finally {
  await browser.close();
}
if (map.orientation !== 'orthogonal' || map.infinite)
  throw Error('A prévia requer mapa ortogonal finito.');
await mkdir(output, { recursive: true });
const images = new Map(),
  animations = {},
  tilesets = [],
  warnings = [];
async function image(source) {
  let absolute = path.resolve(path.dirname(input), source);
  if (path.extname(absolute).toLowerCase() === '.aseprite')
    absolute = absolute.replace(/\.aseprite$/i, '.png');
  if (images.has(absolute)) return images.get(absolute);
  const bytes = await readFile(absolute);
  if (bytes.subarray(1, 4).toString() !== 'PNG')
    throw Error('Imagem não é PNG: ' + path.basename(absolute));
  const file = `image-${images.size}.png`,
    width = bytes.readUInt32BE(16),
    height = bytes.readUInt32BE(20);
  await writeFile(new URL(file, output), bytes);
  const result = { image: file, imagewidth: width, imageheight: height };
  images.set(absolute, result);
  return result;
}
for (const original of map.tilesets) {
  if (original.source)
    throw Error(
      'Tileset externo não esperado; incorpore-o no Tiled antes de importar.',
    );
  const name = `tiles-${tilesets.length}`;
  for (const tile of original.tiles ?? [])
    if (tile.animation)
      animations[original.firstgid + tile.id] = tile.animation.map((f) => ({
        gid: original.firstgid + f.tileid,
        duration: f.duration,
      }));
  if (original.image) {
    const copied = await image(original.image);
    tilesets.push({
      ...original,
      ...copied,
      name,
      margin: original.margin ?? 0,
      spacing: original.spacing ?? 0,
    });
  } else {
    for (const tile of original.tiles ?? []) {
      if (!tile.image) continue;
      const copied = await image(tile.image);
      tilesets.push({
        ...copied,
        name: `tiles-${tilesets.length}`,
        firstgid: original.firstgid + tile.id,
        tilewidth: copied.imagewidth,
        tileheight: copied.imageheight,
        columns: 1,
        tilecount: 1,
        margin: 0,
        spacing: 0,
      });
    }
  }
}
map.tilesets = tilesets.sort((a, b) => a.firstgid - b.firstgid);
// Achata grupos preservando ordem, deslocamento, opacidade e visibilidade.
const flat = [];
function flatten(
  layers,
  parent = { offsetx: 0, offsety: 0, opacity: 1, visible: true },
  prefix = '',
) {
  for (const layer of layers) {
    const offsetx = parent.offsetx + (layer.offsetx ?? 0),
      offsety = parent.offsety + (layer.offsety ?? 0),
      opacity = parent.opacity * (layer.opacity ?? 1),
      visible = parent.visible && (layer.visible ?? true),
      name = prefix + layer.name;
    if (layer.type === 'group')
      flatten(
        layer.layers ?? [],
        { offsetx, offsety, opacity, visible },
        name + '/',
      );
    else
      flat.push({
        ...layer,
        x: layer.x ?? 0,
        y: layer.y ?? 0,
        name,
        offsetx,
        offsety,
        opacity,
        visible,
      });
  }
}
flatten(map.layers);
map.layers = flat;
map.type = 'map';
map.study = {
  animations,
  source: 'Brumavale.tmx',
  sourceSha256: createHash('sha256').update(xml).digest('hex'),
  spawn: { x: 976, y: 848 },
  warnings,
};
if (!flat.some((l) => /colis|collision/i.test(l.name)))
  warnings.push('O mapa não possui camada de colisões definida.');
await writeFile(new URL('brumavale.tmj', output), JSON.stringify(map));
await writeFile(
  new URL('import-report.json', output),
  JSON.stringify(
    {
      source: 'Brumavale.tmx',
      width: map.width,
      height: map.height,
      tileSize: [map.tilewidth, map.tileheight],
      layers: flat.map((l) => ({
        name: l.name,
        type: l.type,
        visible: l.visible,
        opacity: l.opacity,
      })),
      tilesets: tilesets.length,
      images: images.size,
      animations: Object.keys(animations).length,
      warnings,
    },
    null,
    2,
  ),
);
console.log(
  `Brumavale importado: ${map.width}×${map.height}, ${flat.length} camadas, ${images.size} imagens, ${Object.keys(animations).length} animações.`,
);
