import { z } from 'zod';
import { DIRECTIONS, PROFESSIONS } from '../constants/index.js';
import { CHARACTER_CLASSES } from '../data/classes.js';

export const RegisterSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(3, 'O usuário deve ter pelo menos 3 caracteres.')
      .max(20, 'O usuário pode ter no máximo 20 caracteres.')
      .regex(/^[a-zA-Z0-9_-]+$/, 'Use apenas letras sem acento, números, _ ou -.'),
    password: z
      .string()
      .min(6, 'A senha deve ter pelo menos 6 caracteres.')
      .max(100, 'A senha pode ter no máximo 100 caracteres.'),
  })
  .strict();
export type RegisterInput = z.infer<typeof RegisterSchema>;

export const LoginSchema = z
  .object({
    username: z.string().trim().min(1, 'Informe o nome de usuário.'),
    password: z.string().min(1, 'Informe a senha.'),
  })
  .strict();
export type LoginInput = z.infer<typeof LoginSchema>;

export const CharacterNameSchema = z
  .string()
  .trim()
  .min(3)
  .max(20)
  .regex(/^[\p{L}\p{N} _-]+$/u, 'Use letras, números, espaços, _ ou -');
export const AppearanceSchema = z.enum(['sage', 'ember', 'tide']);
export const CharacterClassSchema = z.enum(CHARACTER_CLASSES).default('warrior');
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const CosmeticsSchema = z
  .object({
    clothingColor: color.default('#c4d597'),
    hairColor: color.default('#59422f'),
    skinColor: color.default('#e1b68c'),
    eyeColor: color.default('#2b4d59'),
    hairStyle: z.enum(['short', 'long', 'bun', 'none']).default('short'),
    gender: z.enum(['male', 'female']).default('male'),
    outfit: z.string().default('roupa-viajante'),
    weapon: z.string().default('espada'),
  })
  .strict();
export const CreateCharacterSchema = z
  .object({
    name: CharacterNameSchema,
    appearance: AppearanceSchema.default('sage'),
    class: CharacterClassSchema,
    ...CosmeticsSchema.shape,
  })
  .strict();
export const JoinWorldSchema = z
  .object({ token: z.string().regex(/^[a-f0-9]{64}$/) })
  .strict();
export const CharacterSummarySchema = z.object({
  ...CosmeticsSchema.shape,
  id: z.uuid(),
  name: CharacterNameSchema,
  appearance: AppearanceSchema,
  class: CharacterClassSchema,
  mapId: z.string(),
  x: z.number(),
  y: z.number(),
  direction: z.enum(DIRECTIONS),
  health: z.number().int(),
  energy: z.number().int(),
  revision: z.number().int(),
});
export const SessionResponseSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  character: CharacterSummarySchema.nullable(),
});
export const SkillSchema = z.enum(PROFESSIONS);
