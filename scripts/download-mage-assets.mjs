import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const characterId = '13275619-52e0-471b-9a6c-4d204251e921';
const artMageDir = 'c:/Dev/Projetos/teste rpg wow/art/sprites/mage';
const clientSkillsDir = 'c:/Dev/Projetos/teste rpg wow/apps/client/public/sprites/skills';
const clientMageDir = 'c:/Dev/Projetos/teste rpg wow/apps/client/public/sprites/mage';

const rotations = {
  south: 'https://backblaze.pixellab.ai/file/pixellab-characters/156d8e08-c591-44fe-925f-d66a3681134c/13275619-52e0-471b-9a6c-4d204251e921/rotations/south.png?t=1794696883',
  east: 'https://backblaze.pixellab.ai/file/pixellab-characters/156d8e08-c591-44fe-925f-d66a3681134c/13275619-52e0-471b-9a6c-4d204251e921/rotations/east.png?t=1794696883',
  north: 'https://backblaze.pixellab.ai/file/pixellab-characters/156d8e08-c591-44fe-925f-d66a3681134c/13275619-52e0-471b-9a6c-4d204251e921/rotations/north.png?t=1794696883',
  west: 'https://backblaze.pixellab.ai/file/pixellab-characters/156d8e08-c591-44fe-925f-d66a3681134c/13275619-52e0-471b-9a6c-4d204251e921/rotations/west.png?t=1794696883',
  'south-east': 'https://backblaze.pixellab.ai/file/pixellab-characters/156d8e08-c591-44fe-925f-d66a3681134c/13275619-52e0-471b-9a6c-4d204251e921/rotations/south-east.png?t=1794696883',
  'north-east': 'https://backblaze.pixellab.ai/file/pixellab-characters/156d8e08-c591-44fe-925f-d66a3681134c/13275619-52e0-471b-9a6c-4d204251e921/rotations/north-east.png?t=1794696883',
  'north-west': 'https://backblaze.pixellab.ai/file/pixellab-characters/156d8e08-c591-44fe-925f-d66a3681134c/13275619-52e0-471b-9a6c-4d204251e921/rotations/north-west.png?t=1794696883',
  'south-west': 'https://backblaze.pixellab.ai/file/pixellab-characters/156d8e08-c591-44fe-925f-d66a3681134c/13275619-52e0-471b-9a6c-4d204251e921/rotations/south-west.png?t=1794696883',
};

const castFrames = {
  south: 'https://backblaze.pixellab.ai/file/pixellab-characters/156d8e08-c591-44fe-925f-d66a3681134c/13275619-52e0-471b-9a6c-4d204251e921/animations/35649d46-a488-4226-9550-6283f4998635/south/{i}.png?t=1794696944470',
  east: 'https://backblaze.pixellab.ai/file/pixellab-characters/156d8e08-c591-44fe-925f-d66a3681134c/13275619-52e0-471b-9a6c-4d204251e921/animations/5e390a7f-dec1-458a-8712-163909d7e481/east/{i}.png?t=1794697011074',
  north: 'https://backblaze.pixellab.ai/file/pixellab-characters/156d8e08-c591-44fe-925f-d66a3681134c/13275619-52e0-471b-9a6c-4d204251e921/animations/f7ed3cdb-ff45-41f2-a465-31f8d33902e2/north/{i}.png?t=1794697057485',
  west: 'https://backblaze.pixellab.ai/file/pixellab-characters/156d8e08-c591-44fe-925f-d66a3681134c/13275619-52e0-471b-9a6c-4d204251e921/animations/8fd09333-2a83-46a6-af8e-d39a3ce01b99/west/{i}.png?t=1794697123069',
};

const vfxList = [
  { name: 'arcane-orb', base: 'https://api.pixellab.ai/mcp/pixel-tools/59abc268-79b4-45dd-a84e-ea58622258f1/' },
  { name: 'impact-burst', base: 'https://api.pixellab.ai/mcp/pixel-tools/6f5a3eec-4c5c-4246-802d-c10f3ecbf5e5/' },
  { name: 'fireball-explosion', base: 'https://api.pixellab.ai/mcp/pixel-tools/ae926fa0-8795-40c1-9568-a4546e1a6f3b/' },
  { name: 'hex-shield', base: 'https://api.pixellab.ai/mcp/pixel-tools/6e9d9454-e30e-4009-b8fe-67d5cdc60ccd/' },
  { name: 'heal-pillar', base: 'https://api.pixellab.ai/mcp/pixel-tools/984f906d-22d4-4037-bdd2-65ffc2f3d879/' },
];

async function downloadFile(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao baixar ${url}: ${res.statusText}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(dest, buf);
}

async function main() {
  console.log('Iniciando organização e download dos assets do Mago...');

  await mkdir(join(artMageDir, 'rotations'), { recursive: true });
  await mkdir(join(artMageDir, 'animations/cast'), { recursive: true });
  await mkdir(join(artMageDir, 'vfx'), { recursive: true });
  await mkdir(clientSkillsDir, { recursive: true });
  await mkdir(clientMageDir, { recursive: true });

  // 1. Download rotations
  console.log('Baixando rotações 8 direções...');
  for (const [dir, url] of Object.entries(rotations)) {
    const dest = join(artMageDir, 'rotations', `${dir}.png`);
    await downloadFile(url, dest);
    // Também copia para o client
    await downloadFile(url, join(clientMageDir, `${dir}.png`));
  }

  // 2. Download cast animation
  console.log('Baixando quadros da animação de conjuração...');
  for (const [dir, template] of Object.entries(castFrames)) {
    const dirPath = join(artMageDir, 'animations/cast', dir);
    await mkdir(dirPath, { recursive: true });
    for (let i = 0; i < 6; i++) {
      const url = template.replace('{i}', i.toString());
      const dest = join(dirPath, `${i}.png`);
      await downloadFile(url, dest);
    }
  }

  // 3. Download VFX (PNG + JSON)
  console.log('Baixando spritesheets e jsons de VFX...');
  for (const vfx of vfxList) {
    const pngUrl = `${vfx.base}${vfx.name}.png`;
    const jsonUrl = `${vfx.base}${vfx.name}.json`;
    const gifUrl = `${vfx.base}${vfx.name}.gif`;

    await downloadFile(pngUrl, join(artMageDir, 'vfx', `${vfx.name}.png`));
    await downloadFile(jsonUrl, join(artMageDir, 'vfx', `${vfx.name}.json`));
    try {
      await downloadFile(gifUrl, join(artMageDir, 'vfx', `${vfx.name}.gif`));
    } catch {}

    // Copia para public do cliente phaser
    await downloadFile(pngUrl, join(clientSkillsDir, `${vfx.name}.png`));
    await downloadFile(jsonUrl, join(clientSkillsDir, `${vfx.name}.json`));
  }

  console.log('Todos os assets do Mago foram baixados com sucesso!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
