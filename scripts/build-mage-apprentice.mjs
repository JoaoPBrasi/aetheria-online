import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const source = new URL('art/sprites/mage/', root);
const output = new URL('apps/client/public/sprites/mage/', root);
const work = new URL('work/', root);
const sourceFiles = {
  portrait: 'apprentices-reference.png',
  directions: 'apprentices-directions.png',
};
const sources = Object.fromEntries(
  await Promise.all(
    Object.entries(sourceFiles).map(async ([key, file]) => [
      key,
      'data:image/png;base64,' +
        (await readFile(new URL(file, source))).toString('base64'),
    ]),
  ),
);
const executablePath =
  process.env.CHROMIUM_PATH ??
  (process.platform === 'win32'
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    : undefined);

const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage();
  const result = await page.evaluate(async (sourceUrls) => {
    const size = 64;
    const feet = 48;
    const spriteHeight = 39;
    const backgroundThreshold = 8;
    const directions = ['down', 'right', 'up', 'left'];
    const variants = ['male', 'female'];
    const animations = {};
    const frames = {};
    const animationSettings = {
      idle: [4, 6, true],
      walk: [6, 10, true],
      run: [6, 14, true],
      cast: [6, 10, false],
      attack_01: [6, 12, false],
      magic_dart: [6, 12, false],
      fireball: [6, 10, false],
      arcane_barrier: [6, 10, false],
      heal_pillar: [6, 10, false],
      hit: [4, 12, false],
      death: [6, 8, false],
    };

    function canvas(width, height) {
      const el = document.createElement('canvas');
      el.width = width;
      el.height = height;
      const ctx = el.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingEnabled = false;
      return ctx;
    }
    function rect(ctx, x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
    }
    const sources = Object.fromEntries(
      await Promise.all(
        Object.entries(sourceUrls).map(async ([key, url]) => {
          const image = new Image();
          image.src = url;
          await image.decode();
          const ctx = canvas(image.width, image.height);
          ctx.drawImage(image, 0, 0);
          return [key, ctx];
        }),
      ),
    );

    // Amostra as ilustrações de referência em baixa resolução sem suavização.
    // Ignora somente o fundo quase preto. Todas as cores da figura vêm da fonte.
    function sample(source, column, row, columns, rows) {
      const { width: sourceWidth, height: sourceHeight } = source.canvas;
      const left = Math.floor((column * sourceWidth) / columns);
      const top = Math.floor((row * sourceHeight) / rows);
      const w = Math.floor(((column + 1) * sourceWidth) / columns) - left;
      const h = Math.floor(((row + 1) * sourceHeight) / rows) - top;
      const { data } = source.getImageData(left, top, w, h);
      let minX = w;
      let maxX = -1;
      let minY = h;
      let maxY = -1;
      for (let i = 0; i < data.length; i += 4) {
        if (Math.max(data[i], data[i + 1], data[i + 2]) <= backgroundThreshold)
          continue;
        const x = (i / 4) % w;
        const y = Math.floor(i / 4 / w);
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
      if (maxX < 0)
        throw new Error(`Recorte de referência vazio: ${column},${row}.`);
      const cropW = maxX - minX + 1;
      const cropH = maxY - minY + 1;
      const width = Math.round((cropW * spriteHeight) / cropH);
      const target = canvas(width, spriteHeight);
      target.drawImage(
        source.canvas,
        left + minX,
        top + minY,
        cropW,
        cropH,
        0,
        0,
        width,
        spriteHeight,
      );
      const pixels = target.getImageData(0, 0, width, spriteHeight);
      for (let i = 0; i < pixels.data.length; i += 4)
        if (
          Math.max(pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]) <=
          backgroundThreshold
        )
          pixels.data[i + 3] = 0;
      target.putImageData(pixels, 0, 0);
      return target;
    }

    function referenceRig(art, direction) {
      const { width, height } = art.canvas;
      const profile = direction === 'right' || direction === 'left';
      const side = direction === 'up' || direction === 'left' ? -1 : 1;
      const mirroring = direction === 'left';
      const figure = canvas(width, height);
      if (mirroring) {
        figure.translate(width, 0);
        figure.scale(-1, 1);
      }
      figure.drawImage(art.canvas, 0, 0);
      const sourcePixels = figure.getImageData(0, 0, width, height).data;
      const core = canvas(width, height);
      const appendage = canvas(width, height);
      const wand = canvas(width, height);
      const corePixels = core.createImageData(width, height);
      const staffPixels = appendage.createImageData(width, height);
      const wandPixels = wand.createImageData(width, height);
      const legs = [];
      const cuff = [];
      let minFoot = width;
      let maxFoot = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          if (!sourcePixels[i + 3]) continue;
          const outer = side === 1 ? x : width - 1 - x;
          const aboveGrip = y >= 11 && y < 24 && outer >= width - 7;
          const belowGrip =
            y >= 27 && outer >= width - (profile ? 9 : side === -1 ? 7 : 6);
          const grip = y >= 24 && y < 27 && outer >= width - 7;
          const staff = aboveGrip || belowGrip;
          const color = sourcePixels.subarray(i, i + 4);
          if (staff || grip) {
            staffPixels.data.set(color, i);
            if (staff) wandPixels.data.set(color, i);
          } else if (y >= 31) {
            legs.push({
              x,
              y,
              color: `rgb(${color[0]},${color[1]},${color[2]})`,
            });
            if (y >= 35) {
              minFoot = Math.min(minFoot, x);
              maxFoot = Math.max(maxFoot, x);
            }
          } else {
            corePixels.data.set(color, i);
            if (
              grip === false &&
              y >= 26 &&
              y <= 29 &&
              outer <= width - 14 &&
              color[0] >= 125 &&
              color[1] >= 61
            ) {
              cuff.push({
                x,
                y,
                color: `rgb(${color[0]},${color[1]},${color[2]})`,
              });
            }
          }
        }
      }
      if (minFoot > maxFoot)
        throw new Error(`Recorte sem botas: ${direction}.`);
      const anchor = Math.round((minFoot + maxFoot) / 2);
      core.putImageData(corePixels, 0, 0);
      appendage.putImageData(staffPixels, 0, 0);
      wand.putImageData(wandPixels, 0, 0);
      return {
        figure: figure.canvas,
        core: core.canvas,
        appendage: appendage.canvas,
        wand: wand.canvas,
        legs,
        cuff,
        anchor,
        side,
        gripX: side === 1 ? width - (profile ? 6 : 5) : profile ? 5 : 4,
        gripY: 25,
      };
    }

    const rigs = Object.fromEntries(
      variants.map((variant, row) => {
        const profile = sample(sources.portrait, row, 0, 2, 1);
        const direct = {
          down: sample(sources.directions, 0, row, 4, 2),
          right: profile,
          up: sample(sources.directions, 2, row, 4, 2),
          left: profile,
        };
        return [
          variant,
          Object.fromEntries(
            directions.map((dir) => [dir, referenceRig(direct[dir], dir)]),
          ),
        ];
      }),
    );

    const stride = [0, 2, 3, 0, -2, -3];
    const lift = [0, 1, 2, 1, 0, 0];
    const release = [0, 0.25, 0.65, 1, 0.68, 0.15];
    // Distância do punho, altura do punho e rotação do cajado em cada gesto.
    const spellMotion = {
      cast: [2, -3, 0.38],
      attack_01: [4, 0, 0.8],
      magic_dart: [5, -1, 1.15],
      fireball: [3, -7, 0.5],
      arcane_barrier: [-4, -3, -1.03],
      heal_pillar: [0, -8, -0.18],
    };
    const standing = canvas(size, size);
    const model = canvas(size, size);

    function paintFrame(rig, state, i) {
      const left = size / 2 - rig.anchor;
      const top = feet - spriteHeight;
      const movement = state === 'walk' || state === 'run';
      const pace = state === 'run' ? 1.5 : 1;
      const spell = spellMotion[state];
      const motion = spell ? release[i] : 0;
      const bob = movement
        ? [0, 0, -1, 0, 0, -1][i]
        : state === 'idle'
          ? [0, -1, -1, 0][i]
          : 0;
      standing.clearRect(0, 0, size, size);

      if (state === 'idle' && i === 0) {
        standing.drawImage(rig.figure, left, top);
      } else {
        standing.drawImage(rig.core, left, top + bob);
        for (const { x, y, color } of rig.legs) {
          const near = x >= rig.anchor;
          const phase = near ? i : (i + 3) % 6;
          const scale = Math.min(1, (y - 30) / 6);
          const dx = movement ? Math.round(stride[phase] * scale * pace) : 0;
          const dy = movement
            ? Math.round(bob * (1 - scale) - lift[phase] * scale)
            : Math.round(bob * (1 - scale));
          rect(standing, left + x + dx, top + y + dy, 1, 1, color);
        }
        const gripDX = Math.round((spell ? spell[0] * motion : 0) * rig.side);
        const gripDY = spell
          ? Math.round(spell[1] * motion)
          : movement
            ? [0, -1, 0, 0, 1, 0][i]
            : state === 'idle'
              ? [0, 0, -1, 1][i]
              : 0;
        const angle = spell
          ? spell[2] * motion * rig.side
          : movement
            ? [0, -0.09, -0.12, 0, 0.09, 0.12][i] * rig.side
            : 0;
        const handX = left + rig.gripX;
        const handY = top + rig.gripY + bob;
        // Liga o punho deslocado ao próprio punho da roupa da imagem.
        if (gripDX || gripDY) {
          const steps = Math.max(Math.abs(gripDX), Math.abs(gripDY));
          for (let step = 0; step <= steps; step++) {
            const p = step / steps;
            rect(
              standing,
              handX - rig.side + gripDX * p,
              handY - 1 + gripDY * p,
              2,
              2,
              '#875850',
            );
            rect(
              standing,
              handX + gripDX * p,
              handY + gripDY * p,
              1,
              1,
              '#ddaa81',
            );
          }
        }
        standing.save();
        standing.translate(handX + gripDX, handY + gripDY);
        standing.rotate(angle);
        standing.drawImage(rig.appendage, -rig.gripX, -rig.gripY);
        standing.restore();
        if (
          (state === 'arcane_barrier' || state === 'heal_pillar') &&
          motion > 0.5
        ) {
          for (const { x, y, color } of rig.cuff)
            rect(
              standing,
              left + x - rig.side,
              top + y - Math.round(4 * motion),
              1,
              1,
              color,
            );
        }
      }

      model.clearRect(0, 0, size, size);
      if (state === 'death') {
        model.save();
        model.translate(size / 2, feet);
        const roll =
          [0, 0.1, 0.25, 0.65, Math.PI / 2, Math.PI / 2][i] * rig.side;
        if (i >= 4) model.translate(-rig.side * 12, -12);
        model.rotate(roll);
        model.scale(1, [1, 0.95, 0.85, 0.73, 1, 1][i]);
        model.drawImage(standing.canvas, -size / 2, -feet);
        model.restore();
      } else {
        const recoil = state === 'hit' ? [0, -2, -1, 0][i] * rig.side : 0;
        model.drawImage(standing.canvas, recoil, 0);
        if (state === 'hit' && i > 0 && i < 3) {
          rect(model, size / 2 - 11 * rig.side, top + 17, 2, 1, '#f3c380');
          rect(model, size / 2 - 13 * rig.side, top + 15, 1, 1, '#a84f4c');
        }
      }
      const pixels = model.getImageData(0, 0, size, size);
      let bottom = -1;
      for (let i = 3; i < pixels.data.length; i += 4) {
        pixels.data[i] = pixels.data[i] >= 128 ? 255 : 0;
        if (pixels.data[i]) bottom = Math.floor(i / 4 / size);
      }
      if (bottom < 0) throw new Error(`Quadro vazio: ${state}/${i}.`);
      model.clearRect(0, 0, size, size);
      model.putImageData(pixels, 0, feet - 1 - bottom);
      return model.canvas;
    }

    const columns = 16;
    const totalFrames =
      4 * Object.values(animationSettings).reduce((sum, [n]) => sum + n, 0);
    const atlasWidth = columns * size;
    const atlasHeight = Math.ceil(totalFrames / columns) * size;
    const atlases = {};
    for (const variant of variants) {
      const atlas = canvas(atlasWidth, atlasHeight);
      let offset = 0;
      for (const [state, [count, fps, loop]] of Object.entries(
        animationSettings,
      )) {
        for (const direction of directions) {
          const names = [];
          for (let i = 0; i < count; i++, offset++) {
            const name = `mage-${state}-${direction}-${i}`;
            const x = (offset % columns) * size;
            const y = Math.floor(offset / columns) * size;
            atlas.drawImage(
              paintFrame(rigs[variant][direction], state, i),
              x,
              y,
            );
            names.push(name);
            frames[name] = {
              frame: { x, y, w: size, h: size },
              rotated: false,
              trimmed: false,
              spriteSourceSize: { x: 0, y: 0, w: size, h: size },
              sourceSize: { w: size, h: size },
              pivot: { x: 0.5, y: 0.75 },
            };
          }
          animations[`${state}-${direction}`] = {
            name: state,
            direction,
            frames: names,
            frameCount: count,
            durationMs: Math.round((count * 1000) / fps),
            loop,
            frameRate: fps,
            repeat: loop ? -1 : 0,
          };
        }
      }
      atlases[variant] = atlas.canvas;
    }

    // Os ícones também procedem da ilustração, com o punho fora do ícone do cajado.
    const staffIcon = canvas(32, 32);
    const originalStaff = rigs.male.right.wand;
    staffIcon.drawImage(
      originalStaff,
      17,
      11,
      originalStaff.width - 17,
      28,
      11,
      2,
      9,
      28,
    );
    rect(staffIcon, 13, 15, 2, 4, '#754930');
    const mantleIcon = canvas(32, 32);
    mantleIcon.drawImage(rigs.male.down.core, 2, 17, 15, 11, 3, 6, 26, 19);

    const examples = [
      ['Frente', 'idle', 'down', 0],
      ['Direita', 'idle', 'right', 0],
      ['Costas', 'idle', 'up', 0],
      ['Esquerda', 'walk', 'left', 2],
      ['Dardo', 'magic_dart', 'right', 3],
      ['Fogo', 'fireball', 'down', 3],
      ['Barreira', 'arcane_barrier', 'down', 3],
      ['Cura', 'heal_pillar', 'down', 3],
    ];
    const preview = canvas(1200, 409);
    rect(preview, 0, 0, 1200, 409, '#211b29');
    preview.font = 'bold 19px system-ui';
    preview.fillStyle = '#f4d4a5';
    preview.fillText('Aprendizes de Eldrin', 23, 30);
    for (const [row, variant] of variants.entries()) {
      for (const [col, [label, state, dir, frame]] of examples.entries()) {
        const x = 20 + col * 146;
        const y = 48 + row * 170;
        rect(preview, x, y, 134, 153, row === 0 ? '#352738' : '#3d2a38');
        const crop = frames[`mage-${state}-${dir}-${frame}`].frame;
        preview.drawImage(
          atlases[variant],
          crop.x,
          crop.y,
          size,
          size,
          x + 3,
          y + 8,
          128,
          128,
        );
        preview.fillStyle = '#e0c5b9';
        preview.font = '13px system-ui';
        preview.fillText(label, x + 9, y + 141);
      }
    }
    return {
      sprites: {
        'apprentice-male': atlases.male.toDataURL(),
        'apprentice-female': atlases.female.toDataURL(),
        'apprentice-staff': staffIcon.canvas.toDataURL(),
        'apprentice-mantle': mantleIcon.canvas.toDataURL(),
      },
      preview: preview.canvas.toDataURL(),
      atlas: {
        frames,
        animations,
        meta: {
          size: { w: atlasWidth, h: atlasHeight },
          scale: '1',
        },
      },
    };
  }, sources);

  await mkdir(work, { recursive: true });
  const asPng = (url) => Buffer.from(url.split(',')[1], 'base64');
  for (const [name, data] of Object.entries(result.sprites))
    await writeFile(new URL(`${name}.png`, output), asPng(data));
  await writeFile(
    new URL('apprentice-atlas.json', output),
    JSON.stringify(result.atlas) + '\n',
  );
  await writeFile(
    new URL('mage-apprentice-preview.png', work),
    asPng(result.preview),
  );
  console.log(
    `${Object.keys(result.atlas.frames).length} quadros por aprendiz exportados.`,
  );
} finally {
  await browser.close();
}
