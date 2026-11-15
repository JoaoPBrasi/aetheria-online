import { describe, expect, it } from 'vitest';
import { CHARACTER_CLASSES, CLASSES, type CharacterClass } from './classes.js';
import {
  CharacterClassSchema,
  RegisterSchema,
  LoginSchema,
  CreateCharacterSchema,
} from '../schemas/index.js';

describe('Classes de Personagem', () => {
  it('contém as classes arquetípicas incluindo o Caçador', () => {
    expect(CHARACTER_CLASSES).toContain('warrior');
    expect(CHARACTER_CLASSES).toContain('mage');
    expect(CHARACTER_CLASSES).toContain('hunter');
  });

  it('possui definições completas para cada classe com atributos e kit inicial', () => {
    for (const classId of CHARACTER_CLASSES) {
      const def = CLASSES[classId];
      expect(def).toBeDefined();
      expect(def.id).toBe(classId);
      expect(def.name).toBeTruthy();
      expect(def.icon).toBeTruthy();
      expect(def.startingKit.tool).toBeTruthy();
      expect(def.initialAttributes).toBeDefined();
    }

    expect(CLASSES.warrior.initialAttributes.strength).toBe(2);
    expect(CLASSES.mage.initialAttributes.intellect).toBe(2);
    expect(CLASSES.hunter.initialAttributes.agility).toBe(2);
  });

  it('valida classes através do schema Zod CharacterClassSchema', () => {
    expect(CharacterClassSchema.parse('warrior')).toBe('warrior');
    expect(CharacterClassSchema.parse('mage')).toBe('mage');
    expect(CharacterClassSchema.parse('hunter')).toBe('hunter');
    expect(CharacterClassSchema.parse('rogue')).toBe('rogue');
    expect(CharacterClassSchema.safeParse('paladin').success).toBe(false);
  });
});

describe('Schemas de Autenticação e Criação', () => {
  it('valida dados de cadastro com RegisterSchema', () => {
    const valid = RegisterSchema.safeParse({
      username: 'aventureiro_01',
      password: 'senhaSegura123',
    });
    expect(valid.success).toBe(true);

    const curto = RegisterSchema.safeParse({
      username: 'ab',
      password: '123',
    });
    expect(curto.success).toBe(false);
  });

  it('valida dados de login com LoginSchema', () => {
    const valid = LoginSchema.safeParse({
      username: 'aventureiro_01',
      password: 'senhaSegura123',
    });
    expect(valid.success).toBe(true);
  });

  it('valida criação de personagem incluindo a classe e cor dos olhos', () => {
    const valid = CreateCharacterSchema.safeParse({
      name: 'Alden',
      appearance: 'sage',
      class: 'warrior',
      clothingColor: '#c4d597',
      hairColor: '#59422f',
      skinColor: '#e1b68c',
      eyeColor: '#2b4d59',
      hairStyle: 'short',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.class).toBe('warrior');
      expect(valid.data.eyeColor).toBe('#2b4d59');
    }
  });
});
