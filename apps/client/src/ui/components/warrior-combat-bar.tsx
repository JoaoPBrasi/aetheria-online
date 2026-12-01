import {
  WORLD_WARRIOR_SKILLS,
  warriorSkillHint,
  type WarriorBuild,
  type WorldWarriorSkillId,
  type WorldWarriorStatus,
} from '@aetheria/shared';

const keys = ['Q', 'E', 'F'] as const;
const icons = { step_cut: '✦', shield_rebuff: '◈', tendon_cut: '✧' };

export function WarriorCombatBar({
  status,
  build,
  now,
  onSkill,
}: {
  status?: WorldWarriorStatus;
  build: WarriorBuild;
  now: number;
  onSkill: (id: WorldWarriorSkillId) => void;
}) {
  return (
    <div
      className="warrior-combat-bar"
      role="group"
      aria-label="Habilidades do Guerreiro"
    >
      {build.skills.map((id, index) => {
        const { name, family } = WORLD_WARRIOR_SKILLS[id];
        const key = keys[index];
        const blocked = warriorSkillHint(id, status, now);
        const hint = blocked ?? 'Pronto';
        return (
          <button
            key={id}
            type="button"
            title={`${name} · ${hint}`}
            aria-label={`${key} ${name} · ${hint}`}
            disabled={!!blocked}
            onClick={() => onSkill(id)}
          >
            <kbd>{key}</kbd>
            <span aria-hidden="true">{icons[family]}</span>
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
