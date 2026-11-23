import Phaser from 'phaser';
import type { RogueAnimation, WeaponId } from '@aetheria/shared';
import { RoguePlayer } from './game/characters/RoguePlayer';
import type { RogueSequences } from './game/characters/RogueAnimations';
import type { Facing } from './game/characters/animation';
const select = (id: string) => document.getElementById(id) as HTMLSelectElement;
export class RogueLab extends Phaser.Scene {
  actor?: RoguePlayer;
  preload() {
    this.load.atlas(
      'rogue-art',
      '/sprites/rogue/rogue-atlas-v2.png',
      '/sprites/rogue/rogue-atlas-v2.json',
    );
    this.load.json('rogue-atlas-data', '/sprites/rogue/rogue-atlas-v2.json');
    this.load.image('rogue-wood-sheet', '/sprites/rogue/wood-weapons.png');
    this.load.image('rogue-bone-sheet', '/sprites/rogue/bone-weapons.png');
  }
  create() {
    this.add.grid(320, 240, 640, 480, 32, 32, 0x22352b, 1, 0x3e4c38, 0.5);
    const parent = this.add.container(320, 290).setScale(3);
    this.actor = new RoguePlayer(this, parent);
    const sequences = (
      this.cache.json.get('rogue-atlas-data') as { animations: RogueSequences }
    ).animations;
    const actions = [
      ...new Set(
        Object.keys(sequences).map((key) =>
          key.replace(/-(down|up|left|right)$/, ''),
        ),
      ),
    ];
    for (const action of actions)
      select('action').add(
        new Option(
          action +
            (['idle', 'run', 'death'].includes(action)
              ? ' · original'
              : ' · adaptação'),
          action,
        ),
      );
    const play = () =>
      this.actor?.gesture(
        select('action').value as RogueAnimation,
        this.time.now,
        undefined,
        select('facing').value as Facing,
      );
    document.getElementById('play')!.onclick = play;
    select('action').onchange = play;
    select('weapon').onchange = () =>
      this.actor?.setWeapon((select('weapon').value as WeaponId) || undefined);
    document.getElementById('hit')!.onclick = () => {
      if (this.actor) this.actor.health = Math.max(1, this.actor.health - 5);
    };
    document.getElementById('death')!.onclick = () => {
      if (this.actor) this.actor.health = this.actor.health ? 0 : 100;
    };
    Object.assign(document.getElementById('game')!, { rogueScene: this });
    document.getElementById('status')!.textContent =
      `Pronto · ${actions.length} ações · ${Object.keys(sequences).length} sequências`;
    // Inspeção de QA via cena Phaser, sem estado de gameplay persistente.
  }
  update(time: number) {
    this.actor?.update(time, 0, select('facing').value as Facing);
  }
}
new Phaser.Game({
  type: Phaser.AUTO,
  width: 640,
  height: 480,
  parent: 'game',
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  scale: { mode: Phaser.Scale.FIT },
  scene: RogueLab,
});
