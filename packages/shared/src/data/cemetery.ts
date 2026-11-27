import { TILE_SIZE } from '../constants/index.js';

export const CEMETERY_ANCHOR = { x: 327, y: 2679 };

export const CEMETERY = {
  x: Math.floor(CEMETERY_ANCHOR.x / TILE_SIZE) - 8,
  y: Math.floor(CEMETERY_ANCHOR.y / TILE_SIZE) - 8,
  rows: [
    'P###############P',
    '#......:::......#',
    '#......:::......#',
    '#......:::......#',
    '#:::::::::::::::#',
    '#.gg.gg:::gg.gg.#',
    '#.gg.gg:::gg.gg.#',
    '#......:::......#',
    '#.gg.gg:::gg.gg.#',
    '#.gg.gg:::gg.gg.#',
    '#:::::::::::::::#',
    '#.gg.gg:::gg.gg.#',
    '#.gg.gg:::gg.gg.#',
    '#......:::......#',
    '#......:::......#',
    '#......:::......#',
    'P#####P:::P#####P',
  ],
} as const;

// Margem sem árvores para circular em torno da cerca, inclusive a oeste.
export const CEMETERY_CLEARANCE = {
  x: CEMETERY.x - 2,
  y: CEMETERY.y - 2,
  w: 22,
  h: 26,
};

export function cemeteryPosition(column: number, row: number) {
  return {
    x: (CEMETERY.x + column + 0.5) * TILE_SIZE,
    y: (CEMETERY.y + row + 0.5) * TILE_SIZE,
  };
}
