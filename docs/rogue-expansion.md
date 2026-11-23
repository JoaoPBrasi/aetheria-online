# Rogue — arte original e animações

Correção em 23/11/2026: o compositor anterior desenhava um personagem semelhante. Ele foi substituído por recortes das folhas originais de `Npc's/Rogue`, sem recoloração, desenho de capuz ou substituição corporal. A arte gerada anteriormente não é mais consumida pelo atlas ativo.

## Folhas nativas usadas

| Ação | Folha | Célula | Quadros nativos | Uso |
|---|---|---|---|---|
| Idle | 128×32 | 32×32 | 4 | Cópia com deslocamento (16,16) para célula 64×64 |
| Run | 384×64 | 64×64 | 6 | Cópia com deslocamento (0,-16), alinhando os pés |
| Death | 384×32 | 64×32 | 6 | Cópia com deslocamento (0,16); quadros repetidos para manter o contrato de oito quadros |

Death não tem 12 quadros de 32 pixels: essa divisão cortaria o personagem ao meio. São seis quadros de 64×32. A sequência de retorno percorre esses recortes em sentido inverso.

As três folhas têm a mesma vista. Esquerda usa espelhamento; os comandos frente/costas usam a vista disponível como fallback, informado no laboratório. Não há desenhos originais separados de frente/costas neste pacote.

## Ações adicionais e limites

Os 39 contratos de ação e as 156 sequências direcionais continuam registrados, mas **não representam 39 animações originais distintas**. Walk e demais deslocamentos reutilizam Run; ações de ataque/interação reutilizam Idle, mantendo duração, efeitos e equipamento. Não existem novas poses de ataque, pesca, transporte ou rega desenhadas nesta correção. Adaptar essas poses com a identidade exata exigirá trabalho artístico adicional aprovado pelo usuário.

O arquivo `docs/rogue-animation-keys.txt` lista as chaves. Cada sequência do atlas declara `nativeAction`, `adapted`, `directionalFallback` e `provenance`, com recorte, quadro de origem, deslocamento e espelhamento de cada imagem. As armas e os VFX continuam em camadas independentes. Os offsets das armas foram ajustados às mãos do personagem original; não acompanham mais as poses da base corporal anterior.

## Auditoria da base corporal

O inventário completo dos 84 arquivos PNG/Aseprite está em `docs/rogue-animation-audit.json`. Todos os frames abaixo são 64×64; há três PNGs por ação, Down/Side/Up (Pierce usa Top). Esses arquivos agora servem como referência de catálogo e tempo; seus pixels não entram no Rogue.

| Grupo Body_A | Dimensão da folha | Quadros | Repetição esperada | Arte atual do Rogue |
|---|---|---|---|---|
| Carry_Idle | 256×64 | 4 | contínua | Idle reutilizado |
| Carry_Run | 384×64 | 6 | contínua | Run reutilizado |
| Carry_Walk | 384×64 | 6 | contínua | Run reutilizado |
| Collect_Base | 512×64 | 8 | única | Idle reutilizado |
| Crush_Base | 512×64 | 8 | única | Idle reutilizado |
| Death_Base | 512×64 | 8 | única | Death original reamostrado |
| Fishing_Base | 512×64 | 8 | contínua | Idle reutilizado |
| Hit_Base | 256×64 | 4 | única | Idle reutilizado + flash |
| Idle_Base | 256×64 | 4 | contínua | Idle original |
| Pierce_Base | 512×64 | 8 | única | Idle reutilizado + arma/VFX |
| Run_Base | 384×64 | 6 | contínua | Run original |
| Slice_Base | 512×64 | 8 | única | Idle reutilizado + arma/VFX |
| Walk_Base | 384×64 | 6 | contínua | Run reutilizado |
| Watering_Base | 512×64 | 8 | única | Idle reutilizado |

## Organização

- Shared: catálogo `rogue-art.ts`, materiais Zod, itens/receitas, prioridades. Sem alteração nos contratos de rede nesta correção.
- Client: `build-rogue-art.mjs` copia os originais para `art/sprites/rogue/original` e o diretório público; `character-art/rogue.js` compõe o atlas exclusivamente por recortes desses PNGs. `RoguePlayer` e o retrato Canvas consomem esse atlas. O manifesto indica `artSource: original-npc-rogue`.
- Server: fabricação/equipamento/persistência da entrega anterior preservados. As armas continuam sincronizadas pelo campo string `PlayerPresence.weapon`, com itens string no Prisma, sem migração.

Os originais em Pictures são somente lidos. Para regenerar: `node scripts/build-rogue-art.mjs`. A variável `ROGUE_ASSET_ROOT` permite mudar a localização do pacote. O atlas tem 1.076 quadros em 2048×2176, com célula 64×64 e pivô (32,48).

## Armas e efeitos

Na bancada: madeira usa 2 madeiras + 1 fibra; osso usa 3 fragmentos de osso + 1 madeira + 1 fibra. As duas receitas usam a profissão existente de ferreiro. Equipe pelo inventário; o servidor valida e publica o item. Dano base: 22 e 27, respectivamente.

No laboratório `/rogue-lab.html`, selecione a ação e a arma. Código de apresentação local:

```ts
actor.setWeapon('wood_daggers');
actor.setWeapon('bone_daggers');
actor.setWeapon(undefined);
```

No multiplayer, use a ação já validada:

```ts
room.send('action', { id: crypto.randomUUID(), revision, kind: 'equip', from: slotIndex });
```

Continuam disponíveis arco de corte em Graphics, lascas marrons para madeira, fragmentos claros para osso, poeira de corrida/esquiva, flash de dano, fade de morte e cor de veneno na arma. O emissor tem limite de 32 partículas; os objetos de efeitos são reutilizados e destruídos junto ao personagem.

## Verificação da correção

- `node scripts/check-rogue-original.mjs`: cópias SHA-256 idênticas ao pacote e 1.076 quadros comparados pixel a pixel com seus recortes originais, incluindo espelhamento. Nenhuma diferença.
- `node scripts/inspect-rogue-art.mjs`: zero quadros vazios, zero cortes na borda e zero pixels parcialmente transparentes no atlas.
- `node scripts/check-rogue-expansion.mjs`: 3.228 combinações de quadro/material, 156 chaves registradas, uma única cena/canvas e zero erros de execução ou texturas ausentes.
- 159 testes unitários aprovados; tipos do cliente/servidor e build Vite aprovados; lint dos arquivos alterados aprovado. O lint geral mantém pendências anteriores, documentadas na entrega anterior.
- Os 42 testes de integração de fabricação/equipamento/sincronização foram aprovados na entrega anterior. Não foram repetidos nesta correção exclusivamente visual.
- Comparação em `art/rogue-original-comparison.png`; captura do Phaser em `art/rogue-expansion-phaser.png`.
