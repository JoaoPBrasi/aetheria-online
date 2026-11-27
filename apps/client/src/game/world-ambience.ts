import type Phaser from 'phaser';
import { MAP_SIZE, TILE_SIZE } from '@aetheria/shared';

export const LAKE_SWIM_ROUTES = [
  [1616, 496, 123, 70],
  [1634, 515, 94, 61],
  [1598, 472, 103, 57],
  [1613, 466, 68, 66],
] as const;

const cloudClusters = [
  [89, 96, 76, 46],
  [153, 68, 102, 49],
  [245, 73, 116, 58],
  [342, 101, 106, 42],
  [416, 116, 61, 27],
] as const;

function createCloud(scene: Phaser.Scene, name: string, color: string) {
  if (scene.textures.exists(name)) return;
  const texture = scene.textures.createCanvas(name, 480, 180);
  if (!texture) return;
  const ctx = texture.getContext();
  for (const [x, y, rx, ry] of cloudClusters) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const gradient = ctx.createRadialGradient(0, 0, 0.13, 0, 0, 1);
    gradient.addColorStop(0, color);
    gradient.addColorStop(0.48, color);
    gradient.addColorStop(1, 'transparent');
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  texture.refresh();
}

function createFish(scene: Phaser.Scene) {
  for (const frame of [0, 1]) {
    const key = `lake-fish-${frame}`;
    if (scene.textures.exists(key)) continue;
    const art = scene.make.graphics({ x: 0, y: 0 }, false);
    art
      .fillStyle(0x245269)
      .fillTriangle(7, 5, 0, frame === 0 ? 1 : 3, 1, frame === 0 ? 9 : 7)
      .fillRoundedRect(5, 2, 15, 7, 3);
    art.fillStyle(0x4a8790).fillRect(8, 3, 9, 2).fillRect(10, 1, 4, 1);
    art.fillStyle(0x1d465f).fillRect(15, 5, 2, 2);
    art.generateTexture(key, 21, 10);
    art.destroy();
  }
}

export class WorldAmbience {
  private readonly clouds: {
    cloud: Phaser.GameObjects.Image;
    shadow: Phaser.GameObjects.Image;
    x: number;
    y: number;
    speed: number;
  }[] = [];
  private readonly fish: Phaser.GameObjects.Image[];
  private readonly trees: {
    image: Phaser.GameObjects.Image;
    x: number;
    y: number;
    ax: number;
    ay: number;
    phase: number;
  }[] = [];
  private readonly reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  private lastTreeUpdate = -Infinity;
  private lastFishFrame = -1;

  constructor(scene: Phaser.Scene) {
    createCloud(scene, 'world-cloud', 'rgba(240,248,255,0.6)');
    createCloud(scene, 'world-cloud-shadow', 'rgba(23,38,47,0.73)');
    createFish(scene);
    for (const [row, y] of [620, 1110, 1720, 2320, 2810].entries()) {
      for (let col = 0; col < 4; col++) {
        const size = 0.8 + ((row + col * 3) % 5) * 0.12;
        this.clouds.push({
          cloud: scene.add
            .image(0, 0, 'world-cloud')
            .setDepth(4000)
            .setAlpha(0.37)
            .setScale(size),
          shadow: scene.add
            .image(0, 0, 'world-cloud-shadow')
            .setDepth(-0.25)
            .setAlpha(0.24)
            .setScale(size * 1.1, size * 0.64),
          x: col * 890 + (row % 2) * 350 + 90,
          y,
          speed: 14 + row * 3,
        });
      }
    }
    this.fish = LAKE_SWIM_ROUTES.map(() =>
      scene.add.image(0, 0, 'lake-fish-0').setDepth(-0.75).setAlpha(0.64),
    );
  }

  addTree(image: Phaser.GameObjects.Image) {
    if (this.reducedMotion) return;
    this.trees.push({
      image,
      x: image.x,
      y: image.y,
      ax: image.displayWidth / 2,
      ay: image.displayHeight,
      phase: image.x * 0.003 + image.y * 0.002,
    });
  }

  update(time: number, view: Phaser.Geom.Rectangle) {
    const seconds = this.reducedMotion ? 0 : time / 1000;
    const span = MAP_SIZE * TILE_SIZE + 980;
    for (const { cloud, shadow, x, y, speed } of this.clouds) {
      const driftX = ((x + seconds * speed + 490) % span) - 490;
      const driftY = y + Math.sin(seconds / 18 + x) * 48;
      cloud.setPosition(driftX - 76, driftY - 118);
      shadow.setPosition(driftX, driftY);
    }
    const fishFrame = Math.floor(seconds * 4) % 2;
    for (const [i, fish] of this.fish.entries()) {
      const [cx, cy, rx, ry] = LAKE_SWIM_ROUTES[i]!;
      const angle = seconds * (0.23 + i * 0.035) + i * 1.65;
      const vx = -Math.sin(angle) * rx;
      const direction = vx < 0 ? -1 : 1;
      fish
        .setPosition(cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry)
        .setFlipX(direction < 0)
        .setRotation(
          Math.atan2(Math.cos(angle) * ry * direction, Math.abs(vx)) * 0.34,
        )
        .setAlpha(0.55 + Math.sin(angle * 2) * 0.12);
      if (fishFrame !== this.lastFishFrame)
        fish.setTexture(`lake-fish-${(fishFrame + i) % 2}`);
    }
    this.lastFishFrame = fishFrame;
    if (time - this.lastTreeUpdate < 40) return;
    this.lastTreeUpdate = time;
    for (const { image, x, y, ax, ay, phase } of this.trees) {
      if (
        !image.visible ||
        x > view.right + 16 ||
        y > view.bottom + 16 ||
        x + ax * 2 < view.left - 16 ||
        y + ay < view.top - 16
      )
        continue;
      const angle =
        Math.sin(seconds * 1.7 + phase) * 0.022 +
        Math.sin(seconds * 0.63 + x * 0.0008) * 0.008;
      const sin = Math.sin(angle),
        cos = Math.cos(angle);
      image
        .setRotation(angle)
        .setPosition(
          x + ax - (cos * ax - sin * ay),
          y + ay - (sin * ax + cos * ay),
        );
    }
  }
}
