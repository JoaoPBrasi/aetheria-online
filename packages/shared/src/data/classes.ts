export const CHARACTER_CLASSES = ['warrior', 'mage', 'hunter', 'rogue'] as const;
export type CharacterClass = (typeof CHARACTER_CLASSES)[number];

export interface ClassDefinition {
  id: CharacterClass;
  name: string;
  title: string;
  icon: string;
  description: string;
  playstyle: string;
  primaryAttributes: string;
  initialAttributes: {
    strength?: number;
    agility?: number;
    vitality?: number;
    luck?: number;
    intellect?: number;
  };
  startingKit: {
    tool: string;
    description: string;
  };
}

export const CLASSES: Record<CharacterClass, ClassDefinition> = {
  warrior: {
    id: 'warrior',
    name: 'Guerreiro',
    title: 'Defensor de Brumavale',
    icon: '⚔️',
    description:
      'Mestre das lâminas e do combate corporal. Especialista em resistir a golpes severos e desferir cortes pesados que recuam os inimigos.',
    playstyle: 'Corpo a corpo, alta resistência física e controle de multidão.',
    primaryAttributes: 'Força e Vitalidade',
    initialAttributes: { strength: 2, vitality: 1 },
    startingKit: {
      tool: 'iron_sword',
      description: 'Espada de Ferro afiada e túnica reforçada',
    },
  },
  mage: {
    id: 'mage',
    name: 'Mago',
    title: 'Erudito Arcano',
    icon: '✨',
    description:
      'Canalizador das correntes mágicas de Aetheria. Conjurador de projéteis arcanos teleguiados à distância e conhecedor de feitiços de cura rápida.',
    playstyle: 'Longo alcance, dano mágico concentrado e suporte pessoal.',
    primaryAttributes: 'Inteligência e Sorte',
    initialAttributes: { intellect: 2, luck: 1 },
    startingKit: {
      tool: 'forest_amulet',
      description: 'Amuleto Místico da Floresta e manto de viajante',
    },
  },
  hunter: {
    id: 'hunter',
    name: 'Caçador',
    title: 'Rastreador dos Bosques',
    icon: '🏹',
    description:
      'Mestre do combate à distância com arco, armadilhas e sobrevivência. Mantém os monstros afastados com disparos desacelerantes e recuos velozes.',
    playstyle: 'Combate à distância, armadilhas, kite contínuo e alta mobilidade.',
    primaryAttributes: 'Agilidade e Sorte',
    initialAttributes: { agility: 2, luck: 1 },
    startingKit: {
      tool: 'bow',
      description: 'Arco de Caça recurvo e aljava de flechas',
    },
  },
  rogue: {
    id: 'rogue',
    name: 'Ladino',
    title: 'Batedor das Sombras',
    icon: '🗡️',
    description:
      'Rápido, acrobático e oportunista. Move-se com grande velocidade, esquivando-se de ataques e desferindo golpes críticos fulminantes.',
    playstyle: 'DPS físico com duas adagas, veneno, furtividade e mobilidade.',
    primaryAttributes: 'Agilidade e Sorte',
    initialAttributes: { agility: 2, luck: 1 },
    startingKit: {
      tool: 'daggers',
      description: 'Duas adagas de treino, capuz e botas de couro',
    },
  },
};
