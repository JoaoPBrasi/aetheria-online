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
    this.studyData.layers.forEach((source, order) => {
      if (source.type === 'tilelayer') {
        const layer = this.map.createLayer(source.name, sets);
        if (!layer) return;
        layer
          .setDepth(order)
          .setAlpha(source.opacity)
          .setVisible(source.visible)
          .setCullPadding(16, 16);
        if (/nuvens/i.test(source.name)) {
          layer.setDepth(20000);
          this.cloudLayers.push(layer);
        }
        layer.forEachTile((tile) => {
          if (this.studyData.study.animations[tile.index])
            this.targets(tile.index).tiles.push(tile);
        });
      } else if (source.type === 'objectgroup') {
        for (const object of source.objects ?? []) {
          if (!object.gid) continue;
          const gid = (object.gid >>> 0) & 0x1fffffff,
            { set, key } = this.frame(gid);
          const sprite = this.add
            .sprite(
              object.x + source.offsetx,
              object.y + source.offsety,
              set.name,
              key,
            )
            .setOrigin(0, 1)
            .setDepth(order)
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
      .setDepth(10000);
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
      this.hero.setPosition(
        Phaser.Math.Clamp(point.x, 8, this.mapWidth - 8),
        Phaser.Math.Clamp(point.y, 12, this.mapHeight - 4),
      );
      if (this.overview) this.toggleOverview();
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
      'Pronto · 130 × 130 tiles · Exploração local · Colisões ainda não definidas no mapa';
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
  update(time: number, delta: number) {
    if (!this.hero) return;
    const k = this.keys,
      dx =
        Number(k.D.isDown || k.RIGHT.isDown) -
        Number(k.A.isDown || k.LEFT.isDown),
      dy =
        Number(k.S.isDown || k.DOWN.isDown) - Number(k.W.isDown || k.UP.isDown);
    const move = new Phaser.Math.Vector2(dx, dy)
      .normalize()
      .scale(((k.SHIFT.isDown ? 200 : 100) * Math.min(delta, 50)) / 1000);
    this.hero.setPosition(
      Phaser.Math.Clamp(this.hero.x + move.x, 8, this.mapWidth - 8),
      Phaser.Math.Clamp(this.hero.y + move.y, 12, this.mapHeight - 4),
    );
    if (dx) this.facing = dx > 0 ? 'right' : 'left';
    else if (dy) this.facing = dy > 0 ? 'down' : 'up';
    this.hero.play(`study-${dx || dy ? 'walk' : 'idle'}-${this.facing}`, true);
    if (Phaser.Input.Keyboard.JustDown(k.M)) this.toggleOverview();
    if (Phaser.Input.Keyboard.JustDown(k.R)) {
      this.hero.setPosition(
        this.studyData.study.spawn.x,
        this.studyData.study.spawn.y,
      );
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
      status.textContent = `Brumavale · ${Math.round(this.hero.x)}, ${Math.round(this.hero.y)} · Exploração local · Sem colisões autoradas`;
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
