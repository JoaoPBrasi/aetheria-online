export const QUARRY_STUDY = {
  sourceX: 67,
  sourceY: 0,
  x: 53,
  y: 0,
  w: 29,
  h: 22,
};

// Silhueta das camadas mina e mount do estudo Tiled, na grade da pedreira.
export const QUARRY_CLIFF = [
  '#############################',
  '#############################',
  '#############################',
  '#############################',
  '############.......##########',
  '###########...............#..',
  '.##########..................',
  '....######...................',
] as const;

export const QUARRY_MINE = {
  x: QUARRY_STUDY.x + 25,
  y: QUARRY_STUDY.y,
  w: 3,
  h: 6,
};

// IDs persistidos e recortes dos veios nos layers rocks e minerios.
export const QUARRY_NODES = [
  { id: 'quarry-ore-69-13', kind: 'ore', x: 79, y: 5, w: 2, h: 2 },
  { id: 'quarry-ore-71-14', kind: 'ore', x: 86, y: 6, w: 2, h: 2 },
  { id: 'quarry-ore-63-6', kind: 'ore', x: 78, y: 7, w: 2, h: 3 },
  { id: 'quarry-ore-67-9', kind: 'ore', x: 87, y: 8, w: 2, h: 3 },
  { id: 'quarry-ore-63-12', kind: 'ore', x: 79, y: 15, w: 2, h: 3 },
  { id: 'quarry-rock-67-6', kind: 'rock', x: 76, y: 8, w: 2, h: 3 },
  { id: 'quarry-rock-72-6', kind: 'rock', x: 80, y: 9, w: 2, h: 3 },
  { id: 'quarry-rock-62-9', kind: 'rock', x: 85, y: 10, w: 2, h: 3 },
  { id: 'quarry-rock-69-10', kind: 'rock', x: 90, y: 9, w: 2, h: 3 },
  { id: 'quarry-rock-65-12', kind: 'rock', x: 79, y: 12, w: 2, h: 3 },
] as const;
