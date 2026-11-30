import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import {
  CreateCharacterSchema,
  CharacterSummarySchema,
  CosmeticsSchema,
  RegisterSchema,
  LoginSchema,
  CLASSES,
  INITIAL_SKILLS,
  type CharacterClass,
  type CharacterSummary,
} from '@aetheria/shared';
import type { Database } from '../database/client.js';
import { AppError } from '../services/errors.js';

const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, combinedHash: string): boolean {
  const [salt, storedHex] = combinedHash.split(':');
  if (!salt || !storedHex) return false;
  const derived = scryptSync(password, salt, 64);
  const hashBuf = Buffer.from(storedHex, 'hex');
  return derived.length === hashBuf.length && timingSafeEqual(derived, hashBuf);
}

export class IdentityRepository {
  constructor(private db: Database) {}

  async register(input: unknown) {
    const parsed = RegisterSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0]?.message ?? 'Dados de cadastro inválidos.';
      throw new AppError(400, 'INVALID_REGISTRATION', issue);
    }
    const { username, password } = parsed.data;
    const existing = await this.db.account.findUnique({
      where: { username },
    });
    if (existing) {
      throw new AppError(409, 'USERNAME_TAKEN', 'Este nome de usuário já está em uso.');
    }
    const token = randomBytes(32).toString('hex');
    await this.db.account.create({
      data: {
        username,
        passwordHash: hashPassword(password),
        devTokenHash: hash(token),
      },
    });
    return { token, character: null };
  }

  async login(input: unknown) {
    const parsed = LoginSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0]?.message ?? 'Dados de login inválidos.';
      throw new AppError(400, 'INVALID_LOGIN', issue);
    }
    const { username, password } = parsed.data;
    const account = await this.db.account.findUnique({
      where: { username },
      include: { character: true },
    });
    if (!account || !account.passwordHash || !verifyPassword(password, account.passwordHash)) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Usuário ou senha incorretos.');
    }
    const token = randomBytes(32).toString('hex');
    await this.db.account.update({
      where: { id: account.id },
      data: { devTokenHash: hash(token) },
    });
    return {
      token,
      character: account.character
        ? CharacterSummarySchema.parse(account.character)
        : null,
    };
  }

  async customize(token: string, input: unknown) {
    const parsed = CosmeticsSchema.safeParse(input);
    if (!parsed.success)
      throw new AppError(400, 'INVALID_COSMETICS', 'Aparência inválida.');
    const account = await this.authenticate(token);
    if (!account.character)
      throw new AppError(
        409,
        'CHARACTER_REQUIRED',
        'Crie seu personagem primeiro.',
      );
    const { clothingColor, hairColor, skinColor, eyeColor, hairStyle, gender } =
      parsed.data;
    const updated = await this.db.character.update({
      where: { id: account.character.id },
      data: { clothingColor, hairColor, skinColor, eyeColor, hairStyle, gender },
    });
    return CharacterSummarySchema.parse({
      ...updated,
      outfit: parsed.data.outfit,
      weapon: parsed.data.weapon,
    });
  }
  async authenticate(token: string) {
    if (!/^[a-f0-9]{64}$/.test(token))
      throw new AppError(401, 'INVALID_SESSION', 'Sessão inválida.');
    const account = await this.db.account.findUnique({
      where: { devTokenHash: hash(token) },
      include: { character: true },
    });
    if (!account)
      throw new AppError(401, 'INVALID_SESSION', 'Sessão inválida.');
    return account;
  }
  async session(token?: string) {
    if (token) {
      const account = await this.authenticate(token);
      return {
        token,
        character: account.character
          ? CharacterSummarySchema.parse(account.character)
          : null,
      };
    }
    const fresh = randomBytes(32).toString('hex');
    await this.db.account.create({ data: { devTokenHash: hash(fresh) } });
    return { token: fresh, character: null };
  }
  async createCharacter(
    token: string,
    input: unknown,
  ): Promise<CharacterSummary> {
    const parsed = CreateCharacterSchema.safeParse(input);
    if (!parsed.success)
      throw new AppError(
        400,
        'INVALID_CHARACTER',
        'Nome, classe ou aparência inválidos.',
      );
    const account = await this.authenticate(token);
    if (account.character)
      throw new AppError(
        409,
        'CHARACTER_EXISTS',
        'Esta conta já possui um personagem.',
      );

    const charClass = (parsed.data.class ?? 'warrior') as CharacterClass;
    const classDef = CLASSES[charClass] ?? CLASSES.warrior;
    const initialAttributes = classDef.initialAttributes;

    const initialEquipment: { slot: string; itemId: string }[] = [];
    if (charClass === 'warrior') {
      initialEquipment.push({ slot: 'tool', itemId: 'iron_sword' });
    } else if (charClass === 'mage') {
      initialEquipment.push({ slot: 'tool', itemId: 'apprentice_staff' });
      initialEquipment.push({ slot: 'chest', itemId: 'apprentice_mantle' });
      initialEquipment.push({ slot: 'accessory', itemId: 'forest_amulet' });
      initialEquipment.push({ slot: 'head', itemId: 'cloth_hood' });
    } else if (charClass === 'rogue') {
      initialEquipment.push({ slot: 'feet', itemId: 'leather_boots' });
      initialEquipment.push({ slot: 'tool', itemId: 'daggers' });
      initialEquipment.push({ slot: 'head', itemId: 'cloth_hood' });
    }

    try {
      const character = await this.db.character.create({
        data: {
          accountId: account.id,
          name: parsed.data.name,
          appearance: parsed.data.appearance,
          class: charClass,
          clothingColor: parsed.data.clothingColor,
          hairColor: parsed.data.hairColor,
          skinColor: parsed.data.skinColor,
          eyeColor: parsed.data.eyeColor,
          hairStyle: parsed.data.hairStyle,
          gender: parsed.data.gender,
          attributes: initialAttributes,
          skills: { create: INITIAL_SKILLS },
          equipment: {
            create: initialEquipment,
          },
        },
      });
      return CharacterSummarySchema.parse(character);
    } catch (error) {
      // The unique account constraint also protects simultaneous requests.
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      )
        throw new AppError(
          409,
          'CHARACTER_EXISTS',
          'Esta conta já possui um personagem.',
        );
      throw error;
    }
  }
  async loadCharacter(token: string): Promise<CharacterSummary> {
    const account = await this.authenticate(token);
    if (!account.character)
      throw new AppError(
        409,
        'CHARACTER_REQUIRED',
        'Crie seu personagem antes de entrar.',
      );
    return CharacterSummarySchema.parse(account.character);
  }
}
