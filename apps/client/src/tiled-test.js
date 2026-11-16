import Phaser from 'phaser';

const root = '/maps/tiled-test/';
const sources = ['estudo de mapa', 'floresta'];
const maps = await Promise.all(sources.map(async name => {
  const response = await fetch(`${root}${name}.tmj`);
  if (!response.ok) throw new Error(`Não foi possível carregar ${name}`);
  return response.json();
}));

class TiledTest extends Phaser.Scene {
  preload() {
    maps.forEach((map, i) => {
      this.load.tilemapTiledJSON(`map-${i}`, `${root}${sources[i]}.tmj`);
      map.tilesets.forEach(t => this.load.image(`${i}-${t.name}`, root + t.image));
    });
    this.load.atlas('hero', '/sprites/warrior/warrior-atlas.png', '/sprites/warrior/warrior-atlas.json');
    this.load.on('loaderror', file => { document.querySelector('#status').textContent = `Falha ao carregar ${file.url}`; });
  }
  create() {
    for (const direction of ['down', 'up', 'left', 'right']) {
      for (const action of ['idle', 'walk']) {
        const names = this.textures.get('hero').getFrameNames().filter(n => n.startsWith(`warrior-${action}-${direction}-`));
        this.anims.create({key:`${action}-${direction}`, frames:names.map(frame => ({key:'hero',frame})), frameRate: action === 'walk' ? 10 : 6, repeat:-1});
      }
    }
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,E,C,R');
    document.querySelector('#study').onclick = () => this.openMap(0);
    document.querySelector('#forest').onclick = () => this.openMap(1);
    this.openMap(0);
  }
  openMap(index) {
    this.children.removeAll(true);
    this.map?.destroy();
    this.index = index;
    const data = maps[index];
    this.map = this.make.tilemap({key:`map-${index}`});
    const tilesets = data.tilesets.map(t => this.map.addTilesetImage(t.name, `${index}-${t.name}`));
    data.layers.filter(l => l.type === 'tilelayer').forEach((l, n) => this.map.createLayer(l.name, tilesets).setDepth(n));
    this.obstacles = data.layers.filter(l => l.name === 'colisões').flatMap(l => l.objects).map(o => {
      if (o.polygon) return new Phaser.Geom.Polygon(o.polygon.map(p => ({x:o.x+p.x, y:o.y+p.y})));
      return new Phaser.Geom.Polygon([{x:o.x,y:o.y},{x:o.x+o.width,y:o.y},{x:o.x+o.width,y:o.y+o.height},{x:o.x,y:o.y+o.height}]);
    });
    const entry = data.layers.flatMap(l => l.objects ?? []).find(o => o.name === (index ? 'EntradaDaTrilha' : 'Inicio do jogador'));
    this.hero = this.add.sprite(Math.max(16, entry?.x ?? 112), entry?.y ?? 112, 'hero', 'warrior-idle-down-0').setOrigin(.5,.75).setDepth(20);
    this.direction = 'down';
    this.portal = index ? new Phaser.Geom.Rectangle(0,144,32,32) : new Phaser.Geom.Rectangle(240,192,16,32);
    this.add.rectangle(this.portal.centerX,this.portal.centerY,this.portal.width,this.portal.height,0xe7c46b,.2).setStrokeStyle(1,0xffdc89).setDepth(21);
    this.debug = this.add.graphics().setDepth(30).setVisible(false).lineStyle(1,0xff4444);
    for (const polygon of this.obstacles) this.debug.strokePoints(polygon.points,true);
    document.querySelector('#map-name').textContent = sources[index];
  }
  blocked(x,y) {
    if (x < 5 || y < 8 || x > 635 || y > 476) return true;
    const feet = new Phaser.Geom.Rectangle(x-4,y-3,8,6);
    return this.obstacles.some(p => Phaser.Geom.Polygon.Contains(p,x,y) || p.points.some((point,index) => {
      const next=p.points[(index+1)%p.points.length];
      return Phaser.Geom.Intersects.LineToRectangle(new Phaser.Geom.Line(point.x,point.y,next.x,next.y),feet);
    }));
  }
  update(_time, delta) {
    if (!this.hero) return;
    const k=this.keys;
    const dx=Number(k.D.isDown||k.RIGHT.isDown)-Number(k.A.isDown||k.LEFT.isDown);
    const dy=Number(k.S.isDown||k.DOWN.isDown)-Number(k.W.isDown||k.UP.isDown);
    const movement=new Phaser.Math.Vector2(dx,dy).normalize().scale(75*Math.min(delta,50)/1000);
    if (!this.blocked(this.hero.x+movement.x,this.hero.y)) this.hero.x+=movement.x;
    if (!this.blocked(this.hero.x,this.hero.y+movement.y)) this.hero.y+=movement.y;
    if (dx) this.direction=dx>0?'right':'left'; else if(dy) this.direction=dy>0?'down':'up';
    this.hero.play(`${dx||dy?'walk':'idle'}-${this.direction}`,true);
    if (Phaser.Input.Keyboard.JustDown(k.C)) this.debug.setVisible(!this.debug.visible);
    if (Phaser.Input.Keyboard.JustDown(k.R)) this.openMap(this.index);
    if (Phaser.Input.Keyboard.JustDown(k.E) && Phaser.Geom.Rectangle.Contains(this.portal,this.hero.x,this.hero.y)) this.openMap(1-this.index);
  }
}
new Phaser.Game({type:Phaser.AUTO,parent:'game',width:640,height:480,pixelArt:true,backgroundColor:'#253d25',scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_HORIZONTALLY},scene:TiledTest});
