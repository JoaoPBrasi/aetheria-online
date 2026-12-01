import { useState } from 'react';
import {
  WARRIOR_BRANCHES,
  DEFAULT_WARRIOR_BUILD,
  WARRIOR_BRANCH_IDS,
  WORLD_WARRIOR_SKILLS,
  WORLD_WARRIOR_SKILL_IDS,
  WARRIOR_BUILD_ERROR,
  WARRIOR_BUILD_IN_COMBAT,
  canAttachWarriorSlow,
  warriorSkillAvailable,
  type WarriorBuild,
  type WorldWarriorSkillId,
} from '@aetheria/shared';

const keys = ['Q', 'E', 'F'] as const;

export function WarriorBuildPanel({
  build,
  level,
  busy,
  onSave,
  error,
}: {
  build: WarriorBuild;
  level: number;
  busy: boolean;
  onSave: (build: WarriorBuild) => void;
  error?: string;
}) {
  const [draft, setDraft] = useState(build);
  const available = WORLD_WARRIOR_SKILL_IDS.filter((id) =>
    warriorSkillAvailable(id, draft.branch, level),
  );
  const branchSkillIds = WORLD_WARRIOR_SKILL_IDS.filter(
    (id) => WORLD_WARRIOR_SKILLS[id].branch === draft.branch,
  );
  const selectBranch = (branch: WarriorBuild['branch']) => {
    const skills = [...draft.skills] as WarriorBuild['skills'];
    for (const [slot, id] of skills.entries()) {
      if (warriorSkillAvailable(id, branch, level)) continue;
      const fallback = DEFAULT_WARRIOR_BUILD.skills.find(
        (basic) => !skills.includes(basic),
      );
      if (fallback) skills[slot] = fallback;
    }
    setSkills(skills, branch);
  };
  const setSkills = (skills: WarriorBuild['skills'], branch = draft.branch) =>
    setDraft({
      branch,
      skills,
      slowingSkill:
        draft.slowingSkill && skills.includes(draft.slowingSkill)
          ? draft.slowingSkill
          : null,
    });
  const selectSlot = (slot: number, id: WorldWarriorSkillId) => {
    const skills = [...draft.skills] as WarriorBuild['skills'];
    const other = skills.indexOf(id);
    if (other >= 0) skills[other] = skills[slot]!;
    skills[slot] = id;
    setSkills(skills);
  };
  const feedback =
    error === WARRIOR_BUILD_ERROR || error === WARRIOR_BUILD_IN_COMBAT
      ? error
      : undefined;
  return (
    <fieldset className="warrior-build-panel" disabled={busy}>
      <legend>Especialização do Guerreiro</legend>
      <label>
        Ramo ativo
        <select
          value={draft.branch}
          onChange={(event) =>
            selectBranch(event.target.value as WarriorBuild['branch'])
          }
        >
          {WARRIOR_BRANCH_IDS.map((id) => (
            <option key={id} value={id}>
              {WARRIOR_BRANCHES[id]}
            </option>
          ))}
        </select>
      </label>
      <div className="warrior-build-slots">
        {keys.map((key, index) => (
          <label key={key}>
            Tecla {key}
            <select
              value={draft.skills[index]}
              onChange={(event) =>
                selectSlot(index, event.target.value as WorldWarriorSkillId)
              }
            >
              {available.map((id) => (
                <option key={id} value={id}>
                  {WORLD_WARRIOR_SKILLS[id].name}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <ul
        className="warrior-build-skills"
        aria-label={WARRIOR_BRANCHES[draft.branch]}
      >
        {branchSkillIds.map((id) => {
          const skill = WORLD_WARRIOR_SKILLS[id];
          return (
            <li key={id}>
              <strong>{skill.name}</strong> ·{' '}
              {level < skill.level ? `Nível ${skill.level} · ` : ''}
              {skill.description}
            </li>
          );
        })}
      </ul>
      <label>
        Modificador retardante
        <select
          disabled={level < 2}
          value={draft.slowingSkill ?? ''}
          onChange={(event) =>
            setDraft({
              ...draft,
              slowingSkill: (event.target.value ||
                null) as WarriorBuild['slowingSkill'],
            })
          }
        >
          <option value="">Sem efeito adicional</option>
          {draft.skills.filter(canAttachWarriorSlow).map((id) => (
            <option key={id} value={id}>
              {WORLD_WARRIOR_SKILLS[id].name}
            </option>
          ))}
        </select>
      </label>
      <p>
        {level < 2
          ? '1 ponto de modificação no nível 2.'
          : `${draft.slowingSkill ? '0' : '1'} ponto de modificação disponível. Reduz o deslocamento do inimigo em 20% por 1 segundo ao acertar.`}
      </p>
      <button
        type="button"
        disabled={JSON.stringify(build) === JSON.stringify(draft)}
        onClick={() => onSave(draft)}
      >
        Salvar build
      </button>
      {feedback && <p role="alert">{feedback}</p>}
    </fieldset>
  );
}
