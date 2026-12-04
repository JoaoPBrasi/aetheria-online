import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import {
  WARRIOR_BRANCHES,
  WARRIOR_BRANCH_META,
  WARRIOR_BRANCH_IDS,
  WARRIOR_BRANCH_NODES,
  WARRIOR_TALENT_NODES,
  WORLD_WARRIOR_SKILLS,
  STARTER_WARRIOR_SKILLS,
  WARRIOR_BUILD_ERROR,
  WARRIOR_BUILD_IN_COMBAT,
  TALENT_XP,
  warriorAvailableSkills,
  warriorNodeRank,
  warriorNodeUnlocked,
  warriorSkillAvailable,
  warriorSpentTalentPoints,
  warriorTotalTalentPoints,
  type WarriorBuild,
  type WarriorTalentNodeId,
  type WarriorTalentRanks,
  type WorldWarriorSkillId,
} from '@aetheria/shared';
import {
  WARRIOR_TREES,
  type Branch,
  type WarriorTreeNode,
} from './warrior-tree-model';

const keys = ['Q', 'E', 'F'] as const;

function sanitizeSkillsForNodes(
  branch: Branch,
  skills: WarriorBuild['skills'],
  nodes: WarriorTalentRanks,
  level: number,
): WarriorBuild['skills'] {
  const next = [...skills] as WarriorBuild['skills'];
  const draftLike = { branch, nodes };
  for (const [slot, id] of next.entries()) {
    if (!warriorSkillAvailable(id, draftLike, level)) {
      const replacement = STARTER_WARRIOR_SKILLS.find(
        (basic) => !next.includes(basic),
      );
      if (replacement) next[slot] = replacement;
    }
  }
  return next;
}

function pruneOrphanNodes(
  branch: Branch,
  nodes: WarriorTalentRanks,
  level: number,
): WarriorTalentRanks {
  const next: WarriorTalentRanks = { ...nodes };
  let changed = true;
  while (changed) {
    changed = false;
    for (const def of WARRIOR_BRANCH_NODES[branch]) {
      const rank = next[def.id] ?? 0;
      if (rank <= 0) continue;
      const parentOk =
        !def.parentId ||
        WARRIOR_TALENT_NODES[def.parentId].maxRank === 0 ||
        (next[def.parentId] ?? 0) >= 1;
      if (!parentOk || level < def.minLevel) {
        delete next[def.id];
        changed = true;
      }
    }
  }
  return next;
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
  const node = tree.nodes[selection.index] ?? tree.nodes[0]!;
  const changed = saved !== JSON.stringify(draft);

  const totalPoints = warriorTotalTalentPoints(level);
  const availablePoints = Math.max(
    0,
    totalPoints - warriorSpentTalentPoints(build.nodes),
  );
  const previewPoints = Math.max(
    0,
    totalPoints - warriorSpentTalentPoints(draft.nodes),
  );

  useLayoutEffect(() => {
    if (selection.reveal && window.matchMedia('(max-width: 650px)').matches)
      detail.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [selection]);

  const choices = warriorAvailableSkills(draft, level);

  const activateBranch = (targetBranch: Branch) => {
    const nodes: WarriorTalentRanks =
      targetBranch === build.branch ? { ...build.nodes } : {};
    const skills = sanitizeSkillsForNodes(
      targetBranch,
      draft.skills,
      nodes,
      level,
    );
    setDraft({
      branch: targetBranch,
      skills,
      nodes,
    });
  };

  const resetNodes = () => {
    const nodes: WarriorTalentRanks = {};
    const skills = sanitizeSkillsForNodes(draft.branch, draft.skills, nodes, level);
    setDraft({
      branch: draft.branch,
      skills,
      nodes,
    });
  };

  const changeNodeRank = (nodeId: WarriorTalentNodeId, delta: 1 | -1) => {
    if (draft.branch !== viewed) return;
    const def = WARRIOR_TALENT_NODES[nodeId];
    const current = draft.nodes[nodeId] ?? 0;
    const nextRank = current + delta;
    if (nextRank < 0 || nextRank > def.maxRank) return;
    if (delta > 0 && (previewPoints <= 0 || !warriorNodeUnlocked(nodeId, draft, level)))
      return;

    const rawNodes: WarriorTalentRanks = { ...draft.nodes };
    if (nextRank === 0) delete rawNodes[nodeId];
    else rawNodes[nodeId] = nextRank;

    const nodes = pruneOrphanNodes(draft.branch, rawNodes, level);
    const skills = sanitizeSkillsForNodes(draft.branch, draft.skills, nodes, level);
    setDraft({
      branch: draft.branch,
      skills,
      nodes,
    });
  };

  const selectSlot = (slot: number, id: WorldWarriorSkillId) => {
    const skills = [...draft.skills] as WarriorBuild['skills'];
    const other = skills.indexOf(id);
    if (other >= 0) skills[other] = skills[slot]!;
    skills[slot] = id;
    setDraft({ ...draft, skills });
  };

  const feedback =
    error === WARRIOR_BUILD_ERROR || error === WARRIOR_BUILD_IN_COMBAT
      ? error
      : undefined;

  const nodeState = (item: WarriorTreeNode) => {
    const isAbility = item.kind === 'starter' || item.kind === 'skill';
    const isActiveBranch = viewed === draft.branch;
    const isSavedBranch = viewed === build.branch;
    const rank = isActiveBranch ? warriorNodeRank(draft, item.id) : 0;
    const savedRank = isSavedBranch ? warriorNodeRank(build, item.id) : 0;
    const unlocked = isActiveBranch
      ? warriorNodeUnlocked(item.id, draft, level)
      : level >= item.minLevel && !item.parentId;
    const locked = level < item.minLevel || (isActiveBranch ? !unlocked : true);
    const maxed = item.maxRank > 0 && rank >= item.maxRank;

    const equippedSlot =
      item.skillId !== undefined ? keys[draft.skills.indexOf(item.skillId)] : undefined;
    const savedEquippedSlot =
      item.skillId !== undefined ? keys[build.skills.indexOf(item.skillId)] : undefined;

    const skillUsable =
      item.skillId !== undefined &&
      (item.kind === 'starter' || (isActiveBranch && rank >= 1));

    const currentKey =
      equippedSlot && skillUsable
        ? equippedSlot
        : rank > 0
          ? `${rank}/${item.maxRank}`
          : undefined;
    const previousKey =
      savedEquippedSlot &&
      (item.skillId !== undefined &&
        (item.kind === 'starter' || (isSavedBranch && savedRank >= 1)))
        ? savedEquippedSlot
        : savedRank > 0
          ? `${savedRank}/${item.maxRank}`
          : undefined;

    const usage = currentKey
      ? currentKey === previousKey
        ? 'saved'
        : 'pending'
      : undefined;

    const label =
      level < item.minLevel
        ? `Nível ${item.minLevel} necessário`
        : !isActiveBranch
          ? item.kind === 'starter' && equippedSlot
            ? `Na barra (${equippedSlot})`
            : 'Outra árvore'
          : !unlocked
            ? `Requer ${WARRIOR_TALENT_NODES[item.parentId!]!.name}`
            : item.kind === 'starter'
              ? equippedSlot
                ? `Inicial · ${equippedSlot}`
                : 'Inicial'
              : rank > 0
                ? usage === 'pending'
                  ? 'A salvar'
                  : equippedSlot
                    ? `Na barra (${equippedSlot})`
                    : maxed
                      ? 'Máximo'
                      : 'Investido'
                : previousKey
                  ? 'Remoção a salvar'
                  : 'Disponível';

    const mark =
      equippedSlot && skillUsable
        ? equippedSlot
        : rank > 0
          ? usage === 'pending'
            ? '•'
            : '✓'
          : undefined;

    const badge =
      item.maxRank > 0 ? `${rank}/${item.maxRank}` : `${item.minLevel}`;

    return {
      isAbility,
      isActiveBranch,
      rank,
      unlocked,
      locked: item.kind === 'starter' ? false : locked,
      maxed,
      skillUsable,
      equippedSlot,
      usage,
      label,
      mark,
      badge,
    };
  };

  const selected = nodeState(node);
  const parentName = node.parentId
    ? WARRIOR_TALENT_NODES[node.parentId].name
    : undefined;
  const allocatedCount = warriorSpentTalentPoints(draft.nodes);

  return (
    <fieldset
      className="warrior-build-panel"
      data-branch={viewed}
      aria-label="Especializações do Guerreiro"
    >
      <nav className="warrior-branch-tabs" aria-label="Árvores do Guerreiro">
        {WARRIOR_BRANCH_IDS.map((branch) => {
          const meta = WARRIOR_BRANCH_META[branch];
          return (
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
              <span aria-hidden="true">{meta.icon}</span>
              <span className="warrior-branch-label">
                <strong>{meta.name}</strong>
                <small className="warrior-branch-sub">{meta.subtitle}</small>
              </span>
              {build.branch === branch && <small>Ativo</small>}
            </button>
          );
        })}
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
        <span>Pontos de talento disponíveis</span>
        <strong>
          {availablePoints} / {totalPoints}
        </strong>
        <small data-pending={previewPoints !== availablePoints}>
          {previewPoints !== availablePoints
            ? `Após salvar: ${previewPoints} / ${totalPoints} disponíveis · 1 ponto por nível`
            : '1 ponto por nível de combate · Redistribuição gratuita fora de combate'}
        </small>
      </div>
      <div className="warrior-tree-layout">
        <section
          className="warrior-tree-board"
          aria-label={`Árvore ${WARRIOR_BRANCHES[viewed]}`}
        >
          <header>
            <h2>
              {WARRIOR_BRANCHES[viewed]} · {tree.subtitle}
            </h2>
            <p>{tree.description}</p>
            <div className="warrior-tree-legend" aria-label="Legenda">
              <span data-type="ability">Habilidade</span>
              <span data-type="modifier">Talento / Mod.</span>
              <span data-type="locked">Bloqueado</span>
            </div>
          </header>
          <div className="warrior-tree-map" ref={graph}>
            {tree.nodes.map((item) => {
              if (item.parent < 0) return null;
              const parent = tree.nodes[item.parent]!;
              const itemState = nodeState(item);
              const style = {
                '--column': parent.column,
                '--row': parent.row,
                '--columns': item.column - parent.column,
                '--rows': item.row - parent.row,
              } as CSSProperties;
              return (
                <span
                  key={item.id}
                  className="warrior-tree-link"
                  style={style}
                  data-planned={itemState.locked}
                  aria-hidden="true"
                />
              );
            })}
            {tree.nodes.map((item, index) => {
              const presentation = nodeState(item);
              const type = presentation.isAbility ? 'Habilidade' : 'Talento';
              return (
                <button
                  type="button"
                  key={item.id}
                  className="warrior-tree-node"
                  data-kind={item.kind}
                  data-type={presentation.isAbility ? 'ability' : 'modifier'}
                  data-locked={presentation.locked}
                  data-maxed={presentation.maxed}
                  data-usage={presentation.usage}
                  style={
                    {
                      '--column': item.column,
                      '--row': item.row,
                    } as CSSProperties
                  }
                  aria-label={`${item.name}, nível ${item.minLevel}, ${presentation.label}, ${type}`}
                  title={`${item.name} · ${type} · ${presentation.label}`}
                  aria-pressed={selection.index === index}
                  onClick={() => setSelection({ index, reveal: true })}
                >
                  <span className="warrior-tree-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="warrior-tree-level" aria-hidden="true">
                    {presentation.badge}
                  </span>
                  {presentation.mark && (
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
                data-type={selected.isAbility ? 'ability' : 'modifier'}
              >
                {node.kind === 'starter'
                  ? 'Habilidade inicial'
                  : node.kind === 'skill'
                    ? `Habilidade · ${selected.rank}/${node.maxRank}`
                    : node.kind === 'modifier'
                      ? `Modificador · ${selected.rank}/${node.maxRank}`
                      : `Talento passivo · ${selected.rank}/${node.maxRank}`}
              </span>
              <h3>{node.name}</h3>
              <p className="warrior-node-status" data-usage={selected.usage}>
                Nível {node.minLevel} · {selected.label}
              </p>
            </div>
            <p>{node.description}</p>
            {parentName && !selected.unlocked && selected.isActiveBranch && (
              <p className="warrior-node-req">
                Pré-requisito: 1 ponto em <strong>{parentName}</strong>.
              </p>
            )}
            {draft.branch !== viewed ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => activateBranch(viewed)}
              >
                Ativar árvore {WARRIOR_BRANCHES[viewed]}
              </button>
            ) : (
              node.maxRank > 0 && (
                <div className="warrior-node-actions">
                  <button
                    type="button"
                    disabled={
                      busy ||
                      !selected.unlocked ||
                      selected.rank >= node.maxRank ||
                      previewPoints <= 0
                    }
                    onClick={() => changeNodeRank(node.id, 1)}
                  >
                    + Investir ponto
                  </button>
                  <button
                    type="button"
                    disabled={busy || selected.rank <= 0}
                    onClick={() => changeNodeRank(node.id, -1)}
                  >
                    − Remover ponto
                  </button>
                </div>
              )
            )}
            {node.skillId && selected.skillUsable && (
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
                      draft.skills[index] === node.skillId
                    }
                    onClick={() => selectSlot(index, node.skillId!)}
                  >
                    Equipar <kbd>{key}</kbd>
                  </button>
                ))}
              </div>
            )}
          </section>
          <section
            className="warrior-tree-loadout"
            aria-label="Barra e talentos"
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
            <p>
              Pontos investidos · {allocatedCount} / {totalPoints}
            </p>
            <div className="warrior-loadout-actions">
              <button
                type="button"
                className="warrior-tree-reset"
                disabled={busy || allocatedCount === 0}
                onClick={resetNodes}
              >
                Limpar pontos
              </button>
              <button
                type="button"
                className="warrior-tree-save"
                disabled={busy || !changed}
                onClick={() => onSave(draft)}
              >
                {busy && changed ? 'Aguardando confirmação…' : 'Salvar build'}
              </button>
            </div>
            {feedback && <p role="alert">{feedback}</p>}
          </section>
        </aside>
      </div>
    </fieldset>
  );
}
