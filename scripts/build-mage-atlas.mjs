import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../art/sprites/mage/', import.meta.url);
const publicDir = new URL('../apps/client/public/sprites/mage/', import.meta.url);

async function main() {
  console.log('Iniciando compilação do atlas do Mago...');

  // 1. Carregar as 8 direções de repouso (rotations)
  const directions = [
    'south',
    'east',
    'north',
    'west',
    'south-east',
    'north-east',
    'north-west',
    'south-west',
  ];

  const rotations = {};
  for (const dir of directions) {
    const file = new URL(`rotations/${dir}.png`, root);
    const buf = await readFile(file);
    rotations[dir] = `data:image/png;base64,${buf.toString('base64')}`;
  }

  // 2. Carregar os 6 quadros de conjuração (cast) nas 4 direções canônicas
  const castDirections = ['south', 'east', 'north', 'west'];
  const castFrames = {};
  for (const dir of castDirections) {
    castFrames[dir] = [];
    for (let i = 0; i < 6; i++) {
      const file = new URL(`animations/cast/${dir}/${i}.png`, root);
      const buf = await readFile(file);
      castFrames[dir].push(`data:image/png;base64,${buf.toString('base64')}`);
    }
  }

  // 3. Compilar via Chromium Canvas
  const executablePath =
    process.env.CHROMIUM_PATH ??
    (process.platform === 'win32'
      ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
      : undefined);

  const browser = await chromium.launch({ headless: true, executablePath });
  try {
    const page = await browser.newPage();
    const result = await page.evaluate(
      ({ rotations, castFrames }) => {
        const frameW = 64;
        const frameH = 64;

        // Lista de ações a gerar:
        // - idle: 4 frames por direção canônica (down, right, up, left)
        // - walk: 6 frames por direção canônica (passos calculados com elevação leve)
        // - cast: 6 frames por direção canônica (vindo de castFrames)
        // - hit: 4 frames por direção canônica
        // - death: 6 frames por direção canônica

        const dirMap = {
          down: 'south',
          right: 'east',
          up: 'north',
          left: 'west',
        };

        const animations = {};
        const frames = {};
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        // Pré-carrega as imagens
        const imgMap = {};
        const promises = [];

        for (const [dir, src] of Object.entries(rotations)) {
          const img = new Image();
          img.src = src;
          imgMap[`rot_${dir}`] = img;
          promises.push(new Promise((res) => (img.onload = res)));
        }

        for (const [dir, list] of Object.entries(castFrames)) {
          list.forEach((src, idx) => {
            const img = new Image();
            img.src = src;
            imgMap[`cast_${dir}_${idx}`] = img;
            promises.push(new Promise((res) => (img.onload = res)));
          });
        }

        return Promise.all(promises).then(() => {
          // Layout do Atlas: Grid de 16 colunas x N linhas
          const cols = 16;
          const frameEntries = [];

          function addFrame(name, drawFn) {
            frameEntries.push({ name, drawFn });
          }

          // A. IDLE (4 direções x 4 frames)
          ['down', 'right', 'up', 'left'].forEach((dir) => {
            const rotKey = `rot_${dirMap[dir]}`;
            const animFrames = [];
            for (let f = 0; f < 4; f++) {
              const frameName = `mage-idle-${dir}-${f}`;
              animFrames.push(frameName);
              addFrame(frameName, (cx, cy) => {
                const img = imgMap[rotKey];
                // Respiração suave (oscila 1px no frame 2)
                const yOff = f === 2 ? -1 : 0;
                ctx.drawImage(img, cx, cy + yOff);
              });
            }
            animations[`idle-${dir}`] = {
              name: 'idle',
              direction: dir,
              frameCount: 4,
              durationMs: 800,
              loop: true,
              frameRate: 5,
              repeat: -1,
              frames: animFrames,
            };
          });

          // B. WALK (4 direções x 6 frames)
          ['down', 'right', 'up', 'left'].forEach((dir) => {
            const rotKey = `rot_${dirMap[dir]}`;
            const animFrames = [];
            for (let f = 0; f < 6; f++) {
              const frameName = `mage-walk-${dir}-${f}`;
              animFrames.push(frameName);
              addFrame(frameName, (cx, cy) => {
                const img = imgMap[rotKey];
                // Passo e ondulação da túnica (bobbing vertical de 1px a 2px)
                const yOff = (f === 1 || f === 4) ? -2 : 0;
                const xOff = (f === 2) ? 1 : (f === 5) ? -1 : 0;
                ctx.drawImage(img, cx + xOff, cy + yOff);
              });
            }
            animations[`walk-${dir}`] = {
              name: 'walk',
              direction: dir,
              frameCount: 6,
              durationMs: 600,
              loop: true,
              frameRate: 10,
              repeat: -1,
              frames: animFrames,
            };
            // Run é uma versão mais rápida de walk
            animations[`run-${dir}`] = {
              name: 'run',
              direction: dir,
              frameCount: 6,
              durationMs: 400,
              loop: true,
              frameRate: 14,
              repeat: -1,
              frames: animFrames,
            };
          });

          // C. CAST (4 direções x 6 frames)
          ['down', 'right', 'up', 'left'].forEach((dir) => {
            const realDir = dirMap[dir];
            const animFrames = [];
            for (let f = 0; f < 6; f++) {
              const frameName = `mage-cast-${dir}-${f}`;
              animFrames.push(frameName);
              addFrame(frameName, (cx, cy) => {
                const img = imgMap[`cast_${realDir}_${f}`] || imgMap[`rot_${realDir}`];
                ctx.drawImage(img, cx, cy);
              });
            }
            animations[`cast-${dir}`] = {
              name: 'cast',
              direction: dir,
              frameCount: 6,
              durationMs: 600,
              loop: false,
              frameRate: 10,
              repeat: 0,
              frames: animFrames,
            };
            // Ataque básico utiliza a animação de conjuração
            animations[`attack_01-${dir}`] = {
              name: 'attack_01',
              direction: dir,
              frameCount: 6,
              durationMs: 500,
              loop: false,
              frameRate: 12,
              repeat: 0,
              frames: animFrames,
            };
            animations[`magic_dart-${dir}`] = {
              name: 'magic_dart',
              direction: dir,
              frameCount: 6,
              durationMs: 500,
              loop: false,
              frameRate: 12,
              repeat: 0,
              frames: animFrames,
            };
            animations[`fireball-${dir}`] = {
              name: 'fireball',
              direction: dir,
              frameCount: 6,
              durationMs: 600,
              loop: false,
              frameRate: 10,
              repeat: 0,
              frames: animFrames,
            };
          });

          // D. HIT (4 direções x 4 frames)
          ['down', 'right', 'up', 'left'].forEach((dir) => {
            const rotKey = `rot_${dirMap[dir]}`;
            const animFrames = [];
            for (let f = 0; f < 4; f++) {
              const frameName = `mage-hit-${dir}-${f}`;
              animFrames.push(frameName);
              addFrame(frameName, (cx, cy) => {
                const img = imgMap[rotKey];
                const xOff = f === 1 ? -2 : f === 2 ? 1 : 0;
                ctx.drawImage(img, cx + xOff, cy);
              });
            }
            animations[`hit-${dir}`] = {
              name: 'hit',
              direction: dir,
              frameCount: 4,
              durationMs: 350,
              loop: false,
              frameRate: 12,
              repeat: 0,
              frames: animFrames,
            };
          });

          // E. DEATH (4 direções x 6 frames)
          ['down', 'right', 'up', 'left'].forEach((dir) => {
            const rotKey = `rot_${dirMap[dir]}`;
            const animFrames = [];
            for (let f = 0; f < 6; f++) {
              const frameName = `mage-death-${dir}-${f}`;
              animFrames.push(frameName);
              addFrame(frameName, (cx, cy) => {
                const img = imgMap[rotKey];
                // Afundamento progressivo e fadeout
                ctx.save();
                ctx.globalAlpha = Math.max(0.2, 1 - f * 0.15);
                ctx.drawImage(img, cx, cy + f * 2);
                ctx.restore();
              });
            }
            animations[`death-${dir}`] = {
              name: 'death',
              direction: dir,
              frameCount: 6,
              durationMs: 800,
              loop: false,
              frameRate: 8,
              repeat: 0,
              frames: animFrames,
            };
          });

          // Dimensionar o canvas
          const rows = Math.ceil(frameEntries.length / cols);
          canvas.width = cols * frameW;
          canvas.height = rows * frameH;

          // Renderizar frames
          frameEntries.forEach((entry, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const x = col * frameW;
            const y = row * frameH;

            entry.drawFn(x, y);

            frames[entry.name] = {
              frame: { x, y, w: frameW, h: frameH },
              rotated: false,
              trimmed: false,
              spriteSourceSize: { x: 0, y: 0, w: frameW, h: frameH },
              sourceSize: { w: frameW, h: frameH },
              pivot: { x: 0.5, y: 0.75 },
            };
          });

          return {
            url: canvas.toDataURL('image/png'),
            metadata: {
              frames,
              animations,
              meta: {
                app: 'Aetheria Mage Atlas Builder',
                version: '1.0',
                image: 'mage-atlas.png',
                format: 'RGBA8888',
                size: { w: canvas.width, h: canvas.height },
                scale: '1',
              },
            },
          };
        });
      },
      { rotations, castFrames },
    );

    // Salvar nos diretórios oficial e público
    await mkdir(publicDir, { recursive: true });
    const imgBuf = Buffer.from(result.url.split(',')[1], 'base64');
    const jsonStr = JSON.stringify(result.metadata, null, 2);

    await writeFile(new URL('mage-atlas.png', publicDir), imgBuf);
    await writeFile(new URL('mage-atlas.json', publicDir), jsonStr);
    await writeFile(new URL('mage-atlas.png', root), imgBuf);
    await writeFile(new URL('mage-atlas.json', root), jsonStr);

    console.log(
      `Atlas do Mago gerado com sucesso! ${Object.keys(result.metadata.frames).length} frames em ${Object.keys(result.metadata.animations).length} animações.`,
    );
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
