import { z } from 'zod';

export const PARTY_MAX_MEMBERS = 6;
export const PARTY_INVITE_TTL_MS = 30_000;

export function partyHuntBonusPercent(participants: number) {
  return Math.max(0, Math.min(participants, PARTY_MAX_MEMBERS) - 1) * 2;
}

const targetId = z.string().min(1).max(96);
const inviteId = z.uuid();

export const PartyCommandSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('invite'), targetId }).strict(),
  z.object({ kind: z.literal('accept'), inviteId }).strict(),
  z.object({ kind: z.literal('decline'), inviteId }).strict(),
  z.object({ kind: z.literal('promote'), targetId }).strict(),
  z.object({ kind: z.literal('kick'), targetId }).strict(),
  z.object({ kind: z.literal('leave') }).strict(),
  z.object({ kind: z.literal('disband') }).strict(),
]);

export type PartyCommand = z.infer<typeof PartyCommandSchema>;

export type PartyMember = {
  sessionId: string;
  name: string;
  role: 'leader' | 'member';
  connected: boolean;
  health: number;
  maxHealth: number;
};

export type PartySnapshot = {
  leaderId: string;
  members: PartyMember[];
};

export type PartyInvite = {
  id: string;
  inviterName: string;
  expiresAt: number;
};

export type PartyState = {
  party: PartySnapshot | null;
  invite: PartyInvite | null;
};
