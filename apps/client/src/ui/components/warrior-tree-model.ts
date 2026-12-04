import {
  WARRIOR_BRANCH_META,
  WARRIOR_BRANCH_NODES,
  type WarriorBranch,
  type WarriorTalentNodeDef,
} from '@aetheria/shared';

export type Branch = WarriorBranch;

export type WarriorTreeNode = WarriorTalentNodeDef & {
  parent: number;
};

function warriorTree(branch: Branch) {
  const meta = WARRIOR_BRANCH_META[branch];
  const rawNodes = WARRIOR_BRANCH_NODES[branch];
  const indexById = new Map(rawNodes.map((n, index) => [n.id, index] as const));
  const nodes: WarriorTreeNode[] = rawNodes.map((node) => ({
    ...node,
    parent: node.parentId ? (indexById.get(node.parentId) ?? -1) : -1,
  }));
  return {
    name: meta.name,
    subtitle: meta.subtitle,
    icon: meta.icon,
    description: meta.description,
    nodes,
  };
}

export const WARRIOR_TREES = {
  offensive: warriorTree('offensive'),
  balanced: warriorTree('balanced'),
  defensive: warriorTree('defensive'),
};
