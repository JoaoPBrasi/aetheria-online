export const DEFAULT_COSMETICS = {
  clothingColor: '#c4d597',
  hairColor: '#59422f',
  skinColor: '#e1b68c',
  eyeColor: '#2b4d59',
  hairStyle: 'short' as const,
  gender: 'male' as const,
  outfit: 'roupa-viajante',
  weapon: 'espada',
};
export interface Cosmetics {
  clothingColor: string;
  hairColor: string;
  skinColor: string;
  eyeColor: string;
  hairStyle: 'short' | 'long' | 'bun' | 'none';
  gender?: 'male' | 'female';
  outfit?: string;
  weapon?: string;
}
export function cosmeticsOf(value: Cosmetics): Cosmetics {
  return {
    clothingColor: value.clothingColor,
    hairColor: value.hairColor,
    skinColor: value.skinColor,
    eyeColor: value.eyeColor ?? DEFAULT_COSMETICS.eyeColor,
    hairStyle: value.hairStyle,
    gender: value.gender ?? DEFAULT_COSMETICS.gender,
    outfit: value.outfit ?? DEFAULT_COSMETICS.outfit,
    weapon: value.weapon ?? DEFAULT_COSMETICS.weapon,
  };
}
