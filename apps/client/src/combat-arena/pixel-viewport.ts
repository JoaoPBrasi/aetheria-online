import type Phaser from 'phaser';

export const WARRIOR_PIXEL_SCALE = 2;

/** Mantém cada pixel inteiro quando há espaço; em telas menores preserva toda a arena. */
export function pixelViewportZoom(
  availableWidth: number,
  availableHeight: number,
  worldWidth: number,
  worldHeight: number,
) {
  if (
    ![availableWidth, availableHeight, worldWidth, worldHeight].every(
      (value) => Number.isFinite(value) && value > 0,
    )
  )
    return 1;
  const fit = Math.min(
    availableWidth / worldWidth,
    availableHeight / worldHeight,
  );
  return fit >= 1 ? Math.floor(fit) : fit;
}

/** Arredonda só a apresentação; posições de movimento, colisão e reconciliação ficam intactas. */
export function positionPixelArt<
  T extends { setPosition(x: number, y: number): T },
>(object: T, x: number, y: number): T {
  return object.setPosition(Math.round(x), Math.round(y));
}

/** Usar na criação da cena, com Scale.NONE e CENTER_BOTH na configuração do jogo. */
export function installPixelViewport(scene: Phaser.Scene) {
  const parent = scene.game.canvas.parentElement;
  if (!parent) return;
  scene.cameras.main.roundPixels = true;
  const resize = () => {
    if (parent.clientWidth <= 0 || parent.clientHeight <= 0) return;
    const zoom = pixelViewportZoom(
      parent.clientWidth,
      parent.clientHeight,
      scene.scale.gameSize.width,
      scene.scale.gameSize.height,
    );
    if (scene.scale.zoom !== zoom) scene.scale.setZoom(zoom);
    else scene.scale.refresh();
    // O arredondamento das margens evita deslocar o canvas meio pixel no navegador.
    scene.game.canvas.style.marginLeft = `${Math.floor(
      (parent.clientWidth - scene.scale.gameSize.width * zoom) / 2,
    )}px`;
    scene.game.canvas.style.marginTop = `${Math.floor(
      (parent.clientHeight - scene.scale.gameSize.height * zoom) / 2,
    )}px`;
    scene.scale.updateBounds();
    scene.game.canvas.dataset.pixelScale = String(zoom);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(parent);
  resize();
  scene.events.once('shutdown', () => observer.disconnect());
}
