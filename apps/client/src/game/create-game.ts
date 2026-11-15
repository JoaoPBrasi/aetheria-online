import Phaser from 'phaser';
import { WorldScene } from './scenes/world-scene';
export function createGame(parent: HTMLElement) {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: '100%',
    height: '100%',
    backgroundColor: '#142521',
    pixelArt: true,
    roundPixels: true,
    scale: {
      mode: Phaser.Scale.RESIZE,
    },
    scene: [WorldScene],
    audio: { noAudio: true },
  });
}
