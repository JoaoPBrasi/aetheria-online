import {
  ITEMS,
  PARTY_MAX_MEMBERS,
  partyHuntBonusPercent,
  type ItemId,
  type PartyCommand,
  type PartyInvite,
  type PartyMember,
  type PartySnapshot,
} from '@aetheria/shared';
import { ItemIcon } from './medieval-art';
import '../party.css';

function MemberStatus({ member }: { member: PartyMember }) {
  const maxHealth = Math.max(1, member.maxHealth);
  const health = Math.min(maxHealth, Math.max(0, member.health));

  return (
    <div className="party-member-status">
      <span className="party-member-name" title={member.name}>
        {member.name}
      </span>
      {member.role === 'leader' && (
        <span className="party-leader-label">Líder</span>
      )}
      {member.connected ? (
        <div className="party-member-health">
          <progress
            max={maxHealth}
            value={health}
            aria-label={`Vida de ${member.name}`}
          />
          <span aria-hidden="true">
            {health} / {maxHealth}
          </span>
        </div>
      ) : (
        <span className="party-member-offline">Desconectado</span>
      )}
    </div>
  );
}

const lootLabels = {
  dice: 'Dados livres',
  unowned_first: 'Prioridade para quem não possui',
} as const;

function PartyLootRule({
  mode,
  leader,
  onCommand,
}: {
  mode: keyof typeof lootLabels;
  leader: boolean;
  onCommand: (command: PartyCommand) => void;
}) {
  return (
    <section className="party-loot-rule" aria-label="Distribuição de saque">
      <h2 className="party-panel-heading">Distribuição de saque</h2>
      {leader ? (
        <label>
          Equipamentos e raros
          <select
            value={mode}
            onChange={({ currentTarget }) => {
              const mode = currentTarget.value;
              if (mode === 'dice' || mode === 'unowned_first')
                onCommand({ kind: 'loot-rule', mode });
            }}
          >
            <option value="dice">{lootLabels.dice}</option>
            <option value="unowned_first">{lootLabels.unowned_first}</option>
          </select>
        </label>
      ) : (
        <p className="party-loot-current">
          Equipamentos e raros <strong>{lootLabels[mode]}</strong>
        </p>
      )}
      <p>
        {mode === 'unowned_first'
          ? 'Quem ainda não tem o item na mochila, equipado ou na reserva ganha prioridade nos dados.'
          : 'Todos os integrantes elegíveis participam da rolagem.'}{' '}
        O servidor rola de 1 a 100 e decide empates.
      </p>
      <p>Itens comuns são distribuídos por unidade, em rodízio.</p>
    </section>
  );
}

export function PartyPanel({
  party,
  players,
  selfId,
  pendingLoot,
  onCommand,
}: {
  party?: PartySnapshot | null;
  players: readonly { sessionId: string; name: string }[];
  selfId?: string;
  pendingLoot?: readonly { itemId: ItemId; quantity: number }[];
  onCommand: (command: PartyCommand) => void;
}) {
  const leader = !!selfId && party?.leaderId === selfId;
  const members = party?.members ?? [];
  const huntBonus = partyHuntBonusPercent(
    members.filter(({ connected, health }) => connected && health > 0).length,
  );
  const memberIds = new Set(members.map(({ sessionId }) => sessionId));
  const candidates = players.filter(
    ({ sessionId }) => sessionId !== selfId && !memberIds.has(sessionId),
  );

  return (
    <section className="party-panel" aria-label="Gestão do grupo">
      {party && (
        <>
          <h2 className="party-panel-heading">
            Seu grupo{' '}
            <span>
              {members.length} / {PARTY_MAX_MEMBERS}
            </span>
          </h2>
          <p className="party-hunt-bonus">
            Bônus de caça de até <strong>+{huntBonus}% de XP e ouro</strong> com
            o grupo reunido.
          </p>
          <PartyLootRule
            mode={party.lootMode ?? 'dice'}
            leader={leader}
            onCommand={onCommand}
          />
          <ul className="party-member-list" aria-label="Membros do grupo">
            {members.map((member) => (
              <li className="party-panel-member" key={member.sessionId}>
                <MemberStatus member={member} />
                {leader && member.sessionId !== selfId && (
                  <div className="party-member-actions">
                    <button
                      type="button"
                      disabled={!member.connected}
                      aria-label={`Passar liderança para ${member.name}`}
                      onClick={() =>
                        onCommand({
                          kind: 'promote',
                          targetId: member.sessionId,
                        })
                      }
                    >
                      Promover
                    </button>
                    <button
                      type="button"
                      aria-label={`Expulsar ${member.name} do grupo`}
                      onClick={() =>
                        onCommand({ kind: 'kick', targetId: member.sessionId })
                      }
                    >
                      Expulsar
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="party-panel-footer">
            <button type="button" onClick={() => onCommand({ kind: 'leave' })}>
              Sair do grupo
            </button>
            {leader && (
              <button
                type="button"
                className="party-destructive"
                onClick={() => onCommand({ kind: 'disband' })}
              >
                Dissolver grupo
              </button>
            )}
          </div>
        </>
      )}
      {pendingLoot && pendingLoot.length > 0 && (
        <section className="party-reserve" aria-label="Reserva de saque">
          <h2 className="party-panel-heading">Reserva de saque</h2>
          <p>
            Os itens vão para a mochila automaticamente quando houver espaço.
          </p>
          <ul>
            {pendingLoot.map(({ itemId, quantity }) => (
              <li key={itemId}>
                <span className="party-reserve-icon" aria-hidden="true">
                  <ItemIcon item={itemId} />
                </span>
                <span>{ITEMS[itemId].name}</span>
                <strong>×{quantity}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(!party || leader) && (
        <section className="party-recruit" aria-label="Convidar para o grupo">
          <h2 className="party-panel-heading">Aventureiros online</h2>
          {members.length >= PARTY_MAX_MEMBERS ? (
            <p>O grupo está cheio.</p>
          ) : candidates.length === 0 ? (
            <p>Nenhum aventureiro disponível para convite.</p>
          ) : (
            <ul className="party-recruit-list">
              {candidates.map(({ sessionId, name }) => (
                <li key={sessionId}>
                  <span className="party-member-name">{name}</span>
                  <button
                    type="button"
                    disabled={!selfId}
                    aria-label={`Convidar ${name} para o grupo`}
                    onClick={() =>
                      onCommand({ kind: 'invite', targetId: sessionId })
                    }
                  >
                    Convidar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </section>
  );
}

export function PartyFrames({
  party,
  selfId,
}: {
  party: PartySnapshot;
  selfId?: string;
}) {
  const teammates = party.members.filter(
    ({ sessionId }) => sessionId !== selfId,
  );
  if (teammates.length === 0) return null;

  return (
    <ul className="party-frames" aria-label="Aliados no grupo">
      {teammates.map((member) => (
        <li key={member.sessionId} data-connected={member.connected}>
          <MemberStatus member={member} />
        </li>
      ))}
    </ul>
  );
}

export function PartyInviteNotice({
  invite,
  now,
  onCommand,
}: {
  invite: PartyInvite;
  now: number;
  onCommand: (command: PartyCommand) => void;
}) {
  const seconds = Math.ceil((invite.expiresAt - now) / 1000);
  if (seconds <= 0) return null;

  return (
    <aside className="party-invite" aria-label="Convite de grupo">
      <p role="status">
        <strong>{invite.inviterName}</strong> convidou você para um grupo.
      </p>
      <div className="party-invite-actions">
        <span className="party-invite-expiry">{seconds} s</span>
        <button
          type="button"
          onClick={() => onCommand({ kind: 'decline', inviteId: invite.id })}
        >
          Recusar
        </button>
        <button
          type="button"
          className="party-invite-accept"
          onClick={() => onCommand({ kind: 'accept', inviteId: invite.id })}
        >
          Aceitar
        </button>
      </div>
    </aside>
  );
}
