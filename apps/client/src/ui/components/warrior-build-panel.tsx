import { useRef, useState, type CSSProperties } from 'react';
import {
  WARRIOR_BRANCHES,
  DEFAULT_WARRIOR_BUILD,
  WARRIOR_BRANCH_IDS,
  WORLD_WARRIOR_SKILLS,
  WORLD_WARRIOR_SKILL_IDS,
  WARRIOR_BUILD_ERROR,
  WARRIOR_BUILD_IN_COMBAT,
  WARRIOR_SIGNATURES,
  TALENT_XP,
  canAttachWarriorSlow,
  warriorSkillAvailable,
  warriorSpecializationAvailable,
  type WarriorBuild,
  type WorldWarriorSkillId,
} from '@aetheria/shared';
import {
  WARRIOR_TREES,
  type Branch,
  type WarriorTreeNode,
} from './warrior-tree-model';

const keys = ['Q', 'E', 'F'] as const;

export function WarriorBuildPanel({
  build,
  level,
  xp,
  busy,
  onSave,
  error,
}: {
  build: WarriorBuild;
  level: number;
  xp: number;
  busy: boolean;
  onSave: (build: WarriorBuild) => void;
  error?: string;
}) {
  const [draft, setDraft] = useState(build);
  const [viewed, setViewed] = useState<Branch>(build.branch);
  const [selected, setSelected] = useState(0);
  const detail = useRef<HTMLElement>(null);
  const tree = WARRIOR_TREES[viewed];
  const node = tree.nodes[selected]!;
  const changed = JSON.stringify(build) !== JSON.stringify(draft);
  const modifier = draft.specialized
    ? WARRIOR_SIGNATURES[draft.branch].name
    : draft.slowingSkill
      ? `Retardante em ${WORLD_WARRIOR_SKILLS[draft.slowingSkill].name}`
      : null;
  const choices = WORLD_WARRIOR_SKILL_IDS.filter((id) =>
    warriorSkillAvailable(id, draft.branch, level),
  );
  const setSkills = (skills: WarriorBuild['skills'], branch = draft.branch) => {
    const next: WarriorBuild = {
      branch,
      skills,
      slowingSkill:
        draft.slowingSkill && skills.includes(draft.slowingSkill)
          ? draft.slowingSkill
          : null,
    };
    if (
      draft.specialized &&
      branch === draft.branch &&
      warriorSpecializationAvailable(next, level)
    )
      next.specialized = true;
    setDraft(next);
  };
  const prepareBranch = () => {
    const skills = [...draft.skills] as WarriorBuild['skills'];
    for (const [slot, id] of skills.entries()) {
      if (!warriorSkillAvailable(id, viewed, level))
        skills[slot] = DEFAULT_WARRIOR_BUILD.skills.find(
          (basic) => !skills.includes(basic),
        )!;
    }
    setSkills(skills, viewed);
  };
  const selectSlot = (slot: number, id: WorldWarriorSkillId) => {
    const skills = [...draft.skills] as WarriorBuild['skills'];
    const other = skills.indexOf(id);
    if (other >= 0) skills[other] = skills[slot]!;
    skills[slot] = id;
    setSkills(skills);
  };
  const setModifier = (skill: WorldWarriorSkillId | null, specialized?: true) =>
    setDraft({
      branch: draft.branch,
      skills: draft.skills,
      slowingSkill: skill,
      specialized,
    });
  const feedback =
    error === WARRIOR_BUILD_ERROR || error === WARRIOR_BUILD_IN_COMBAT
      ? error
      : undefined;
  const status = (item: WarriorTreeNode) => {
    if (item.kind === 'planned') return 'Em planejamento';
    if (level < item.level) return 'Bloqueado';
    if (item.kind === 'skill')
      return draft.skills.includes(item.id) ? 'Na barra' : 'Disponível';
    if (item.kind === 'slow')
      return draft.slowingSkill ? 'Aplicado' : 'Disponível';
    return draft.branch === viewed && draft.specialized
      ? 'Aplicado'
      : 'Disponível';
  };
  return (
    <fieldset
      className="warrior-build-panel"
      data-branch={viewed}
      disabled={busy}
      aria-label="Especializações do Guerreiro"
    >
      <nav className="warrior-branch-tabs" aria-label="Árvores do Guerreiro">
        {WARRIOR_BRANCH_IDS.map((branch) => (
          <button
            type="button"
            key={branch}
            aria-pressed={viewed === branch}
            onClick={() => {
              setViewed(branch);
              setSelected(0);
            }}
          >
            <span aria-hidden="true">{WARRIOR_TREES[branch].icon}</span>
            <strong>{WARRIOR_BRANCHES[branch]}</strong>
            {build.branch === branch && <small>Ativo</small>}
          </button>
        ))}
      </nav>
      <div className="warrior-tree-progress">
        <span>Nível de combate {level}</span>
        <progress
          aria-label="Progresso de nível de combate"
          value={xp}
          max={TALENT_XP}
        />
        <span>
          {xp}/{TALENT_XP} XP
        </span>
      </div>
      <div className="warrior-tree-layout">
        <section
          className="warrior-tree-board"
          aria-label={`Árvore ${WARRIOR_BRANCHES[viewed]}`}
        >
          <header>
            <h2>{WARRIOR_BRANCHES[viewed]}</h2>
            <p>{tree.description}</p>
          </header>
          <div className="warrior-tree-map">
            {tree.nodes.map((item) => {
              if (item.parent < 0) return null;
              const parent = tree.nodes[item.parent]!;
              const style = {
                '--column': parent.column,
                '--row': parent.row,
                '--columns': item.column - parent.column,
                '--rows': item.row - parent.row,
              } as CSSProperties;
              return (
                <span
                  key={item.name}
                  className="warrior-tree-link"
                  style={style}
                  data-planned={item.kind === 'planned'}
                  aria-hidden="true"
                />
              );
            })}
            {tree.nodes.map((item, index) => (
              <button
                type="button"
                key={item.name}
                className="warrior-tree-node"
                data-kind={item.kind}
                data-locked={level < item.level || item.kind === 'planned'}
                style={
                  {
                    '--column': item.column,
                    '--row': item.row,
                  } as CSSProperties
                }
                aria-label={`${item.name}, nível ${item.level}, ${status(item)}`}
                title={item.name}
                aria-pressed={selected === index}
                onClick={(event) => {
                  setSelected(index);
                  if (
                    event.detail > 0 &&
                    window.matchMedia('(max-width: 650px)').matches
                  )
                    detail.current?.scrollIntoView({ block: 'nearest' });
                }}
              >
                <span className="warrior-tree-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="warrior-tree-level" aria-hidden="true">
                  {item.level}
                </span>
              </button>
            ))}
          </div>
        </section>
        <aside className="warrior-build-details">
          <section
            ref={detail}
            className="warrior-tree-detail"
            aria-label="Detalhes do nó"
          >
            <span className="warrior-tree-kind">
              {node.kind === 'skill' || node.kind === 'planned'
                ? 'Habilidade'
                : 'Talento'}
            </span>
            <h3>{node.name}</h3>
            <p className="warrior-node-status">
              Nível {node.level} · {status(node)}
            </p>
            {node.kind !== 'planned' && <p>{node.description}</p>}
            {node.kind === 'skill' && level >= node.level && (
              <div
                className="warrior-equip-node"
                aria-label="Equipar esta habilidade"
              >
                {keys.map((key, index) => (
                  <button
                    type="button"
                    key={key}
                    disabled={
                      !warriorSkillAvailable(node.id, draft.branch, level) ||
                      draft.skills[index] === node.id
                    }
                    onClick={() => selectSlot(index, node.id)}
                  >
                    Equipar <kbd>{key}</kbd>
                  </button>
                ))}
              </div>
            )}
            {node.kind === 'slow' && level >= node.level && (
              <label>
                Aplicar Retardante
                <select
                  value={draft.slowingSkill ?? ''}
                  onChange={(event) =>
                    setModifier(
                      (event.target.value ||
                        null) as WarriorBuild['slowingSkill'],
                    )
                  }
                >
                  <option value="">Sem efeito</option>
                  {draft.skills.filter(canAttachWarriorSlow).map((id) => (
                    <option key={id} value={id}>
                      {WORLD_WARRIOR_SKILLS[id].name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {node.kind === 'signature' && level >= node.level && (
              <button
                type="button"
                disabled={
                  draft.branch !== viewed ||
                  !warriorSpecializationAvailable(draft, level)
                }
                onClick={() =>
                  setModifier(null, draft.specialized ? undefined : true)
                }
              >
                {draft.branch === viewed && draft.specialized
                  ? 'Remover talento'
                  : draft.slowingSkill
                    ? 'Substituir Retardante'
                    : 'Aplicar talento'}
              </button>
            )}
            {(node.kind === 'skill' || node.kind === 'signature') &&
              draft.branch !== viewed && (
                <button type="button" onClick={prepareBranch}>
                  Preparar ramo {WARRIOR_BRANCHES[viewed]}
                </button>
              )}
            {node.kind === 'signature' &&
              level >= node.level &&
              draft.branch === viewed &&
              !warriorSpecializationAvailable(draft, level) && (
                <p>
                  Equipe a habilidade do nível 4 deste ramo para aplicar o
                  talento.
                </p>
              )}
          </section>
          <section
            className="warrior-tree-loadout"
            aria-label="Barra e modificador"
          >
            <h3>Barra Q/E/F</h3>
            <p>
              {WARRIOR_BRANCHES[draft.branch]} ·{' '}
              {changed ? 'Alterações pendentes' : 'Build salva'}
            </p>
            {keys.map((key, index) => (
              <label key={key}>
                <span>
                  Tecla <kbd>{key}</kbd>
                </span>
                <select
                  value={draft.skills[index]}
                  onChange={(event) =>
                    selectSlot(index, event.target.value as WorldWarriorSkillId)
                  }
                >
                  {choices.map((id) => (
                    <option key={id} value={id}>
                      {WORLD_WARRIOR_SKILLS[id].name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <p>
              {level < 2
                ? '1 ponto de modificação no nível 2'
                : (modifier ?? '1 ponto de modificação disponível')}
            </p>
            <button
              type="button"
              className="warrior-tree-save"
              disabled={!changed}
              onClick={() => onSave(draft)}
            >
              Salvar build
            </button>
            {feedback && <p role="alert">{feedback}</p>}
          </section>
        </aside>
      </div>
    </fieldset>
  );
}
