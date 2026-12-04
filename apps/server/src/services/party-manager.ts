import { randomUUID } from 'node:crypto';
import {
  PARTY_INVITE_TTL_MS,
  PARTY_MAX_MEMBERS,
  type PartyCommand,
  type PartyInvite,
  type PartyLootMode,
  type PartyMember,
  type PartyState,
} from '@aetheria/shared';

type PartyPresence = Omit<PartyMember, 'role'>;
type Party = { leaderId: string; members: string[]; lootMode: PartyLootMode };
type PendingInvite = PartyInvite & { inviterId: string };

export class PartyError extends Error {}

/** A sala fornece a presença e entrega cada atualização somente à sessão correspondente. */
export class PartyManager {
  private readonly membership = new Map<string, Party>();
  private readonly invitations = new Map<string, PendingInvite>();

  constructor(
    private readonly presence: (sessionId: string) => PartyPresence | undefined,
  ) {}

  command(sessionId: string, command: PartyCommand, now = Date.now()) {
    if (!this.presence(sessionId)?.connected)
      throw new PartyError('Conecte-se à vila para usar o grupo.');

    switch (command.kind) {
      case 'invite':
        this.invite(sessionId, command.targetId, now);
        return;
      case 'accept':
        this.respond(sessionId, command.inviteId, true, now);
        return;
      case 'decline':
        this.respond(sessionId, command.inviteId, false, now);
        return;
      case 'leave':
        if (!this.membership.has(sessionId))
          throw new PartyError('Você ainda não participa de um grupo.');
        this.remove(sessionId);
        return;
      case 'promote':
      case 'kick':
        this.manageMember(sessionId, command.targetId, command.kind);
        return;
      case 'disband':
        this.disband(this.requireLeader(sessionId));
        return;
      case 'loot-rule':
        this.requireLeader(sessionId).lootMode = command.mode;
    }
  }

  stateFor(sessionId: string, now = Date.now()): PartyState {
    const group = this.membership.get(sessionId);
    const members: PartyMember[] = [];
    for (const id of group?.members ?? []) {
      const player = this.presence(id);
      if (player)
        members.push({
          ...player,
          role: id === group?.leaderId ? 'leader' : 'member',
        });
    }
    const pending = this.activeInvite(sessionId, now);
    return {
      party: group ? { leaderId: group.leaderId, members, lootMode: group.lootMode } : null,
      invite: pending
        ? {
            id: pending.id,
            inviterName: pending.inviterName,
            expiresAt: pending.expiresAt,
          }
        : null,
    };
  }

  memberIds(sessionId: string): readonly string[] {
    return [...(this.membership.get(sessionId)?.members ?? [])];
  }

  rewardGroup(sessionId: string) {
    const party = this.membership.get(sessionId);
    if (party) return { key: party, members: party.members, lootMode: party.lootMode };
  }

  expire(now = Date.now()) {
    let changed = false;
    for (const [recipient, invite] of this.invitations) {
      if (invite.expiresAt > now) continue;
      this.invitations.delete(recipient);
      changed = true;
    }
    return changed;
  }

  remove(sessionId: string) {
    const party = this.membership.get(sessionId);
    this.membership.delete(sessionId);
    this.invitations.delete(sessionId);
    this.clearOutgoing(sessionId);
    if (!party) return;

    party.members = party.members.filter((id) => id !== sessionId);
    if (party.members.length < 2) {
      this.disband(party);
    } else if (party.leaderId === sessionId) {
      party.leaderId =
        party.members.find((id) => this.presence(id)?.connected) ??
        party.members[0]!;
    }
  }

  private invite(inviterId: string, recipientId: string, now: number) {
    if (inviterId === recipientId)
      throw new PartyError('Escolha outro jogador para convidar.');
    if (!this.presence(recipientId)?.connected)
      throw new PartyError(
        'O jogador está indisponível para receber convites.',
      );
    this.partyToJoin(inviterId);
    if (this.membership.has(recipientId))
      throw new PartyError('O jogador já participa de um grupo.');
    if (this.activeInvite(recipientId, now))
      throw new PartyError('O jogador já tem um convite pendente.');

    const inviter = this.presence(inviterId)!;
    this.invitations.set(recipientId, {
      id: randomUUID(),
      inviterId,
      inviterName: inviter.name,
      expiresAt: now + PARTY_INVITE_TTL_MS,
    });
  }

  private respond(
    recipientId: string,
    inviteId: string,
    accept: boolean,
    now: number,
  ) {
    const invite = this.activeInvite(recipientId, now);
    if (invite?.id !== inviteId)
      throw new PartyError('Este convite expirou ou está indisponível.');
    if (!accept) {
      this.invitations.delete(recipientId);
      return;
    }
    if (!this.presence(invite.inviterId)?.connected)
      throw new PartyError('Quem convidou está desconectado.');
    if (this.membership.has(recipientId))
      throw new PartyError('Você já participa de um grupo.');

    const party: Party = this.partyToJoin(invite.inviterId) ?? {
      leaderId: invite.inviterId,
      members: [invite.inviterId],
      lootMode: 'dice',
    };
    party.members.push(recipientId);
    this.membership.set(invite.inviterId, party);
    this.membership.set(recipientId, party);
    this.invitations.delete(recipientId);
    this.invitations.delete(invite.inviterId);
    this.clearOutgoing(recipientId);
    if (party.members.length === PARTY_MAX_MEMBERS)
      this.clearOutgoing(invite.inviterId);
  }

  private partyToJoin(inviterId: string) {
    const party = this.membership.get(inviterId);
    if (!party) return undefined;
    this.requireLeader(inviterId);
    if (party.members.length >= PARTY_MAX_MEMBERS)
      throw new PartyError('O grupo está cheio.');
    return party;
  }

  private requireLeader(sessionId: string) {
    const party = this.membership.get(sessionId);
    if (!party || party.leaderId !== sessionId)
      throw new PartyError('Apenas o líder pode realizar esta ação.');
    return party;
  }

  private manageMember(
    sessionId: string,
    targetId: string,
    command: 'promote' | 'kick',
  ) {
    const party = this.requireLeader(sessionId);
    if (targetId === sessionId || this.membership.get(targetId) !== party)
      throw new PartyError('Escolha outro integrante do grupo.');
    if (command === 'kick') {
      this.remove(targetId);
    } else {
      if (!this.presence(targetId)?.connected)
        throw new PartyError('Escolha um integrante conectado para liderar.');
      party.leaderId = targetId;
      this.clearOutgoing(sessionId);
    }
  }

  private disband(party: Party) {
    for (const id of party.members) {
      this.membership.delete(id);
      this.clearOutgoing(id);
    }
  }

  private clearOutgoing(sessionId: string) {
    for (const [recipient, invite] of this.invitations)
      if (invite.inviterId === sessionId) this.invitations.delete(recipient);
  }

  private activeInvite(sessionId: string, now: number) {
    const invite = this.invitations.get(sessionId);
    return invite && invite.expiresAt > now ? invite : undefined;
  }
}
