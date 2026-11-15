import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const bodyADir = new URL(
  '../art/raw/assets_brumavale/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/',
  import.meta.url
);
const outputPublicDir = new URL('../apps/client/public/sprites/warrior/', import.meta.url);
const outputArtDir = new URL('../art/sprites/warrior/', import.meta.url);

// Mapeamento de ações do Body_A para o Guerreiro
const ACTIONS = [
  {
    name: 'idle',
    folder: 'Idle_Base',
    files: {
      down: 'Idle_Down-Sheet.png',
      side: 'Idle_Side-Sheet.png',
      up: 'Idle_Up-Sheet.png',
    },
    frameCount: 4,
  },
  {
    name: 'walk',
    folder: 'Walk_Base',
    files: {
      down: 'Walk_Down-Sheet.png',
      side: 'Walk_Side-Sheet.png',
      up: 'Walk_Up-Sheet.png',
    },
    frameCount: 6,
  },
  {
    name: 'run',
    folder: 'Run_Base',
    files: {
      down: 'Run_Down-Sheet.png',
      side: 'Run_Side-Sheet.png',
      up: 'Run_Up-Sheet.png',
    },
    frameCount: 6,
  },
  {
    name: 'slice',
    folder: 'Slice_Base',
    files: {
      down: 'Slice_Down-Sheet.png',
      side: 'Slice_Side-Sheet.png',
      up: 'Slice_Up-Sheet.png',
    },
    frameCount: 8,
  },
  {
    name: 'crush',
    folder: 'Crush_Base',
    files: {
      down: 'Crush_Down-Sheet.png',
      side: 'Crush_Side-Sheet.png',
      up: 'Crush_Up-Sheet.png',
    },
    frameCount: 8,
  },
  {
    name: 'hit',
    folder: 'Hit_Base',
    files: {
      down: 'Hit_Down-Sheet.png',
      side: 'Hit_Side-Sheet.png',
      up: 'Hit_Up-Sheet.png',
    },
    frameCount: 4,
  },
  {
    name: 'death',
    folder: 'Death_Base',
    files: {
      down: 'Death_Down-Sheet.png',
      side: 'Death_Side-Sheet.png',
      up: 'Death_Up-Sheet.png',
    },
    frameCount: 8,
  },
];

async function main() {
  console.log('⚔️ Iniciando compilação do atlas da classe Guerreiro (Warrior)...');

  // Carregar os buffers em base64
  const sourceImages = {};
  for (const act of ACTIONS) {
    sourceImages[act.name] = {};
    for (const [dirKey, fileName] of Object.entries(act.files)) {
      const fileUrl = new URL(`${act.folder}/${fileName}`, bodyADir);
      const buf = await readFile(fileUrl);
      sourceImages[act.name][dirKey] = `data:image/png;base64,${buf.toString('base64')}`;
    }
  }

  const executablePath =
    process.env.CHROMIUM_PATH ??
    (process.platform === 'win32'
      ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
      : undefined);

  const browser = await chromium.launch({ headless: true, executablePath });
  try {
    const page = await browser.newPage();
    const result = await page.evaluate(
      ({ ACTIONS, sourceImages }) => {
        const frameW = 64;
        const frameH = 64;
        const cols = 16;

        // Pré-carregar todas as imagens
        const imgMap = {};
        const promises = [];

        for (const act of ACTIONS) {
          imgMap[act.name] = {};
          for (const [dirKey, src] of Object.entries(sourceImages[act.name])) {
            const img = new Image();
            img.src = src;
            imgMap[act.name][dirKey] = img;
            promises.push(new Promise((res) => (img.onload = res)));
          }
        }

        return Promise.all(promises).then(() => {
          // Coletar todas as entradas de frame
          // Direções desejadas: 'down', 'right', 'up', 'left'
          const entries = [];

          for (const act of ACTIONS) {
            const directions = ['down', 'right', 'up', 'left'];
            for (const dir of directions) {
              for (let f = 0; f < act.frameCount; f++) {
                const key = `warrior-${act.name}-${dir}-${f}`;
                entries.push({
                  action: act.name,
                  dir,
                  frameIndex: f,
                  key,
                });
              }
            }
          }

          const totalFrames = entries.length;
          const rows = Math.ceil(totalFrames / cols);
          const atlasW = cols * frameW;
          const atlasH = rows * frameH;

          const canvas = document.createElement('canvas');
          canvas.width = atlasW;
          canvas.height = atlasH;
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = false;

          const framesObj = {};

          entries.forEach((entry, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const x = col * frameW;
            const y = row * frameH;

            // Determinar a imagem fonte e se precisa de flip horizontal
            let srcDir = 'down';
            let flipH = false;

            if (entry.dir === 'down') {
              srcDir = 'down';
            } else if (entry.dir === 'up') {
              srcDir = 'up';
            } else if (entry.dir === 'right') {
              srcDir = 'side';
            } else if (entry.dir === 'left') {
              srcDir = 'side';
              flipH = true;
            }

            const img = imgMap[entry.action][srcDir];
            const srcX = entry.frameIndex * frameW;
            const srcY = 0;

            ctx.save();
            if (flipH) {
              ctx.translate(x + frameW, y);
              ctx.scale(-1, 1);
              ctx.drawImage(img, srcX, srcY, frameW, frameH, 0, 0, frameW, frameH);
            } else {
              ctx.drawImage(img, srcX, srcY, frameW, frameH, x, y, frameW, frameH);
            }
            ctx.restore();

            framesObj[entry.key] = {
              frame: { x, y, w: frameW, h: frameH },
              rotated: false,
              trimmed: false,
              spriteSourceSize: { x: 0, y: 0, w: frameW, h: frameH },
              sourceSize: { w: frameW, h: frameH },
              pivot: { x: 0.5, y: 0.75 },
            };
          });

          return {
            dataUrl: canvas.toDataURL('image/png'),
            atlasJson: {
              frames: framesObj,
              meta: {
                app: 'Aetheria Online Asset Pipeline',
                version: '2.11',
                image: 'warrior-atlas.png',
                format: 'RGBA8888',
                size: { w: atlasW, h: atlasH },
                scale: '1',
              },
            },
            totalFrames,
          };
        });
      },
      { ACTIONS, sourceImages }
    );

    // Salvar atlas e json
    const base64Data = result.dataUrl.replace(/^data:image\/png;base64,/, '');
    const imgBuffer = Buffer.from(base64Data, 'base64');
    const jsonString = JSON.stringify(result.atlasJson, null, 2);

    await mkdir(outputPublicDir, { recursive: true });
    await mkdir(outputArtDir, { recursive: true });

    await writeFile(new URL('warrior-atlas.png', outputPublicDir), imgBuffer);
    await writeFile(new URL('warrior-atlas.json', outputPublicDir), jsonString, 'utf-8');

    await writeFile(new URL('warrior-atlas.png', outputArtDir), imgBuffer);
    await writeFile(new URL('warrior-atlas.json', outputArtDir), jsonString, 'utf-8');

    console.log(
      `✅ Atlas do Guerreiro compilado com sucesso! Total de ${result.totalFrames} frames registrados.`
    );
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('❌ Erro compilando atlas do Guerreiro:', err);
  process.exit(1);
});
