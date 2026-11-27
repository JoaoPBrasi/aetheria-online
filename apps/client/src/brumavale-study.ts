import Phaser from 'phaser';

interface TileSet {
  name: string;
  firstgid: number;
  tilewidth: number;
  tileheight: number;
  tilecount: number;
  columns: number;
  image: string;
  spacing: number;
  margin: number;
}
interface MapObject {
  gid?: number;
  x: number;
  y: number;
  width?: number;
  height?: number;
  rotation?: number;
  visible?: boolean;
  name?: string;
}
interface StudyLayer {
  name: string;
  type: string;
  offsetx: number;
  offsety: number;
  opacity: number;
  visible: boolean;
  data?: number[];
  objects?: MapObject[];
}
interface StudyMap {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  tilesets: TileSet[];
  layers: StudyLayer[];
  study: {
    spawn: { x: number; y: number };
    animations: Record<string, { gid: number; duration: number }[]>;
  };
}
interface AnimationTargets {
  frames: { gid: number; duration: number }[];
  tiles: Phaser.Tilemaps.Tile[];
  sprites: Phaser.GameObjects.Sprite[];
  current: number;
}
const root = '/maps/brumavale-study/';
const status = document.getElementById('status')!;

/** Camadas que bloqueiam a passagem do personagem (construções, rochas, minérios, águas, blocos) */
const SOLID_LAYERS = new Set<string>([
  'centro brumavale/taverna',
  'centro brumavale/casa do mestre ferreiro',
  'centro brumavale/rochas',
  'campo de mineração/rocks',
  'campo de mineração/mount',
  'centro brumavale/minerio',
  'campo de mineração/minerios',
  'ground/water',
  'campo de mineração/mina',
  'centro brumavale/Camada de Blocos 20',
  'spots de orc/Camada de Blocos 25',
  'spots de orc/bonfire',
]);

/** Camadas de terreno base e estradas com profundidade fixa negativa (-10 a -3) */
const GROUND_DEPTHS: Record<string, number> = {
  'ground/base_ground': -10,
  'ground/water': -9,
  'centro brumavale/base vila': -8,
  'campo de mineração/ground_mina': -8,
  'campo de mineração/borda': -7,
  'centro brumavale/vegetacion': -6,
  'spots de orc/assentamento orc': -5,
  'spots de orc/base orcs': -4,
  'spots de orc/Camada de Blocos 25': -3,
};

export class BrumavaleStudy extends Phaser.Scene {
  private studyData!: StudyMap;
  private map!: Phaser.Tilemaps.Tilemap;
  hero!: Phaser.GameObjects.Sprite;
  private keys!: Record<
    | 'W'
    | 'A'
    | 'S'
    | 'D'
    | 'UP'
    | 'DOWN'
    | 'LEFT'
    | 'RIGHT'
    | 'SHIFT'
    | 'M'
    | 'R',
    Phaser.Input.Keyboard.Key
  >;
  private animated = new Map<number, AnimationTargets>();
  private cloudLayers: Phaser.Tilemaps.TilemapLayer[] = [];
  private clouds = true;
  private overview = false;
  private facing = 'down';
  private hudAt = 0;
  private mapWidth = 0;
  private mapHeight = 0;
  private mapTilesX = 0;
  private mapTilesY = 0;
  private collisionGrid!: Uint8Array;
  preload() {
    this.load.json('brumavale-study-data', root + 'brumavale.tmj');
    this.load.atlas(
      'study-rogue',
      '/sprites/rogue/rogue-atlas-v2.png',
      '/sprites/rogue/rogue-atlas-v2.json',
    );
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      status.textContent = `Falha ao carregar ${file.key}. Reimporte o mapa e recarregue a página.`;
    });
  }
  create() {
    this.studyData = this.cache.json.get('brumavale-study-data') as StudyMap;
    if (!this.studyData) {
      status.textContent = 'O mapa não foi importado.';
      return;
    }
    this.load.tilemapTiledJSON('brumavale-study', root + 'brumavale.tmj');
    for (const set of this.studyData.tilesets)
      this.load.image(set.name, root + set.image);
    this.load.once('complete', () => this.build());
    this.load.start();
  }
  private frame(gid: number) {
    const index = (gid >>> 0) & 0x1fffffff;
    const set = this.studyData.tilesets.find(
      (s) => index >= s.firstgid && index < s.firstgid + s.tilecount,
    );
    if (!set) throw Error(`Tile ${index} sem tileset`);
    const local = index - set.firstgid,
      key = `tile-${local}`;
    const texture = this.textures.get(set.name);
    if (!texture.has(key))
      texture.add(
        key,
        0,
        set.margin + (local % set.columns) * (set.tilewidth + set.spacing),
        set.margin +
          Math.floor(local / set.columns) * (set.tileheight + set.spacing),
        set.tilewidth,
        set.tileheight,
      );
    return { set, key };
  }
  private targets(gid: number) {
    if (!this.animated.has(gid))
      this.animated.set(gid, {
        frames: this.studyData.study.animations[gid]!,
        tiles: [],
        sprites: [],
        current: -1,
      });
    return this.animated.get(gid)!;
  }
  private build() {
    this.map = this.make.tilemap({ key: 'brumavale-study' });
    const sets = this.studyData.tilesets
      .map((s) => this.map.addTilesetImage(s.name, s.name))
      .filter((s): s is Phaser.Tilemaps.Tileset => s !== null);
    this.mapWidth = this.map.widthInPixels;
    this.mapHeight = this.map.heightInPixels;
    this.mapTilesX = this.studyData.width;
    this.mapTilesY = this.studyData.height;

    // Inicializa grade de colisão 130x130 (Uint8Array de consulta O(1))
    this.collisionGrid = new Uint8Array(this.mapTilesX * this.mapTilesY);
    this.studyData.layers.forEach((source) => {
      if (
        source.type === 'tilelayer' &&
        SOLID_LAYERS.has(source.name) &&
        source.data
      ) {
        for (let i = 0; i < source.data.length; i++) {
          if (source.data[i]! > 0) {
            this.collisionGrid[i] = 1;
          }
        }
      }
    });

    this.studyData.layers.forEach((source, order) => {
      if (source.type === 'tilelayer') {
        const layer = this.map.createLayer(source.name, sets);
        if (!layer) return;

        let layerDepth: number;
        if (/nuvens/i.test(source.name)) {
          layerDepth = 20000 + order;
          this.cloudLayers.push(layer);
        } else if (source.name in GROUND_DEPTHS) {
          layerDepth = GROUND_DEPTHS[source.name]!;
        } else {
          // Camadas com estruturas elevadas, decorações, montanhas e construções:
          // profundidade visual baseada na base inferior (maxY) dos tiles desenhados
          let maxY = 0;
          if (source.data) {
            for (let i = 0; i < source.data.length; i++) {
              if (source.data[i]! > 0) {
                const ty = Math.floor(i / this.mapTilesX);
                if (ty > maxY) maxY = ty;
              }
            }
          }
          layerDepth = (maxY + 1) * 16;
        }

        layer
          .setDepth(layerDepth)
          .setAlpha(source.opacity)
          .setVisible(source.visible)
          .setCullPadding(16, 16);

        layer.forEachTile((tile) => {
          if (this.studyData.study.animations[tile.index])
            this.targets(tile.index).tiles.push(tile);
        });
      } else if (source.type === 'objectgroup') {
        for (const object of source.objects ?? []) {
          if (!object.gid) continue;
          const gid = (object.gid >>> 0) & 0x1fffffff,
            { set, key } = this.frame(gid);
          const spriteY = object.y + source.offsety;
          const sprite = this.add
            .sprite(
              object.x + source.offsetx,
              spriteY,
              set.name,
              key,
            )
            .setOrigin(0, 1)
            .setDepth(spriteY)
            .setAlpha(source.opacity)
            .setVisible(source.visible && (object.visible ?? true));
          sprite
            .setDisplaySize(
              object.width ?? set.tilewidth,
              object.height ?? set.tileheight,
            )
            .setAngle(object.rotation ?? 0);
          sprite.setFlip(
            !!((object.gid >>> 0) & 0x80000000),
            !!((object.gid >>> 0) & 0x40000000),
          );
          if (this.studyData.study.animations[gid])
            this.targets(gid).sprites.push(sprite);
        }
      }
    });
    for (const direction of ['down', 'right', 'up', 'left'])
      for (const action of ['idle', 'walk']) {
        this.anims.create({
          key: `study-${action}-${direction}`,
          frames: Array.from({ length: action === 'idle' ? 4 : 6 }, (_, n) => ({
            key: 'study-rogue',
            frame: `rogue-${action}-${direction}-${n}`,
          })),
          frameRate: action === 'idle' ? 6 : 10,
          repeat: -1,
        });
      }
    const spawn = this.studyData.study.spawn;
    this.hero = this.add
      .sprite(spawn.x, spawn.y, 'study-rogue', 'rogue-idle-down-0')
      .setOrigin(0.5, 0.75)
      .setDepth(spawn.y);
    this.keys = this.input.keyboard!.addKeys(
      'W,A,S,D,UP,DOWN,LEFT,RIGHT,SHIFT,M,R',
    ) as typeof this.keys;
    const camera = this.cameras.main;
    camera
      .setBounds(0, 0, this.mapWidth, this.mapHeight)
      .setZoom(2)
      .startFollow(this.hero, true, 1, 1);
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const point = camera.getWorldPoint(pointer.x, pointer.y);
      const targetX = Phaser.Math.Clamp(point.x, 8, this.mapWidth - 8);
      const targetY = Phaser.Math.Clamp(point.y, 12, this.mapHeight - 4);
      if (this.canMoveTo(targetX, targetY)) {
        this.hero.setPosition(targetX, targetY);
        this.hero.setDepth(targetY);
        if (this.overview) this.toggleOverview();
      }
    });
    document.getElementById('overview')!.onclick = () => this.toggleOverview();
    document.getElementById('zoom')!.onclick = () => {
      if (this.overview) this.toggleOverview();
      camera.setZoom(camera.zoom === 2 ? 3 : 2);
      document.getElementById('zoom')!.textContent = `Zoom ${camera.zoom}×`;
    };
    document.getElementById('clouds')!.onclick = () => {
      this.clouds = !this.clouds;
      for (const layer of this.cloudLayers) layer.setVisible(this.clouds);
      document
        .getElementById('clouds')!
        .setAttribute('aria-pressed', String(this.clouds));
    };
    this.scale.on('resize', () => {
      if (this.overview) this.fitMap();
    });
    Object.assign(document.getElementById('game')!, { studyScene: this });
    status.textContent =
      'Pronto · 130 × 130 tiles · Exploração local · Colisões ativas com deslizamento suave';
  }
  private fitMap() {
    this.cameras.main
      .stopFollow()
      .removeBounds()
      .setZoom(
        Math.min(
          this.scale.width / this.mapWidth,
          this.scale.height / this.mapHeight,
        ),
      )
      .centerOn(this.mapWidth / 2, this.mapHeight / 2);
  }
  private toggleOverview() {
    this.overview = !this.overview;
    if (this.overview) this.fitMap();
    else
      this.cameras.main
        .setBounds(0, 0, this.mapWidth, this.mapHeight)
        .setZoom(2)
        .startFollow(this.hero, true, 1, 1);
    document.getElementById('overview')!.textContent = this.overview
      ? 'Voltar ao personagem'
      : 'Visão geral';
  }

  /** Retorna se a coordenada de tile contém colisão sólida ou está fora dos limites do mapa */
  private isBlocked(tileX: number, tileY: number): boolean {
    if (
      tileX < 0 ||
      tileX >= this.mapTilesX ||
      tileY < 0 ||
      tileY >= this.mapTilesY
    ) {
      return true;
    }
    return this.collisionGrid[tileY * this.mapTilesX + tileX] === 1;
  }

  /**
   * Verifica passabilidade para o hitbox das botas / base do herói (10x8 px).
   * Permite folga para navegar corredores e passagens estreitas de 16 px.
   */
  private canMoveTo(x: number, y: number): boolean {
    const halfWidth = 5;
    const topOffset = -4;
    const bottomOffset = 4;

    const left = x - halfWidth;
    const right = x + halfWidth;
    const top = y + topOffset;
    const bottom = y + bottomOffset;

    if (
      left < 0 ||
      right >= this.mapWidth ||
      top < 0 ||
      bottom >= this.mapHeight
    ) {
      return false;
    }

    const minTileX = Math.floor(left / 16);
    const maxTileX = Math.floor(right / 16);
    const minTileY = Math.floor(top / 16);
    const maxTileY = Math.floor(bottom / 16);

    for (let ty = minTileY; ty <= maxTileY; ty++) {
      for (let tx = minTileX; tx <= maxTileX; tx++) {
        if (this.isBlocked(tx, ty)) {
          return false;
        }
      }
    }

    return true;
  }

  /**
   * Movimentação com deslizamento suave de eixos: se colidir em diagonal ou em uma parede,
   * permite continuar deslizando ao longo do eixo desimpedido.
   */
  private moveWithSliding(
    currX: number,
    currY: number,
    moveX: number,
    moveY: number,
  ): { x: number; y: number } {
    // 1. Caminho direto livre
    if (this.canMoveTo(currX + moveX, currY + moveY)) {
      return { x: currX + moveX, y: currY + moveY };
    }

    // 2. Deslizamento suave nos eixos individuais
    const canX = moveX !== 0 && this.canMoveTo(currX + moveX, currY);
    const canY = moveY !== 0 && this.canMoveTo(currX, currY + moveY);

    if (canX && !canY) {
      return { x: currX + moveX, y: currY };
    }
    if (!canX && canY) {
      return { x: currX, y: currY + moveY };
    }
    if (canX && canY) {
      // Em cantos diagonais onde ambos os eixos isolados são livres mas a quina colide,
      // desliza pelo eixo de maior deslocamento pretendido
      if (Math.abs(moveX) >= Math.abs(moveY)) {
        return { x: currX + moveX, y: currY };
      }
      return { x: currX, y: currY + moveY };
    }

    // Ambos eixos bloqueados (canto/quina)
    return { x: currX, y: currY };
  }

  update(time: number, delta: number) {
    if (!this.hero) return;
    const k = this.keys,
      dx =
        Number(k.D.isDown || k.RIGHT.isDown) -
        Number(k.A.isDown || k.LEFT.isDown),
      dy =
        Number(k.S.isDown || k.DOWN.isDown) - Number(k.W.isDown || k.UP.isDown);

    const speed = (k.SHIFT.isDown ? 200 : 100) * (Math.min(delta, 50) / 1000);
    const move = new Phaser.Math.Vector2(dx, dy).normalize().scale(speed);

    if (move.x !== 0 || move.y !== 0) {
      // Sub-stepping com passos de 2px para encaixe perfeito nas bordas de colisão
      const distance = Math.hypot(move.x, move.y);
      const stepSize = 2;
      const steps = Math.max(1, Math.ceil(distance / stepSize));
      const stepX = move.x / steps;
      const stepY = move.y / steps;

      let currentX = this.hero.x;
      let currentY = this.hero.y;

      for (let s = 0; s < steps; s++) {
        const next = this.moveWithSliding(currentX, currentY, stepX, stepY);
        if (next.x === currentX && next.y === currentY) break;
        currentX = next.x;
        currentY = next.y;
      }

      this.hero.setPosition(
        Phaser.Math.Clamp(currentX, 8, this.mapWidth - 8),
        Phaser.Math.Clamp(currentY, 12, this.mapHeight - 4),
      );
      // Y-Sorting dinâmico: profundidade atualizada a cada frame de movimento
      this.hero.setDepth(this.hero.y);
    }

    if (dx) this.facing = dx > 0 ? 'right' : 'left';
    else if (dy) this.facing = dy > 0 ? 'down' : 'up';
    this.hero.play(`study-${dx || dy ? 'walk' : 'idle'}-${this.facing}`, true);

    if (Phaser.Input.Keyboard.JustDown(k.M)) this.toggleOverview();
    if (Phaser.Input.Keyboard.JustDown(k.R)) {
      this.hero.setPosition(
        this.studyData.study.spawn.x,
        this.studyData.study.spawn.y,
      );
      this.hero.setDepth(this.studyData.study.spawn.y);
      if (this.overview) this.toggleOverview();
    }
    for (const target of this.animated.values()) {
      const total = target.frames.reduce((sum, f) => sum + f.duration, 0);
      let elapsed = time % total;
      let selected = target.frames[0]!;
      for (const frame of target.frames) {
        selected = frame;
        if (elapsed < frame.duration) break;
        elapsed -= frame.duration;
      }
      if (selected.gid === target.current) continue;
      target.current = selected.gid;
      for (const tile of target.tiles) tile.index = selected.gid;
      if (target.sprites.length) {
        const { set, key } = this.frame(selected.gid);
        for (const sprite of target.sprites) sprite.setTexture(set.name, key);
      }
    }
    if (time > this.hudAt) {
      status.textContent = `Brumavale · ${Math.round(this.hero.x)}, ${Math.round(this.hero.y)} · Profundidade: ${Math.round(this.hero.depth)} · Colisões ativas`;
      this.hudAt = time + 250;
    }
  }
}
new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  backgroundColor: '#273d28',
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  scene: BrumavaleStudy,
});
