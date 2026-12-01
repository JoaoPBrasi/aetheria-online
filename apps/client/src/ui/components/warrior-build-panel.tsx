import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import {
  WARRIOR_BRANCHES,
  DEFAULT_WARRIOR_BUILD,
  WARRIOR_BRANCH_IDS,
  WORLD_WARRIOR_SKILLS,
  WORLD_WARRIOR_SKILL_IDS,
  WARRIOR_BUILD_ERROR,
  WARRIOR_BUILD_IN_COMBAT,
  WARRIOR_MODIFIER_LEVEL,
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

function nodeUse(node: WarriorTreeNode, branch: Branch, build: WarriorBuild) {
  if (node.kind === 'skill') return keys[build.skills.indexOf(node.id)];
  if (node.kind === 'slow') return build.slowingSkill ?? undefined;
  if (node.kind === 'signature' && build.branch === branch && build.specialized)
    return 'especialização';
}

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
  const saved = JSON.stringify(build);
  const [editing, setEditing] = useState(() => ({ saved, draft: build }));
  if (editing.saved !== saved) setEditing({ saved, draft: build });
  const draft = editing.saved === saved ? editing.draft : build;
  const setDraft = (next: WarriorBuild) => setEditing({ saved, draft: next });
  const [viewed, setViewed] = useState<Branch>(build.branch);
  const [selection, setSelection] = useState({ index: 0, reveal: false });
  const graph = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLElement>(null);
  const tree = WARRIOR_TREES[viewed];
  const node = tree.nodes[selection.index]!;
  const changed = saved !== JSON.stringify(draft);
  const totalPoints = level >= WARRIOR_MODIFIER_LEVEL ? 1 : 0;
  const availablePoints =
    build.specialized || build.slowingSkill ? 0 : totalPoints;
  const previewPoints =
    draft.specialized || draft.slowingSkill ? 0 : totalPoints;
  useLayoutEffect(() => {
    if (selection.reveal && window.matchMedia('(max-width: 650px)').matches)
      detail.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [selection]);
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
  const nodeState = (item: WarriorTreeNode) => {
    const ability = item.kind === 'skill' || item.kind === 'planned';
    const locked = level < item.level || item.kind === 'planned';
    const current = nodeUse(item, viewed, draft);
    const previous = nodeUse(item, viewed, build);
    const usage = current
      ? current === previous
        ? 'saved'
        : 'pending'
      : undefined;
    const label =
      item.kind === 'planned'
        ? 'Em planejamento'
        : locked
          ? 'Bloqueado'
          : usage === 'pending'
            ? 'A salvar'
            : usage === 'saved'
              ? ability
                ? 'Na barra'
                : 'Aplicado'
              : previous
                ? 'Remoção a salvar'
                : 'Disponível';
    const mark =
      item.kind === 'skill' ? current : usage === 'pending' ? '•' : '✓';
    return { ability, locked, label, usage, mark };
  };
  const selected = nodeState(node);
  return (
    <fieldset
      className="warrior-build-panel"
      data-branch={viewed}
      aria-label="Especializações do Guerreiro"
    >
      <nav className="warrior-branch-tabs" aria-label="Árvores do Guerreiro">
        {WARRIOR_BRANCH_IDS.map((branch) => (
          <button
            type="button"
            key={branch}
            aria-pressed={viewed === branch}
            onClick={() => {
              if (viewed === branch) return;
              setViewed(branch);
              setSelection({ index: 0, reveal: false });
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
      <div className="warrior-points-summary" role="status" aria-atomic="true">
        <span>Pontos de modificação disponíveis</span>
        <strong>
          {availablePoints} / {totalPoints}
        </strong>
        <small data-pending={previewPoints !== availablePoints}>
          {totalPoints === 0
            ? `1 ponto no nível ${WARRIOR_MODIFIER_LEVEL}`
            : previewPoints !== availablePoints
              ? `Após salvar: ${previewPoints} / ${totalPoints} disponíveis`
              : 'Compartilhados entre os três ramos'}
        </small>
      </div>
      <div className="warrior-tree-layout">
        <section
          className="warrior-tree-board"
          aria-label={`Árvore ${WARRIOR_BRANCHES[viewed]}`}
        >
          <header>
            <h2>{WARRIOR_BRANCHES[viewed]}</h2>
            <p>{tree.description}</p>
            <div className="warrior-tree-legend" aria-label="Legenda">
              <span data-type="ability">Habilidade</span>
              <span data-type="modifier">Modificação</span>
              <span data-type="locked">Bloqueado</span>
            </div>
          </header>
          <div className="warrior-tree-map" ref={graph}>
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
            {tree.nodes.map((item, index) => {
              const presentation = nodeState(item);
              const type = presentation.ability ? 'Habilidade' : 'Modificação';
              return (
                <button
                  type="button"
                  key={item.name}
                  className="warrior-tree-node"
                  data-kind={item.kind}
                  data-type={presentation.ability ? 'ability' : 'modifier'}
                  data-locked={presentation.locked}
                  data-usage={presentation.usage}
                  style={
                    {
                      '--column': item.column,
                      '--row': item.row,
                    } as CSSProperties
                  }
                  aria-label={`${item.name}, nível ${item.level}, ${presentation.label}, ${type}`}
                  title={`${item.name} · ${type} · ${presentation.label}`}
                  aria-pressed={selection.index === index}
                  onClick={() => setSelection({ index, reveal: true })}
                >
                  <span className="warrior-tree-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="warrior-tree-level" aria-hidden="true">
                    {item.level}
                  </span>
                  {presentation.usage && (
                    <span className="warrior-tree-mark" aria-hidden="true">
                      {presentation.mark}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
        <aside className="warrior-build-details">
          <section
            ref={detail}
            className="warrior-tree-detail"
            aria-label="Detalhes do nó"
          >
            <button
              type="button"
              className="warrior-tree-back"
              onClick={() => {
                const current = graph.current?.querySelector<HTMLButtonElement>(
                  '[aria-pressed="true"]',
                );
                current?.focus({ preventScroll: true });
                current?.scrollIntoView({
                  block: 'center',
                  behavior: 'instant',
                });
              }}
            >
              Voltar à árvore
            </button>
            <div
              className="warrior-tree-heading"
              aria-live="polite"
              aria-atomic="true"
            >
              <span
                className="warrior-tree-kind"
                data-type={selected.ability ? 'ability' : 'modifier'}
              >
                {selected.ability ? 'Habilidade' : 'Modificação · 1 ponto'}
              </span>
              <h3>{node.name}</h3>
              <p className="warrior-node-status" data-usage={selected.usage}>
                Nível {node.level} · {selected.label}
              </p>
            </div>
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
                      busy ||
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
                  disabled={busy}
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
                  busy ||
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
                <button type="button" disabled={busy} onClick={prepareBranch}>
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
                  disabled={busy}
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
            {totalPoints > 0 && (
              <p>Modificação na build · {modifier ?? 'Nenhuma'}</p>
            )}
            <button
              type="button"
              className="warrior-tree-save"
              disabled={busy || !changed}
              onClick={() => onSave(draft)}
            >
              {busy && changed ? 'Aguardando confirmação…' : 'Salvar build'}
            </button>
            {feedback && <p role="alert">{feedback}</p>}
          </section>
        </aside>
      </div>
    </fieldset>
  );
}
