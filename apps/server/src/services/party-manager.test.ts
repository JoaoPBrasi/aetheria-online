import {
  PARTY_INVITE_TTL_MS,
  PARTY_MAX_MEMBERS,
  partyHuntBonusPercent,
  PartyCommandSchema,
  type PartyMember,
} from '@aetheria/shared';
import { expect, it } from 'vitest';
import { PartyManager } from './party-manager.js';

const now = 10_000;

function fixture() {
  const presence = new Map<string, Omit<PartyMember, 'role'>>();
  for (const sessionId of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) {
    presence.set(sessionId, {
      sessionId,
      name: sessionId.toUpperCase(),
      connected: true,
      health: 100,
      maxHealth: 100,
    });
  }
  const manager = new PartyManager((id) => presence.get(id));
  const invite = (from: string, targetId: string) => {
    manager.command(from, { kind: 'invite', targetId }, now);
    return manager.stateFor(targetId, now).invite!.id;
  };
  const accept = (who: string, inviteId: string) =>
    manager.command(who, { kind: 'accept', inviteId }, now);
  const join = (leader: string, member: string) =>
    accept(member, invite(leader, member));
  return { presence, manager, invite, accept, join };
}

it('valida o comando e forma o grupo somente após consentimento do destinatário', () => {
  const { manager, invite, accept } = fixture();
  const inviteId = invite('a', 'b');
  expect(
    PartyCommandSchema.safeParse({ kind: 'accept', inviteId }).success,
  ).toBe(true);
  expect(
    PartyCommandSchema.safeParse({ kind: 'accept', inviteId, leaderId: 'c' })
      .success,
  ).toBe(false);
  expect(
    PartyCommandSchema.safeParse({ kind: 'invite', targetId: '' }).success,
  ).toBe(false);
  expect(manager.stateFor('a', now)).toEqual({ party: null, invite: null });
  expect(manager.stateFor('b', now).invite).toEqual({
    id: inviteId,
    inviterName: 'A',
    expiresAt: now + PARTY_INVITE_TTL_MS,
  });
  expect(manager.stateFor('c', now)).toEqual({ party: null, invite: null });
  expect(() => accept('c', inviteId)).toThrow('convite');
  accept('b', inviteId);
  expect(manager.stateFor('b', now)).toEqual({
    party: {
      leaderId: 'a',
      lootMode: 'dice',
      members: [
        {
          sessionId: 'a',
          name: 'A',
          role: 'leader',
          connected: true,
          health: 100,
          maxHealth: 100,
        },
        {
          sessionId: 'b',
          name: 'B',
          role: 'member',
          connected: true,
          health: 100,
          maxHealth: 100,
        },
      ],
    },
    invite: null,
  });
  expect(manager.stateFor('c', now).party).toBeNull();
});

it('limita a um convite recebido e respeita recusa e expiração', () => {
  const { manager, invite, accept } = fixture();
  const first = invite('a', 'b');
  expect(() => invite('c', 'b')).toThrow('pendente');
  manager.command('b', { kind: 'decline', inviteId: first }, now);
  expect(() => accept('b', first)).toThrow('convite');

  const second = invite('c', 'b');
  const expiresAt = now + PARTY_INVITE_TTL_MS;
  expect(() =>
    manager.command('b', { kind: 'accept', inviteId: second }, expiresAt),
  ).toThrow('expirou');
  expect(manager.stateFor('b', expiresAt).invite).toBeNull();
  expect(manager.expire(expiresAt)).toBe(true);
  expect(manager.expire(expiresAt)).toBe(false);
  expect(manager.memberIds('b')).toEqual([]);
});

it('limita a composição a seis membros e cancela convites excedentes', () => {
  const { manager, invite, accept } = fixture();
  const invitations = ['b', 'c', 'd', 'e', 'f', 'g'].map(
    (id) => [id, invite('a', id)] as const,
  );
  const allowed = invitations.slice(0, PARTY_MAX_MEMBERS - 1);
  for (const [recipient, inviteId] of allowed) accept(recipient, inviteId);
  expect(manager.memberIds('a')).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  expect(manager.stateFor('g', now).invite).toBeNull();
  expect(() => accept('g', invitations[5]![1])).toThrow('convite');
  expect(() => invite('a', 'g')).toThrow('cheio');
  expect(() => invite('g', 'b')).toThrow('já participa');
});

it('acrescenta dois pontos percentuais de bônus de caça por aliado até 10%', () => {
  expect([1, 2, 3, 4, 5, 6, 7].map(partyHuntBonusPercent)).toEqual([0, 2, 4, 6, 8, 10, 10]);
});

it('reserva a regra de saque ao líder e a preserva ao transferir liderança', () => {
  const { manager, join } = fixture();
  join('a', 'b');
  const rule = { kind: 'loot-rule', mode: 'unowned_first' } as const;
  expect(PartyCommandSchema.safeParse({ ...rule, mode: 'qualquer' }).success).toBe(false);
  expect(PartyCommandSchema.safeParse({ ...rule, winnerId: 'b' }).success).toBe(false);
  expect(() => manager.command('b', rule, now)).toThrow('Apenas o líder');
  manager.command('a', rule, now);
  expect(manager.stateFor('b', now).party?.lootMode).toBe('unowned_first');
  manager.command('a', { kind: 'promote', targetId: 'b' }, now);
  expect(manager.rewardGroup('b')?.lootMode).toBe('unowned_first');
  manager.command('b', { kind: 'loot-rule', mode: 'dice' }, now);
  expect(manager.stateFor('a', now).party?.lootMode).toBe('dice');
});

it('reserva operações ao líder e invalida seus convites após transferir o cargo', () => {
  const { manager, invite, join } = fixture();
  join('a', 'b');
  join('a', 'c');
  invite('a', 'd');
  expect(() => invite('c', 'e')).toThrow('líder');
  expect(() =>
    manager.command('c', { kind: 'kick', targetId: 'b' }, now),
  ).toThrow('líder');
  manager.command('a', { kind: 'promote', targetId: 'b' }, now);
  expect(manager.stateFor('d', now).invite).toBeNull();
  expect(manager.stateFor('a', now).party?.leaderId).toBe('b');
  expect(() => manager.command('a', { kind: 'disband' }, now)).toThrow('líder');
  manager.command('b', { kind: 'kick', targetId: 'a' }, now);
  expect(manager.memberIds('b')).toEqual(['b', 'c']);
  expect(manager.stateFor('a', now).party).toBeNull();
  manager.command('b', { kind: 'disband' }, now);
  expect(manager.memberIds('c')).toEqual([]);
});

it('preserva a vaga numa queda curta e reatribui liderança na saída definitiva', () => {
  const { manager, presence, invite, accept, join } = fixture();
  const pending = invite('a', 'b');
  presence.get('a')!.connected = false;
  expect(() => accept('b', pending)).toThrow('desconectado');
  presence.get('a')!.connected = true;
  accept('b', pending);
  join('a', 'c');
  presence.get('b')!.connected = false;
  expect(manager.stateFor('a', now).party?.members[1]).toMatchObject({
    sessionId: 'b',
    connected: false,
  });
  expect(() =>
    manager.command('a', { kind: 'promote', targetId: 'b' }, now),
  ).toThrow('conectado');
  invite('a', 'd');

  manager.remove('a');
  presence.delete('a');
  expect(manager.stateFor('c', now).party?.leaderId).toBe('c');
  expect(manager.stateFor('d', now).invite).toBeNull();
  manager.command('c', { kind: 'leave' }, now);
  expect(manager.stateFor('b', now).party).toBeNull();
});
