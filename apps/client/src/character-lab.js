// Laboratório visual independente. As camadas provisórias são desenhadas em canvas.
import {
  drawHairDetail,
  drawGarment,
  drawWeapon,
  findGrip,
} from './character-lab-items.js';
const W = 96,
  H = 128;
const parts = ['Head', 'Chest', 'Legs', 'Arm_L', 'Arm_R'];
const states = ['Idle', 'Walk', 'Strike'];
const directions = ['Down', 'Side', 'Up'];
const sheets = new Map();
const frames = new Map();
const $ = (id) => document.getElementById(id);
const canvas = (w, h) =>
  Object.assign(document.createElement('canvas'), { width: w, height: h });
const defaults = {
  hair: 'short',
  'hair-color': '#70412d',
  eyes: '#41a9d4',
  'outfit-color': '#55765a',
  armor: false,
  outfit: 'tunic',
  weapon: 'none',
  helmet: false,
};
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches,
  tick = 0,
  previous = 0,
  elapsed = 0;
function color(hex, factor = 1) {
  const rgb = hex
    .slice(1)
    .match(/../g)
    .map((v) => Math.min(255, Math.round(parseInt(v, 16) * factor)));
  return `rgb(${rgb.join(',')})`;
}
function bounds(ctx) {
  const { data } = ctx.getImageData(0, 0, W, H);
  let x = W,
    y = H,
    right = 0,
    bottom = 0;
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++)
      if (data[(py * W + px) * 4 + 3]) {
        x = Math.min(x, px);
        y = Math.min(y, py);
        right = Math.max(right, px);
        bottom = Math.max(bottom, py);
      }
  return { x, y, right, bottom, width: right - x + 1, height: bottom - y + 1 };
}
function settings() {
  return Object.fromEntries(
    Object.keys(defaults).map((id) => [
      id,
      $(id).type === 'checkbox' ? $(id).checked : $(id).value,
    ]),
  );
}
function source(part, state, dir, frame) {
  const key = `${part}-${state}-${dir}-${frame}`;
  if (frames.has(key)) return frames.get(key);
  const c = canvas(W, H),
    ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(
    sheets.get(`${part}-${state}-${dir}`),
    frame * W,
    0,
    W,
    H,
    0,
    0,
    W,
    H,
  );
  const value = { c, box: bounds(ctx) };
  frames.set(key, value);
  return value;
}
function dressed(part, state, dir, frame, s) {
  const src = source(part, state, dir, frame);
  const c = canvas(W, H),
    ctx = c.getContext('2d');
  ctx.drawImage(src.c, 0, 0);
  if (part === 'Head') return { c, box: src.box };
  const image = ctx.getImageData(0, 0, W, H),
    d = image.data;
  const tint =
    part === 'Legs'
      ? '#3c3932'
      : s.armor
        ? '#8b9da5'
        : s.outfit === 'leather'
          ? '#805539'
          : s['outfit-color'];
  const rgb = tint
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16));
  const box = src.box;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (!d[i + 3]) continue;
      const light = Math.max(d[i], d[i + 1], d[i + 2]);
      if (light < 65) continue;
      // Manches courtes uniquement, pour conserver les mains d'origine pendant le coup.
      if (
        part.startsWith('Arm') &&
        y > box.y + Math.max(3, Math.floor(box.height * 0.28))
      )
        continue;
      if (part === 'Chest' && y < box.y + 2) continue;
      const shade = 0.48 + (light / 255) * 0.52;
      for (let k = 0; k < 3; k++) d[i + k] = Math.round(rgb[k] * shade);
    }
  ctx.putImageData(image, 0, 0);
  if (part === 'Chest') {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = '#493629';
    ctx.fillRect(box.x, box.bottom - 2, box.width, 2);
    if (s.armor) {
      ctx.fillStyle = '#ccd3c3';
      ctx.fillRect(box.x + 2, box.y + 3, 1, Math.max(1, box.height - 7));
    }
    ctx.restore();
  }
  return { c, box };
}
function renderCharacter(state, dir, frame, s) {
  const mirror = dir === 'Left';
  if (mirror) dir = 'Side';
  const c = canvas(W, H),
    ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const order =
    dir === 'Up'
      ? ['Legs', 'Chest', 'Arm_L', 'Arm_R', 'Head']
      : dir === 'Side'
        ? ['Arm_L', 'Legs', 'Chest', 'Arm_R', 'Head']
        : ['Legs', 'Chest', 'Arm_L', 'Arm_R', 'Head'];
  const grip = findGrip(source('Arm_R', state, dir, frame), state, dir, frame);
  const weaponAngle =
    s.weapon === 'book'
      ? 0
      : state === 'Strike'
        ? [-0.7, -1.2, -0.5, 0.8, 1.2, 0.4][frame]
        : dir === 'Side'
          ? 0.3
          : -0.2;
  if (dir === 'Up') drawWeapon(ctx, s.weapon, grip, weaponAngle);
  for (const part of order) {
    ctx.drawImage(dressed(part, state, dir, frame, s).c, 0, 0);
    if (part === 'Legs' && !s.armor)
      drawGarment(
        ctx,
        source('Chest', state, dir, frame).box,
        s.outfit,
        s['outfit-color'],
        frame,
      );
  }
  const head = source('Head', state, dir, frame).box;
  const rect = (fill, x, y, w, h) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  };
  // O cabelo acompanha os limites da cabeça em cada pose.
  if (s.hair !== 'none' && !s.helmet) {
    const x = head.x + 2,
      y = head.y - 1,
      w = head.width - 4;
    rect('#292521', x + 2, y, w - 4, 2);
    rect(color(s['hair-color'], 0.65), x, y + 2, w, 5);
    rect(s['hair-color'], x + 1, y + 1, w - 2, 4);
    rect(color(s['hair-color'], 1.3), x + 3, y + 1, Math.max(2, w - 7), 1);
    if (dir === 'Up') {
      rect(s['hair-color'], x, y + 5, w, Math.max(3, head.height - 9));
      rect(color(s['hair-color'], 0.6), x + 1, head.bottom - 4, w - 2, 2);
    } else {
      rect(color(s['hair-color'], 0.8), x, y + 5, 2, 5);
      rect(s['hair-color'], x + 2, y + 4, Math.max(2, w - 5), 2);
      rect(color(s['hair-color'], 0.65), x + w - 2, y + 4, 2, 5);
    }
    drawHairDetail(ctx, head, s.hair, s['hair-color'], dir);
  }
  if (dir !== 'Up') {
    // Recolore apenas a linha interna dos olhos, preservando o contorno escuro.
    const raw = source('Head', state, dir, frame)
      .c.getContext('2d')
      .getImageData(0, 0, W, H).data;
    const eyeY = head.y + Math.floor(head.height * 0.55);
    const positions = [];
    for (let y = eyeY + 1; y <= eyeY + 1; y++)
      for (let x = head.x + 3; x <= head.right - 3; x++) {
        const i = (y * W + x) * 4;
        if (raw[i + 3] && raw[i] < 85 && raw[i + 1] < 85 && raw[i + 2] < 85)
          positions.push({ x, y });
      }
    for (const p of positions) rect(s.eyes, p.x, p.y, 1, 1);
  }
  if (s.helmet) {
    const x = head.x + 1,
      y = head.y - 2,
      w = head.width - 2;
    rect('#303c40', x + 2, y, w - 4, 2);
    rect('#657882', x, y + 2, w, 7);
    rect('#a9b6b7', x + 2, y + 2, w - 4, 2);
    rect('#c9d0c4', x + Math.floor(w / 2), y + 1, 1, 7);
    if (dir === 'Up') rect('#657882', x, y + 8, w, head.height - 7);
    else {
      rect('#53666e', x, y + 8, 3, 8);
      rect('#53666e', x + w - 3, y + 8, 3, 8);
    }
  }
  if (dir !== 'Up') drawWeapon(ctx, s.weapon, grip, weaponAngle);
  if (mirror) {
    const flipped = canvas(W, H),
      f = flipped.getContext('2d');
    f.translate(W, 0);
    f.scale(-1, 1);
    f.drawImage(c, 0, 0);
    return flipped;
  }
  return c;
}
let composed = new Map();
function character(state, dir, frame) {
  const key = `${state}-${dir}-${frame}`;
  if (!composed.has(key))
    composed.set(key, renderCharacter(state, dir, frame, settings()));
  return composed.get(key);
}
function draw() {
  const state = $('action').value,
    dir = $('direction').value,
    count = state === 'Idle' ? 4 : 6,
    frame = tick % count;
  const ctx = $('stage').getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 576, 400);
  ctx.fillStyle = '#151c1888';
  ctx.beginPath();
  ctx.ellipse(288, 251, 58, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  const img = character(state, dir, frame);
  ctx.drawImage(img, 0, 0, W, H, 144, -56, 288, 384);
  ['Down', 'Side', 'Up', 'Left'].forEach((d, i) => {
    ctx.drawImage(
      character(state, d, frame),
      0,
      0,
      W,
      H,
      48 + i * 128,
      252,
      96,
      128,
    );
    ctx.fillStyle = '#ccc6a8';
    ctx.font = '12px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(
      ['Frente', 'Direita', 'Costas', 'Esquerda'][i],
      96 + i * 128,
      392,
    );
  });
  const portrait = $('portrait').getContext('2d');
  portrait.imageSmoothingEnabled = false;
  portrait.clearRect(0, 0, 192, 224);
  const head = source('Head', state, dir === 'Left' ? 'Side' : dir, frame).box;
  const center =
    dir === 'Left' ? W - (head.x + head.width / 2) : head.x + head.width / 2;
  portrait.drawImage(
    img,
    Math.floor(center - 12),
    head.y - 3,
    24,
    28,
    0,
    0,
    192,
    224,
  );
  $('frame').textContent = `Quadro ${frame + 1} de ${count}`;
}
function animate(now) {
  if (!previous) previous = now;
  elapsed += now - previous;
  previous = now;
  if (playing && elapsed >= 140) {
    tick++;
    elapsed = 0;
    draw();
  }
  requestAnimationFrame(animate);
}
function playback() {
  $('play').textContent = playing ? 'Pausar' : 'Reproduzir';
  $('play').setAttribute('aria-pressed', String(!playing));
}
try {
  await Promise.all(
    parts.flatMap((part) =>
      states.flatMap((state) =>
        directions.map(async (dir) => {
          const key = `${part}-${state}-${dir}`,
            im = new Image();
          im.src = `/sprites/character-lab/${key}.png`;
          await im.decode();
          if (im.height !== H || im.width !== (state === 'Idle' ? 4 : 6) * W)
            throw new Error(`Dimensões inesperadas em ${key}`);
          sheets.set(key, im);
        }),
      ),
    ),
  );
  for (const id of Object.keys(defaults))
    $(id).addEventListener('input', () => {
      composed.clear();
      draw();
    });
  for (const id of ['action', 'direction'])
    $(id).addEventListener('change', () => {
      tick = 0;
      draw();
    });
  $('play').onclick = () => {
    playing = !playing;
    playback();
  };
  $('step').onclick = () => {
    playing = false;
    tick++;
    playback();
    draw();
  };
  $('reset').onclick = () => {
    for (const [id, value] of Object.entries(defaults))
      if (typeof value === 'boolean') $(id).checked = value;
      else $(id).value = value;
    composed.clear();
    draw();
  };
  $('export').onclick = () => {
    const a = document.createElement('a');
    a.download = 'aetheria-personagem-previa.png';
    a.href = character(
      $('action').value,
      $('direction').value,
      tick % ($('action').value === 'Idle' ? 4 : 6),
    ).toDataURL();
    a.click();
  };
  $('status').textContent = 'Prévia pronta · 3 animações · 4 direções';
  playback();
  draw();
  requestAnimationFrame(animate);
} catch (error) {
  $('status').textContent = `Não foi possível abrir a prévia: ${error.message}`;
  console.error(error);
}
