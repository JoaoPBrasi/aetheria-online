import type Phaser from 'phaser';

// Glifos originais. Cada valor descreve uma linha de até cinco pixels.
const glyphs = {
  '0': [14, 27, 27, 27, 27, 27, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 27, 3, 6, 12, 24, 31],
  '3': [30, 3, 3, 14, 3, 27, 14],
  '4': [6, 14, 22, 22, 31, 6, 6],
  '5': [31, 24, 24, 30, 3, 27, 14],
  '6': [14, 24, 24, 30, 27, 27, 14],
  '7': [31, 3, 3, 6, 12, 12, 12],
  '8': [14, 27, 27, 14, 27, 27, 14],
  '9': [14, 27, 27, 15, 3, 3, 14],
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [15, 16, 16, 16, 16, 16, 15],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  I: [14, 4, 4, 4, 4, 4, 14],
  Í: [2, 4, 0, 14, 4, 4, 14],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  '-': [0, 0, 0, 14, 0, 0, 0],
  '−': [0, 0, 0, 31, 0, 0, 0],
};

const PALETTE = {
  neutral: ['#fffdf6', '#f4ead7', '#d7bc92'],
  defense: ['#edfbff', '#b9e9ff', '#6cb7ed'],
  counter: ['#ebfffd', '#99f1e8', '#43c7cf'],
  finisher: ['#fff5c6', '#ffe095', '#e8a752'],
  critical: ['#fff5b6', '#ffc455', '#ff823b'],
  received: ['#ffe2da', '#ffab98', '#ef6961'],
} as const;
const INK_BAND = [0, 0, 1, 1, 1, 2, 2] as const;

export type DamageInk = keyof typeof PALETTE;
const GLYPH_HEIGHT = 7;
const TILE = 10;
const COLS = 10;

/** O degradê segue linhas inteiras da grade, com contorno separado. */
export function damageText(
  scene: Phaser.Scene,
  value: string,
  ink: DamageInk,
  scale: number,
) {
  const key = 'arena-pixel-damage-' + ink;
  if (!scene.cache.bitmapFont.has(key)) {
    const symbols = Object.entries(glyphs);
    const width = COLS * TILE;
    const height = Math.ceil(symbols.length / COLS) * TILE;
    const texture = scene.textures.createCanvas(key, width, height)!;
    const ctx = texture.getContext();
    // O motor usa xAdvance para posicionar o próximo glifo.
    type Character =
      Phaser.Types.GameObjects.BitmapText.BitmapFontCharacterData & {
        xAdvance: number;
      };
    const chars: Record<number, Character> = {};

    symbols.forEach(([symbol, rows], index) => {
      const x = (index % COLS) * TILE;
      const y = Math.floor(index / COLS) * TILE;
      const dots = rows.flatMap((row, dy) => {
        const points = [];
        for (let dx = 0; dx < 5; dx++) {
          if (row & (1 << (4 - dx))) points.push({ dx, dy });
        }
        return points;
      });
      const left = Math.min(...dots.map((dot) => dot.dx));
      const right = Math.max(...dots.map((dot) => dot.dx));
      const glyphWidth = right - left + 1;
      const framedWidth = glyphWidth + 2;
      const framedHeight = GLYPH_HEIGHT + 2;
      ctx.fillStyle = '#141a20';
      for (const { dx, dy } of dots) ctx.fillRect(x + dx - left, y + dy, 3, 3);
      for (const { dx, dy } of dots) {
        ctx.fillStyle = PALETTE[ink][INK_BAND[dy]!];
        ctx.fillRect(x + dx - left + 1, y + dy + 1, 1, 1);
      }
      chars[symbol.charCodeAt(0)] = {
        x,
        y,
        width: framedWidth,
        height: framedHeight,
        centerX: Math.floor(framedWidth / 2),
        centerY: Math.floor(framedHeight / 2),
        xOffset: 0,
        yOffset: 0,
        xAdvance: glyphWidth + (/^[0-9]$/.test(symbol) ? 3 : 2),
        u0: x / width,
        v0: y / height,
        u1: (x + framedWidth) / width,
        v1: (y + framedHeight) / height,
        data: {},
        kerning: {},
      };
    });
    texture.refresh();
    scene.cache.bitmapFont.add(key, {
      texture: key,
      frame: null,
      data: {
        font: key,
        size: GLYPH_HEIGHT,
        lineHeight: GLYPH_HEIGHT + 2,
        retroFont: true,
        chars,
      },
    });
  }

  return scene.add.bitmapText(0, 0, key, value, GLYPH_HEIGHT * scale);
}
