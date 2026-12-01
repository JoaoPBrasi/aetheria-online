import {
  WORLD_WARRIOR_SKILLS,
  WORLD_WARRIOR_SKILL_IDS,
  WARRIOR_SIGNATURES,
  WARRIOR_MODIFIER_LEVEL,
  type WarriorBuild,
  type WorldWarriorSkillId,
} from '@aetheria/shared';

export type Branch = WarriorBuild['branch'];
const branchInfo = {
  offensive: {
    icon: '⚔',
    description: 'Avance, mantenha a pressão e capitalize aberturas.',
    roadmap: [
      'Talho Largo',
      'Ímpeto',
      'Corte Ascendente',
      'Ruptura',
      'Pressão Contínua',
      'Corte de Travessia',
      'Sequência Fendida',
      'Investida Decisiva',
    ],
  },
  balanced: {
    icon: '⇄',
    description: 'Alterne contra-ataques e reposicionamento.',
    roadmap: [
      'Cadência de Aço',
      'Passo Lateral',
      'Marca do Duelista',
      'Guarda Alternada',
      'Resposta Rápida',
      'Ritmo de Batalha',
      'Contra-ataque em Arco',
      'Duelo em Movimento',
    ],
  },
  defensive: {
    icon: '⛨',
    description: 'Controle a aproximação inimiga e sustente a guarda.',
    roadmap: [
      'Desafio',
      'Interposição',
      'Postura Firme',
      'Cobertura',
      'Batida de Escudo',
      'Bastião Móvel',
      'Última Linha',
      'Bastião de Ferro',
    ],
  },
} as const;

type Node = {
  name: string;
  icon: string;
  level: number;
  column: number;
  row: number;
  parent: number;
};
export type WarriorTreeNode = Node &
  (
    | { kind: 'skill'; id: WorldWarriorSkillId; description: string }
    | { kind: 'slow' | 'signature'; description: string }
    | { kind: 'planned' }
  );

const icons: Record<WorldWarriorSkillId, string> = {
  step_cut: '➶',
  crushing_blow: '⚔',
  tendon_cut: '✧',
  retreating_step: '↶',
  shield_rebuff: '⛨',
  shield_wall: '▣',
};

function warriorTree(branch: Branch) {
  const { icon, description, roadmap } = branchInfo[branch];
  const signature = WARRIOR_SIGNATURES[branch];
  const core = WORLD_WARRIOR_SKILL_IDS.filter(
    (id) => WORLD_WARRIOR_SKILLS[id].branch === branch,
  ).sort(
    (a, b) => WORLD_WARRIOR_SKILLS[a].level - WORLD_WARRIOR_SKILLS[b].level,
  );
  const [base, advanced] = core;
  const node = (
    id: WorldWarriorSkillId,
    row: number,
    parent: number,
  ): WarriorTreeNode => ({
    kind: 'skill',
    id,
    name: WORLD_WARRIOR_SKILLS[id].name,
    description: WORLD_WARRIOR_SKILLS[id].description,
    level: WORLD_WARRIOR_SKILLS[id].level,
    icon: icons[id],
    column: 1,
    row,
    parent,
  });
  const nodes: WarriorTreeNode[] = [
    node(base!, 0, -1),
    {
      kind: 'slow',
      name: 'Retardante',
      description:
        'Reduz a velocidade de perseguição do alvo em 20% por 1 s ao acertar.',
      level: WARRIOR_MODIFIER_LEVEL,
      icon: '⌛',
      column: 0,
      row: 1,
      parent: 0,
    },
    node(advanced!, 1, 0),
    {
      kind: 'signature',
      ...signature,
      level: 4,
      icon: '◆',
      column: 2,
      row: 1,
      parent: 2,
    },
  ];
  const positions = [
    [1, 2, 2],
    [0, 3, 4],
    [2, 3, 4],
    [1, 4, 5],
    [0, 5, 7],
    [2, 5, 7],
    [1, 6, 8],
    [1, 7, 10],
  ] as const;
  roadmap.forEach((name, index) => {
    const [column, row, parent] = positions[index]!;
    nodes.push({
      kind: 'planned',
      name,
      icon,
      level: 6 + index * 2,
      column,
      row,
      parent,
    });
  });
  return { icon, description, nodes };
}

export const WARRIOR_TREES = {
  offensive: warriorTree('offensive'),
  balanced: warriorTree('balanced'),
  defensive: warriorTree('defensive'),
};
