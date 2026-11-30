import type { Cosmetics } from '@aetheria/shared';
import { rogueMaterial } from '@aetheria/shared';
import type { RogueSequences } from './RogueAnimations';
import { MAGE_ATLAS_PATH, mageAppearance, mageSheetPath, type MageSequences } from './MageAnimations';
import { WARRIOR_ATLAS_PATH, warriorSheetPath } from './WarriorAnimations';
const weaponPreviews = new Map<
  string,
  Promise<{ image: HTMLImageElement; sequences: RogueSequences }>
>();
export function loadRogueWeaponPreview(weapon?: string) {
  const material = rogueMaterial(weapon);
  if (!material) return Promise.resolve(undefined);
  if (!weaponPreviews.has(material))
    weaponPreviews.set(
      material,
      (async () => {
        const image = new Image();
        image.src = `/sprites/rogue/${material}-weapons.png`;
        const [response] = await Promise.all([
          fetch('/sprites/rogue/rogue-atlas-v2.json'),
          image.decode(),
        ]);
        if (!response.ok) throw new Error('Não foi possível carregar a arma.');
        const atlas = (await response.json()) as { animations: RogueSequences };
        return { image, sequences: atlas.animations };
      })().catch((error) => {
        weaponPreviews.delete(material);
        throw error;
      }),
    );
  return weaponPreviews.get(material)!;
}
import { appearanceLayers } from './animation';
type Frame = { frame: { x: number; y: number; w: number; h: number } };
type PortraitArt = { image: HTMLImageElement; frames: Record<string, Frame>; animations?: MageSequences };
let loading:
  | Promise<PortraitArt>
  | undefined;
let rogueLoading: typeof loading;
const mageLoading = new Map<string, Promise<PortraitArt>>();
const warriorLoading = new Map<string, Promise<PortraitArt>>();
export function loadPortraitArt(characterClass?: string | boolean, gender?: string) {
  const className =
    typeof characterClass === 'string'
      ? characterClass
      : characterClass
        ? 'rogue'
        : undefined;
  if (className === 'rogue') {
    if (!rogueLoading)
      rogueLoading = (async () => {
        const image = new Image();
        image.src = '/sprites/rogue/rogue-atlas-v2.png';
        const [response] = await Promise.all([
          fetch('/sprites/rogue/rogue-atlas-v2.json'),
          image.decode(),
        ]);
        if (!response.ok)
          throw new Error('Não foi possível carregar o Ladino.');
        return {
          image,
          frames: (await response.json()).frames as Record<string, Frame>,
        };
      })().catch((error) => {
        rogueLoading = undefined;
        throw error;
      });
    return rogueLoading;
  }
  if (className === 'mage') {
    const variant = mageAppearance(gender);
    if (!mageLoading.has(variant))
      mageLoading.set(variant, (async () => {
        const image = new Image();
        image.src = mageSheetPath(variant);
        const [response] = await Promise.all([
          fetch(MAGE_ATLAS_PATH),
          image.decode(),
        ]);
        if (!response.ok) throw new Error('Não foi possível carregar o Mago.');
        const atlas = await response.json() as Omit<PortraitArt, 'image'>;
        return { image, ...atlas };
      })().catch((error) => {
        mageLoading.delete(variant);
        throw error;
      }));
    return mageLoading.get(variant)!;
  }
  if (className === 'warrior') {
    const variant = mageAppearance(gender);
    if (!warriorLoading.has(variant))
      warriorLoading.set(variant, (async () => {
        const image = new Image();
        image.src = warriorSheetPath(variant);
        const [response] = await Promise.all([
          fetch(WARRIOR_ATLAS_PATH),
          image.decode(),
        ]);
        if (!response.ok)
          throw new Error('Não foi possível carregar o Guerreiro.');
        const atlas = await response.json() as Omit<PortraitArt, 'image'>;
        return { image, ...atlas };
      })().catch((error) => {
        warriorLoading.delete(variant);
        throw error;
      }));
    return warriorLoading.get(variant)!;
  }
  if (!loading)
    loading = (async () => {
      const image = new Image();
      image.src = '/sprites/player-atlas.png';
      const [response] = await Promise.all([
        fetch('/maps/player-atlas.json'),
        image.decode(),
      ]);
      if (!response.ok)
        throw new Error('Não foi possível carregar o personagem.');
      return {
        image,
        frames: (await response.json()).frames as Record<string, Frame>,
      };
    })().catch((error) => {
      loading = undefined;
      throw error;
    });
  return loading;
}
/** Canvas multiplication uses the same RGB tint as Phaser; skin and clothes stay separate. */
export function portraitFrames(
  image: HTMLImageElement,
  frames: Record<string, Frame>,
  look: Cosmetics,
  keys: string[],
  characterClass: string | boolean = false,
) {
  const output = document.createElement('canvas');
  output.width = 64 * keys.length;
  output.height = 64;
  const context = output.getContext('2d')!;
  const layerCanvas = document.createElement('canvas');
  layerCanvas.width = layerCanvas.height = 64;
  const layerContext = layerCanvas.getContext('2d')!;
  const isDirectAtlas =
    characterClass === true ||
    characterClass === 'rogue' ||
    characterClass === 'mage' ||
    characterClass === 'warrior';
  for (const [n, key] of keys.entries()) {
    if (isDirectAtlas) {
      const f = frames[key]?.frame;
      if (f) {
        context.drawImage(image, f.x, f.y, 64, 64, n * 64, 0, 64, 64);
      }
      continue;
    }
    for (const { layer, color } of appearanceLayers(look)) {
      const f = frames[`${key}:${layer}`]?.frame;
      if (!f) throw new Error('Quadro do personagem ausente.');
      layerContext.clearRect(0, 0, 64, 64);
      layerContext.drawImage(image, f.x, f.y, 64, 64, 0, 0, 64, 64);
      if (color) {
        const pixels = layerContext.getImageData(0, 0, 64, 64),
          rgb = [1, 3, 5].map((offset) =>
            parseInt(color.slice(offset, offset + 2), 16),
          );
        for (let i = 0; i < pixels.data.length; i += 4)
          for (let c = 0; c < 3; c++)
            pixels.data[i + c] = Math.floor(
              (pixels.data[i + c]! * rgb[c]!) / 255,
            );
        layerContext.putImageData(pixels, 0, 0);
      }
      if (layer === 'base' && look.eyeColor) {
        const eyeRgb = [1, 3, 5].map((offset) =>
          parseInt(look.eyeColor.slice(offset, offset + 2), 16),
        );
        const pixels = layerContext.getImageData(0, 0, 64, 64);
        let modified = false;
        for (let i = 0; i < pixels.data.length; i += 4) {
          // Detecta exatamente a cor original da íris verde (#4CB528 -> RGB: 76, 181, 40)
          if (
            pixels.data[i] === 76 &&
            pixels.data[i + 1] === 181 &&
            pixels.data[i + 2] === 40
          ) {
            pixels.data[i] = eyeRgb[0]!;
            pixels.data[i + 1] = eyeRgb[1]!;
            pixels.data[i + 2] = eyeRgb[2]!;
            modified = true;
          }
        }
        if (modified) {
          layerContext.putImageData(pixels, 0, 0);
        }
      }
      context.drawImage(layerCanvas, n * 64, 0);
    }
  }
  return output;
}
