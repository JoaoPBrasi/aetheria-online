# Expansão Rogue — auditoria e plano

Auditoria realizada em 23/11/2026 antes das alterações. Originais em Pictures somente para leitura. Cada pasta Body_A contém três PNGs e três arquivos Aseprite correspondentes. Frames de 64 × 64, linhas únicas; Down, Side e Up (Pierce usa Top). Esquerda derivada por espelhamento.

| Pasta | Folha por direção | Quadros | Repetição esperada | NPC Rogue | Integração |
|---|---|---|---|---|---|
| Carry_Idle | 256×64 | 4 | contínua | não | composição |
| Carry_Run | 384×64 | 6 | contínua | não | composição |
| Carry_Walk | 384×64 | 6 | contínua | não | composição |
| Collect_Base | 512×64 | 8 | única | não | composição |
| Crush_Base | 512×64 | 8 | única | não | composição |
| Death_Base | 512×64 | 8 | única | sim, layout diferente | composição da base completa |
| Fishing_Base | 512×64 | 8 | contínua | não | composição |
| Hit_Base | 256×64 | 4 | única | não | composição |
| Idle_Base | 256×64 | 4 | contínua | sim, layout diferente | composição consistente |
| Pierce_Base | 512×64 | 8 | única | não | composição |
| Run_Base | 384×64 | 6 | contínua | sim, layout diferente | composição consistente |
| Slice_Base | 512×64 | 8 | única | não | composição |
| Walk_Base | 384×64 | 6 | contínua | não | composição |
| Watering_Base | 512×64 | 8 | única | não | composição |

Nomes dos PNGs: `<ação>_Down-Sheet.png`, `<ação>_Side-Sheet.png`, `<ação>_Up-Sheet.png`; em Pierce, `Pierce_Top-Sheet.png` substitui Up. Cada PNG tem seu arquivo `<ação>_<direção>.aseprite`. Carry mantém o prefixo Carry_.

NPC Rogue: `Idle/Idle-Sheet.png` 128×32; `Run/Run-Sheet.png` 384×64; `Death/Death-Sheet.png` 384×32. Esses layouts não podem ser tratados como as folhas direcionais 64×64 do Body_A. O Rogue já implantado possui compositor próprio, capuz verde, couro escuro e faixa vinho; sua identidade é a referência da ampliação para evitar mudança de personagem durante as ações.

Armas encontradas em `Weapons/Wood/Wood.png` e `Weapons/Bone/Bone.png`, com Aseprite correspondente. São coleções de armas, não animações prontas.

## Plano por workspace

- Shared: catálogo tipado de ações e materiais, validação Zod, itens e receitas de adagas de madeira/osso. Reutilizar WeaponId e PlayerPresence.weapon, serializado como string.
- Client: ampliar compositor/atlas sem armas embutidas; registrar sequências Phaser; controlar prioridade/conclusão; adicionar camada de arma e efeitos reutilizáveis; laboratório Phaser para inspeção de todas as ações. Inventário e fabricação React usam o catálogo compartilhado.
- Server: reutilizar fluxo validado de fabricação/equipamento e publicação da arma; manter persistência por itemId string no Prisma, sem migração destrutiva. Corrigir erro de tipagem existente na seleção de habilidades necessário para passar a checagem.

Pontos existentes: `RogueConfig.ts`, `gameplay.ts`, `events/world-state.ts`, `WorldScene.preload`, `RoguePlayer`, `PlayerAvatar`, `character-portrait.tsx`, `character-customizer.tsx`, `medieval-art.tsx`, `gameplay-repository.ts`, `world-room.ts` e `schema.prisma`.

## Implementação e uso

O atlas passou a ter 1.076 quadros, células de 64×64, pivô (32,48), dimensões 2048×2176 e 39 ações com quatro direções. A lista exata das 156 chaves registradas está em `docs/rogue-animation-keys.txt`. O inventário completo dos 84 arquivos fonte PNG/Aseprite, com dimensões dos PNGs, está em `docs/rogue-animation-audit.json`. A geração pode ser repetida com `node scripts/build-rogue-art.mjs`; `ROGUE_ASSET_ROOT` permite apontar outra cópia do pacote. As fontes usadas são copiadas para `art/sprites/rogue/body`; os originais em Pictures são somente lidos.

Todas as 14 ações da auditoria estão presentes. As ações existentes de habilidades continuam disponíveis. Armas e VFX foram retirados dos pixels do atlas para compor camadas independentes. O controlador registra `rogue_<ação>-<direção>`, mantém o avanço pelo tempo da ação, emite conclusão, prioriza morte/dano/ataque e trata cancelamentos recebidos. Esquerda tem quadros próprios espelhados na geração, com empunhadura e ângulo correspondentes.

O catálogo `ROGUE_WEAPONS` define material, item, textura, recorte, origem, ações, referência dos offsets, alcance, dano e cor do efeito. `RogueMaterialSchema` valida `wood` e `bone`. A fabricação e o equipamento usam `GameActionSchema` e a transação existente. O campo `PlayerPresence.weapon` já é string sincronizada e os itens do Prisma já são strings; nenhuma migração é necessária e os itens antigos permanecem válidos. A verificação de adagas do servidor agora aceita madeira e osso. A ordenação das profissões no snapshot passou a ser estável, evitando diferenças artificiais entre resultado de ação e recarga do banco.

| Receita na bancada | Ingredientes | Produto | Dano base |
|---|---|---|---|
| Adagas de madeira | 2 madeiras + 1 fibra | 1 par de adagas | 22 |
| Adagas de osso | 3 fragmentos de osso + 1 madeira + 1 fibra | 1 par de adagas | 27 |

A bancada usa a profissão já existente de ferreiro para as duas receitas. A interface React lista ingredientes e resultado pelo catálogo compartilhado; equipe pelo inventário. O retrato Canvas do perfil passa a usar a classe e o equipamento atuais, incluindo madeira/osso e a mesma referência de empunhadura. A criação sem equipamento mostra o corpo sem arma.

Para inspecionar no navegador, abra `/rogue-lab.html`, escolha ação, direção e material. Há botões de dano e morte/reanimação. Exemplo de apresentação local:

```ts
actor.setWeapon('wood_daggers');
actor.setWeapon('bone_daggers');
actor.setWeapon(undefined);
```

No mundo multiplayer, a troca deve passar pelo comando existente, sem alterar diretamente a apresentação:

```ts
room.send('action', { id: crypto.randomUUID(), revision, kind: 'equip', from: slotIndex });
```

## Efeitos e limites da entrega

- Corte: arco em Graphics no quadro de contato de ataques, Slice, Pierce, Crush e Corte Sombrio. Cor muda com o material.
- Madeira: partículas marrons de poeira/lascas; osso: fragmentos claros. São feedback do golpe; o dano continua decidido pelo servidor.
- Corrida, esquiva e Passo Sombrio: poeira nos pés, com intervalo de emissão.
- Hit: flash claro curto após redução de vida. Death: sequência única e redução gradual de opacidade, mantendo o último quadro.
- Veneno: coloração da arma durante o efeito confirmado.
- Um emissor com limite de 32 partículas e um Graphics reutilizados por entidade. Tween interrompido e objetos/listeners removidos com a entidade.

As poses adicionais de carregar, pesca e rega estão registradas e disponíveis para inspeção; esta entrega não cria novos sistemas de pesca ou transporte. Empunhaduras de Slice/Pierce usam os offsets existentes; nas ações adicionais sem ferramenta visível a arma é ocultada, e Crush usa detecção da extremidade do braço. O ajuste artístico fino dos quadros continua possível pelo catálogo de offsets. A aparência mantém a identidade do Rogue já implantado, com composição de capuz/couro/faixa, e não tenta interpretar o layout compacto do NPC como se fosse o atlas corporal de 64 pixels.

## Verificações

- 158 testes unitários aprovados, incluindo cobertura das 14 ações, pivôs, quadros, materiais, contratos de receita e prioridades.
- 42 testes de integração aprovados em PostgreSQL isolado. O novo teste fabrica madeira/osso, equipa via WebSocket, verifica ambos os clientes, usa uma habilidade com cada material e confirma osso após reconexão. O roteiro também confirmou restauração após reiniciar o servidor.
- Checagem de tipos dos três workspaces aprovada. O erro anterior na indexação das habilidades foi corrigido por busca tipada no catálogo.
- Build de produção aprovado. O ambiente de execução dos testes possui Node 26, embora o projeto declare Node 24; a execução específica em Node 24 não foi repetida nesta entrega.
- Inspeção Phaser no Chrome: 3.228 combinações de quadro/material, 156 sequências registradas, sem texturas ausentes e sem erros de execução. Captura em `art/rogue-expansion-phaser.png`.
- ESLint aprovado nos arquivos desta entrega e formatação aplicada. O lint geral ainda encontra pendências anteriores em telas de status, retrato de unidade, testes e scripts de outras classes; não foi desativado nem apresentado como aprovado.
