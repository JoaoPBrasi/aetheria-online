# Ladino — Batedor das Sombras

Proposta de classe para o Aetheria web, com atlas de protótipo. Os números deste
documento são valores iniciais de teste. O identificador da classe é `rogue`.
Assassino é a especialização ofensiva do Ladino.

## Identidade

O Ladino abre brechas com uma adaga e escolhe entre finalizar o ataque ou
guardar energia para sair de perigo. É um combatente de alvo único, com
proteção limitada e ferramentas para controlar a distância. A desvantagem
aparece quando dois inimigos se aproximam ou quando o jogador gasta toda a
energia antes de uma investida inimiga.

Em Brumavale, atua como batedor da vila e guia de trilhas. O tutorial começa
com um treino perto da praça e culmina em um duelo controlado contra um
slime do prado. O objetivo é fazer o jogador aprender uma habilidade e
experimentar uma combinação por vez, preservando os atalhos do jogo.

## Combate

- **Energia:** 100 de máximo, regeneração de 10 por segundo em combate e
  20 fora de combate. Regenera em função do tempo do servidor. Começa cheia
  ao criar ou renascer.
- **Pontos de combo:** de 0 a 3, vinculados ao inimigo no qual foram gerados.
  Talho Rápido gera 1 ponto ao acertar. Expiram em 8 s sem novo talho,
  ao trocar o alvo confirmado, quando o alvo morre ou ao abrir outra sessão.
  Alvo de clique e alvo de teclado seguem a mesma regra.
- **Ataque básico:** ataque físico de adaga, com alcance de 56 px e recarga
  inicial de 500 ms, ajustada pela velocidade de ataque já existente.
  Não gasta energia nem gera pontos. A adaga de treino começa com ataque
  base 18. Habilidades ofensivas calculam dano com o ataque físico total.
- **Atributos:** Agilidade e Sorte são as sugestões do criador e usam as
  fórmulas existentes de movimento, esquiva, velocidade de ataque e crítico.
  Força continua contribuindo com poder físico. Vitalidade é a escolha
  defensiva. Inteligência não entra nas fórmulas da adaga. Se os graus
  iniciais de classe forem concedidos no criador, o saldo distribuível
  precisa descontar somente os graus comprados pelo jogador.
- **Ações:** cada habilidade é confirmada pelo servidor antes de gastar
  energia. Uma falha de alcance ou de destino mantém energia e recarga.
  A troca de posição do Passo Lateral usa a colisão do mapa e o último
  ponto caminhável do segmento, sem atravessar portões, paredes ou água.

| Desbloqueio     | Habilidade       | Energia / recarga | Efeito inicial                                                                                                                                                                                              |
| --------------- | ---------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nível 1 · **1** | Talho Rápido     | 18 / 1,6 s        | Causa 90% do ataque físico num inimigo até 56 px. Gera 1 ponto de combo mesmo num crítico.                                                                                                                  |
| Nível 2 · **2** | Passo Lateral    | 20 / 8 s          | Avança até 64 px na direção do movimento ou na direção em que o personagem olha. Dá 350 ms de esquiva contra ataques de monstros.                                                                           |
| Nível 3 · **3** | Estocada Precisa | 22 / 5 s          | Atinge um alvo até 56 px. Exige e gasta todos os pontos dele. Causa 90% + 45% por ponto, chegando a 225% com três pontos.                                                                                   |
| Nível 5 · **4** | Bomba de Fumaça  | 35 / 18 s         | Cria uma área de 64 px de raio ao redor do Ladino por 2 s. Enquanto ele permanecer dentro, monstros a mais de 32 px deixam de persegui-lo após o próximo ciclo da IA. Monstros próximos continuam atacando. |

Passo Lateral preserva o alvo. Fumaça não cancela golpes que já entraram em
preparação, não dá invulnerabilidade e não interfere no ataque de outros
jogadores. Ferir um inimigo enquanto estiver na fumaça encerra a proteção
de perda de alvo do Ladino naquela nuvem. O marcador de fundo e a forma
das partículas identificam a área sem depender só da cor.

**Exemplo de números.** Com a adaga de treino e ataque total 18, sem
crítico, um Talho causa 16 de dano. Três Talhos e uma Estocada de três
pontos causam 89 ao total, arredondando cada golpe. Um slime de 60 HP pode cair com dois Talhos,
uma Estocada de dois pontos e, se necessário, um ataque básico. O jogador
pode usar menos pontos para finalizar cedo quando o inimigo já estiver ferido.

## Combos

| Situação                | Sequência                                                                            | Decisão                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Alvo comum              | Talho → básico → Talho → Estocada de 2 pontos                                        | Finaliza cedo e evita gastar mais tempo em um terceiro Talho.                                              |
| Batedor orc             | Talho → básicos entre recargas → Talho → Talho → Estocada de 3 pontos                | Guarda a finalização para quando o alvo estiver ao alcance e o jogador puder completar o golpe.            |
| Ataque anunciado        | Talho → Passo Lateral para fora do círculo → reaproximar → Estocada                  | Troca energia por segurança e mantém os pontos se voltar dentro da janela.                                 |
| Dois monstros           | Fumaça → afastar-se dos inimigos próximos dentro da nuvem → sair pelo corredor livre | Cria espaço para recuar. Use Passo Lateral ao sair se sobrar energia e o destino estiver livre.            |
| Monstro quase derrotado | Estocada de 1 ponto ou básico                                                        | Gasta o finalizador se a resposta rápida compensar. Guarda a energia se o ataque básico já for suficiente. |

Três Talhos e uma Estocada custam 76 de energia antes da regeneração.
Passo Lateral somado à Fumaça custa 55. O teste deve observar se esses
custos incentivam o uso de ataques básicos entre habilidades.

## Talentos e especializações

O sistema atual dá um ponto de talento por nível de combate. Cada primeiro
talento exige nível 1 e aceita até 3 pontos. O segundo exige nível 4 e
2 pontos no primeiro, com máximo de 2. O último exige nível 7 e 2 pontos
no segundo, com máximo de 1. Os ramos aceitam combinações, e as decisões
do nível 1 ao 10 devem mudar quais recursos o jogador privilegia.

| Ramo          | 1º talento · 3 pontos                                                  | 2º talento · 2 pontos                                                                                                     | 3º talento · 1 ponto                                                                         |
| ------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **Assassino** | Fio Treinado: +4 pontos percentuais no multiplicador de Talho por grau | Ponto Fraco: +8 pontos percentuais no multiplicador total da Estocada quando gastar 3 pontos, por grau                    | Execução: devolve 10 de energia se a Estocada derrotar o alvo, com 8 s de recarga interna    |
| **Duelista**  | Passo Leve: −0,35 s na recarga do Passo por grau                       | Contra-Ataque: esquivar com Passo dá +10 pontos percentuais ao multiplicador do próximo Talho nos 3 s seguintes, por grau | Fôlego de Duelo: devolve 8 de energia ao evitar um golpe com Passo, uma vez por uso          |
| **Batedor**   | Pulmão de Ferro: +5 de energia máxima por grau                         | Pavio Curto: −1 s na recarga da Fumaça por grau                                                                           | Rastro Frio: +0,5 s de duração da Fumaça ao estar dentro dela quando a duração base terminar |

Exemplos com 10 pontos de talento. Assassino 6 + Duelista 4 para finalizar
alvos únicos. Duelista 6 + Assassino 4 para lutas com golpes anunciados.
Batedor 6 + Duelista 4 para deslocamento e segurança em áreas com mais
monstros.
Talentos do Ladino só podem afetar os efeitos descritos para a classe.

## Equipamentos e progressão

O protótipo estreia com adaga na mão principal. A mão secundária aceita
o espaço vazio na primeira entrega. Os bônus abaixo são propostos, e os
itens com nomes existentes reaproveitam seus slots e regras do jogo.

| Etapa       | Item                             | Aquisição e efeito                                                                                                                              |
| ----------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Inicial     | Adaga de Treino                  | Uma por personagem. 18 de ataque base. Cabo de madeira e lâmina estreita.                                                                       |
| Inicial     | Túnica de couro e botas de couro | Reaproveitar os itens leves existentes como opções iniciais.                                                                                    |
| Níveis 3–5  | Adaga de Ferro                   | Forja. 1 lingote de ferro, 1 madeira e 1 fibra. 26 de ataque base. Preserva o papel da pedreira e da fornalha.                                  |
| Níveis 4–6  | Capuz do Batedor                 | Recompensa do treino no prado. 1 defesa e +1 ponto percentual de esquiva.                                                                       |
| Níveis 6–8  | Braçadeiras do Duelista          | Receita de couro e fibra a validar quando esses materiais estiverem disponíveis. 1 defesa e +1 ponto percentual de velocidade de ataque básico. |
| Níveis 7–10 | Adaga do Batedor                 | Recompensa de missão de reconhecimento. 31 de ataque base. O passo de progressão é menor que o da adaga de treino para a de ferro.              |
| Níveis 8–10 | Pingente de Mirra                | Recompensa de reconhecimento ou troca com Mira. +5 de energia máxima.                                                                           |

Primeiros marcos: teste o Talho na praça, aprenda a esquivar de um círculo
com Passo Lateral, finalize um slime com Estocada e depois escape de dois
alvos com Fumaça. O diário usa a mesma distinção entre missões ativas e
concluídas. O plano prevê ajustar a missão da primeira lâmina para aceitar
o equivalente de adaga no Ladino sem quebrar o progresso de personagens
que já tenham fabricado uma espada.

## Direção visual, áudio e atlas

Ladino com capuz verde escuro e borda verde-azulada, couro carvão, faixa
vinho e adaga curta de aço. A frente revela olhos e rosto, a lateral
mostra a bainha do capuz e as costas mantêm a moldura verde-azulada.
O cabo da adaga parte da mão. O contato do Talho usa arco curto de
pixels verde-azulados e som seco. Estocada usa clarão dourado na ponta e
som metálico mais agudo. Passo deixa poeira junto aos pés, e Fumaça usa
partículas cinza-violeta em expansão com som de frasco.

- [Conceito em quatro direções](../art/sprites/rogue/ladino-conceito.png).
- [Folha de animações](../art/sprites/rogue/ladino-atlas.png) e
  [metadados](../art/sprites/rogue/ladino-atlas.json).
- [Prévia interativa](../art/sprites/rogue/ladino-previa.html) com
  controles de direção, reprodução e avanço de quadro.
- Quadros de 64×64, pivô em (32, 48), escala recomendada de 2× com filtro
  nearest. A esquerda tem seus próprios quadros no atlas, espelhados
  durante a geração. A adaga e os efeitos estão compostos no PNG para o
  protótipo. Variedade de armas ou itens cosméticos em tempo real requer
  camadas separadas no atlas de produção.
- O atlas tem 1.024×1.088 px, com 268 quadros e 44 sequências direcionais.
  Em Phaser, use o PNG e o JSON como atlas. Os nomes em `animations`
  fornecem a lista de quadros, a velocidade em FPS e o índice de contato.

| Animação         | Quadros por direção | FPS | Quadro de contato, a partir de 0 |
| ---------------- | ------------------: | --: | -------------------------------: |
| Parado           |                   4 |   5 |                                — |
| Caminhar         |                   6 |  10 |                                — |
| Correr           |                   6 |  14 |                                — |
| Ataque básico    |                   5 |  18 |                                2 |
| Talho Rápido     |                   6 |  20 |                                2 |
| Estocada Precisa |                   8 |  24 |                                3 |
| Passo Lateral    |                   6 |  24 |                                1 |
| Bomba de Fumaça  |                   8 |  16 |                                3 |
| Receber dano     |                   4 |  14 |                                — |
| Derrota          |                   8 |  12 |                                — |
| Renascer         |                   6 |  12 |                                — |

O atlas usa as poses existentes da família `Body_A`. As folhas de corrida
e derrota usadas na composição estão em `art/sprites/rogue/source/`,
com os termos em `art/sprites/Terms.txt`. Para
regenerar, rode `node scripts/build-rogue-art.mjs` na raiz do repositório.
O PNG de conceito é uma referência independente gerada pelo ImageGen
integrado. O [prompt](ladino-imagegen.txt) registra a direção usada.

## Ordem de implementação e validação

1. **Primeiro protótipo.** Integrar o atlas a uma cena de treino e testar
   repouso, caminhada, ataque básico de adaga e Talho Rápido nas quatro
   direções. O som e os efeitos disparam no quadro de contato.
2. **Ciclo de combo.** Ligar energia, alvo e pontos ao servidor. Acrescentar
   Estocada e três marcas na barra do alvo. A interface mostra custo,
   recarga e motivo de bloqueio. O simulador de combate resolve gasto,
   dano e concessão de pontos em uma única confirmação.
3. **Mobilidade e controle.** Integrar Passo, Fumaça e interação com a IA
   no caso solo. Testar dois monstros e dois jogadores para confirmar que
   sair de combate não interfere na ameaça de outro jogador.
4. **Progressão.** Introduzir árvore, adagas, receitas e a missão da
   primeira lâmina. Persistir equipamento e graus de talento. Confirmar
   que um personagem recém-criado tem o kit inicial uma vez e que
   personagens existentes continuam com seus itens.
5. **Ajuste de números.** Fazer séries de duelos contra slime e orc em
   condições equivalentes ao Guerreiro. Registrar tempo para derrotar,
   vida perdida, falhas de alcance, frequência de energia zerada e dano
   recebido depois de Passo ou Fumaça. A meta inicial é vencer um slime
   sozinho com uma sequência simples, sem depender de crítico, e exigir
   leitura dos golpes no orc.

Casos de aceitação: troca de alvo, energia insuficiente, recarga ativa,
uso sem adaga, movimento contra parede, segundo pedido simultâneo,
duplicação de mensagem, morte durante a sequência, reconexão e visual
em outra janela. Dano, energia, combo, colisão, fuga da IA e loot são
confirmados pelo servidor. O cliente controla a apresentação e o tempo da
animação. Esta entrega fornece o design e a arte de protótipo.
