import type { ItemId } from './gameplay.js';
import { cemeteryPosition } from './cemetery.js';

export interface TreasureChest {
  id: string;
  name: string;
  x: number;
  y: number;
  gold: number;
  items: { itemId: ItemId; quantity: number }[];
  description: string;
}

export const CHEST_INTERACTION_RANGE = 76;

export const TREASURE_CHESTS: readonly TreasureChest[] = [
  {
    id: 'chest-cemetery',
    name: 'Baú dos Antigos Fundadores',
    ...cemeteryPosition(8, 5),
    gold: 45,
    items: [
      { itemId: 'forest_amulet', quantity: 1 },
      { itemId: 'bone_fragment', quantity: 3 },
    ],
    description: 'Um baú de ferro fundido repousando sob as sombras do Mausoléu da Vigia.',
  },
  {
    id: 'chest-orcs',
    name: 'Arca de Espólios Orc',
    x: 2640,
    y: 1376,
    gold: 60,
    items: [
      { itemId: 'iron_ingot', quantity: 3 },
      { itemId: 'orc_leather', quantity: 2 },
    ],
    description: 'Uma arca reforçada com tiras de couro e cravos de ferro, repleta de saques recolhidos pelos orcs.',
  },
  {
    id: 'chest-grove',
    name: 'Baú Oculto do Bosque',
    x: 288,
    y: 384,
    gold: 35,
    items: [
      { itemId: 'roasted_turnip', quantity: 5 },
      { itemId: 'wooden_shield', quantity: 1 },
    ],
    description: 'Um baú de carvalho escondido sob as frondosas copas do Bosque Antigo.',
  },
] as const;
