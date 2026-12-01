import {
  ARENA_WARRIOR_SKILLS,
  type ArenaSkillId,
  type WorldWarriorStatus,
} from '@aetheria/shared';

const skills = [
  { key: 'Q', id: 'step_cut', icon: '✦' },
  { key: 'E', id: 'shield_rebuff', icon: '◈' },
  { key: 'F', id: 'tendon_cut', icon: '✧' },
] as const;

export function WarriorCombatBar({
  status,
  now,
  onSkill,
}: {
  status?: WorldWarriorStatus;
  now: number;
  onSkill: (id: ArenaSkillId) => void;
}) {
  return (
    <div
      className="warrior-combat-bar"
      role="group"
      aria-label="Habilidades iniciais do Guerreiro"
    >
      {skills.map(({ key, id, icon }) => {
        const name = ARENA_WARRIOR_SKILLS[id].name;
        const cooldown = Math.max(0, (status?.cooldowns[id] ?? 0) - now);
        const shield = (status?.shieldUntil ?? 0) > now;
        const tendon = (status?.tendonUntil ?? 0) > now;
        const locked =
          id === 'shield_rebuff'
            ? !shield
            : id === 'tendon_cut'
              ? !tendon
              : false;
        const hint = cooldown
          ? `${(cooldown / 1000).toFixed(1).replace('.', ',')} s`
          : locked
            ? id === 'shield_rebuff'
              ? 'Bloqueie um golpe'
              : 'Acerte o segundo golpe'
            : 'Pronto';
        return (
          <button
            key={id}
            type="button"
            title={`${name} · ${hint}`}
            aria-label={`${key} ${name} · ${hint}`}
            disabled={!status || cooldown > 0 || locked}
            onClick={() => onSkill(id)}
          >
            <kbd>{key}</kbd>
            <span aria-hidden="true">{icon}</span>
            <span>
              {name}
              <small>{hint}</small>
            </span>
          </button>
        );
      })}
      {!!status?.chain && (
        <span className="warrior-chain" title="Acertos consecutivos">
          ×{status.chain}
        </span>
      )}
    </div>
  );
}
